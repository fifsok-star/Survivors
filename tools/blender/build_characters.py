# Survivors - six playable survivors, sculpted from blended volumes (signed distance fields -> smooth meshes).
# One smooth body per character in an A-pose; every vertex carries bone weights in its UV layers, the game skins it.
# Blender: X right, -Y front, Z up. Run by run_all.py (inside Blender) - writes the objects char0..char5.
import numpy as np, bpy, math
from mathutils import Matrix
BONES = ['hips', 'torso', 'head', 'armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'shinL', 'shinR', 'eyes', 'mouth']
APOSE = math.radians(52)
A_ = lambda *v: np.array(v, float)

# ---------------------------------------------------------------- volumes (functions of an (N,3) array)
def ell(c, r, rot=None):
    c, r = A_(*c), A_(*r)
    R = None if rot is None else np.array(Euler(rot).to_matrix()).T
    def f(p):
        q = p - c
        if R is not None: q = q @ R.T
        k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / (r * r), axis=1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    return f
def cap(a, b, ra, rb=None):
    a, b = A_(*a), A_(*b); rb = ra if rb is None else rb; d = b - a; L2 = max(d @ d, 1e-9)
    def f(p):
        t = np.clip(((p - a) @ d) / L2, 0, 1)
        return np.linalg.norm(p - a - t[:, None] * d, axis=1) - (ra + (rb - ra) * t)
    return f
def path(pts, r0, r1=None):
    r1 = r0 if r1 is None else r1; n = len(pts) - 1
    return U(*[cap(pts[i], pts[i + 1], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n) for i in range(n)], k=min(r0, r1) * .5)
def box(c, h, r=.01, rot=None):
    c, h = A_(*c), A_(*h) - r; R = None if rot is None else np.array(Euler(rot).to_matrix()).T
    def f(p):
        q = p - c
        if R is not None: q = q @ R.T
        q = np.abs(q) - h; return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(axis=1), 0) - r
    return f
def cyl(c, r, h, sy=1.0, rot=None, rd=.01, r2=None):     # upright (elliptic) disc / cone, h = half height
    c = A_(*c); R = None if rot is None else np.array(Euler(rot).to_matrix()).T
    def f(p):
        q = p - c
        if R is not None: q = q @ R.T
        rr = r if r2 is None else r + (r2 - r) * np.clip((q[:, 2] + h) / (2 * h), 0, 1)
        d = np.stack([np.hypot(q[:, 0], q[:, 1] / sy) - rr + rd, np.abs(q[:, 2]) - h + rd], 1)
        return np.linalg.norm(np.maximum(d, 0), axis=1) + np.minimum(d.max(axis=1), 0) - rd
    return f
def tor(c, r, t, sy=1.0, rot=None):
    c = A_(*c); R = None if rot is None else np.array(Euler(rot).to_matrix()).T
    def f(p):
        q = p - c
        if R is not None: q = q @ R.T
        return np.hypot(np.hypot(q[:, 0], q[:, 1] / sy) - r, q[:, 2]) - t
    return f
def plane(n, d):                                          # keeps the side where n.p < d
    n = A_(*n); n = n / np.linalg.norm(n); return lambda p: p @ n - d
def U(*fs, k=0.0):
    def f(p):
        d = fs[0](p)
        for g in fs[1:]:
            e = g(p)
            if k > 0:
                h = np.clip(.5 + .5 * (e - d) / k, 0, 1); d = e + (d - e) * h - k * h * (1 - h)
            else: d = np.minimum(d, e)
        return d
    return f
def cut(a, *bs, k=.008):                                  # a without b (soft edge)
    def f(p):
        d = a(p)
        for b in bs:
            e = -b(p); h = np.clip(.5 - .5 * (e - d) / k, 0, 1); d = e + (d - e) * h + k * h * (1 - h)
        return d
    return f
def inter(a, *bs, k=.008):
    return cut(a, *[(lambda b: (lambda p: -b(p)))(b) for b in bs], k=k)
def off(a, d): return lambda p: a(p) - d
def mir(fn): return U(fn(-1), fn(1))

# ---------------------------------------------------------------- volume -> mesh (surface nets)
def mesh_sdf(f, lo, hi, h):
    lo, hi = A_(*lo) - 2 * h, A_(*hi) + 2 * h; n = np.maximum(3, np.ceil((hi - lo) / h).astype(int)) + 1
    ax = [lo[i] + h * np.arange(n[i]) for i in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    D = np.concatenate([f(G[i:i + 200000]) for i in range(0, len(G), 200000)]).reshape(n); ins = D < 0
    cor = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]; m = n - 1; sl = lambda c: tuple(slice(c[i], c[i] + m[i]) for i in range(3))
    cnt = sum(ins[sl(c)].astype(int) for c in cor); act = (cnt > 0) & (cnt < 8); idx = np.argwhere(act)
    if not len(idx): raise RuntimeError('empty volume')
    vid = -np.ones(m, int); vid[act] = np.arange(len(idx)); S = np.zeros((len(idx), 3)); W = np.zeros(len(idx)); V = [D[sl(c)][act] for c in cor]
    for a in range(8):
        for b in range(a + 1, 8):
            ca, cb = np.array(cor[a]), np.array(cor[b])
            if np.abs(ca - cb).sum() != 1: continue
            x = (V[a] < 0) != (V[b] < 0); t = V[a][x] / (V[a][x] - V[b][x]); S[x] += ca + (cb - ca) * t[:, None]; W[x] += 1
    P = lo + h * (idx + S / W[:, None]); F = []
    for d in range(3):
        u, v = (d + 1) % 3, (d + 2) % 3; s0 = [slice(None)] * 3; s1 = [slice(None)] * 3; s0[d] = slice(0, n[d] - 1); s1[d] = slice(1, n[d]); a, b = ins[tuple(s0)], ins[tuple(s1)]
        for sg in (0, 1):
            e = np.argwhere((a != b) & (a == bool(sg))); e = e[(e[:, u] > 0) & (e[:, v] > 0) & (e[:, u] < n[u] - 1) & (e[:, v] < n[v] - 1)]
            def at(du, dv): q = e.copy(); q[:, u] -= du; q[:, v] -= dv; return vid[q[:, 0], q[:, 1], q[:, 2]]
            q = np.stack([at(1, 1), at(0, 1), at(0, 0), at(1, 0)], 1); F.append(q if sg else q[:, ::-1])
    for _ in range(2):                                    # pull the vertices onto the true surface
        g = np.stack([(f(P + np.eye(3)[i] * h * .3) - f(P - np.eye(3)[i] * h * .3)) for i in range(3)], 1) / (h * .6); L = np.maximum(np.linalg.norm(g, axis=1), .3); P = P - (g / L[:, None]) * np.clip(f(P) / L, -h, h)[:, None] * .8
    return P, np.concatenate(F)

