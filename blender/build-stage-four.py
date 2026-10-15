import bpy
import bmesh
import json
import math
from pathlib import Path
from collections import Counter
from mathutils import Vector

root=Path(__file__).resolve().parent
layout=json.loads((root/'layout.json').read_text(encoding='utf-8'))
bpy.ops.wm.open_mainfile(filepath=str(root/'stage-three.blend'))
collection=bpy.data.collections.new('04 Gutters and supports')
bpy.context.scene.collection.children.link(collection)
cos,sin,tan=math.cos(layout['angle']),math.sin(layout['angle']),math.tan(layout['angle'])
width=layout['width']; half=(width+110)/2; slope=layout['slopeLength']
outer_z=(layout['depth']-1500)/2
def top(z): return 3000+(outer_z+50-abs(z))*tan+100/cos
def at(side,s,x,q=0):
    z=side*(2.5+s*cos-70*sin)
    return (x,top(z)+q*cos,z+side*q*sin)

silver=bpy.data.materials.get('Stainless silver')
gray=bpy.data.materials.new('Opaque gray gutters'); gray.diffuse_color=(0.216,0.216,0.216,1)
for material in [silver,gray]:
    material.use_nodes=True
    nodes=material.node_tree.nodes
    shader=next((node for node in nodes if node.type=='BSDF_PRINCIPLED'),None) or nodes.new('ShaderNodeBsdfPrincipled')
    output=next((node for node in nodes if node.type=='OUTPUT_MATERIAL'),None) or nodes.new('ShaderNodeOutputMaterial')
    material.node_tree.links.new(shader.outputs['BSDF'],output.inputs['Surface'])
    shader.inputs['Base Color'].default_value=material.diffuse_color
    shader.inputs['Metallic'].default_value=0
    shader.inputs['Roughness'].default_value=.85

counts=Counter()
def add(name,kind,faces,metal=False):
    points=[]; indices=[]
    for face in faces:
        ids=[]
        for point in face:
            ids.append(len(points)); points.append((point[0]/1000,point[2]/1000,point[1]/1000))
        indices.append(tuple(ids))
    mesh=bpy.data.meshes.new(name); mesh.from_pydata(points,[],indices); mesh.update()
    obj=bpy.data.objects.new(name,mesh); collection.objects.link(obj)
    obj.data.materials.append(silver if metal else gray)
    obj['component_type']=kind; obj['stage']=4; counts[kind]+=1
    return obj

def spans(start,end,cuts):
    previous=start; result=[]
    for a,b in sorted(cuts):
        a,b=max(start,a),min(end,b)
        if b<=a: continue
        if a>previous: result.append((previous,a))
        previous=max(previous,b)
    if previous<end: result.append((previous,end))
    return result

def strip(point,a,b,u,v):
    return [point(a,*u),point(b,*u),point(b,*v),point(a,*v)]

def wall(point,start,end,u,low,high,windows):
    faces=[strip(point,a,b,(u,low),(u,high)) for a,b in spans(start,end,[(w[0],w[1]) for w in windows])]
    for a,b,lo,hi in windows:
        if lo>low: faces.append(strip(point,a,b,(u,low),(u,lo)))
        if hi<high: faces.append(strip(point,a,b,(u,hi),(u,high)))
    return faces

def tube(name,kind,outer,inner,omit_end=False,auxiliary=False):
    vertices=outer+inner; faces=[]
    for i in range(4):
        j=(i+1)%4
        if i==0 and auxiliary:
            for t0,t1 in [(0,.3),(.7,1)]:
                face=[]
                for corner,t in [(i,t0),(j,t0),(j,t1),(i,t1)]:
                    face.append(tuple(outer[corner][k]+t*(outer[corner+4][k]-outer[corner][k]) for k in range(3)))
                faces.append(face)
        else: faces.append([vertices[k] for k in (i,j,j+4,i+4)])
        faces.extend([[vertices[k] for k in ids] for ids in [(i+8,i+12,j+12,j+8),(i,j,j+8,i+8)]])
        if not omit_end: faces.append([vertices[k] for k in (i+4,i+12,j+12,j+4)])
    obj=add(name,kind,faces,True); obj['wall_mm']=2

boundaries=[-width/2+(i+1)*1308-2.5 for i in range(17)]
drains=[-width/2+i*width/5 for i in range(6)]
seams=[2389-2.5,4778-2.5]
purlins=[row*2389+inset for row in range(3) for inset in [492,1892]]
run=50/math.sqrt(2)
for side in [-1,1]:
    prefix='S' if side<0 else 'N'
    for row in range(3):
        a=row*2389+30; b=row*2389+2384-(30 if row<2 else 0)
        for i,x in enumerate(boundaries):
            point=lambda s,u,q:at(side,s,x+u,q)
            faces=[strip(point,a,b,(-40,70),(-40,80)),strip(point,a,b,(40,70),(40,80)),strip(point,a,b,(-40,70),(40,70))]
            add(f'G1-{prefix}{row+1}-{i+1}','g1',faces)
    for row,s in enumerate(seams):
        point=lambda x,u,q:at(side,s+u,x,q)
        profile=[(-55,65),(-40,65),(-40,0),(40,0),(40,65),(55,65)]
        windows=[(x-30,x+30,0,50) for x in drains[1:-1]]
        faces=[]
        for i in range(5):
            faces.extend(wall(point,-width/2,width/2,40,0,65,windows) if i==3 else [strip(point,-width/2,width/2,profile[i],profile[i+1])])
        add(f'G2-{prefix}{row+1}','g2',faces)
        for i,x in enumerate(drains[1:-1]):
            add(f'D-{prefix}{row+1}-{i+1}','tongue',[[point(x-30,40,0),point(x+30,40,0),point(x+30,40+run,-run),point(x-30,40+run,-run)]])
    start=(70*sin-2.5)/cos
    end=slope+30
    cuts=[(s-20,s+20) for s in purlins]+[(s-40,s+40) for s in seams]+[(start,55)]
    for i,x in enumerate(drains):
        edge=i in [0,5]; a=start
        def point(s,u,q):
            return at(side,(70*sin-2.5-q*sin)/cos if abs(s-a)<1e-6 else s,x+u,q)
        faces=[strip(point,a,end,(-40,-65),(40,-65)),strip(point,a,end,(-40,-65),(-40,0)),strip(point,a,end,(40,-65),(40,0))]
        for lo,hi in spans(a,end,[] if edge else cuts):
            faces.extend([strip(point,lo,hi,(-55,0),(-40,0)),strip(point,lo,hi,(40,0),(55,0))])
        add(f'G3-{prefix}{i+1}','g3',faces)

