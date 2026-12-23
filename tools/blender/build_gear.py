# Survivors - gear, suitcases and biome plants/rocks. Sculpted like the characters (blended volumes -> meshes).
# Written in GAME axes (x right, y up, z towards you); Part.done() turns them into Blender axes. Needs helpers.py + build_characters.py.
AX = {'x': 0, 'y': 1, 'z': 2}
def cy(c, r, h, ax='y', r2=None, rd=.006):               # cylinder / cone along an axis, h = half height
    c = A_(*c); a = AX[ax]; o = [i for i in range(3) if i != a]
    def f(p):
        q = p - c; rr = r if r2 is None else r + (r2 - r) * np.clip((q[:, a] + h) / (2 * h), 0, 1); d = np.stack([np.hypot(q[:, o[0]], q[:, o[1]]) - rr + rd, np.abs(q[:, a]) - h + rd], 1)
        return np.linalg.norm(np.maximum(d, 0), axis=1) + np.minimum(d.max(axis=1), 0) - rd
    return f
def to(c, r, t, ax='y'):
    c = A_(*c); a = AX[ax]; o = [i for i in range(3) if i != a]; return lambda p: np.hypot(np.hypot(p[:, o[0]] - c[o[0]], p[:, o[1]] - c[o[1]]) - r, p[:, a] - c[a]) - t
LOD = {'pine_snow': .33, 'cactus': .5, 'mush_giant': .5, 'root_arch': .5, 'it_hook': .62, 'canopy': .6}      # plants stand on the map in hundreds
class Part:
    def __init__(s, name): s.name = name; s.objs = []
    def add(s, mat, f, lo, hi, h, tris, flat=False):
        P, F = mesh_sdf(f, lo, hi, h); P = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1); me = bpy.data.meshes.new('t'); me.from_pydata(P.tolist(), [], F.tolist()); me.materials.append(mat); o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o); n = len(F) * 2; tris = tris * LOD.get(s.name, 1)
        if n > tris: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n; dg = bpy.context.evaluated_depsgraph_get(); m2 = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = m2; me = m2
        me.polygons.foreach_set('use_smooth', [not flat] * len(me.polygons)); s.objs.append(o); return s
    def done(s):
        root = empty(s.name); bpy.ops.object.select_all(action='DESELECT')
        for o in s.objs: o.select_set(True)
        bpy.context.view_layer.objects.active = s.objs[0]
        if len(s.objs) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = s.name + '_m'; o.parent = root; return root
STEEL, IRON, WOOD, WOODD, BRASS = M('g_steel', '#b9c4cf'), M('g_iron', '#3a3f48'), M('g_wood', '#94613a'), M('g_wood_dark', '#5f3c22'), M('g_brass', '#d8a94a')
ORANGE, RED, YEL, ROPE, CREAM, LEATH = M('g_orange', '#e8622f'), M('g_red', '#cf3c36'), M('g_yellow', '#ffd34d'), M('g_rope', '#e0bd72'), M('g_cream', '#f1ead8'), M('g_leather', '#6b432a')
coil = lambda c, r, t, n, ax, step: U(*[to(tuple(np.array(c) + np.eye(3)[AX[ax]] * (i - (n - 1) / 2) * step), r, t, ax) for i in range(n)])