class Body:
    def __init__(s, joints): s.J = joints; s.parts = []
    def add(s, mat, f, lo, hi, h=.012, tris=600, bones=('head',), w=.032):
        P, F = mesh_sdf(f, lo, hi, h); s.parts.append((mat, P, F, tris, bones, w))
    def weights(s, P, bones, w):
        if len(bones) == 1: k = BONES.index(bones[0]); z = np.zeros((len(P), 3)); I = z.copy(); I[:, 0] = k; W = z; W[:, 0] = 1; return I, W
        D = np.stack([cap(*s.J['seg'][b])(P) for b in bones], 1); D = D - D.min(1, keepdims=True); X = np.exp(-(D / w) ** 1.5); X /= X.sum(1, keepdims=True)
        o = np.argsort(-X, 1)[:, :3]; W = np.take_along_axis(X, o, 1); I = np.array([BONES.index(b) for b in bones])[o].astype(float)
        if W.shape[1] < 3: W = np.pad(W, ((0, 0), (0, 3 - W.shape[1]))); I = np.pad(I, ((0, 0), (0, 3 - I.shape[1])))
        return I, W / W.sum(1, keepdims=True)
    def obj(s, name, parent, skin=True):
        objs = []
        for mat, P, F, tris, bones, w in s.parts:
            me = bpy.data.meshes.new('t'); me.from_pydata(P.tolist(), [], F.tolist()); me.materials.append(mat); o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o)
            n = len(F) * 2; tris = int(tris * .74)
            if n > tris: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n; dg = bpy.context.evaluated_depsgraph_get(); m2 = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = m2; me = m2
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
            if skin:
                V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); I, W = s.weights(V.reshape(-1, 3), bones, w); li = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', li)
                for k in range(3): uv = me.uv_layers.new(name='B%d' % k); uv.data.foreach_set('uv', np.stack([I[li, k], W[li, k]], 1).ravel())
            objs.append(o)
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs: o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name; o.parent = parent; return o

# ---------------------------------------------------------------- anatomy
def hand(sx, palm_front=False, grip=.55):
    """relaxed hand hanging from the elbow at 0,0,0 (wrist at z -.2). sx -1 = L part. thumb towards the body"""
    t = -sx; ps = -1 if palm_front else 1; pl = lambda x, y, z: (x * t, y * ps, z)
    fs = [ell(pl(0, 0, -.262), (.052, .03, .055)), cap((0, 0, -.19), (0, 0, -.235), .036, .04)]
    for i, (x, l) in enumerate(((.037, .9), (.013, 1.0), (-.012, .95), (-.035, .78))):
        a = pl(x, 0, -.297); b = pl(x * 1.08, .014 + .02 * grip, -.297 - .036 * l); c = pl(x * 1.05, .024 + .055 * grip, -.297 - (.066 - .034 * grip) * l); fs.append(U(cap(a, b, .0165, .0155), cap(b, c, .0155, .0135), k=.006))
    fin = U(*fs[2:], k=.004); th = U(cap(pl(.04, .008, -.235), pl(.071, .022, -.268), .021, .0175), cap(pl(.071, .022, -.268), pl(.074, .036, -.298), .0175, .0145), k=.01)
    return U(U(fs[0], fs[1], k=.03), fin, th, k=.012)
def placed(f, o, ang, tw=0.0):                            # volume given in hanging limb space -> A-pose
    R = np.array((Matrix.Rotation(ang, 3, 'Y') @ Matrix.Rotation(tw, 3, 'Z'))); o = A_(*o); return lambda p: f((p - o) @ R)

