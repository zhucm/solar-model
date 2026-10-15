from pathlib import Path
import bpy

root = Path(__file__).resolve().parent
bpy.ops.wm.open_mainfile(filepath=str(root / 'stage-one.blend'))
bpy.ops.export_scene.gltf(filepath=str(root / 'stage-one.glb'), export_format='GLB',
                          export_cameras=False, export_lights=False, export_extras=True)
print('Exported Blender stage one interactive preview')
