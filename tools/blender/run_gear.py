# Builds gear, suitcases and biome props -> assets/gear.glb. Blender's Scripting tab, or: python run_gear.py (pip install bpy)
import bpy, os
HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else os.path.join(os.path.expanduser('~'), 'Documents', 'Survivors', 'tools', 'blender')
ROOT = os.path.dirname(os.path.dirname(HERE)); ns = {}; os.environ['SV_ONLY'] = '-'          # only the sculpting tools, no characters
for f in ('helpers.py', 'build_characters.py', 'build_gear.py'):
    exec(compile(open(os.path.join(HERE, f), encoding='utf-8').read(), f, 'exec'), ns)
    if f == 'helpers.py': ns['wipe']()
os.environ.pop('SV_ONLY', None); bpy.ops.object.select_all(action='DESELECT')
for o in bpy.data.objects:
    if o.type in ('MESH', 'EMPTY'): o.select_set(True)
out = os.path.join(ROOT, 'assets', 'gear.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_texcoords=False, export_normals=True, export_animations=False, export_cameras=False, export_lights=False)
print('gear.glb', os.path.getsize(out), {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'})