def character(idx, C, x=0.0):
    pre = 'c%d_' % idx; W = C.get('wide', 1.0); st = C['style']; fem = C.get('fem', False)
    root = empty('char%d' % idx, loc=(x, 0, 0))
    HZ, TZ, HD = .575, .625, 1.17; sxw = .2 * W + .008; AZ = 1.0; LX = .108 * (1 + (W - 1) * .6)
    hips = empty(pre + 'hips', root, (0, 0, HZ)); torso = empty(pre + 'torso', hips, (0, 0, TZ - HZ)); head = empty(pre + 'head', torso, (0, 0, HD - TZ))
    empty(pre + 'eyes', head, (0, -.24, .285)); empty(pre + 'mouth', head, (0, -.24, .128))
    J = {'seg': {'hips': ((-.07, 0, .575), (.07, 0, .575), .13), 'torso': ((0, 0, .7), (0, 0, 1.03), .17 * W), 'head': ((0, 0, 1.25), (0, 0, 1.45), .2)}, 'j': {}}
    d = {}
    for sx, s in ((-1, 'L'), (1, 'R')):
        a = empty(pre + 'arm' + s, torso, (sx * sxw, 0, AZ - TZ)); empty(pre + 'fore' + s, a, (0, 0, -.23)); l = empty(pre + 'leg' + s, hips, (sx * LX, 0, .52 - HZ)); empty(pre + 'shin' + s, l, (0, 0, -.25))
        D = A_(sx * math.sin(APOSE), 0, -math.cos(APOSE)); S = A_(sx * sxw, 0, AZ); E = S + D * .23; Wr = E + D * .2; d[sx] = (S, E, Wr, D)
        J['seg']['arm' + s] = (tuple(S + D * .05), tuple(E), .075); J['seg']['fore' + s] = (tuple(E), tuple(E + D * .3), .06)
        J['seg']['leg' + s] = ((sx * LX, 0, .47), (sx * LX, 0, .27), .09); J['seg']['shin' + s] = ((sx * LX, 0, .27), (sx * LX, 0, .06), .07)
    b = Body(J); skin, hair, ink = C['skin'], C['hair'], BLACK
    armb = ('torso', 'armL', 'armR', 'foreL', 'foreR'); legb = ('hips', 'legL', 'legR', 'shinL', 'shinR')
    H = lambda x_, y_, z_: (x_, y_, HD + z_)
    # ---- head: one sculpted skin with cheeks, nose, ears and neck
    jaw = C.get('jaw', 1.0)
    skull = U(ell(H(0, .012, .30), (.262, .25, .258)), ell(H(0, -.045, .155), (.2 * jaw, .185, .14)), k=.09)
    cheeks = mir(lambda s: ell(H(s * .125, -.158, .165), (.085, .07, .07)))
    face = U(skull, cheeks, k=.06); ears = mir(lambda s: cut(ell(H(s * .268, .015, .245), (.038, .058, .075), (0, 0, s * .35)), ell(H(s * .3, -.012, .25), (.022, .03, .045)), k=.012))
    nz = C.get('nose', (.034, .04, .03)); nose = ell(H(0, -.262, .215), nz)
    neck = cap((0, .01, HD - .12), (0, .0, HD + .08), .082 if not fem else .07)
    sock = mir(lambda s: ell(H(s * .098, -.285, .285), (.07, .05, .062)))
    headf = U(U(U(cut(face, sock, k=.05), nose, k=.022), ears, k=.02), neck, k=.05)
    b.add(skin, headf, (-.33, -.33, HD - .15), (.33, .29, HD + .58), .011, 2600, ('head', 'torso') if False else ('head',))
    def surf(px, pz, f=headf):                            # front of the face at x,z
        y = np.linspace(-.4, 0, 400); v = f(np.stack([np.full(400, px), y, np.full(400, pz)], 1)); i = np.argmax(v < 0); return float(y[i])
    ez = HD + .285; ey = surf(.098, ez)
    for s in (-1, 1):
        ex = s * .098; big = 1.06 if fem else 1.0
        white = ell((ex, ey + .006, ez), (.06 * big, .034, .07 * big), (0, 0, s * .22)); b.add(WHITE, white, (ex - .08, ey - .06, ez - .09), (ex + .08, ey + .06, ez + .09), .008, 220, ('eyes',))
        ix = ex - s * .008; iy = surf(ix, ez - .002, white)
        b.add(C['iris'], ell((ix, iy + .006, ez - .002), (.038, .0125, .043)), (ix - .05, iy - .03, ez - .06), (ix + .05, iy + .03, ez + .06), .005, 160, ('eyes',))
        b.add(ink, ell((ix, iy + .003, ez - .002), (.023, .0125, .027)), (ix - .03, iy - .03, ez - .04), (ix + .03, iy + .03, ez + .04), .004, 120, ('eyes',))
        b.add(WHITE, ell((ix + .013, iy - .0065, ez + .016), (.0095, .006, .0105)), (ix - .01, iy - .02, ez), (ix + .03, iy + .01, ez + .03), .003, 60, ('eyes',))
        lid = inter(ell((ex, ey + .008, ez), (.066 * big, .04, .076 * big), (0, 0, s * .22)), plane((s * C.get('lidtilt', .12), 0, -1), -(ez + C.get('lid', .03) - s * ex * C.get('lidtilt', .12)) / math.hypot(1, C.get('lidtilt', .12))), k=.012)
        b.add(C['lidc'], lid, (ex - .09, ey - .06, ez - .02), (ex + .09, ey + .06, ez + .09), .0065, 220)
        if fem: b.add(ink, path([(ex - s * .045, ey - .029, ez + .048), (ex + s * .005, ey - .036, ez + .056), (ex + s * .05, ey - .02, ez + .04), (ex + s * .078, ey - .012, ez + .054)], .0065, .0045), (ex - .1, ey - .06, ez), (ex + .1, ey + .03, ez + .08), .005, 120)
        bz = ez + .1 + C.get('browup', 0); br = [(ex - s * .05, 0, bz - .004 + C.get('brow', -.011) * -1), (ex, 0, bz + .012), (ex + s * .052, 0, bz - .008 + C.get('brow', -.011))]; br = [(q[0], surf(q[0], q[2]) - .004, q[2]) for q in br]; bt = C.get('browt', .0125)
        b.add(C.get('browc', hair), path(br, bt * 1.1, bt * .7), (ex - .09, min(q[1] for q in br) - .04, bz - .07), (ex + .09, 0, bz + .06), .006, 160)
        b.add(BLUSH if not C.get('dark') else C['lidc'], inter(ell((s * .165, surf(s * .165, HD + .165) + .012, HD + .165), (.036, .018, .026), (0, 0, s * .6)), off(headf, .0025), k=.002), (s * .165 - .06, -.28, HD + .12), (s * .165 + .06, -.08, HD + .21), .0045, 110)
    # ---- mouth: a smile that opens (bone "mouth" scales it)
    mz = HD + .118 + C.get('mouthz', 0); my = surf(0, mz); mw = C.get('mouthw', .058)
    ln = [(q * mw * 1.12, 0, mz + dz) for q, dz in ((-1, .02), (-.55, .003), (0, -.004), (.55, .003), (1, .02))]; ln = [(q[0], surf(q[0], q[2]) - .001, q[2]) for q in ln]; b.add(C['lidc'] if not C.get('dark') else MOUTH, path(ln, .0062, .0055), (-.12, my - .03, mz - .03), (.12, my + .08, mz + .05), .0048, 150)
    sm = cut(ell((0, my + .004, mz + .008), (mw, .018, .036)), ell((0, my - .02, mz + .05), (mw * 1.35, .08, .038)), k=.006)
    b.add(MOUTH, sm, (-mw - .02, my - .04, mz - .05), (mw + .02, my + .05, mz + .05), .0045, 240, ('mouth',))
    b.add(WHITE, inter(off(sm, .0018), box((0, my, mz + .012), (mw * .82, .05, .0075), .003), k=.002), (-mw, my - .04, mz - .02), (mw, my + .04, mz + .04), .0038, 140, ('mouth',))
    b.add(TONGUE, inter(off(sm, .0012), ell((0, my - .01, mz - .03), (mw * .5, .04, .016)), k=.002), (-mw, my - .04, mz - .05), (mw, my + .04, mz + .01), .0038, 90, ('mouth',))
    # ---- hair: shell around the skull with a clean hairline
    sh = lambda t: off(U(ell(H(0, .012, .30), (.262, .25, .258)), ell(H(0, .05, .2), (.235, .2, .15)), k=.08), t)
    window = lambda z0, w_=.2, up=.3: ell(H(0, -.34, z0), (w_, .26, up), (0, 0, 0))
    lo, hi = H(-.42, -.42, -.12), H(.42, .5, .72)
    hx = C['hairf'](H, sh, window)
    for f, mt, tr in hx: b.add(mt or hair, f, lo, hi, .0115, tr)
    # ---- body volumes (clothes are offsets of these)
    waist = .185 * W if not fem else .165; ch = .205 * W
    trunk = U(ell((0, .0, .93), (ch, .15 * (1 + (W - 1) * .5), .19)), ell((0, -.012 * W, .73), (waist + .012 * (W > 1.08), .145 * (1 + (W - 1) * 1.6), .16)), k=.09)
    if fem: trunk = U(trunk, mir(lambda s: ell((s * .075, -.095, .93), (.078, .07, .075))), k=.05)
    shoulders = mir(lambda s: cap((s * .04, .004, 1.052), tuple(d[s][0]), .07, .073))
    pelvis = ell((0, .008, .6), (waist + .02 + .02 * fem, .145, .115))
    legs = lambda r0, r1, z1=.08: mir(lambda s: cap((s * LX * .95, .004, .5), (s * LX, .004, z1), r0, r1))
    sleeve = lambda t, r0=.074, r1=.064: mir(lambda s: U(cap(tuple(d[s][0]), tuple(d[s][1]), r0, (r0 + r1) / 2), *([cap(tuple(d[s][1]), tuple(d[s][1] + d[s][3] * (t - .23)), (r0 + r1) / 2, r1)] if t > .23 else []), k=.02)) if t >= .23 else mir(lambda s: cap(tuple(d[s][0]), tuple(d[s][0] + d[s][3] * t), r0, r1))
    flatend = lambda f, t: cut(f, *[(lambda s: (lambda p: t - (p - d[s][0]) @ d[s][3]))(s) for s in ()], k=.004)
    def slv_cut(f, t):                                    # straight cuffs
        def g(p):
            e = np.maximum((p - d[-1][0]) @ d[-1][3] - t, (p - d[1][0]) @ d[1][3] - t); v = f(p); h = np.clip(.5 - .5 * (e - v) / .01, 0, 1); return e + (v - e) * h + .01 * h * (1 - h)
        return g
    tb = U(trunk, shoulders, k=.07); tl, th_ = (-.62, -.3, .55), (.62, .3, 1.2)
    ring = lambda t, r, tk: (lambda f: f)(mir(lambda s: placed(tor((0, 0, 0), r, tk), tuple(d[s][0] + d[s][3] * t), -s * APOSE)))
    # skin arms + hands
    longs = C.get('sleeve', .42)
    if longs < .4: b.add(skin, mir(lambda s: U(cap(tuple(d[s][0] + d[s][3] * .04), tuple(d[s][1]), .056, .049), cap(tuple(d[s][1]), tuple(d[s][2]), .05, .036), k=.03)), (-.62, -.12, .65), (.62, .12, 1.12), .0105, 700, armb)
    for s, n in ((-1, 'foreL'), (1, 'foreR')):
        e = d[s][1]; f = placed(hand(s), tuple(e), -s * APOSE, s * .75); c = e + d[s][3] * .28; b.add(C.get('glove', skin), f, tuple(c - .15), tuple(c + .15), .0072, 1000, (n,))
    pc = pre; P_ = dict(b=b, W=W, d=d, H=H, trunk=trunk, tb=tb, pelvis=pelvis, legs=legs, sleeve=sleeve, slv_cut=slv_cut, ring=ring, tl=tl, th=th_, armb=armb, legb=legb, LX=LX, HD=HD, surf=surf, headf=headf, skull=skull, waist=waist, AZ=AZ, sh=sh)
    C['dress'](P_, C)
    # ---- shoes
    bh = C.get('boot', .1)
    for s, n in ((-1, 'shinL'), (1, 'shinR')):
        lx = s * LX; shoe = U(ell((lx, -.075, .042), (.068, .095, .052)), ell((lx, .03, .05), (.056, .06, .06)), cap((lx, .008, .06), (lx, .008, bh), .062, .064), k=.05); shoe = inter(shoe, plane((0, 0, -1), -.022), plane((0, 0, 1), bh + .012), k=.012)
        b.add(C['shoe'], shoe, (lx - .1, -.2, .0), (lx + .1, .12, bh + .06), .0095, 520, (n,))
        sole = inter(U(cyl((lx, -.078, .014), .074, .04, 1.32), cyl((lx, .03, .014), .064, .04, 1.05), k=.04), plane((0, 0, -1), 0), plane((0, 0, 1), .03), k=.006); b.add(C.get('sole', SOLE), sole, (lx - .1, -.21, -.01), (lx + .1, .12, .05), .0085, 260, (n,))
        if C.get('laces'):
            for k in range(3): b.add(C['laces'], cap((lx - .03, -.052 - k * .024 + .01, .098 - k * .008), (lx + .03, -.052 - k * .024 + .01, .098 - k * .008), .0075), (lx - .05, -.14, .05), (lx + .05, .0, .13), .006, 70, (n,))
        if bh > .13: b.add(C.get('bootrim', C['shoe']), tor((lx, .008, bh), .06, .016), (lx - .1, -.1, bh - .03), (lx + .1, .12, bh + .03), .009, 200, (n,))
    o = b.obj(pre + 'body', root)
    # ---- first person: own hands (palm down, more relaxed) and feet, in joint space
    for s, n in ((-1, 'L'), (1, 'R')):
        v = Body(J); v.add(C.get('glove', skin), hand(s, True, .35), (-.13, -.14, -.4), (.13, .14, -.17), .0062, 1500)
        if longs < .4: v.add(skin, cap((0, 0, 0), (0, 0, -.2), .05, .036), (-.07, -.07, -.25), (.07, .07, .07), .009, 320)
        else:
            sl = inter(cap((0, 0, .02), (0, 0, -.2), .069, .058), plane((0, 0, -1), .185), k=.008); v.add(C['slm'], sl, (-.09, -.09, -.22), (.09, .09, .12), .009, 360); v.add(C.get('cuff', C['slm']), tor((0, 0, -.18), .052, .017), (-.09, -.09, -.21), (.09, .09, -.15), .008, 300)
        if C.get('band'): v.add(C['band'], tor((0, 0, -.168), .036, .012), (-.07, -.07, -.2), (.07, .07, -.14), .006, 220)
        v.obj(pre + 'vh' + n, root, skin=False)
        v = Body(J); of = (0, .008, .25)
        shoe = U(ell((0, -.075, -.228), (.068, .095, .052)), ell((0, .03, -.22), (.056, .06, .06)), cap((0, .008, -.21), (0, .008, bh - .27), .062, .064), k=.05); shoe = inter(shoe, plane((0, 0, -1), .248), plane((0, 0, 1), bh - .258), k=.012); v.add(C['shoe'], shoe, (-.1, -.2, -.28), (.1, .12, bh - .2), .0095, 520)
        v.add(C.get('sole', SOLE), inter(U(cyl((0, -.078, -.256), .074, .04, 1.32), cyl((0, .03, -.256), .064, .04, 1.05), k=.04), plane((0, 0, -1), .27), plane((0, 0, 1), -.24), k=.006), (-.1, -.21, -.28), (.1, .12, -.22), .0085, 240)
        if C.get('shorts'): v.add(skin, cap((0, .004, 0), (0, .004, -.2), .06, .045), (-.08, -.08, -.2), (.08, .08, .08), .01, 240)
        else: v.add(C['pantm'], cap((0, .004, 0), (0, .004, -.17), .08, .07), (-.1, -.1, -.26), (.1, .1, .1), .01, 260)
        v.obj(pre + 'vf' + n, root, skin=False)
    return root

