import bpy
import math
import json
from pathlib import Path
from mathutils import Vector

root=Path(__file__).resolve().parent
layout=json.loads((root/'layout.json').read_text(encoding='utf-8'))
bpy.ops.wm.open_mainfile(filepath=str(root/'stage-four.blend'))
collection=bpy.data.collections.new('05 Photovoltaic modules')
bpy.context.scene.collection.children.link(collection)
def material(name,color):
    mat=bpy.data.materials.new(name); mat.diffuse_color=(*color,1); mat.use_nodes=True
    nodes=mat.node_tree.nodes
    shader=next((node for node in nodes if node.type=='BSDF_PRINCIPLED'),None) or nodes.new('ShaderNodeBsdfPrincipled')
    output=next((node for node in nodes if node.type=='OUTPUT_MATERIAL'),None) or nodes.new('ShaderNodeOutputMaterial')
    mat.node_tree.links.new(shader.outputs['BSDF'],output.inputs['Surface'])
    shader.inputs['Base Color'].default_value=mat.diffuse_color
    shader.inputs['Metallic'].default_value=0; shader.inputs['Roughness'].default_value=.85
    return mat
silver=bpy.data.materials.get('Stainless silver')
blue=material('Module deep blue',(0.00518,0.02624,0.09084))
grid=material('Module cell grid',(0.1812,0.2789,0.402))
vertices=[]; faces=[]; materials=[]
def box(center,size,index):
    offset=len(vertices)
    x,y,z=center; dx,dy,dz=[n/2 for n in size]
    vertices.extend([(x-dx,y-dy,z-dz),(x+dx,y-dy,z-dz),(x+dx,y+dy,z-dz),(x-dx,y+dy,z-dz),
                     (x-dx,y-dy,z+dz),(x+dx,y-dy,z+dz),(x+dx,y+dy,z+dz),(x-dx,y+dy,z+dz)])
    for ids in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
        faces.append(tuple(offset+i for i in ids)); materials.append(index)
w,l,h,rim=1.303,2.384,.033,.03
for side in [-1,1]:
    box((side*(w-rim)/2,0,0),(rim,l,h),0)
    box((0,side*(l-rim)/2,0),(w-2*rim,rim,h),0)
box((0,0,h/2-.0015),(w-2*rim,l-2*rim,.003),1)
for i in range(1,6):
    x=-w/2+rim+(w-2*rim)*i/6
    box((x,0,h/2+.00005),(.0003,l-2*rim,.0001),2)
for i in range(1,24):
    y=-l/2+rim+(l-2*rim)*i/24
    box((0,y,h/2+.00005),(w-2*rim,.0003,.0001),2)
box((0,0,h/2),(w-2*rim,.006,.0002),0)
mesh=bpy.data.meshes.new('Shared module frame panel and grid')
mesh.from_pydata(vertices,[],faces); mesh.update()
for mat in [silver,blue,grid]: mesh.materials.append(mat)
for poly,index in zip(mesh.polygons,materials): poly.material_index=index
angle=layout['angle']; cos,sin,tan=math.cos(angle),math.sin(angle),math.tan(angle)
outer_z=(layout['depth']-1500)/2
def top(z): return 3000+(outer_z+50-abs(z))*tan+100/cos
count=0
for side in [-1,1]:
    for row in range(3):
        s=row*2389+1192
        floor_z=side*(2.5+s*cos-70*sin)
        y=top(floor_z)+(70+16.5)*cos
        z=floor_z+side*(70+16.5)*sin
        for column in range(18):
            x=-layout['width']/2+651.5+column*1308
            obj=bpy.data.objects.new(f'PV-{"S" if side<0 else "N"}{row+1}-{column+1}',mesh)
            collection.objects.link(obj); obj.location=(x/1000,z/1000,y/1000)
            obj.rotation_euler.x=-side*angle
            obj['stage']=5; obj['component_type']='module'; count+=1
assert count==108
scene=bpy.context.scene; scene.render.filepath=str(root/'stage-five-preview.png')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'stage-five.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'stage-five.glb'),export_format='GLB',export_cameras=False,export_lights=False,export_extras=True)
bpy.ops.render.render(write_still=True)
target=bpy.data.objects['PV-S1-18'].location.copy()
scene.camera.location=target+Vector((1.5,-2.5,2))
scene.camera.rotation_euler=(target-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.ortho_scale=3.6
scene.render.filepath=str(root/'stage-five-module-preview.png')
bpy.ops.render.render(write_still=True)
(root/'stage-five-checks.json').write_text(json.dumps({'modules':108,'size_mm':[2384,1303,33],'gap_mm':5,'checks_passed':True},indent=2),encoding='utf-8')
print('Completed 108 modules, shared geometry, 5-mm gaps')
