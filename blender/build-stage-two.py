import bpy
import bmesh
import json
import math
from pathlib import Path

root = Path(__file__).resolve().parent
layout = json.loads((root / 'layout.json').read_text(encoding='utf-8'))
bpy.ops.wm.open_mainfile(filepath=str(root / 'stage-one.blend'))
p = layout['p']
angle = layout['angle']
cos, sin, tan = math.cos(angle), math.sin(angle), math.tan(angle)
outer_z = (layout['depth'] - 2 * p['northSouthInset']) / 2
def top(z):
    return 3000 + (outer_z + 50 - abs(z)) * tan

collection = bpy.data.collections.new('02 Rafters and braces')
bpy.context.scene.collection.children.link(collection)
silver = bpy.data.materials.get('Stainless silver')
blue = bpy.data.materials.get('Brace blue gray')
counts = {'rafter': 0, 'ridge_plate': 0, 'slope_brace': 0, 'waist': 0, 'knee': 0}
short_edges = []
def add(name, points, faces, kind):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(v[0]/1000, v[2]/1000, v[1]/1000) for v in points], [], faces)
    bm = bmesh.new(); bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces)); bm.to_mesh(mesh); bm.free()
    obj = bpy.data.objects.new(name, mesh); collection.objects.link(obj)
    obj.data.materials.append(silver if kind in ('rafter', 'ridge_plate') else blue)
    obj['component_type'] = kind; obj['stage'] = 2
    if kind != 'ridge_plate': obj['wall_mm'] = 2
    counts[kind] += 1
    return obj

def tube(name, outer, inner, kind):
    faces = []
    for i in range(4):
        j = (i + 1) % 4
        faces.extend([(i,j,j+4,i+4), (i+8,i+12,j+12,j+8),
                      (i,j,j+8,i+8), (i+4,i+12,j+12,j+4)])
    return add(name, outer + inner, faces, kind)

height = 100 / cos
eave = p['gap']/2 + (layout['slopeLength']-50)*cos - 170*sin
for frame, x in enumerate(layout['xs']):
    for side in [-1, 1]:
        zs = [-eave, 0] if side < 0 else [0, eave]
        def rings(w):
            points = []
            for z in zs:
                low, high = top(z)+w/cos, top(z)+height-w/cos
                half = 40-w
                points.extend([(x-half,low,z),(x+half,low,z),(x+half,high,z),(x-half,high,z)])
            return points
        tube(f'F{frame+1}-{"S" if side<0 else "N"}', rings(0), rings(2), 'rafter')
    rt = top(0)+height
    add(f'F{frame+1}-RP', [(x-50,rt-120,0),(x+50,rt-120,0),(x+50,rt,0),(x-50,rt,0)], [(0,1,2,3)], 'ridge_plate')

def brace(name, axis, fixed, start, end, roof_slope, intercept, kind):
    slope = (end[1]-start[1])/(end[0]-start[0])
    base = start[1]-slope*start[0]
    def rings(w):
        result = []
        for is_end in [False, True]:
            offset = (70-2*w)*math.sqrt(1+slope*slope)/2
            for height_sign, width_sign in [(-1,-1),(-1,1),(1,1),(1,-1)]:
                u = (intercept-base-height_sign*offset)/(slope-roof_slope) if is_end else start[0]
                y = slope*u+base+height_sign*offset
                transverse = fixed+width_sign*(20-w)
                result.append((transverse,y,u) if axis=='z' else (u,y,transverse))
        return result
    outer = rings(0)
    short_edges.append(min(math.dist(outer[i],outer[i+4]) for i in range(4)))
    tube(name, outer, rings(2), kind)

for c in layout['columns']:
    if c['row'] not in [1, layout['rowCount']-2]: continue
    side = 1 if c['z'] > 0 else -1
    start = c['z']+side*50; end = start+side*800
    brace(c['id']+'-SB','z',c['x'],(start,top(end)-800),(end,top(end)),-side*tan,top(0),'slope_brace')

for row in [0, layout['rowCount']-1]:
    z = layout['zs'][row]
    for frame in range(layout['frameCount']-1):
        x0, x1 = layout['xs'][frame]+40, layout['xs'][frame+1]-40
        name = f'W{row+1}-{frame+1}'
        def waist(w):
            return [(x,y,z+dz) for x in [x0,x1] for y,dz in [(1180+w,-35+w),(1180+w,35-w),(1220-w,35-w),(1220-w,-35+w)]]
        tube(name,waist(0),waist(2),'waist')
        for side in [1,-1]:
            start = x0 if side > 0 else x1
            brace(name+f'-K{1 if side>0 else 2}','x',z,(start,380),(start+side*800,1180),0,1180,'knee')

assert counts == {'rafter':16,'ridge_plate':8,'slope_brace':16,'waist':14,'knee':28}, counts
assert min(short_edges) >= 1000
scene = bpy.context.scene
scene.render.filepath = str(root/'stage-two-preview.png')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'stage-two.blend'))
bpy.ops.export_scene.gltf(filepath=str(root/'stage-two.glb'),export_format='GLB',export_cameras=False,export_lights=False,export_extras=True)
bpy.ops.render.render(write_still=True)
report = {'blender_version':bpy.app.version_string,'added_counts':counts,'minimum_brace_edge_mm':min(short_edges),'checks_passed':True}
(root/'stage-two-checks.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report))