# ---------------------------------------------------------------- wardrobe
def pants(P, m, t=.0, r0=.098, r1=.072, z1=.085, shorts=None):
    f = U(P['pelvis'], P['legs'](r0, r1, z1) if not shorts else P['legs'](r0 + .006, r0 + .008, shorts), k=.045)
    f = inter(f, plane((0, 0, -1), -(shorts or .075)), plane((0, 0, 1), .69), k=.012); P['b'].add(m, f, (-.32, -.24, .03), (.32, .24, .72), .0115, 1300, P['legb'], .03); return f
def bare_legs(P, m): P['b'].add(m, mir(lambda s: U(cap((s * P['LX'], .004, .42), (s * P['LX'], .004, .27), .07, .058), cap((s * P['LX'], .004, .27), (s * P['LX'], .004, .08), .058, .042), ell((s * P['LX'], .014, .19), (.05, .053, .07)), k=.03)), (-.25, -.12, .05), (.25, .12, .5), .0105, 620, P['legb'], .03)
def socks(P, m, z=.13): P['b'].add(m, mir(lambda s: U(cap((s * P['LX'], .006, .07), (s * P['LX'], .006, z), .052, .054), tor((s * P['LX'], .006, z), .046, .014))), (-.22, -.1, .04), (.22, .1, z + .04), .0095, 360, ('shinL', 'shinR'))
def top(P, m, t=.42, grow=.006, z0=.64, r0=.074, r1=.064, tris=2000, neckz=1.125, mask=None):
    f = P['slv_cut'](U(off(P['tb'], grow), off(P['sleeve'](t, r0, r1), grow * .6), k=.05), t); f = inter(f, plane((0, 0, -1), -z0), plane((0, -.35, 1), neckz), k=.012)
    g = inter(f, mask, k=.01) if mask else f; P['b'].add(m, g, P['tl'], P['th'], .0125, tris, P['armb'], .05); return f
def belt(P, m, z=.665, buckle=None):
    f = inter(off(P['trunk'], .017), plane((0, 0, 1), z + .024), plane((0, 0, -1), -z + .024), k=.006); f2 = U(f, inter(off(P['pelvis'], .014), plane((0, 0, 1), z + .024), plane((0, 0, -1), -z + .024), k=.006)); P['b'].add(m, f2, (-.3, -.25, z - .05), (.3, .25, z + .05), .0095, 520, ('hips', 'torso'), .05)
    y = P['surf'](0, z, f2); P['b'].add(buckle or GOLD, cut(box((0, y, z), (.036, .012, .029), .007), box((0, y - .01, z), (.02, .012, .014), .003), k=.004), (-.05, y - .03, z - .04), (.05, y + .03, z + .04), .005, 200, ('hips',))
def buttons(P, m, f, zs, x=0.0, r=.0125):
    for z in zs: y = P['surf'](x, z, f); P['b'].add(m, ell((x, y, z), (r, .008, r)), (x - .02, y - .02, z - .02), (x + .02, y + .02, z + .02), .005, 60, ('torso',))
def pocket(P, m, f, x, z, w=.05, h=.045, t=.012, bones=('torso',)): P['b'].add(m, inter(off(f, t), box((x, -.2, z), (w, .2, h), .012), k=.006), (x - w - .02, -.32, z - h - .02), (x + w + .02, 0, z + h + .02), .0085, 200, bones)

