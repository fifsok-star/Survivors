# Builds the six survivors and exports assets/chars.glb. Blender's Scripting tab, or: python run_characters.py (pip install bpy)
import bpy, os
HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else os.path.join(os.path.expanduser('~'), 'Documents', 'Survivors', 'tools', 'blender')
ROOT = os.path.dirname(os.path.dirname(HERE)); ns = {}
exec(open(os.path.join(HERE, 'helpers.py'), encoding='utf-8').read(), ns); ns['wipe']()
exec(compile(open(os.path.join(HERE, 'build_characters.py'), encoding='utf-8').read(), 'build_characters.py', 'exec'), ns)
for o in bpy.data.objects:
    if o.parent is None: o.location = (0, 0, 0)
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type in ('MESH', 'EMPTY'): o.select_set(True)
out = os.path.join(ROOT, 'assets', 'chars.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_texcoords=True, export_normals=True, export_animations=False, export_cameras=False, export_lights=False)
print('chars.glb', os.path.getsize(out), {o.name: len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH' and 'body' in o.name})
