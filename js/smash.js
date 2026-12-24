// Survivors - rocks as solid things: you can step and jump onto them, throw things at them and blow them up.
// The host keeps the list of explosions in W.booms, so everybody (also people who join later) has the same rocks.
'use strict';
const ROCKS = { grid: new Map(), hf: {}, done: 0 }, SMASH = /^(rock_|stump|bush)/, STANDABLE = /^(rock_|stump)/, HFN = 28, STEP_UP = .36;
const rockCell = k => ROCKS.grid.get(k);
function rocksReset() { ROCKS.grid.clear(); ROCKS.done = 0; if (RUB.m) { worldG.remove(RUB.m); RUB.m = null; } }
// l = [x, y, z, ry, scale] as drawn, c = its collider
function rockAdd(n, l, c) {
  if (!SMASH.test(n)) return; const o = { n, l, c, x: l[0], y: l[1], z: l[2], s: l[4], co: Math.cos(l[3]), si: Math.sin(l[3]), hf: STANDABLE.test(n) ? rockShape(n) : null, gone: false };
  if (o.hf) c[4] = o; const k = Math.floor(o.x / 8) + ',' + Math.floor(o.z / 8); let a = rockCell(k); if (!a) ROCKS.grid.set(k, a = []); a.push(o);
}
// height of the model's upper surface on a small grid, in the model's own units
function rockShape(n) {
  if (ROCKS.hf[n]) return ROCKS.hf[n]; const P = baked(n).attributes.position, H = new Float32Array(HFN * HFN).fill(-9); let r = 0; for (let i = 0; i < P.count; i++) r = Math.max(r, Math.abs(P.getX(i)), Math.abs(P.getZ(i)));
  const w = 2 * r / (HFN - 1);
  for (let i = 0; i < P.count; i += 3) {
    const ax = P.getX(i), az = P.getZ(i), ay = P.getY(i), bx = P.getX(i + 1), bz = P.getZ(i + 1), by = P.getY(i + 1), cx = P.getX(i + 2), cz = P.getZ(i + 2), cy = P.getY(i + 2), D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 1e-8) continue;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) + r) / w)), i1 = Math.min(HFN - 1, Math.ceil((Math.max(ax, bx, cx) + r) / w)), j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) + r) / w)), j1 = Math.min(HFN - 1, Math.ceil((Math.max(az, bz, cz) + r) / w));
    for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const x = k * w - r, z = j * w - r, u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / D, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / D; if (u < -.02 || v < -.02 || u + v > 1.02) continue; const y = u * ay + v * by + (1 - u - v) * cy; if (y > H[j * HFN + k]) H[j * HFN + k] = y; }
  }
  return ROCKS.hf[n] = { H, r, w };
}
function rockTopOf(o, x, z) {                    // world height of this rock's surface at x,z or -99
  if (o.gone || !o.hf) return -99; const dx = (x - o.x) / o.s, dz = (z - o.z) / o.s, F = o.hf, a = (dx * o.co - dz * o.si + F.r) / F.w, b = (dx * o.si + dz * o.co + F.r) / F.w, i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i >= HFN - 1 || j >= HFN - 1) return -99;
  const k = j * HFN + i, u = a - i, v = b - j, h = (F.H[k] * (1 - u) + F.H[k + 1] * u) * (1 - v) + (F.H[k + HFN] * (1 - u) + F.H[k + HFN + 1] * u) * v; return h < -.5 ? -99 : o.y + h * o.s;
}
function rocksNear(x, z, f) { const cx = Math.floor(x / 8), cz = Math.floor(z / 8); for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) for (const o of rockCell(i + ',' + j) || []) if (!o.gone) f(o); }
// the rock surface under somebody whose feet are at y (not a rock that is above them)
function rockGround(x, z, y) { let h = -99; rocksNear(x, z, o => { if (!o.hf || Math.abs(x - o.x) > o.hf.r * o.s || Math.abs(z - o.z) > o.hf.r * o.s) return; const t = rockTopOf(o, x, z); if (t > h && t <= y + STEP_UP + .14) h = t; }); return h; }
// does this rock stand in the way of somebody with feet at y? Low edges can be stepped on, sheer sides cannot
function rockBlocks(o, x, z, rad, y) { const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz) || 1, k = Math.min(rad * .8, d) / d; return Math.max(rockTopOf(o, x + dx * k, z + dz * k), rockTopOf(o, x, z)) > y + STEP_UP; }
function solidAt(x, y, z) {                      // for things that fly
  const cx = Math.floor(x / 8), cz = Math.floor(z / 8);
  for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) for (const c of GFX.colGrid.get(i + ',' + j) || []) { if (y > c[3] || Math.hypot(x - c[0], z - c[1]) > Math.max(c[2], c[4] ? c[4].hf.r * c[4].s : 0)) continue; if (c[4] ? rockTopOf(c[4], x, z) > y : true) return true; }
  return false;
}