# ---- grapple gun: barrel +y, grip -z (sits in the fist)
g = Part('it_hook')
body = cut(U(box((0, .03, .005), (.036, .15, .042), .016), box((0, -.09, .0), (.03, .05, .036), .014), k=.02), box((0, .2, .06), (.03, .05, .03), .006), k=.006)
g.add(ORANGE, body, (-.06, -.16, -.06), (.06, .2, .07), .0052, 900)
g.add(IRON, U(cap((0, -.075, -.02), (0, -.115, -.165), .028, .032), box((0, -.118, -.178), (.027, .03, .014), .008), k=.012), (-.05, -.17, -.21), (.05, -.03, .02), .0052, 520)
g.add(LEATH, coil((0, -.098, -.098), .0285, .006, 1, 'z', .02) if False else U(*[ell((0, -.083 - i * .0085, -.05 - i * .03), (.0345, .03, .0085), (.27, 0, 0)) for i in range(4)]), (-.05, -.16, -.18), (.05, -.03, 0), .0045, 420)
g.add(STEEL, cut(cy((0, .25, .012), .031, .1, 'y'), cy((0, .36, .012), .019, .05, 'y'), k=.004), (-.05, .12, -.04), (.05, .38, .07), .0048, 420)
g.add(IRON, U(cut(cy((0, .35, .012), .042, .026, 'y'), cy((0, .37, .012), .021, .06, 'y'), k=.004), cy((0, .19, .012), .038, .012, 'y')), (-.06, .15, -.05), (.06, .4, .07), .0048, 460)
g.add(ROPE, coil((0, .055, -.088), .062, .0125, 4, 'x', .019), (-.06, -.04, -.18), (.06, .15, .01), .0052, 900)
g.add(IRON, mir(lambda s: cut(cy((s * .046, .055, -.088), .088, .007, 'x'), *[cy((s * .046, .055 + .052 * math.cos(a), -.088 + .052 * math.sin(a)), .017, .03, 'x') for a in (0, 2.09, 4.19)], k=.003)), (-.07, -.05, -.19), (.07, .16, .02), .005, 900)
g.add(BRASS, U(cy((0, .055, -.088), .016, .06, 'x'), box((.066, .085, -.088), (.006, .035, .009), .004), cap((.066, .115, -.088), (.088, .115, -.088), .011)), (-.08, .02, -.12), (.11, .15, -.06), .0045, 300)
g.add(YEL, U(box((0, .125, .053), (.007, .02, .012), .004), box((0, -.02, .05), (.012, .012, .008), .004)), (-.03, -.05, .03), (.03, .16, .08), .004, 160)
g.add(STEEL, U(to((0, -.035, -.055), .022, .0045, 'x'), cap((0, -.045, -.04), (0, -.03, -.062), .006)), (-.02, -.08, -.1), (.02, .01, -.01), .0035, 220); g.done()

g = Part('hook_head'); pr = U(*[path([(0, .02, 0), (math.cos(a) * .045, .115, math.sin(a) * .045), (math.cos(a) * .115, .085, math.sin(a) * .115), (math.cos(a) * .135, -.01, math.sin(a) * .135)], .0165, .006) for a in (0, 2.094, 4.189)], k=.02)
g.add(STEEL, U(cap((0, -.12, 0), (0, .13, 0), .021, .017), pr, ell((0, .15, 0), (.02, .04, .02)), k=.015), (-.17, -.16, -.17), (.17, .21, .17), .007, 900); g.add(IRON, U(cy((0, -.02, 0), .027, .016), to((0, -.145, 0), .024, .0075, 'z')), (-.05, -.19, -.05), (.05, .02, .05), .005, 300); g.done()

g = Part('it_axe'); sh = path([(0, -.14, 0), (.012, .05, 0), (.012, .28, 0), (0, .5, 0)], .021, .018)
g.add(RED, sh, (-.05, -.18, -.04), (.06, .55, .04), .006, 420); g.add(IRON, U(*[ell((.004 + i * .0015, -.11 + i * .032, 0), (.0285, .02, .0265)) for i in range(6)], k=.006), (-.05, -.16, -.05), (.06, .11, .05), .0055, 520)
pick = path([(0, .5, 0), (.12, .505, 0), (.22, .47, 0), (.3, .4, 0)], .026, .007); pick = inter(U(pick, box((0, .5, 0), (.05, .034, .021), .008), k=.012), lambda p: np.abs(p[:, 2]) - .0155 + np.clip(.0, 0, 1), k=.004); teeth = U(*[cap((.13 + i * .035, .462 - i * .012, -.03), (.13 + i * .035, .462 - i * .012, .03), .0095) for i in range(5)])
g.add(STEEL, cut(pick, teeth, k=.003), (-.07, .36, -.04), (.33, .56, .04), .0052, 700); g.add(STEEL, U(cap((-.04, .5, 0), (-.13, .5, 0), .017), ell((-.16, .5, 0), (.012, .035, .048)), k=.02), (-.2, .44, -.07), (0, .56, .07), .0055, 380); g.add(YEL, U(to((.012, .3, 0), .021, .006), path([(0, -.14, 0), (.03, -.2, .0), (0, -.25, 0), (-.03, -.2, 0), (0, -.14, 0)], .0065)), (-.06, -.28, -.04), (.06, .33, .04), .0045, 420); g.done()

