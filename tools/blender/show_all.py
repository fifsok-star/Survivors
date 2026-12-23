# Opens the survivors and all gear side by side in Blender and saves assets/survivors_postacie_i_sprzet.blend
import bpy, os
HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else os.path.join(os.path.expanduser('~'), 'Documents', 'Survivors', 'tools', 'blender')
ROOT = os.path.dirname(os.path.dirname(HERE)); ns = {}
for f in ('helpers.py', 'build_characters.py', 'build_gear.py'):
    exec(compile(open(os.path.join(HERE, f), encoding='utf-8').read(), f, 'exec'), ns)
    if f == 'helpers.py': ns['wipe']()
gear = [o for o in bpy.data.objects if o.parent is None and not o.name.startswith('char')]
small = [o for o in gear if o.name.startswith(('it_', 'hook', 'bag'))]; big = [o for o in gear if o not in small]
for i, o in enumerate(small): o.location = (-1.5 + (i % 9) * 1.2, -1.8 - (i // 9) * 1.3, 0)
for i, o in enumerate(big): o.location = (-7 + i * 4.2, 5, 1.0 if o.name == 'canopy' else 0)
for o in bpy.data.objects:                              # first-person hands and feet: hidden, they sit on top of the bodies
    if '_vh' in o.name or '_vf' in o.name: o.hide_set(True); o.hide_render = True
for w in bpy.context.window_manager.windows:
    for a in w.screen.areas:
        if a.type == 'VIEW_3D':
            sp = a.spaces.active; sp.shading.type = 'SOLID'; sp.shading.color_type = 'MATERIAL'; sp.shading.show_cavity = True; sp.overlay.show_extras = False
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'assets', 'survivors_postacie_i_sprzet.blend'))