def dress_pilot(P, C):                                    # open leather flight jacket with a wool collar over shirt and tie
    b = P['b']; pants(P, C['pantm']); s = top(P, C['white'], .2, .004, tris=700); belt(P, C['leather'])
    open_ = lambda p: np.maximum(p[:, 1] + .02, np.abs(p[:, 0]) - (.045 + np.clip(p[:, 2] - .72, 0, 1) * .11))
    j = P['slv_cut'](U(off(P['tb'], .024), off(P['sleeve'](.4, .078, .066), .008), k=.05), .4); j = inter(j, plane((0, 0, -1), -.67), plane((0, -.35, 1), 1.12), k=.014); j = cut(j, open_, k=.012); b.add(C['slm'], j, P['tl'], P['th'], .0125, 2300, P['armb'], .05)
    b.add(C['jackd'], cut(inter(off(P['trunk'], .034), plane((0, 0, 1), .705), plane((0, 0, -1), -.66), k=.01), open_, k=.01), (-.3, -.25, .63), (.3, .25, .74), .01, 520, ('torso',))
    b.add(C['cuff'], P['ring'](.395, .054, .021), (-.65, -.12, .65), (.65, .12, .95), .0105, 560, P['armb'])
    col = cut(U(tor((0, .012, 1.108), .118, .04, .95, (.22, 0, 0)), mir(lambda q: cap((q * .1, -.085, 1.07), (q * .068, -.158, .985), .036, .024)), k=.03), lambda p: np.maximum(p[:, 1] + .06, np.abs(p[:, 0]) - .035), k=.015); b.add(C['cuff'], col, (-.22, -.24, .92), (.22, .2, 1.2), .0105, 800, ('torso',))
    tie = U(path([(0, P['surf'](0, z, s) - .006, z) for z in (1.06, .98, .88, .79)], .014, .027), ell((0, P['surf'](0, 1.07, s) - .008, 1.072), (.022, .014, .018)), k=.008); b.add(C['tie'], tie, (-.05, -.26, .73), (.05, -.03, 1.12), .0075, 320, ('torso',))
    pocket(P, C['jackd'], j, -.14 * P['W'], .8, .045, .04); pocket(P, C['jackd'], j, .14 * P['W'], .8, .045, .04)
    y = P['surf'](.125, .95, j); b.add(GOLD, U(ell((.125, y - .004, .95), (.014, .009, .014)), mir(lambda q: ell((.125 + q * .026, y - .002, .954), (.022, .006, .0085), (0, q * -.2, 0)))), (.06, y - .03, .92), (.19, y + .05, .98), .0048, 160, ('torso',))
def cap_pilot(H, sh, win):
    h = inter(cut(sh(.02), win(.2, .235, .36), k=.02), plane((0, -1.0, -1), -(1.17 + .2) / 1.4142), k=.02)
    cm, ink = M('cap_navy', '#2b3f68'), M('peak_black', '#20222c')
    crown = U(cyl(H(0, .02, .50), .268, .05, .96, None, .02), cyl(H(0, .0, .565), .315, .042, .95, (.1, 0, 0), .035), k=.05); peak = inter(cut(ell(H(0, -.115, .452), (.235, .215, .045), (.3, 0, 0)), ell(H(0, -.1, .425), (.225, .205, .045), (.3, 0, 0)), k=.004), plane((0, 1, 0), -.12), k=.01)
    mo = mir(lambda q: path([H(0, -.268, .172), H(q * .05, -.272, .168), H(q * .1, -.243, .155), H(q * .13, -.222, .172)], .026, .010))
    em = U(ell(H(0, -.31, .558), (.028, .014, .03)), mir(lambda q: ell(H(q * .04, -.3, .562), (.034, .01, .012), (0, q * -.25, 0))), k=.008)
    return [(h, None, 1100), (crown, cm, 900), (peak, ink, 420), (tor(H(0, .02, .468), .268, .0125, .96), GOLD, 420), (mo, None, 420), (em, GOLD, 220)]

def dress_steward(P, C):                                  # fitted jacket, pencil skirt, silk scarf
    b = P['b']; bare_legs(P, C['skin'])
    sk = inter(U(off(P['pelvis'], .012), cyl((0, .006, .5), .19, .13, .82, None, .03, .178), k=.05), plane((0, 0, -1), -.375), plane((0, 0, 1), .69), k=.014); b.add(C['skirt'], sk, (-.28, -.22, .34), (.28, .22, .72), .0115, 900, ('hips', 'legL', 'legR'), .06)
    j = top(P, C['slm'], .4, .012, .645, .07, .058); b.add(C['cuff'], P['ring'](.392, .049, .013), (-.65, -.1, .65), (.65, .1, .95), .009, 420, P['armb'])
    b.add(C['cuff'], inter(off(P['trunk'], .017), lambda p: np.maximum(np.abs(p[:, 0] - .0) - .009, p[:, 1]), plane((0, 0, 1), 1.02), plane((0, 0, -1), -.66), k=.004), (-.03, -.26, .63), (.03, -.05, 1.05), .0075, 220, ('torso',))
    buttons(P, GOLD, j, (.73, .81, .89), .038); buttons(P, GOLD, j, (.73, .81, .89), -.038); belt(P, C['skirt'])
    red = C['tie']; b.add(red, U(tor((0, .006, 1.1), .078, .026, 1, (.12, 0, 0)), ell((.045, -.095, 1.072), (.03, .022, .026)), path([(.045, -.105, 1.07), (.075, -.148, 1.02), (.07, -.168, .965)], .018, .032), path([(.045, -.105, 1.07), (.02, -.15, 1.025), (.0, -.172, .985)], .016, .027), k=.012), (-.14, -.23, .9), (.14, .13, 1.16), .0085, 620, ('torso',))
    y = P['surf'](-.105, .985, j); b.add(GOLD, mir(lambda q: ell((-.105 + q * .022, y - .003, .985), (.026, .007, .009), (0, q * -.25, 0))), (-.17, y - .03, .95), (-.05, y + .05, 1.02), .0048, 140, ('torso',))
def hair_steward(H, sh, win):
    h = cut(sh(.024), win(.185, .225, .235), k=.02); fr = path([H(.13, -.2, .47), H(.02, -.262, .475), H(-.12, -.245, .44), H(-.215, -.165, .35)], .055, .032); fr2 = path([H(.12, -.2, .475), H(.19, -.185, .42), H(.232, -.13, .33)], .045, .026)
    side = mir(lambda q: path([H(q * .235, -.09, .33), H(q * .262, -.07, .22), H(q * .245, -.06, .13)], .034, .016)); bun = U(ell(H(0, .2, .5), (.115, .11, .105)), tor(H(0, .165, .455), .075, .022, 1, (-.8, 0, 0)), k=.02)
    hat = U(inter(ell(H(.05, -.03, .545), (.158, .19, .075), (.12, .22, 0)), plane((-.2, .0, -1), -(1.17 + .535)), k=.012), k=.02); band = inter(ell(H(.05, -.03, .545), (.163, .195, .08), (.12, .22, 0)), plane((-.2, 0, -1), -(1.17 + .533)), plane((.2, 0, 1), 1.17 + .56), k=.005)
    return [(U(h, fr, fr2, side, bun, k=.03), None, 2000), (hat, M('uniform_blue', '#3a72c8'), 420), (band, M('hat_white', '#f4f4f0'), 360), (ell(H(.075, -.216, .572), (.02, .01, .02)), GOLD, 90)]