g = Part('it_chalk'); bag = cut(U(ell((0, .1, 0), (.125, .1, .115)), cy((0, .14, 0), .118, .08, rd=.03), k=.04), cy((0, .27, 0), .098, .07, rd=.02), k=.01)
g.add(M('g_blue', '#3a78c0'), bag, (-.15, -.02, -.15), (.15, .25, .15), .008, 700); g.add(CREAM, to((0, .218, 0), .108, .0165), (-.14, .18, -.14), (.14, .25, .14), .007, 420); g.add(M('g_chalk', '#ffffff'), U(ell((0, .2, 0), (.095, .035, .09)), ell((.03, .225, .02), (.045, .03, .04)), ell((-.04, .22, -.01), (.04, .028, .045)), k=.02), (-.11, .15, -.11), (.11, .27, .11), .007, 380)
g.add(YEL, U(cy((0, .1, 0), .126, .012), box((0, .1, .124), (.022, .02, .008), .004)), (-.14, .07, -.14), (.14, .14, .15), .007, 360); g.add(IRON, U(path([(.115, .2, 0), (.15, .24, 0), (.135, .29, 0), (.105, .27, 0)], .007)), (.08, .17, -.02), (.18, .32, .02), .0045, 160); g.done()

g = Part('it_chute'); pk = U(box((0, .17, 0), (.145, .17, .07), .05), ell((0, .13, .055), (.12, .11, .05)), k=.03); g.add(ORANGE, pk, (-.17, -.02, -.1), (.17, .36, .13), .009, 800); g.add(YEL, inter(off(pk, .009), plane((0, -1, -.35), -.27), k=.008), (-.18, .2, -.12), (.18, .38, .14), .008, 460)
g.add(IRON, mir(lambda s: path([(s * .08, .335, .02), (s * .092, .35, -.05), (s * .1, .25, -.095), (s * .1, .08, -.09), (s * .09, .02, -.05)], .0145)), (-.13, -.02, -.13), (.13, .39, .06), .007, 480); g.add(IRON, U(*[inter(off(pk, .011), lambda p, y=y: np.abs(p[:, 1] - y) - .011, k=.003) for y in (.06, .17)]), (-.18, .03, -.12), (.18, .2, .14), .0065, 700); g.add(RED, cut(to((.1, .2, .115), .027, .0085, 'z'), k=.001) if False else to((.09, .215, .105), .027, .0085, 'z'), (.04, .16, .08), (.14, .27, .13), .005, 240); g.done()

g = Part('it_spear'); wob = lambda y: (.006 * math.sin(y * 9), y, .005 * math.cos(y * 7)); g.add(WOOD, path([wob(-.6 + i * .15) for i in range(11)], .023, .021), (-.05, -.65, -.05), (.05, .93, .05), .0085, 420)
blade = inter(cut(ell((0, 1.0, 0), (.062, .19, .03)), k=.001) if False else ell((0, 1.0, 0), (.062, .19, .034)), plane((0, -1, 0), -.87), k=.006); bl2 = lambda p: np.maximum(blade(p), np.abs(p[:, 2]) * 1.6 + np.abs(p[:, 0]) * .75 - .05 + np.maximum(p[:, 1] - 1.0, 0) * .28); g.add(M('g_flint', '#7f8b99'), bl2, (-.08, .84, -.05), (.08, 1.22, .05), .0062, 320, True)
g.add(ROPE, coil((0, .84, 0), .027, .0085, 6, 'y', .0165), (-.05, .78, -.05), (.05, .9, .05), .005, 620); feather = lambda s, z, m: g.add(m, inter(ell((s * .045, .7, z), (.026, .095, .009), (0, 0, s * .35)), plane((0, 1, 0), .8), k=.004), (-.12, .57, -.05), (.12, .83, .05), .0052, 150); feather(1, .01, RED); feather(-1, -.01, YEL); g.done()