def ridge(x,u,q):
    sign=-1 if u<0 else 1
    return (x,top(u*cos)+q*cos,u*cos+sign*q*sin)
profile=[(-55,65),(-40,65),(-40,0),(0,0),(40,0),(40,65),(55,65)]
faces=[]
for i in range(6):
    faces.extend(wall(ridge,-half,half,-40 if i==1 else 40,0,65,[(x-30,x+30,0,50) for x in drains]) if i in [1,4] else [strip(ridge,-half,half,profile[i],profile[i+1])])
add('GR','ridge_gutter',faces)
for side in [-1,1]:
    for i,x in enumerate(drains):
        u=side*40
        add(f'DR-{"S" if side<0 else "N"}{i+1}','tongue',[[ridge(x-30,u,0),ridge(x+30,u,0),ridge(x+30,u+side*run,-run),ridge(x-30,u+side*run,-run)]])

def auxiliary(name,kind,side,x,floor_z):
    def point(ax,u,q): return (ax,top(floor_z)-u*sin+q*cos,floor_z+side*(u*cos+q*sin))
    def rings(w): return [point(ax,u,q) for ax in [x-100,x+100] for u,q in [(-20+w,w),(20-w,w),(20-w,70-w),(-20+w,70-w)]]
    tube(name,kind,rings(0),rings(2),auxiliary=True)

for frame,x in enumerate(layout['xs']):
    for side in [-1,1]: auxiliary(f'AR-{frame+1}-{side}','ridge_aux',side,x,side*75*cos)

for side in [-1,1]:
    prefix='S' if side<0 else 'N'; inner=slope-50
    point=lambda x,u,q:at(side,inner+u,x,q)
    profile=[(-30,70),(0,70),(0,-70),(150,-70),(150,110),(120,110),(120,90)]
    faces=[]
    for i in range(6):
        faces.extend(wall(point,-half,half,0,-70,70,[(x-40,x+40,-65,0) for x in drains]) if i==1 else [strip(point,-half,half,profile[i],profile[i+1])])
    add(f'E-{prefix}','eaves',faces)
    for i,x in enumerate([-half,half]): add(f'EC-{prefix}{i+1}','end_plate',[[point(x,u,q) for u,q in [(0,-70),(150,-70),(150,110),(0,70)]]])
    for frame,x in enumerate(layout['xs']):
        auxiliary(f'AE-{prefix}{frame+1}','eaves_aux',side,x,point(x,-20,0)[2])
        x0,x1=x+40,x+70
        def horizontal(w): return [point(ax,u,q) for u in [-130,150] for ax,q in [(x0+w,-100+w),(x1-w,-100+w),(x1-w,-70-w),(x0+w,-70-w)]]
        tube(f'AB-{prefix}{frame+1}','bracket',horizontal(0),horizontal(2),omit_end=True)
        def vertical(w): return [point(ax,u,q) for q in [-100,50] for ax,u in [(x0+w,150+w),(x1-w,150+w),(x1-w,180-w),(x0+w,180-w)]]
        tube(f'AV-{prefix}{frame+1}','bracket',vertical(0),vertical(2))

assert counts=={'g1':102,'g2':4,'g3':12,'tongue':28,'ridge_gutter':1,'ridge_aux':16,'eaves':2,'end_plate':4,'eaves_aux':16,'bracket':32},counts
scene=bpy.context.scene; scene.render.filepath=str(root/'stage-four-preview.png')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'stage-four.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'stage-four.glb'),export_format='GLB',export_cameras=False,export_lights=False,export_extras=True)
bpy.ops.render.render(write_still=True)
for name,target,offset,scale in [
    ('eaves',at(-1,slope,layout['xs'][0],0),(-700,700,-800),1.3),
    ('junction',at(-1,seams[0]+40,drains[2],0),(-600,600,-700),1.2),
    ('ridge',ridge(width/2,0,-30),(500,400,-700),1.2)]:
    target=Vector((target[0]/1000,target[2]/1000,target[1]/1000))
    delta=Vector((offset[0]/1000,offset[2]/1000,offset[1]/1000))
    scene.camera.location=target+delta
    scene.camera.rotation_euler=(target-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.ortho_scale=scale
    scene.render.filepath=str(root/f'stage-four-{name}-preview.png')
    bpy.ops.render.render(write_still=True)
report={'added_counts':dict(counts),'total_added':sum(counts.values()),'checks_passed':True}
(root/'stage-four-checks.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report))