// ---------------------------------------------------------------- breaking
function smashAt(x, y, z, show) {
  const hit = []; rocksNear(x, z, o => { if (Math.hypot(o.x - x, o.z - z) < 2.9 + (o.hf ? o.hf.r * o.s * .5 : .3) && Math.abs(o.y + .6 * o.s - y) < 3.4) hit.push(o); });
  if (!hit.length) return 0;
  for (const o of hit) {
    o.gone = true; o.c[2] = -9; o.c[3] = -999;
    for (const v of LAP.veg) if (v[0] === o.n) { const i = v[1].indexOf(o.l); if (i >= 0) v[1].splice(i, 1); }          // laptop mode rebuilds the plants from these lists
    for (const m of GFX.chunks) if (m.geometry === GFX.baked[o.n]) { const A = m.instanceMatrix.array; for (let i = 0; i < m.count; i++) if (Math.abs(A[i * 16 + 12] - o.x) < .01 && Math.abs(A[i * 16 + 14] - o.z) < .01) { for (let k = 0; k < 12; k++) A[i * 16 + k] = 0; m.instanceMatrix.needsUpdate = true; } }
    if (show) rubble(o, x, y, z);
  }
  if (SET.lap) renderer.shadowMap.needsUpdate = true; return hit.length;
}
function applyBooms(W) { const B = W.booms || []; if (B.length < ROCKS.done) ROCKS.done = 0; for (; ROCKS.done < B.length; ROCKS.done++) smashAt(...B[ROCKS.done], false); }