g = Part('it_sling'); fork = U(cap((0, -.13, 0), (0, .09, 0), .029, .027), path([(0, .08, 0), (.055, .16, 0), (.105, .28, 0)], .025, .02), path([(0, .08, 0), (-.055, .16, 0), (-.105, .28, 0)], .025, .02), k=.03); g.add(WOOD, fork, (-.14, -.17, -.04), (.14, .32, .04), .007, 620); g.add(LEATH, U(*[ell((0, -.105 + i * .03, 0), (.036, .019, .036)) for i in range(5)], k=.005), (-.05, -.14, -.05), (.05, .05, .05), .0058, 420)
g.add(RED, mir(lambda s: U(path([(s * .1, .262, .0), (s * .075, .235, -.045), (s * .028, .21, -.08)], .008), to((s * .1, .262, 0), .021, .0075))), (-.14, .19, -.11), (.14, .3, .04), .0048, 520); g.add(IRON, ell((0, .208, -.084), (.036, .024, .011)), (-.05, .17, -.11), (.05, .24, -.06), .005, 160); g.done()

g = Part('it_bomb'); nut = ell((0, .16, 0), (.155, .165, .155)); nut2 = lambda p: nut(p) + .004 * np.sin(np.arctan2(p[:, 2], p[:, 0]) * 11 + p[:, 1] * 20); g.add(M('g_coco', '#6a4428'), nut2, (-.18, -.03, -.18), (.18, .35, .18), .0085, 900); g.add(WOODD, U(*[ell((math.cos(a) * .045, .305, math.sin(a) * .045 + .02), (.018, .014, .018)) for a in (.5, 2.6, 4.7)]), (-.09, .27, -.07), (.09, .34, .1), .0055, 180)
g.add(RED, U(inter(off(nut, .008), lambda p: np.abs(p[:, 1] - .16) - .017, k=.004), inter(off(nut, .008), lambda p: np.abs(p[:, 0]) - .017, k=.004)), (-.18, -.03, -.18), (.18, .35, .18), .0068, 900); g.add(CREAM, path([(0, .32, 0), (.012, .37, .008), (.04, .405, 0), (.032, .44, -.01)], .0095, .0075), (-.03, .3, -.03), (.07, .46, .04), .0045, 200); g.add(YEL, U(ell((.032, .455, -.01), (.02, .03, .02)), *[cap((.032, .45, -.01), (.032 + math.cos(a) * .045, .46 + math.sin(a) * .035, -.01 + math.cos(a * 2) * .02), .008, .002) for a in (0, 1, 2, 3.1)], k=.006), (-.03, .4, -.06), (.1, .52, .05), .0045, 260); g.done()

g = Part('it_torch'); g.add(WOOD, path([(0, -.18, 0), (.008, .05, 0), (0, .36, 0)], .024, .032), (-.05, -.22, -.05), (.05, .4, .05), .007, 320); g.add(M('g_char', '#4a3424'), U(cy((0, .42, 0), .058, .075, rd=.03, r2=.07), *[to((0, .37 + i * .045, 0), .06 + i * .005, .013) for i in range(3)], k=.008), (-.1, .32, -.1), (.1, .52, .1), .0068, 560)
fl = U(ell((0, .54, 0), (.07, .08, .07)), path([(0, .56, 0), (.022, .66, .01), (-.006, .78, 0)], .05, .006), path([(.04, .53, 0), (.075, .61, .02), (.06, .67, .02)], .03, .004), path([(-.04, .53, .01), (-.07, .6, -.02), (-.06, .69, -.01)], .03, .004), k=.03); g.add(M('g_flame', '#ff7a1a'), fl, (-.12, .44, -.1), (.12, .81, .1), .0075, 560); g.add(M('g_flame2', '#ffe06a'), U(ell((0, .54, .035), (.045, .06, .05)), path([(0, .56, .04), (.01, .67, .035)], .034, .005), k=.02), (-.08, .46, -.03), (.08, .7, .1), .0065, 260); g.done()

