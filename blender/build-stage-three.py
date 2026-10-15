import bpy
import bmesh
import math
import json
from pathlib import Path

root = Path(__file__).resolve().parent
layout = json.loads((root/'layout.json').read_text(encoding='utf-8'))
bpy.ops.wm.open_mainfile(filepath=str(root/'stage-two.blend'))
collection = bpy.data.collections.new('03 Purlins and end caps')
bpy.context.scene.collection.children.link(collection)
silver = bpy.data.materials.get('Stainless silver')
black = bpy.data.materials.new('Black plastic'); black.diffuse_color = (0.008,0.01,0.011,1)
black.use_nodes = True
shader = black.node_tree.nodes.get('Principled BSDF')
shader.inputs['Base Color'].default_value = black.diffuse_color
shader.inputs['Metallic'].default_value = 0
shader.inputs['Roughness'].default_value = 0.85
angle = layout['angle']; cos, sin, tan = math.cos(angle), math.sin(angle), math.tan(angle)
length = layout['width']-110
outer_z = (layout['depth']-1500)/2
def top(z): return 3000+(outer_z+50-abs(z))*tan+100/cos

def add(name, points, faces, material, kind):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(v[0]/1000,v[2]/1000,v[1]/1000) for v in points],[],faces)
    bm=bmesh.new(); bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces)); bm.to_mesh(mesh); bm.free()
    obj=bpy.data.objects.new(name,mesh); collection.objects.link(obj)
    obj.data.materials.append(material); obj['stage']=3; obj['component_type']=kind
    return obj

count=0; caps=0
for side in [-1,1]:
    for row in range(3):
        for index,inset in enumerate([492,2384-492]):
            s=row*(2384+5)+inset
            bz=side*(2.5+s*cos-70*sin)
            center=(0,top(bz)+35*cos,bz+side*35*sin)
            def world(x,y,z):
                return (x,center[1]+y*cos-side*z*sin,center[2]+side*y*sin+z*cos)
            def ring(x,wall):
                h,w=35-wall,20-wall
                return [world(x,-h,-w),world(x,-h,w),world(x,h,w),world(x,h,-w)]
            outer=ring(-length/2,0)+ring(length/2,0)
            inner=ring(-length/2,2)+ring(length/2,2)
            vertices=outer+inner; faces=[]
            for i in range(4):
                j=(i+1)%4
                if i != 0: faces.append((i,j,j+4,i+4))
                faces.extend([(i+8,i+12,j+12,j+8),(i,j,j+8,i+8),(i+4,i+12,j+12,j+4)])
            # Remove only the outer underside at the eight rafter contact intervals.
            previous=-length/2
            spans=[]
            for x in layout['xs']:
                spans.append((previous,x-40)); previous=x+40
            spans.append((previous,length/2))
            for a,b in spans:
                ids=[]
                for point in [world(a,-35,-20),world(a,-35,20),world(b,-35,20),world(b,-35,-20)]:
                    ids.append(len(vertices)); vertices.append(point)
                faces.append(tuple(ids))
            name=f'P-{"S" if side<0 else "N"}{row+1}-{index+1}'
            obj=add(name,vertices,faces,silver,'purlin'); obj['wall_mm']=2; count+=1
            for end in [-1,1]:
                center_x=end*(length/2+1)
                points=[]
                for x in [center_x-1,center_x+1]: points.extend([world(x,-35,-20),world(x,-35,20),world(x,35,20),world(x,35,-20)])
                add(name+f'-cap-{end}',points,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],black,'plastic_cap')
                caps+=1
assert count==12 and caps==24
scene=bpy.context.scene; scene.render.filepath=str(root/'stage-three-preview.png')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'stage-three.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'stage-three.glb'),export_format='GLB',export_cameras=False,export_lights=False,export_extras=True)
bpy.ops.render.render(write_still=True)
# A close-up lets the user verify cap color and thickness directly in chat.
from mathutils import Vector
cap = bpy.data.objects['P-S1-1-cap--1']
target = sum((vertex.co for vertex in cap.data.vertices), Vector()) / len(cap.data.vertices)
scene.camera.location = target + Vector((-0.28,-0.18,0.14))
scene.camera.rotation_euler = (target-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.ortho_scale = 0.32
scene.render.filepath = str(root/'stage-three-cap-preview.png')
bpy.ops.render.render(write_still=True)
report={'purlins':count,'caps':caps,'length_mm':length,'wall_mm':2,'checks_passed':True}
(root/'stage-three-checks.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report))