def dress_tourist(P, C):                                  # open hawaiian shirt over a white tee, camera, swim shorts, sandals with socks
    b = P['b']; bare_legs(P, C['skin']); pants(P, C['pantm'], shorts=.33); socks(P, M('sock', '#f4f1ea'), .15)
    b.add(M('trim_white', '#f6f3ea'), mir(lambda s: tor((s * P['LX'], .004, .342), .1, .009)), (-.28, -.15, .31), (.28, .15, .38), .008, 340, ('legL', 'legR'))
    tee = top(P, M('tee_white', '#f3efe4'), .12, .004, .66, tris=800)
    op = lambda p: np.maximum(p[:, 1] + .02, np.abs(p[:, 0]) - (.04 + np.clip(p[:, 2] - .7, 0, 1) * .12)); j = P['slv_cut'](U(off(P['tb'], .024), off(P['sleeve'](.2, .09, .094), .01), k=.05), .2); j = cut(inter(j, plane((0, 0, -1), -.6), plane((0, -.35, 1), 1.135), k=.014), op, k=.012); b.add(C['slm'], j, (-.5, -.3, .55), (.5, .3, 1.2), .0125, 2100, P['armb'], .05)
    b.add(C['slm'], cut(U(tor((0, .01, 1.115), .108, .024, .95, (.25, 0, 0)), mir(lambda q: cap((q * .1, -.08, 1.085), (q * .105, -.165, 1.015), .024, .017)), k=.02), lambda p: np.maximum(p[:, 1] + .06, np.abs(p[:, 0]) - .05), k=.012), (-.2, -.24, .97), (.2, .18, 1.18), .0095, 460, ('torso',))
    rs = np.random.RandomState(5); cols = [M('flower_yel', '#ffe066'), M('flower_pink', '#ff6f9c'), M('flower_white', '#fff6e4')]
    spots = [(-.17, .95, -1), (.18, .88, -1), (-.15, .78, -1), (.17, .72, -1), (-.2, .67, -1), (.13, .99, -1), (-.1, .95, 1), (.1, .85, 1), (-.13, .75, 1), (.06, .68, 1), (.16, .96, 1), (0, .77, 1)]
    for i, (fx, fz, side) in enumerate(spots):
        fx *= P['W'] * .95; a0 = rs.rand() * 6; pr = U(*[ell((fx + math.cos(a0 + q * 1.2566) * .021, 0, fz + math.sin(a0 + q * 1.2566) * .021), (.0165, 1, .0165)) for q in range(5)])
        hs = (lambda p, s=side: -s * p[:, 1]); yl = (-.3, 0) if side < 0 else (0, .3); b.add(cols[i % 3], inter(off(j, .004), pr, hs, k=.002), (fx - .05, yl[0], fz - .05), (fx + .05, yl[1], fz + .05), .0068, 170, ('torso',))
        b.add(cols[(i + 1) % 3] if i % 3 else M('flower_mid', '#f08a24'), inter(off(j, .008), ell((fx, 0, fz), (.011, 1, .011)), hs, k=.002), (fx - .02, yl[0], fz - .02), (fx + .02, yl[1], fz + .02), .005, 60, ('torso',))
    y = P['surf'](0, .84, off(tee, .02)); blk = M('cam_black', '#2a2c36'); b.add(blk, U(box((0, y - .02, .84), (.06, .032, .042), .012), box((0, y - .02, .885), (.026, .024, .014), .006), k=.006), (-.08, y - .08, .78), (.08, y + .04, .92), .0068, 340, ('torso',))
    b.add(M('metal_dark', '#6c7682'), placed(cyl((0, 0, 0), .03, .022, 1, None, .005), (0, y - .066, .838), 0) if False else ell((0, y - .055, .838), (.032, .03, .032)), (-.05, y - .11, .79), (.05, y, .89), .0062, 200, ('torso',)); b.add(M('lens', '#8fd6f5'), ell((0, y - .078, .838), (.021, .012, .021)), (-.03, y - .11, .81), (.03, y - .05, .87), .005, 90, ('torso',))
    b.add(blk, mir(lambda q: path([(q * .055, y - .005, .87), (q * .085, P['surf'](q * .085, .96, j) - .008, .96), (q * .1, P['surf'](q * .1, 1.04, j) - .008, 1.04), (q * .095, .0, 1.128), (q * .05, .085, 1.125)], .0075)), (-.14, -.3, .84), (.14, .14, 1.16), .0072, 420, ('torso',))
    b.add(C['band'], placed(tor((0, 0, 0), .04, .012), tuple(P['d'][-1][0] + P['d'][-1][3] * .395), APOSE), (-.65, -.08, .65), (-.4, .08, .95), .006, 200, ('foreL',))
def hair_tourist(H, sh, win):
    h = inter(cut(sh(.018), win(.21, .24, .4), k=.02), plane((0, -1.0, -1), -(1.17 + .2) / 1.4142), k=.02); st, sd = M('straw', '#eccb72'), M('straw_dark', '#cf9f45')
    brim = lambda p: (lambda q, r: np.abs(q[:, 2] - .47 - .055 * np.sin(np.arctan2(q[:, 1], q[:, 0]) * 2 + 1.2) * np.clip(r / .4, 0, 1) ** 2 + .05 * r) - .013 + np.maximum(r - .445, 0) * 2)(p - A_(0, .015, 1.17), np.hypot(p[:, 0], p[:, 1] - .015))
    crown = U(cyl(H(0, .02, .53), .245, .085, .97, None, .04, .205), k=.02); crown = cut(crown, ell(H(0, .0, .645), (.05, .16, .035)), k=.03)
    gl = M('shades', '#23252f'); g = U(*[ell(H(q * .098, -.262, .283), (.077, .026, .062), (0, 0, q * .24)) for q in (-1, 1)], cap(H(-.04, -.283, .3), H(.04, -.283, .3), .009), *[path([H(q * .165, -.225, .3), H(q * .262, -.12, .3), H(q * .285, .02, .285)], .0085) for q in (-1, 1)])
    shine = U(*[ell(H(q * .098 - .02, -.286, .305), (.02, .006, .009), (0, -.5, 0)) for q in (-1, 1)])
    return [(h, None, 900), (U(brim, crown, k=.02), st, 1500), (tor(H(0, .015, .452), .44, .013), sd, 520) if False else (cyl(H(0, .02, .49), .252, .024, .97, None, .008), M('band_red', '#e0463c'), 420), (g, gl, 700), (shine, M('shine', '#7f8aa6'), 120), (ell(H(0, -.29, .222), (.03, .022, .02)), M('sunscreen', '#ffffff'), 120)]

def dress_boss(P, C):                                     # waistcoat, rolled office shirt, loosened tie
    b = P['b']; pants(P, C['pantm']); s = top(P, C['slm'], .4, .006); b.add(C['cuff'], P['ring'](.392, .051, .016), (-.65, -.1, .65), (.65, .1, .95), .0095, 460, P['armb']); belt(P, M('belt_black', '#2a2a30'), .632)
    v = cut(inter(off(P['tb'], .019), plane((0, 0, -1), -.645), plane((0, -.35, 1), 1.14), lambda p: np.abs(p[:, 0]) - .158 * P['W'], k=.012), lambda p: np.maximum(p[:, 1] + .02, np.abs(p[:, 0]) - np.clip(p[:, 2] - .84, .0, 1) * .4), k=.01); b.add(C['vest'], v, (-.3, -.28, .6), (.3, .28, 1.18), .0115, 1300, ('torso',)); buttons(P, GOLD, off(P['tb'], .02), (.69, .75, .81))
    b.add(C['white'], mir(lambda q: cap((q * .075, -.055, 1.12), (q * .055, -.128, 1.065), .024, .012)), (-.14, -.18, 1.03), (.14, .02, 1.17), .0085, 260, ('torso',)); b.add(C['white'], cut(tor((0, .008, 1.115), .085, .018, 1, (.15, 0, 0)), lambda p: np.maximum(p[:, 1] + .05, np.abs(p[:, 0]) - .03)), (-.13, -.13, 1.07), (.13, .13, 1.16), .0085, 260, ('torso',))
    tz = (1.035, .97, .9, .85); tie = U(path([(.006 * i, P['surf'](0, z, s) - .008, z) for i, z in enumerate(tz)], .015, .026), ell((0, P['surf'](0, 1.045, s) - .008, 1.045), (.022, .015, .018)), k=.008); b.add(C['tie'], tie, (-.05, -.27, .79), (.07, -.03, 1.09), .0072, 340, ('torso',))
    b.add(C['band'], placed(tor((0, 0, 0), .047, .012), tuple(P['d'][-1][0] + P['d'][-1][3] * .415), APOSE), (-.65, -.09, .65), (-.4, .09, .95), .0068, 220, ('foreL',))