g = Part('it_tea'); g.add(M('g_flask', '#c23b35'), U(cy((0, .15, 0), .078, .145, rd=.02)), (-.1, -.01, -.1), (.1, .31, .1), .0072, 420); g.add(STEEL, U(cy((0, .3, 0), .066, .03, rd=.01), cy((0, .012, 0), .081, .014), cy((0, .285, 0), .081, .012)), (-.1, -.02, -.1), (.1, .35, .1), .0062, 420); g.add(CREAM, cut(cy((0, .375, 0), .062, .05, rd=.012, r2=.07), cy((0, .43, 0), .052, .035, rd=.006), k=.004), (-.09, .31, -.09), (.09, .45, .09), .0055, 420)
g.add(M('g_blue', '#3a78c0'), cy((0, .14, 0), .0805, .035), (-.1, .09, -.1), (.1, .19, .1), .0065, 260); g.add(STEEL, path([(0, .24, .078), (0, .24, .125), (0, .1, .125), (0, .08, .078)], .0095), (-.03, .05, .05), (.03, .28, .15), .0052, 240); g.done()

# ---- parachute wing with ribs
g = Part('canopy'); R_ = 1.9
def wing(k0, k1, t=.055):
    def f(p):
        a = np.arctan2(p[:, 0], p[:, 1] + .85); r = np.hypot(p[:, 0], p[:, 1] + .85); cell = .035 * np.abs(np.sin((a + 1.1) * 13.0)); prof = 1 - np.clip(np.abs(p[:, 2] + .05) / .82, 0, 1) ** 2.2
        d = np.abs(r - R_ - cell * prof) - t * np.sqrt(np.maximum(prof, 1e-3)); return np.maximum(np.maximum(d, np.abs(p[:, 2] + .05) - .8), np.maximum(k0 - a, a - k1) * R_) * .8
    return f
for i in range(6): g.add(ORANGE if i % 2 == 0 else YEL, wing(-1.0 + i / 3, -1.0 + (i + 1) / 3 + .004), (-1.85, .1, -.95), (1.85, 1.25, .85), .036, 330)
g.add(CREAM, U(*[cap((math.sin(a) * R_, math.cos(a) * R_ - .87, z), (s * .22, -.95, .1), .0095) for s in (-1, 1) for a in (s * .3, s * .85) for z in (-.6, .5)]), (-1.75, -1.0, -.7), (1.75, 1.05, .6), .024 if False else .0125, 900); g.done()

# ---- suitcases: shell with ribs, straps, corners, handle
for k, c in enumerate(('#c0353a', '#2e6fc4', '#3f9a4a', '#e0a020')):
    m = M('g_bag%d' % k, c); md = M('g_bagd%d' % k, ('#8f2529', '#214f90', '#2c6f36', '#ad7812')[k])
    g = Part('bag_base_%d' % k); s0 = box((0, .13, 0), (.45, .13, .3), .055); shell = cut(inter(s0, plane((0, 1, 0), .24), k=.004), box((0, .22, 0), (.415, .17, .265), .04), k=.006)
    ribs = lambda p, y0=.0: shell(p) - .007 * (np.cos(p[:, 0] * 42) > .55) * (np.abs(p[:, 2]) > .26); g.add(m, shell, (-.48, -.02, -.33), (.48, .27, .33), .0135, 900)
    g.add(LEATH, mir(lambda s: inter(off(s0, .011), lambda p: np.abs(p[:, 0] - s * .27) - .032, plane((0, 1, 0), .236), k=.005)), (-.33, -.03, -.33), (.33, .26, .33), .0115, 460); g.add(BRASS, U(*[inter(off(s0, .014), ell((sx * .44, .0, sz * .29), (.085, .085, .085)), k=.004) for sx in (-1, 1) for sz in (-1, 1)]), (-.48, -.03, -.33), (.48, .12, .33), .0105, 420); g.add(CREAM, box((0, .06, 0), (.4, .012, .25), .006), (-.42, .03, -.27), (.42, .09, .27), .02, 60); g.done()
    g = Part('bag_lid_%d' % k); s1 = box((0, .03, .3), (.45, .095, .3), .055); shell = cut(inter(s1, plane((0, -1, 0), 0), k=.004), box((0, -.01, .3), (.415, .09, .265), .03), k=.006); g.add(m, shell, (-.48, -.02, -.03), (.48, .15, .63), .0135, 700)
    g.add(LEATH, mir(lambda s: inter(off(s1, .011), lambda p: np.abs(p[:, 0] - s * .27) - .032, plane((0, -1, 0), 0), k=.005)), (-.33, -.02, -.03), (.33, .16, .64), .0115, 460); g.add(BRASS, U(*[inter(off(s1, .014), ell((sx * .44, .12, .3 + sz * .29), (.085, .085, .085)), k=.004) for sx in (-1, 1) for sz in (-1, 1)]), (-.48, .0, -.03), (.48, .16, .64), .0105, 420)
    g.add(IRON, U(path([(-.11, .05, .605), (-.1, .05, .665), (.1, .05, .665), (.11, .05, .605)], .0155), *[box((s * .11, .05, .606), (.025, .025, .012), .006) for s in (-1, 1)]), (-.16, .0, .57), (.16, .1, .7), .0085, 320); g.add(CREAM, inter(off(s1, .006), box((.05, .12, .28), (.09, .05, .06), .01), k=.003), (-.06, .08, .2), (.16, .15, .36), .008, 120); g.add(md, inter(off(s1, .0075), box((.05, .12, .28), (.055, .05, .012), .004), k=.002), (-.03, .08, .25), (.13, .15, .32), .0065, 90); g.done()

