import bpy
import json
import math
from pathlib import Path
from mathutils import Vector

root = Path(__file__).resolve().parent
layout = json.loads((root / 'layout.json').read_text(encoding='utf-8'))
p = layout['p']
# Only the background factory-startup scene is replaced; no user file is opened.
scene = bpy.context.scene
for obj in list(scene.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
scene.unit_settings.system = 'METRIC'
scene.unit_settings.length_unit = 'MILLIMETERS'
scene.unit_settings.scale_length = 1

def material(name, color):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    return m

silver = material('Stainless silver', (0.527, 0.527, 0.527))
rib_color = material('Brace blue gray', (0.055, 0.212, 0.262))
collection = bpy.data.collections.new('01 Columns and footings')
scene.collection.children.link(collection)

def mesh_object(name, vertices, faces, color, kind):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v / 1000 for v in point) for point in vertices], [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    obj.data.materials.append(color)
    obj['component_type'] = kind
    return obj

counts = {'columns': 0, 'plates': 0, 'ribs': 0}
for c in layout['columns']:
    x, y = c['x'], c['z']
    half_x, half_y = p['columnEastWest'] / 2, p['columnNorthSouth'] / 2
    h0, h1 = c['edgeHeights']
    def height(dy):
        return h0 + (dy + half_y) / (2 * half_y) * (h1 - h0)
    def ring(top, wall):
        corners = [(-half_x + wall, -half_y + wall), (half_x - wall, -half_y + wall),
                   (half_x - wall, half_y - wall), (-half_x + wall, half_y - wall)]
        return [(x + dx, y + dy, height(dy) if top else 0) for dx, dy in corners]
    vertices = ring(False, 0) + ring(True, 0) + ring(False, 2) + ring(True, 2)
    faces = []
    for i in range(4):
        j = (i + 1) % 4
        faces.extend([(i, j, j + 4, i + 4), (i + 8, i + 12, j + 12, j + 8),
                      (i + 4, j + 4, j + 12, i + 12)])
    column = mesh_object(c['id'], vertices, faces, silver, 'column')
    column['wall_mm'] = 2
    column['low_height_mm'] = c['lowHeight']
    counts['columns'] += 1
    a = p['baseSize'] / 2
    plate_vertices = [(px,py,z) for z in [-2,0] for px,py in [(x-a,y-a),(x+a,y-a),(x+a,y+a),(x-a,y+a)]]
    mesh_object(c['id'] + '-plate', plate_vertices, [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)], silver, 'plate')
    counts['plates'] += 1
    for side in range(c['ribCount']):
        axis_x, sign = side < 2, 1 if side % 2 == 0 else -1
        edge = sign * (half_x if axis_x else half_y)
        end = edge + sign * p['ribReach']
        points = [(x+edge,y,0),(x+end,y,0),(x+edge,y,p['ribHeight'])] if axis_x else [(x,y+edge,0),(x,y+end,0),(x,y+edge,p['ribHeight'])]
        solid = [(px+(0 if axis_x else offset),py+(offset if axis_x else 0),pz) for offset in [-1,1] for px,py,pz in points]
        mesh_object(c['id'] + f'-rib-{side+1}', solid, [(0,2,1),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)], rib_color, 'rib')
        counts['ribs'] += 1

assert counts == {'columns': 48, 'plates': 48, 'ribs': 96}, counts
assert abs(min(c['lowHeight'] for c in layout['columns']) - 3000) < 1e-6
for obj in collection.objects:
    assert all(math.isfinite(v) for point in obj.data.vertices for v in point.co)

camera_data = bpy.data.cameras.new('Overview')
camera = bpy.data.objects.new('Overview', camera_data)
scene.collection.objects.link(camera)
camera.location = (25, -29, 21)
target = Vector((0, 0, 1.5))
camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 31
scene.camera = camera
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'MATERIAL'
scene.display.shading.show_shadows = True
scene.display.shading.show_cavity = True
scene.display.shading.cavity_type = 'BOTH'
scene.display.shading.show_object_outline = True
scene.display.shading.background_type = 'WORLD'
scene.world.color = (0.8, 0.84, 0.88)
scene.render.resolution_x = 1440
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.region_3d.view_rotation = camera.rotation_euler.to_quaternion()
            area.spaces.active.region_3d.view_distance = 30
            area.spaces.active.region_3d.view_location = target
            area.spaces.active.shading.color_type = 'MATERIAL'
scene.render.filepath = str(root / 'stage-one-preview.png')
bpy.ops.wm.save_as_mainfile(filepath=str(root / 'stage-one.blend'))
bpy.ops.render.render(write_still=True)
report = {'blender_version': bpy.app.version_string, 'counts': counts,
          'minimum_column_mm': min(c['lowHeight'] for c in layout['columns']),
          'wall_mm': 2, 'unit': 'm', 'display_unit': 'mm', 'checks_passed': True}
(root / 'stage-one-checks.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps(report))