def hair_boss(H, sh, win):
    h = cut(sh(.026), win(.3, .25, .5), ell(H(0, -.06, .56), (.225, .3, .2)), k=.03); comb = U(*[path([H(-.2, -.02 + i * .05, .505), H(-.05, -.05 + i * .05, .566 - i * .004), H(.12, -.03 + i * .05, .55 - i * .004)], .013, .007) for i in range(3)], k=.01)
    g = M('glass_frame', '#3a3340'); fr = U(*[placed(tor((0, 0, 0), .078, .0085), H(q * .1, -.27, .283), 0) if False else tor(H(q * .1, -.274, .28), .079, .0085, 1, (1.57, 0, q * .2)) for q in (-1, 1)], cap(H(-.024, -.289, .292), H(.024, -.289, .292), .0085), *[path([H(q * .176, -.25, .29), H(q * .262, -.12, .293), H(q * .285, .02, .28)], .0072) for q in (-1, 1)])
    mo = mir(lambda q: path([H(q * .004, -.268, .168), H(q * .06, -.262, .165), H(q * .1, -.24, .148)], .02, .012))
    return [(U(h, k=.02), None, 1000), (comb, None, 260), (fr, g, 700), (mo, None, 260)]

def dress_hiker(P, C):                                    # climbing top, harness, cargo shorts, big pack with a mat
    b = P['b']; bare_legs(P, C['skin']); pants(P, C['pantm'], shorts=.345); socks(P, C['tie'], .19); t = top(P, C['slm'], .135, .006, .64, .066, .066)
    b.add(C['white'], inter(off(t, .003), plane((0, 0, 1), .875), plane((0, 0, -1), -.835), k=.002), (-.3, -.28, .82), (.3, .28, .89), .009, 460, ('torso',))
    hb = M('harness', '#d8483a'); b.add(hb, inter(off(P['pelvis'], .02), plane((0, 0, 1), .672), plane((0, 0, -1), -.635), k=.006), (-.3, -.25, .6), (.3, .25, .7), .0095, 460, ('hips',)); b.add(hb, mir(lambda s: tor((s * P['LX'], .004, .47), .106, .0115)), (-.28, -.15, .44), (.28, .15, .5), .0085, 420, ('legL', 'legR'))
    b.add(M('metal', '#c9d2da'), U(tor((-.13, -.14, .585), .026, .0065, 1.5, (1.4, 0, .5)), tor((.15, -.125, .585), .026, .0065, 1.5, (1.4, 0, -.6))), (-.19, -.21, .53), (.21, -.06, .64), .0052, 260, ('hips',))
    pk, pd = C['pack'], C['packd']; body = U(ell((0, .24, .88), (.17, .1, .2)), box((0, .23, .85), (.15, .085, .17), .06), k=.04); b.add(pk, body, (-.24, .08, .6), (.24, .4, 1.14), .0125, 800, ('torso',)); b.add(pd, U(box((0, .315, .79), (.1, .04, .08), .03), inter(off(body, .011), plane((0, 0, -1), -.985), k=.012), mir(lambda q: box((q * .165, .22, .77), (.03, .05, .07), .022))), (-.24, .07, .64), (.24, .4, 1.14), .0115, 800, ('torso',))
    b.add(M('mat_roll', '#6fb0e6'), cap((-.17, .22, 1.115), (.17, .22, 1.115), .062), (-.25, .14, 1.03), (.25, .3, 1.2), .012, 340, ('torso',)); b.add(pd, U(*[tor((q, .22, 1.115), .064, .009, 1, (0, 1.57, 0)) for q in (-.09, .09)]), (-.12, .13, 1.03), (.12, .31, 1.2), .008, 260, ('torso',))
    b.add(pd, mir(lambda q: path([(q * .1, .12, 1.09), (q * .115, .02, 1.125), (q * .118, P['surf'](q * .118, 1.03, t) - .008, 1.03), (q * .122, P['surf'](q * .122, .92, t) - .008, .92), (q * .15, P['surf'](q * .15, .8, t) - .006, .8), (q * .185, .02, .73), (q * .13, .13, .72)], .016)), (-.24, -.24, .68), (.24, .17, 1.17), .0095, 900, ('torso',))
    b.add(C['band'], placed(tor((0, 0, 0), .04, .012), tuple(P['d'][1][0] + P['d'][1][3] * .395), -APOSE), (.4, -.08, .65), (.65, .08, .95), .006, 200, ('foreR',))
def hair_hiker(H, sh, win):
    h = cut(sh(.026), win(.19, .222, .27), k=.022); tail = U(ell(H(0, .27, .42), (.05, .05, .05)), path([H(0, .28, .43), H(0, .37, .42), H(0, .42, .31), H(0, .4, .17), H(0, .36, .1)], .055, .03), ell(H(0, .41, .28), (.07, .06, .1)), k=.03)
    fr = U(path([H(.03, -.235, .485), H(-.08, -.25, .455), H(-.17, -.215, .385)], .036, .018), path([H(.03, -.235, .485), H(.11, -.235, .455), H(.19, -.195, .37)], .034, .017), mir(lambda q: path([H(q * .24, -.07, .33), H(q * .262, -.062, .2)], .024, .012)), k=.02)
    bd = M('bandana', '#ff8c2e'); band = inter(sh(.036), plane((0, -.28, 1), 1.17 + .5), plane((0, .28, -1), -(1.17 + .435)), k=.008); band = lambda p, a=sh(.037): np.maximum(a(p), np.abs((p[:, 2] - 1.17 - .43) - .22 * -p[:, 1] * 1.0 + .0) - .03)
    kn = U(ell(H(.0, .285, .355), (.032, .026, .026)), path([H(0, .29, .35), H(.05, .33, .3), H(.06, .335, .24)], .015, .022), path([H(0, .29, .35), H(-.04, .33, .3), H(-.05, .34, .25)], .015, .02))
    return [(U(h, tail, fr, k=.025), None, 2100), (band, bd, 700), (kn, bd, 260), (tor(H(0, .29, .425), .046, .013, 1, (1.2, 0, 0)), bd, 200)]

def dress_mech(P, C):                                     # dungarees with a bib, rolled tee, gloves in the pocket
    b = P['b']; ov, od = C['pantm'], C['packd']; pants(P, ov, 0, .108, .086); t = top(P, C['slm'], .14, .006, .66, .08, .084); b.add(C['cuff'], P['ring'](.135, .084, .013), (-.5, -.13, .85), (.5, .13, 1.08), .009, 460, P['armb'])
    w = P['W']; bib = inter(off(P['tb'], .022), U(lambda p: np.maximum(np.maximum(np.abs(p[:, 0]) - .125 * w - np.clip(.8 - p[:, 2], 0, .2) * .6, p[:, 2] - .955), p[:, 1]), lambda p: p[:, 2] - .74 - np.clip(p[:, 1], 0, 1) * .3), plane((0, 0, -1), -.6), k=.014); b.add(ov, bib, (-.33, -.32, .57), (.33, .3, 1.0), .0115, 1300, ('torso', 'hips'), .05)
    b.add(ov, mir(lambda q: path([(q * .1 * w, P['surf'](q * .1 * w, .93, t) - .012, .93), (q * .105 * w, P['surf'](q * .105 * w, 1.02, t) - .008, 1.02), (q * .11 * w, .0, 1.128), (q * .085 * w, .11, 1.06), (q * .05 * w, .165, .93), (q * .04 * w, .17, .8)], .019)), (-.2, -.27, .76), (.2, .25, 1.17), .0095, 800, ('torso',))
    buttons(P, GOLD, off(bib, .0), (.925,), .1 * w, .018); buttons(P, GOLD, off(bib, .0), (.925,), -.1 * w, .018); pocket(P, od, bib, 0, .86, .062, .048, .01); m = M('metal', '#c9d2da')
    y = P['surf'](.02, .92, off(bib, .012)); b.add(m, U(cap((.02, y, .87), (.02, y - .004, .95), .009), cut(ell((.02, y - .004, .968), (.022, .009, .024)), box((.02, y, .985), (.009, .03, .02), .002), k=.003), k=.006), (-.02, y - .03, .85), (.06, y + .03, 1.0), .0052, 180, ('torso',))
    b.add(od, mir(lambda s: tor((s * P['LX'], .004, .115), .08, .016)), (-.25, -.13, .08), (.25, .13, .15), .0095, 420, ('shinL', 'shinR')); b.add(od, mir(lambda s: inter(cap((s * P['LX'], .0, .3), (s * P['LX'], 0, .24), .106, .102), lambda p: p[:, 1] + .055, box((s * P['LX'], -.1, .27), (.05, .1, .045), .012), k=.006)), (-.25, -.14, .2), (.25, -.02, .34), .0085, 260, ('legL', 'legR', 'shinL', 'shinR'))