# ---- rocks: a blob cut by random planes, flat facets
def chunk(seed, r, n=18, squash=.9):
    rs = np.random.RandomState(seed); N = rs.normal(size=(n, 3)); N /= np.linalg.norm(N, axis=1)[:, None]; N = np.concatenate([N, np.eye(3), -np.eye(3)]); D = rs.uniform(.74, 1.0, len(N)) * squash; r = A_(*r)
    def f(p): q = p / r; return (q @ N.T - D).max(axis=1) * r.min()
    return f
at = lambda f, o: (lambda p: f(p - A_(*o)))
def rock(name, bits, h=.05):
    g = Part(name)
    for mat, seed, r, o, t in bits: g.add(mat, at(chunk(seed, r), o), tuple(A_(*o) - A_(*r) * 1.05), tuple(A_(*o) + A_(*r) * 1.05), h, t, True)
    g.done()
R1, R2, R3 = M('g_red1', '#c25a36'), M('g_red2', '#dd8c54'), M('g_red3', '#a94a2c'); rock('rock_red_a', [(R1, 3, (1.3, .95, 1.15), (0, .62, 0), 150), (R2, 4, (.62, .5, .6), (.85, .3, .35), 70), (R3, 9, (.45, .36, .45), (-.85, .2, .6), 50)])
rock('rock_red_b', [(R3, 5, (1.05, 1.0, 1.05), (0, .3, 0), 110), (R1, 6, (.78, .62, .78), (.08, 1.3, .03), 100), (R2, 7, (1.12, .36, 1.05), (-.03, 2.05, 0), 110)])
rock('rock_basalt', [(M('g_bas%d' % (i % 2), ('#443c40', '#2f2a2d')[i % 2]), 0, (1, 1, 1), (0, 0, 0), 0) for i in range(0)] or [(M('g_bas0', '#443c40'), 21, (1.2, .9, 1.05), (0, .55, 0), 140), (M('g_bas1', '#2f2a2d'), 22, (.55, .5, .5), (.8, .28, .35), 60), (M('g_lava', '#ff6a2a'), 23, (.3, .16, .28), (-.6, .98, .1), 30)])
rock('rock_ice', [(M('g_ice1', '#bfe0f5'), 31, (1.2, .95, 1.1), (0, .6, 0), 140), (M('g_ice2', '#8fbbdc'), 32, (.6, .75, .5), (.75, .45, .2), 70), (M('g_ice2', '#8fbbdc'), 33, (.35, .8, .35), (-.7, .55, -.35), 50), (M('g_snow', '#ffffff'), 34, (.95, .28, .85), (-.05, 1.34, 0), 90)])
g = Part('vent'); rs = np.random.RandomState(4); ring_ = U(*[ell((math.cos(a) * 1.2, .1, math.sin(a) * 1.2), (.42 + .1 * rs.rand(), .28 + .16 * rs.rand(), .4)) for a in np.linspace(0, 6.283, 10)[:-1]], k=.16); ring_ = cut(ring_, cy((0, .3, 0), .72, .4, rd=.05), k=.08); g.add(M('g_vent', '#3a3236'), ring_, (-1.75, -.1, -1.75), (1.75, .55, 1.75), .07, 520, True); g.add(M('g_sulf', '#dcc542'), U(to((0, .16, 0), .78, .1), *[ell((math.cos(a) * .95, .27, math.sin(a) * .95), (.16, .09, .13)) for a in (.4, 1.9, 3.3, 4.9)], k=.08), (-1.2, .0, -1.2), (1.2, .42, 1.2), .05, 420); g.add(M('g_hole', '#141012'), cy((0, .06, 0), .74, .05), (-.8, 0, -.8), (.8, .13, .8), .06, 60); g.done()