// ---------------------------------------------------------------- flying pieces
const RUB = { m: null, d: [], i: 0, q: null };
function rubbleInit() {
  const g = new THREE.IcosahedronGeometry(1, 0), P = g.attributes.position, sh = new Map(), r = rng(31);
  for (let i = 0; i < P.count; i++) { const k = P.getX(i).toFixed(2) + P.getY(i).toFixed(2) + P.getZ(i).toFixed(2); if (!sh.has(k)) sh.set(k, [.7 + r() * .5, .5 + r() * .4, .7 + r() * .5]); const s = sh.get(k); P.setXYZ(i, P.getX(i) * s[0], P.getY(i) * s[1], P.getZ(i) * s[2]); }
  g.computeVertexNormals(); const N = SET.lap ? 50 : 110; RUB.m = new THREE.InstancedMesh(g, new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: gradMap }), N); RUB.m.frustumCulled = false; RUB.m.castShadow = RUB.m.receiveShadow = true;
  const z = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color(1, 1, 1); RUB.d = []; for (let i = 0; i < N; i++) { RUB.m.setMatrixAt(i, z); RUB.m.setColorAt(i, c); RUB.d.push({ on: 0, q: new THREE.Quaternion() }); }
  RUB.i = 0; RUB.t = { m: new THREE.Matrix4(), p: new THREE.Vector3(), s: new THREE.Vector3(), a: new THREE.Vector3(), q: new THREE.Quaternion(), c: new THREE.Color() }; worldG.add(RUB.m);
}
function rubble(o, x, y, z) {
  if (!RUB.m) rubbleInit(); const G = baked(o.n), C = G.attributes.color, leaf = o.n === 'bush', R_ = (o.hf ? o.hf.r : .8) * o.s, n = leaf ? 0 : clamp(Math.round(6 + o.s * 9), 6, 24);
  for (let k = 0; k < n; k++) {
    const i = RUB.i = (RUB.i + 1) % RUB.d.length, q = RUB.d[i], a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * R_ * .8, px = o.x + Math.cos(a) * d, pz = o.z + Math.sin(a) * d, py = o.y + Math.random() * o.s, ex = px - x, ey = py - y + .6, ez = pz - z, L_ = Math.hypot(ex, ey, ez) || 1, f = 4 + Math.random() * 6;
    Object.assign(q, { on: 1, t: 0, x: px, y: py, z: pz, vx: ex / L_ * f, vy: Math.abs(ey) / L_ * f * .6 + 2 + Math.random() * 4, vz: ez / L_ * f, s: clamp((.1 + Math.random() * .22) * (.5 + o.s * .6), .08, .5), wx: Math.random() * 14 - 7, wy: Math.random() * 8 - 4, wz: Math.random() * 14 - 7 });
    const j = (Math.random() * C.count) | 0, l = .85 + Math.random() * .3; RUB.m.setColorAt(i, RUB.t.c.setRGB(C.getX(j) * l, C.getY(j) * l, C.getZ(j) * l));
  }
  if (RUB.m.instanceColor) RUB.m.instanceColor.needsUpdate = true;
  dust(o.x, o.y + .5 * o.s, o.z, 10, leaf ? 0x5fae4a : dustColor(o.x, o.z), { r: R_, s: .5, sp: 1.6, up: 1.2, life: 1.1, a: .6 });
}
function updateRubble(dt) {
  if (!RUB.m) return; const T_ = RUB.t; let any = false;
  RUB.d.forEach((q, i) => {
    if (!q.on) return;
    if (ME.moving && !ME.air && Math.abs(q.x - ME.x) < .5 && Math.abs(q.z - ME.z) < .5 && Math.abs(q.y - ME.y) < .6) { q.on = 1; q.t = 0; q.vx = Math.sin(ME.ry) * 3.4 + Math.random() - .5; q.vz = Math.cos(ME.ry) * 3.4 + Math.random() - .5; q.vy = 1.2 + Math.random(); }          // kicked
    if (q.on !== 1) return; any = true; const n = Math.min(4, Math.ceil(Math.hypot(q.vx, q.vy, q.vz) * dt / .2)) || 1, h = dt / n, r = q.s * .62; let ground = false;
    for (let k = 0; k < n; k++) {
      q.vy -= 20 * h; q.x += q.vx * h; q.y += q.vy * h; q.z += q.vz * h; const g = Math.max(getH(q.x, q.z), rockGround(q.x, q.z, q.y)) + r; if (q.y > g) continue;
      const e = .5, gx = (getH(q.x + e, q.z) - getH(q.x - e, q.z)) / (2 * e), gz = (getH(q.x, q.z + e) - getH(q.x, q.z - e)) / (2 * e), m = Math.hypot(gx, 1, gz), nx = -gx / m, ny = 1 / m, nz = -gz / m, vn = q.vx * nx + q.vy * ny + q.vz * nz;
      q.y = g; ground = true; if (vn < 0) { const j = -(1 + (vn < -3 ? .34 : 0)) * vn; q.vx += j * nx; q.vy += j * ny; q.vz += j * nz; }
      const f = Math.exp(-h * (m > 1.25 ? 1.1 : 3.4)); q.vx *= f; q.vz *= f;                      // rolls on down a slope, stops on the flat
    }
    const w = { x: q.x, z: q.z }; collide(w, r, q.y); if (w.x !== q.x || w.z !== q.z) { q.vx = (w.x - q.x) / dt * .2; q.vz = (w.z - q.z) / dt * .2; q.vx = clamp(q.vx, -3, 3); q.vz = clamp(q.vz, -3, 3); q.x = w.x; q.z = w.z; }
    if (ground) { q.wx = q.vz / Math.max(r, .06); q.wz = -q.vx / Math.max(r, .06); q.wy *= .9; }
    const a = Math.hypot(q.wx, q.wy, q.wz); if (a > .05) q.q.premultiply(T_.q.setFromAxisAngle(T_.a.set(q.wx / a, q.wy / a, q.wz / a), a * dt)).normalize();
    q.t += dt; if (ground && Math.hypot(q.vx, q.vy, q.vz) < .45 && q.t > .8 || q.t > 14) q.on = 2;
    RUB.m.setMatrixAt(i, T_.m.compose(T_.p.set(q.x, q.y - r * .25, q.z), q.q, T_.s.setScalar(q.s)));
  });
  if (any) RUB.m.instanceMatrix.needsUpdate = true;
}
