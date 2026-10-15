"""Apply the confirmed 2-mm plates/ribs to every completed stage, without moving columns."""
import bpy
from pathlib import Path
root=Path(__file__).resolve().parent
names=['one','two','three','four','five']
for name in names:
    bpy.ops.wm.open_mainfile(filepath=str(root/f'stage-{name}.blend'))
    plates=ribs=0
    for obj in bpy.context.scene.objects:
        kind=obj.get('component_type')
        if kind not in ['plate','rib']: continue
        source=[tuple(v.co) for v in obj.data.vertices]
        material=obj.data.materials[0]
        if kind=='plate':
            xs=[v[0] for v in source]; ys=[v[1] for v in source]
            x0,x1,y0,y1=min(xs),max(xs),min(ys),max(ys)
            vertices=[(x,y,z) for z in [-.002,0] for x,y in [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]]
            faces=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
            plates+=1
        else:
            # Existing ribs are triangles; use their central plane for an idempotent update.
            points=source[:3]
            dx=max(v[0] for v in points)-min(v[0] for v in points)
            dy=max(v[1] for v in points)-min(v[1] for v in points)
            axis=1 if dx>dy else 0
            center=sum(v[axis] for v in points)/3
            vertices=[]
            for offset in [-.001,.001]:
                for p in points:
                    q=list(p);q[axis]=center+offset;vertices.append(q)
            faces=[(0,2,1),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)]
            ribs+=1
        mesh=bpy.data.meshes.new(obj.name+'-2mm');mesh.from_pydata(vertices,[],faces);mesh.update()
        mesh.materials.append(material);obj.data=mesh;obj['thickness_mm']=2
    assert plates==48 and ribs==96,(name,plates,ribs)
    bpy.ops.wm.save_as_mainfile(filepath=str(root/f'stage-{name}.blend'))
    bpy.ops.export_scene.gltf(filepath=str(root/f'stage-{name}.glb'),export_format='GLB',export_cameras=False,export_lights=False,export_extras=True)
    print(name,plates,ribs,'updated to 2 mm')