# ---- plants
g = Part('cactus'); C1, C2 = M('g_cact', '#4f9f4e'), M('g_cact2', '#cfe7a0'); arm = U(cap((0, -.1, 0), (0, 3.05, 0), .34, .31), path([(.1, 1.3, 0), (.62, 1.32, .04), (.9, 1.55, .05), (.93, 2.3, .05)], .2, .19), path([(-.1, 1.75, 0), (-.55, 1.78, -.03), (-.78, 2.0, -.04), (-.8, 2.72, -.04)], .18, .165), k=.12)
def ribbed(p):
    ax_ = np.where((np.abs(p[:, 0]) > .5), np.sign(p[:, 0]) * .87, 0); return arm(p) + .022 * np.cos(np.arctan2(p[:, 2], p[:, 0] - ax_) * 10)
g.add(C1, ribbed, (-1.1, -.12, -.45), (1.25, 3.45, .45), .042, 900); rs = np.random.RandomState(2); sp = []
for i in range(26): a, y = rs.rand() * 6.283, .35 + rs.rand() * 2.6; sp.append(cap((math.cos(a) * .31, y, math.sin(a) * .31), (math.cos(a) * .42, y + .03, math.sin(a) * .42), .016, .004))
g.add(C2, U(*sp), (-.5, .2, -.5), (.5, 3.2, .5), .016, 520); fl_ = lambda x, y, z, m: g.add(m, U(ell((x, y, z), (.06, .06, .06)), *[ell((x + math.cos(a) * .085, y + .02, z + math.sin(a) * .085), (.06, .03, .045), (0, -a, 0)) for a in np.linspace(0, 6.283, 6)[:-1]], k=.015), (x - .2, y - .1, z - .2), (x + .2, y + .12, z + .2), .018, 130); fl_(0, 3.38, 0, M('g_fl1', '#ff6fa2')); fl_(.93, 2.52, .05, M('g_fl2', '#ffd84a')); g.done()

g = Part('mush_giant'); stem = U(cap((0, -.1, 0), (.03, 2.35, 0), .44, .3), ell((0, .05, 0), (.62, .3, .6)), k=.25); g.add(M('g_stem', '#efe6d6'), stem, (-.7, -.15, -.7), (.7, 2.5, .7), .06, 300); g.add(M('g_ring', '#d9cbe6'), cut(cy((.02, 1.72, 0), .58, .09, rd=.05, r2=.36), cy((.02, 1.6, 0), .5, .08, rd=.02, r2=.36), k=.03), (-.7, 1.5, -.7), (.7, 1.9, .7), .04, 260)
dome = ell((0, 2.2, 0), (1.52, 1.0, 1.52)); capm = cut(inter(dome, plane((0, -1, 0), -2.12), k=.12), ell((0, 2.02, 0), (1.32, .3, 1.32)), k=.06); g.add(M('g_cap', '#8a4fc2'), capm, (-1.6, 1.95, -1.6), (1.6, 3.3, 1.6), .065, 620); gill = lambda p: np.maximum(ell((0, 2.2, 0), (1.36, .3, 1.36))(p), p[:, 1] - 2.36) + .02 * np.cos(np.arctan2(p[:, 2], p[:, 0]) * 28); g.add(M('g_gill', '#e4d6f4'), gill, (-1.45, 1.85, -1.45), (1.45, 2.45, 1.45), .06, 420)
g.add(M('g_spot', '#f6ea74'), U(*[inter(off(dome, .035), ell((math.cos(a) * r, 2.2 + math.sqrt(max(0, 1 - (r / 1.52) ** 2)), math.sin(a) * r), (q, q, q)), k=.03) for a, r, q in ((0, .15, .3), (1.1, .85, .24), (2.3, .75, .2), (3.4, .95, .27), (4.6, .8, .19), (5.6, 1.0, .23), (1.8, 1.25, .16), (4.0, 1.3, .15), (.3, 1.28, .17))]), (-1.6, 2.3, -1.6), (1.6, 3.4, 1.6), .05, 460); g.done()