def hair_mech(H, sh, win):
    be, bd = M('beanie', '#e0503c'), M('beanie_dark', '#b83c2e'); cap_ = inter(U(sh(.022), ell(H(0, .03, .45), (.27, .26, .19)), k=.05), plane((0, .3, -1), -(1.17 + .4)), k=.015)
    rim = lambda p, a=sh(.056): U(lambda q: np.maximum(a(q), np.abs(q[:, 2] - 1.17 - .41 - .3 * q[:, 1]) - .038))(p) + .003 * np.cos(np.arctan2(p[:, 1], p[:, 0]) * 26)
    back = inter(sh(.018), plane((0, 0, 1), 1.17 + .42), plane((0, -1, 0), -.0), plane((0, 0, -1), -(1.17 + .12)), k=.02)
    beard = U(ell(H(0, -.07, .1), (.225, .2, .15)), ell(H(0, -.14, .02), (.13, .11, .1)), mir(lambda q: path([H(q * .232, -.06, .3), H(q * .235, -.09, .18)], .034, .05)), k=.05); beard = cut(beard, ell(H(0, -.3, .245), (.165, .15, .085)), ell(H(0, -.305, .117), (.068, .06, .032)), k=.025)
    mo = mir(lambda q: path([H(q * .004, -.285, .172), H(q * .055, -.283, .168), H(q * .105, -.25, .14)], .029, .014))
    return [(cap_, be, 900), (rim, bd, 1300), (back, None, 500), (U(beard, mo, k=.012), None, 1300), (ell(H(0, .03, .665), (.058, .058, .055)), M('pom', '#f7f0e2'), 260)]

WHITE = M('eye_white', '#fbf8f2'); BLACK = M('ink', '#1d1a24'); BLUSH = M('blush', '#ee8f7c'); MOUTH = M('mouth', '#7a2433'); TONGUE = M('tongue', '#e8687a'); GOLD = M('gold', '#f2bf3a'); SOLE = M('sole', '#3a332e')
SA, SB, SC, SD = M('skin_a', '#eeb08a'), M('skin_b', '#cf8d60'), M('skin_c', '#8a5236'), M('skin_d', '#f4bf9f'); LA, LB, LC, LD = M('lid_a', '#dc9874'), M('lid_b', '#b8774d'), M('lid_c', '#6f3f2a'), M('lid_d', '#e6a688')
BRN, BLU, GRN = M('iris_brown', '#7a4a26'), M('iris_blue', '#2f86c8'), M('iris_green', '#4a9a55')
white = M('shirt_white', '#f1ede2')
CAST = [
    dict(style='pilot', wide=1.04, jaw=1.06, skin=SA, lidc=LA, iris=BRN, hair=M('hair_brown', '#54331f'), slm=M('jacket_brown', '#9a5a30'), jackd=M('jacket_dark', '#6d3c20'), leather=M('belt', '#4a3020'), cuff=M('wool', '#efe3c8'), white=white, tie=M('tie_navy', '#2f4676'), pantm=M('pants_khaki', '#b99c62'), shoe=M('boot_dark', '#4c3123'), boot=.1, hairf=cap_pilot, dress=dress_pilot, browt=.016, mouthz=-.012, mouthw=.045, nose=(.04, .046, .036), lid=.038, browup=.004),
    dict(style='steward', fem=True, wide=.88, jaw=.86, skin=SD, lidc=LD, iris=BLU, hair=M('hair_blonde', '#e9bb4e'), browc=M('brow_blonde', '#b98630'), slm=M('uniform_blue', '#3a72c8'), cuff=M('hat_white', '#f4f4f0'), skirt=M('skirt_navy', '#28407c'), tie=M('scarf_red', '#e23d46'), pantm=M('skirt_navy', '#28407c'), shoe=M('shoe_red', '#cf3440'), boot=.075, shorts=True, hairf=hair_steward, dress=dress_steward, nose=(.024, .03, .022), lid=.036, mouthw=.05, browup=.004, browt=.0095),
    dict(style='tourist', wide=1.16, jaw=1.12, skin=SB, lidc=LB, iris=BRN, hair=M('hair_black', '#2c2326'), slm=M('hawaii', '#f2662f'), pantm=M('shorts_teal', '#23a89c'), shoe=M('sandal', '#9a6636'), boot=.085, sleeve=.2, shorts=True, band=M('band_blue', '#2f7fd0'), hairf=hair_tourist, dress=dress_tourist, nose=(.036, .042, .032), mouthw=.07),
    dict(style='boss', wide=1.0, jaw=.98, skin=SA, lidc=LA, iris=BLU, hair=M('hair_grey', '#a3a0a6'), slm=M('shirt_blue', '#cfdcea'), white=white, cuff=white, vest=M('vest_grey', '#4e5468'), tie=M('tie_red', '#cf323c'), pantm=M('suit_grey', '#5d6377'), shoe=M('shoe_black', '#2c2a34'), boot=.09, band=GOLD, hairf=hair_boss, dress=dress_boss, brow=-.016, browt=.015, lid=.024, lidtilt=-.18, mouthw=.04, mouthz=-.012, nose=(.036, .05, .034)),
    dict(style='hiker', fem=True, wide=.92, jaw=.9, dark=True, skin=SC, lidc=LC, iris=BRN, hair=M('hair_dark', '#33201b'), slm=M('top_green', '#3fae62'), white=M('stripe', '#d9f2c8'), pantm=M('cargo', '#8a7446'), tie=M('sock_or', '#ff8c2e'), pack=M('pack_orange', '#f07f26'), packd=M('pack_dark', '#a8531c'), shoe=M('boot_tan', '#a86a34'), laces=M('lace', '#f3e6c4'), boot=.15, sleeve=.135, shorts=True, band=M('band_yel', '#f4c93a'), hairf=hair_hiker, dress=dress_hiker, nose=(.028, .032, .025), lid=.036, mouthw=.06),
    dict(style='mech', wide=1.12, jaw=1.1, skin=SB, lidc=LB, iris=GRN, hair=M('hair_ginger', '#c85a22'), slm=M('tee_yellow', '#f0bd30'), cuff=M('tee_yel2', '#d49a1e'), pantm=M('overall', '#3f70b8'), packd=M('overall_dark', '#2c5290'), shoe=M('boot_dark', '#4c3123'), laces=M('lace', '#f3e6c4'), boot=.12, sleeve=.14, hairf=hair_mech, dress=dress_mech, browt=.017, nose=(.044, .048, .038), mouthw=.052, lid=.04, browup=-.004, brow=-.014),
]
import os as _os
_only = _os.environ.get('SV_ONLY')
for _i, _c in enumerate(CAST):
    if _only is None or str(_i) in _only.split(','): character(_i, _c, _i * 1.3)