g = Part('root_arch'); B1, B2, MO = M('g_root', '#54392a'), M('g_root2', '#6a4830'), M('g_moss', '#3f7a35'); a1 = [(-1.95, -.25, .1), (-1.75, .6, .05), (-1.2, 1.45, -.05), (-.3, 1.85, .05), (.7, 1.7, .1), (1.5, 1.0, .02), (1.85, .1, -.1), (1.95, -.25, -.1)]; a2 = [(-1.2, -.2, .75), (-.7, .75, .6), (.1, 1.2, .5), (.9, 1.0, .75), (1.5, .3, .95), (1.65, -.2, 1.0)]
g.add(B1, lambda p, f=U(path(a1, .36, .27), cap((-1.75, .4, 0), (-2.2, -.2, -.6), .2, .08), cap((1.8, .3, 0), (2.3, -.2, .4), .17, .07), k=.15): f(p) + .025 * np.sin(p[:, 0] * 7 + p[:, 1] * 5), (-2.5, -.3, -.8), (2.5, 2.35, .8), .07, 620); g.add(B2, path(a2, .23, .16), (-1.6, -.3, .2), (2.0, 1.6, 1.3), .055, 300)
g.add(MO, U(*[inter(off(path(a1, .36, .27), .05), ell((x, y + .25, z), (r, .3, .36)), k=.05) for x, y, z, r in ((-1.1, 1.5, 0, .5), (0, 1.85, .05, .6), (1.3, 1.25, .05, .4))]), (-1.8, 1.0, -.6), (1.9, 2.5, .6), .055, 420); g.done()

g = Part('pine_snow'); g.add(M('g_bark', '#5e4029'), U(cap((0, -.15, 0), (0, 2.6, 0), .33, .22), *[cap((0, .15, 0), (math.cos(a) * .55, -.12, math.sin(a) * .55), .16, .06) for a in (0, 2.1, 4.2)], k=.12), (-.7, -.2, -.7), (.7, 2.7, .7), .055, 200)
def tier(y0, y1, r, amp, n, ph):
    def f(p):
        t = np.clip((p[:, 1] - y0) / (y1 - y0), 0, 1); a = np.arctan2(p[:, 2], p[:, 0]); d = np.hypot(p[:, 0], p[:, 2]); rr = (1 - t) ** .85 * r * (1 + amp * np.cos(a * n + ph)); drop = y0 - .32 * (d / r) ** 2 * (1 + .6 * np.cos(a * n + ph))
        return np.maximum(np.maximum(d - rr, drop - p[:, 1]) * .6, p[:, 1] - y1)
    return f
for i, (y0, y1, r, n) in enumerate(((2.05, 4.25, 2.0, 9), (3.35, 5.45, 1.55, 8), (4.7, 6.95, 1.1, 7))):
    t = tier(y0, y1, r, .09, n, i); g.add(M('g_pine%d' % (i % 2), ('#2a6a4a', '#317655')[i % 2]), t, (-r * 1.15, y0 - .7, -r * 1.15), (r * 1.15, y1, r * 1.15), .115, 700); top_ = inter(off(at(t, (0, .07, 0)), .015), lambda p, y0=y0, y1=y1, n=n, i=i: (y0 + (y1 - y0) * (.34 + .13 * np.cos(np.arctan2(p[:, 2], p[:, 0]) * n + i))) - p[:, 1], k=.03); g.add(M('g_snow', '#ffffff'), top_, (-r, y0 + .2, -r), (r, y1 + .12, r), .095, 520)
g.done()
