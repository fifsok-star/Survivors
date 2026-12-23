// Survivors - body animation. Legs and arms are solved with two-bone IK: feet plant on the ground and don't skate,
// on rock and tree trunks every hand and foot holds one spot until it reaches for the next one.
'use strict';
const ARM = [.23, .33], LEG = [.25, .27];
const _ia = new THREE.Vector3(), _ib = new THREE.Vector3(), _ic = new THREE.Vector3(), _ie = new THREE.Vector3(), _ip = new THREE.Vector3(), _iq = new THREE.Quaternion(), _ir = new THREE.Quaternion(), _im = new THREE.Matrix4(), _iu = new THREE.Euler(), _it = new THREE.Vector3(), _X = new THREE.Vector3(1, 0, 0);
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
function poseQ(o, x, y, z, k) { _iu.set(x, y || 0, z || 0); o.quaternion.slerp(_iq.setFromEuler(_iu), k); }
// put the end of a limb at a world point. bend: +1 knee, -1 elbow. pole: world direction the joint should point to
function ik2(up, lo, len, target, bend, pole, k) {
  const par = up.parent, l1 = len[0], l2 = len[1]; _ia.copy(target); par.worldToLocal(_ia); _ia.sub(up.position);
  let d = _ia.length(); if (d < 1e-4) return; const dir = _ia.multiplyScalar(1 / d); d = clamp(d, Math.abs(l1 - l2) + .05, (l1 + l2) * .995);
  const th = bend * (Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1)));
  _ie.set(0, -l1 - l2 * Math.cos(th), -l2 * Math.sin(th)).normalize(); _iq.setFromUnitVectors(_ie, dir);
  _ib.set(0, -1, 0).applyQuaternion(_iq); _ib.addScaledVector(dir, -_ib.dot(dir));
  _im.copy(par.matrixWorld).invert(); _ip.copy(pole).transformDirection(_im); _ip.addScaledVector(dir, -_ip.dot(dir));
  if (_ib.lengthSq() > 1e-6 && _ip.lengthSq() > 1e-6) { _ib.normalize(); _ip.normalize(); const a = Math.atan2(_ic.crossVectors(_ib, _ip).dot(dir), _ib.dot(_ip)); _iq.premultiply(_ir.setFromAxisAngle(dir, a)); }
  up.quaternion.slerp(_iq, k); lo.quaternion.slerp(_ir.setFromAxisAngle(_X, th), k);
}
// ---- climbable trunks near a point (filled by the vegetation builder + the lookout tree)
const TRUNK = { grid: new Map(), all: [] };
// shape of every trunk, from the same formulas that build the models: [height, x, z, radius]
const palmLine = (h, lean) => Array.from({ length: 7 }, (_, i) => [h * i / 6, lean * i * i / 36 * h * .35, 0, .285 - .021 * i]), jungleLine = (h, r) => [[0, 0, 0, r * .96], [h * .55, .2, -.1, r * .69], [h, 0, 0, r * .43]];
const TREE_K = { palm_a: { h: 6.9, c: palmLine(7, 1) }, palm_b: { h: 5.5, c: palmLine(5.5, -1.4) }, jtree_a: { h: 10.7, c: jungleLine(8, .55) }, jtree_b: { h: 13.8, c: jungleLine(11, .5) }, jtree_c: { h: 9.3, c: jungleLine(6, .4) }, pine: { h: 6.95, c: [[0, 0, 0, .28], [2.2, 0, 0, .2]] }, pine_snow: { h: 6.35, c: [[0, 0, 0, .32], [2.6, 0, 0, .22]] } };
const LOOK_K = [[0, 0, 0, .96], [7.5, 0, 0, .77], [17, 0, 0, .5]];
function addTrunk(n, x, z, y, s, ry) { const K = TREE_K[n]; if (!K) return; const t = { n, x, z, y, s, ry, h: K.h * s, r: K.c[0][3] * s, c: K.c, key: Math.round(x * 4) + ',' + Math.round(z * 4) }; TRUNK.all.push(t); const k = Math.floor(x / 8) + ',' + Math.floor(z / 8); if (!TRUNK.grid.has(k)) TRUNK.grid.set(k, []); TRUNK.grid.get(k).push(t); }
// middle and radius of a trunk h metres above its base
function trunkAt(t, h, o) {
  const C = t.c, u = clamp(h / t.s, 0, C[C.length - 1][0]); let i = 0; while (i < C.length - 2 && u > C[i + 1][0]) i++; const a = C[i], b = C[i + 1], f = (u - a[0]) / (b[0] - a[0]), mx = lerp(a[1], b[1], f), mz = lerp(a[2], b[2], f), cs = Math.cos(t.ry), sn = Math.sin(t.ry); let ox = mx, oz = mz;
  if (SWAY_T.has(t.n)) { const T = LOOK.uT.value, m = Math.max(0, h / t.s), k = Math.min(m * m * .0035, .34), w = Math.sin(T * 1.5 + t.x * .21 + t.z * .17) + .45 * Math.sin(T * 3.7 + t.x * .9 + mx * 1.3) + .25 * Math.sin(T * 6.1 + mz * 2); ox += w * k * .55; oz += Math.cos(T * 1.2 + t.z * .3 + m * .4) * k * .4; }      // the wind, same as in the plant shader
  ox *= t.s; oz *= t.s; o.x = t.x + ox * cs + oz * sn; o.z = t.z - ox * sn + oz * cs; o.r = lerp(a[3], b[3], f) * t.s; return o;
}
const TRUNK_GAP = .3;                            // from the bark to the middle of the climber
function trunkNear(x, z, y, max) {
  let b = null, bd = max; const cx = Math.floor(x / 8), cz = Math.floor(z / 8), p = {};
  for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) for (const t of TRUNK.grid.get(i + ',' + j) || []) { const h = y - t.y; if (h < -1.5 || h > t.h + 1.5) continue; trunkAt(t, Math.max(0, h), p); const d = Math.hypot(p.x - x, p.z - z) - p.r; if (d < bd) { bd = d; b = t; } }
  return b;
}
// ---- main entry. st: idle walk run climb tree air glide slide carry saw ko swim sit pull haul punch swing thrust throw wave cheer point dance
const _hw = new THREE.Vector3(), _hp = new THREE.Vector3(), _hn = new THREE.Vector3(), _tc = {};
const LIMB = ['armL', 'armR', 'legL', 'legR'];
function animFace(g, st, dt, A, tired) {         // blinking, squinting with effort, an open mouth when it matters
  const u = g.userData, p = u.p; if (!p.eyes) return; u.blink = (u.blink || 3) - dt; if (u.blink < -.13) u.blink = 1.6 + Math.random() * 3.6;
  let e = 1, m = .2, w = 1; if (st === 'ko') { e = .1; m = .55; } else if (tired) { e = .62; m = .8 + Math.sin(GFX.t * 9) * .25; w = .8; }
  else if (['run', 'haul', 'saw', 'pull'].includes(st)) { m = .62 + Math.sin(GFX.t * 7) * .12; if (st !== 'run') e = .72; } else if (st === 'climb' || st === 'tree') { e = .9; m = .5; }
  else if (st === 'air' && A.vy < -7) { e = 1.18; m = 1.55; w = .85; } else if (st === 'slide') { e = 1.15; m = 1.4; w = .9; } else if (st === 'cheer' || st === 'dance' || st === 'wave') { m = 1.25; e = st === 'cheer' ? .45 : 1; w = 1.08; } else if (st === 'glide') m = 1.1; else if (['punch', 'swing', 'thrust', 'throw'].includes(st)) { e = .7; m = 1; } else if (st === 'draw' || st === 'cock') { e = .6; m = .3; } else if (st === 'eat') m = .3 + Math.abs(Math.sin(A.t * 9.8)) * 1.1; else if (st === 'drink') { e = .3; m = .9; }
  if (u.blink < 0 && st !== 'ko') e = .08; const kb = damp(u.blink < .05 ? 40 : 16, dt); p.eyes.scale.y += (e - p.eyes.scale.y) * kb; p.mouth.scale.y += (m - p.mouth.scale.y) * damp(14, dt); p.mouth.scale.x += (w - p.mouth.scale.x) * damp(10, dt);
}
// hands and elbows stay outside the own head and chest
const _ac = new THREE.Vector3(), _ad = new THREE.Vector3(), _ae = new THREE.Vector3(), _af = new THREE.Vector3();
function armsClear(g, p, dt) {
  g.updateMatrixWorld(true); const gx = Math.sin(g.rotation.y), gz = Math.cos(g.rotation.y);
  for (let i = 0; i < 2; i++) {
    const up = i ? p.armR : p.armL, lo = i ? p.foreR : p.foreL, o = i ? 1 : -1; _ac.set(0, -.33, 0).applyMatrix4(lo.matrixWorld); _ad.setFromMatrixPosition(lo.matrixWorld); let hit = false;
    for (const [b, y, r] of [[p.head, .2, .345], [p.torso, .16, .235]]) {
      _ae.set(0, y, 0).applyMatrix4(b.matrixWorld);
      for (const [f, rr] of [[1, r], [.5, r - .03]]) { _af.lerpVectors(_ad, _ac, f).sub(_ae); const d = _af.length(); if (d < rr && d > 1e-4) { _af.multiplyScalar(1 / d); _af.x += gz * o * .6; _af.z -= gx * o * .6; _af.normalize(); _ac.addScaledVector(_af, (rr - d) * 1.25 / f); hit = true; } }
    }
    if (!hit) continue; _hp.copy(_ad).sub(_af.setFromMatrixPosition(up.matrixWorld)); _hp.x += gz * o * .12; _hp.z -= gx * o * .12; ik2(up, lo, ARM, _ac, -1, _hp, .85);
  }
}
function animChar(g, st, dt, speed, moving) {
  const u = g.userData, p = u.p, G = g.position; dt = Math.max(dt, 1e-4);
  if (!u.an) u.an = { x: G.x, y: G.y, z: G.z, ry: g.rotation.y, spd: 0, vy: 0, fwd: 0, turn: 0, land: 0, lv: 0, t: 0, st: '', idle: 0, hold: {}, lean: 0, w: 0, sq: 0 };
  const A = u.an; if (st !== 'climb' && p.armL.scale.x > 1) { const q = 1 + (p.armL.scale.x - 1) * Math.exp(-12 * dt), w = q < 1.004 ? 1 : q; p.armL.scale.setScalar(w); p.armR.scale.setScalar(w); } if (st !== A.st) { A.prev = A.st; A.st = st; A.t = 0; if (st === 'climb' || st === 'tree') { A.hold = {}; A.th = A.ta = null; A.uh = A.ua = A.sl = 0; A.man = null; } } A.t += dt;
  let dx = G.x - A.x, dy = G.y - A.y, dz = G.z - A.z; if (Math.hypot(dx, dy, dz) > 4) dx = dy = dz = 0;
  const kv = damp(12, dt), sp = Math.hypot(dx, dz) / dt; A.spd += (Math.min(sp, 12) - A.spd) * kv; const vy0 = A.vy; A.vy += (clamp(dy / dt, -40, 40) - A.vy) * damp(18, dt);
  let dr = g.rotation.y - A.ry; while (dr > Math.PI) dr -= 6.2832; while (dr < -Math.PI) dr += 6.2832; A.turn += (clamp(dr / dt, -8, 8) - A.turn) * damp(8, dt); A.x = G.x; A.y = G.y; A.z = G.z; A.ry = g.rotation.y;
  { const m = Math.hypot(dx, dz) || 1, on = m > .004; A.fd = (A.fd == null ? 1 : A.fd) + ((on ? (dx * Math.sin(g.rotation.y) + dz * Math.cos(g.rotation.y)) / m : 1) - (A.fd == null ? 1 : A.fd)) * damp(10, dt); A.sd = (A.sd || 0) + ((on ? (dx * Math.cos(g.rotation.y) - dz * Math.sin(g.rotation.y)) / m : 0) - (A.sd || 0)) * damp(10, dt); }      // which way the feet go: forwards, back, sideways
  const airy = st === 'air' || st === 'glide' || st === 'slide' || st === 'hang'; if (!airy && (A.prev === 'air' || A.prev === 'glide') && A.t <= dt * 1.5) A.lv = clamp(-vy0 / 9, .25, 1.5) * 5.5;
  A.lv += (-A.land * 160 - A.lv * 15) * dt; A.land = clamp(A.land + A.lv * dt, -.12, 1);              // landing: a damped spring squashes the body
  const k = damp(15, dt), walk = st === 'walk' || st === 'run' || st === 'carry', ground = walk || ['lift', 'grab', 'idle', 'saw', 'pull', 'haul', 'punch', 'swing', 'thrust', 'throw', 'wave', 'cheer', 'point', 'dance', 'draw', 'cock', 'eat', 'drink', 'heal', 'hammer', 'flare'].includes(st) || (st === 'idle');
  animFace(g, st, dt, A, u.tired); const tired = u.tired ? 1 : 0, cs = Math.cos(g.rotation.y), sn = Math.sin(g.rotation.y); u.ph += dt * (walk ? clamp(A.spd * 3.1, 4, 21) : st === 'swim' ? 5.5 : st === 'haul' ? 5 : st === 'saw' ? 8 : 1.6 + tired);
  const ph = u.ph, s = Math.sin(ph), c = Math.cos(ph), br = Math.sin(GFX.t * (1.7 + tired * 3) + u.ph * .02);
  let bx = 0, bz = 0, ox = 0, oy = 0, oz = 0, hy = u.hipY, hx = 0, hr = [0, 0, 0], tr = [.02 + br * .015, 0, 0], hd = [0, 0, 0], aL = [.04, 0, -.12], aR = [.04, 0, .12], fL = -.22, fR = -.22, LL = null, LR = null;
  const lk = u.look || [0, 0]; hd[1] = clamp(lk[0], -1.1, 1.1); hd[0] = clamp(lk[1], -.6, .6);
  const act = Math.min(1, A.t / .36), wind = sstep(0, .34, act), hit = sstep(.34, .62, act), rec = sstep(.7, 1, act);
  if (walk) {
    const run = st === 'run', W = clamp(A.spd / (run ? 6.5 : 3.6), .15, 1.15);
    bx = (run ? .2 : .06) * W; bz = clamp(-A.turn * A.spd * .012, -.2, .2); hy += -.035 - .02 * W + Math.abs(c) * (run ? .075 : .035) * W; hx = -s * .022;
    hr = [0, s * .16 * W, c * .05 * W]; tr = [.03 + (run ? .07 : 0), -s * .3 * W, -c * .05 * W]; hd[1] += s * .14 * W; hd[0] -= bx * .6;
    aL = [s * (run ? .95 : .55) * W, 0, run ? -.2 : -.12]; aR = [-s * (run ? .95 : .55) * W, 0, run ? .2 : .12]; fL = (run ? -1.35 : -.35) - Math.max(0, -s) * .45 * W; fR = (run ? -1.35 : -.35) - Math.max(0, s) * .45 * W;
    if (st === 'carry') { const sd = u.logArm === 'armR' ? 1 : -1; tr[1] *= .35; bz += sd * .05; hd[2] = sd * .24; hy -= .035; hr[2] *= 1.6; }
  } else if (st === 'climb' || st === 'tree') { const T = st === 'tree' && trunkOf(u, G); if (T) trunkPose(g, u, A, T, dt, moving, tired, k); else climbPose(g, u, A, st, dt, moving, tired, k); return; }
  else if (st === 'air') {
    const f = sstep(-2, -11, A.vy), up = sstep(1, 6, A.vy), fl = Math.sin(GFX.t * 13), fc = Math.cos(GFX.t * 13);
    bx = .1 * up - .12 * f; aL = [lerp(-.9, -2.2, f) - up * .5 + fl * .55 * f, 0, -.75 - f * .5]; aR = [lerp(-.9, -2.2, f) - up * .5 - fl * .55 * f, 0, .75 + f * .5]; fL = fR = -.55;
    LL = [lerp(-1.15, -.35, f) + fc * .45 * f, lerp(1.35, .7, f)]; LR = [lerp(-.2, -.1, f) - fc * .45 * f, lerp(.95, .7, f)]; tr[0] = .12 - f * .2; hd[0] += f * .3;
  } else if (st === 'hang') {                    // on a rope: body follows the rope, legs trail behind the swing
    const an = u.anchor, t = GFX.t; if (an) { const ax = an[0] - G.x, ay = Math.max(.6, an[1] - G.y - 1.4), az = an[2] - G.z, f = ax * sn + az * cs, r = ax * cs - az * sn, m = .75; bx = clamp(Math.atan2(f, ay) * m, -.8, .8); bz = clamp(-Math.atan2(r, ay) * m, -.8, .8); oz = -Math.sin(bx) * 1.5; ox = Math.sin(bz) * 1.5; oy = 1.5 * (1 - Math.cos(bx) * Math.cos(bz)); }      // tilt around the hands, not the feet
    A.hf = (A.hf || 0) + ((dx * sn + dz * cs) / dt - (A.hf || 0)) * damp(6, dt); const kick = clamp(A.hf * .1, -.6, .6), w = Math.sin(t * 2.3) * .08;
    LL = [-.55 - kick + w, .85 + Math.abs(kick) * .5]; LR = [-.15 - kick - w, .5 + Math.abs(kick) * .4]; aL = [-2.95, 0, .12]; aR = [-2.95, 0, -.12]; fL = -.35; fR = -.2; hd[0] -= .2; tr[0] = .06;
    if (moving && Math.abs(A.vy) > .6 && u.heldType !== 'hook') { const q = Math.sin(t * 8); aL[0] += q * .22; aR[0] -= q * .22; fL -= .5 + q * .4; fR -= .5 - q * .4; }
  } else if (st === 'glide') { const sw = Math.sin(GFX.t * 1.7) * .08; bz = clamp(-A.turn * .12, -.4, .4) + sw; bx = .22; aL = [-2.85, 0, -.3]; aR = [-2.85, 0, .3]; fL = fR = -.35; LL = [.25 + sw, .5]; LR = [.1 - sw, .35]; hd[0] += .15; }
  else if (st === 'slide') { bx = -.75; aL = [-2.4 + Math.sin(GFX.t * 15) * .4, 0, -.7]; aR = [-2.2 - Math.sin(GFX.t * 15) * .4, 0, .7]; fL = fR = -.6; LL = [-.8, .5]; LR = [-.4, .9]; hd[0] += .35; oy = .12; }
  else if (st === 'lift') { const q = sstep(.05, .35, A.t), tug = Math.max(0, Math.sin(A.t * 3.4)) * .06; bx = .32 * q; hy -= .27 * q - tug; tr = [.5 * q, 0, 0]; hd[0] -= .55 * q; oz = -.22 * q; fL = fR = -.3; }
  else if (st === 'grab') { const q = Math.sin(clamp(A.t / .44, 0, 1) * Math.PI); bx = .34 * q; hy -= .2 * q; tr = [.62 * q, .3 * q, 0]; aR = [-1.15 * q, 0, .02]; fR = -.25; aL = [.35 * q, 0, -.3 * q]; hd[0] -= .25 * q; oz = -.08 * q; }
  else if (st === 'saw') { bx = .22; tr = [.28 + s * .1, s * .12, 0]; aL = [-1.15 + s * .35, 0, .12]; aR = [-1.15 + s * .35, 0, -.12]; fL = fR = -.75 - s * .5; hy -= .06; hx = 0; hd[0] -= .1; }
  else if (st === 'ko') { bx = -1.5; oy = .2; hd = [.1, .5, .15]; aL = [-.3, 0, -1.35]; aR = [-.6, 0, 1.1]; fL = -.3; fR = -.7; LL = [-.15, .3]; LR = [.05, .12]; tr = [br * .02, 0, 0]; }
  else if (st === 'swim') { bx = 1.22; bz = s * .22; oy = .82 + Math.sin(GFX.t * 2) * .05; aL = [-ph, 0, -.25]; aR = [-ph - Math.PI, 0, .25]; fL = -.35 - Math.max(0, s) * .5; fR = -.35 - Math.max(0, -s) * .5; const f = Math.sin(ph * 2.2) * .32; LL = [f, .25]; LR = [-f, .25]; hd = [-.75, -s * .25, 0]; }
  else if (st === 'sit') { hy = u.hipY - .37; LL = [-1.5, 1.45]; LR = [-1.42, 1.2]; tr = [.14 + br * .02, 0, 0]; const warm = .5 + .5 * Math.sin(GFX.t * .4); aL = [-.75 - warm * .35, 0, -.05]; aR = [-.75 - warm * .35, 0, .05]; fL = fR = -.7 + warm * .35; hd[1] += Math.sin(GFX.t * .33 + u.hipY * 9) * .35; }
  else if (st === 'pull') { bx = .3; tr[0] = .35; aL = [-1.7, 0, .05]; aR = [-1.7, 0, -.05]; fL = fR = -.25 - Math.abs(s) * .3; hy -= .1; }
  else if (st === 'haul') { bx = -.24 - s * .06; tr = [.12, s * .18, 0]; hy -= .1; hd[0] += .15; }                                         // hands are solved on the rope below
  else if (st === 'punch') { tr = [.12 + hit * .16, lerp(-.5 * wind, .65, hit) * (1 - rec), 0]; aR = [lerp(.7 * wind, -1.65, hit) * (1 - rec * .7), 0, .1]; fR = lerp(-1.9 * wind, -.08, hit); aL = [-.75, 0, .05]; fL = -1.75; hy -= .05; bx = .12 * hit; }
  else if (st === 'swing') { tr = [lerp(-.15 * wind, .32, hit), lerp(.65 * wind, -.7, hit) * (1 - rec), 0]; aR = [lerp(-2.9 * wind, -.75, hit), lerp(0, .5, hit), lerp(.5 * wind, -.35, hit)]; fR = lerp(-1.1 * wind, -.15, hit); aL = [lerp(-1.6 * wind, -.3, hit), 0, -.3]; fL = -.7; hy -= .07 * hit; bx = .14 * hit; }
  else if (st === 'thrust') { tr = [.1 + hit * .2, lerp(-.75 * wind, .6, hit) * (1 - rec), 0]; aR = [lerp(.45 * wind, -1.55, hit), 0, .06]; fR = lerp(-1.75 * wind, -.05, hit); aL = [lerp(-1.2, -.5, hit), 0, -.1]; fL = -1; hy -= .08 * hit; bx = .2 * hit; oz = .14 * hit * (1 - rec); }
  else if (st === 'throw') { tr = [lerp(-.25 * wind, .35, hit) * (1 - rec), lerp(-.6 * wind, .5, hit) * (1 - rec), 0]; aR = [lerp(-3.4 * wind, -.9, hit), 0, .2]; fR = lerp(-1.5 * wind, -.1, hit); aL = [lerp(-1.5 * wind, .4, hit), 0, -.15]; fL = -.3; bx = .1 * hit; }
  else if (st === 'draw') { tr = [.02, .55, 0]; hd[1] -= .45; const p_ = clamp(-lk[1], -.6, .8); aR = [-1.55 - p_, -.5, -.05]; fR = -.05; aL = [-1.35 - p_, .35, .5]; fL = -1.75 - sstep(0, .7, A.t) * .5; hy -= .04; }
  else if (st === 'cock') { tr = [-.14, -.55, 0]; hd[1] += .4; aR = [-3.0, 0, .35]; fR = -1.25; aL = [-1.35, 0, -.1]; fL = -.2; hy -= .04; }
  else if (st === 'eat' || st === 'drink') { const b = Math.abs(Math.sin(A.t * 9.8)); aR = [-1.25, 0, -.38]; fR = -1.95 - b * .12; hd[0] = st === 'drink' ? -.42 : .06 + b * .1; tr[0] = st === 'drink' ? -.1 : .06; aL = [-.35, 0, -.08]; fL = -1; }
  else if (st === 'heal') { const b = Math.sin(A.t * 9); aR = [-.95 + b * .12, 0, -.32]; aL = [-.95 - b * .12, 0, .32]; fR = fL = -1.35; hd[0] = .4; tr[0] = .2; hy -= .05; }
  else if (st === 'hammer') { const b = Math.abs(Math.sin(A.t * 9.8)); aR = [-2.1 + b * .8, 0, .1]; fR = -.9; aL = [-1.5, 0, 0]; fL = -.4; }
  else if (st === 'flare') { aR = [-2.95, 0, .1]; fR = -.1; hd[0] -= .35; }
  else if (st === 'wave') { aR = [-2.6, 0, .75 + Math.sin(GFX.t * 9) * .32]; fR = -.3; hr[2] = .05; tr[2] = -.07; hd[2] = .1; hd[0] -= .1; }
  else if (st === 'cheer') { const j = Math.abs(Math.sin(GFX.t * 7)); oy = j * .22; aL = [-2.9, 0, -.35 - j * .2]; aR = [-2.9, 0, .35 + j * .2]; fL = fR = -.25 - j * .4; hd[0] -= .25; }
  else if (st === 'point') { aR = [-1.55 + hd[0], hd[1] * .4, -.02]; fR = -.02; aL = [.1, 0, -.35]; fL = -1.5; tr[1] = .12; }
  else if (st === 'dance') { const b = GFX.t * 8, q = Math.sin(b); hx = q * .07; hy += -.04 - Math.abs(Math.cos(b)) * .03; hr = [0, q * .25, q * .14]; tr = [.05, -q * .3, -q * .12]; aL = [-1.5 + q * .9, 0, -.4]; aR = [-1.5 - q * .9, 0, .4]; fL = fR = -1.3; hd[2] = q * .12; hd[0] += Math.abs(Math.cos(b)) * .15; }
  else {                                         // idle: breathing, weight moving from leg to leg, a look around now and then
    A.idle += dt; const w = Math.sin(GFX.t * .55 + u.hipY * 40 + A.w), q = A.idle % 11; hx = w * .03; hr[2] = -w * .035; tr[2] = w * .03; tr[0] += tired * .22; hy -= .012 + (br + 1) * .004;
    aL = [.03 + br * .02, 0, -.11 - br * .012]; aR = [.03 + br * .02, 0, .11 + br * .012]; hd[1] += Math.sin(GFX.t * .37) * .12;
    if (tired) { aL = [-.55, 0, -.05]; aR = [-.55, 0, .05]; fL = fR = -.25; hd[0] += .15; hy -= .05; }
    else if (q > 7 && q < 8.6 && !u.heldType) { const f = sstep(7, 7.4, q) * (1 - sstep(8.2, 8.6, q)); aL = [lerp(aL[0], -2.95, f), 0, -.2]; aR = [lerp(aR[0], -2.95, f), 0, .2]; fL = fR = lerp(-.22, -.5, f); tr[0] -= .16 * f; hd[0] -= .25 * f; }
  }
  if (u.heldType && ['idle', 'walk', 'run'].includes(st)) { const f = st === 'run' ? .35 : 1; aR = [lerp(aR[0], -.35 + (walk ? s * -.12 : br * .02), f), 0, .1]; fR = lerp(fR, -1.05, f); }      // carry the held thing in front, not dangling
  if (u.held && u.heldType === 'spear') u.held.rotation.x += ((st === 'thrust' ? 2.9 : 1.45) - u.held.rotation.x) * damp(26, dt);
  if (st !== 'idle') A.idle = 0;
  hy -= Math.max(0, A.land) * .15; tr[0] += A.land * .35; bx += A.land * .12; const B = u.body, kb = damp(11, dt);
  _iu.set(bx, 0, bz); B.quaternion.slerp(_iq.setFromEuler(_iu), kb); B.position.y += (oy - B.position.y) * damp(st === 'cheer' ? 40 : 14, dt); B.position.z += (oz - B.position.z) * kb; B.position.x += (ox - B.position.x) * kb;
  p.hips.position.y += (hy - p.hips.position.y) * damp(22, dt); p.hips.position.x += (hx - p.hips.position.x) * k; const bs = 1 + br * .008; p.torso.scale.set(1, 1, bs);
  poseQ(p.hips, hr[0], hr[1], hr[2], k); poseQ(p.torso, tr[0], tr[1], tr[2], k); poseQ(p.head, hd[0], hd[1], hd[2], damp(9, dt));
  const ka = act < 1 && A.t < .4 && ['punch', 'swing', 'thrust', 'throw'].includes(st) ? damp(34, dt) : k;
  poseQ(p.armL, aL[0], aL[1], aL[2], ka); poseQ(p.armR, aR[0], aR[1], aR[2], ka); poseQ(p.foreL, fL, 0, 0, ka); poseQ(p.foreR, fR, 0, 0, ka);
  if (LL) { poseQ(p.legL, LL[0], 0, -.05, k); poseQ(p.legR, LR[0], 0, .05, k); poseQ(p.shinL, LL[1], 0, 0, k); poseQ(p.shinR, LR[1], 0, 0, k); if (st !== 'hang') return; }
  if (st === 'hang' && u.anchor) {               // both hands really close on the rope
    g.updateMatrixWorld(true); _it.set(G.x + sn * .2, G.y + 1.53, G.z + cs * .2); _hn.set(u.anchor[0], u.anchor[1], u.anchor[2]).sub(_it).normalize(); const gun = u.heldType === 'hook', q = moving && Math.abs(A.vy) > .5 && !gun ? Math.sin(GFX.t * 8) * .07 : 0;
    for (let i = 0; i < 2; i++) { _hw.copy(_it).addScaledVector(_hn, gun ? -.06 : (i ? -.09 : .05) + (i ? q : -q)); _hp.set(cs * (i ? .9 : -.9), -.5, -sn * (i ? .9 : -.9)); ik2(i ? p.armR : p.armL, i ? p.foreR : p.foreL, ARM, _hw, -1, _hp, damp(24, dt)); }
  }
  if (u.log) armsOnLog(g, u, st, dt); else if (st !== 'eat' && st !== 'drink' && st !== 'ko') armsClear(g, p, dt);
  if (!ground) return;
  // ---- feet on the ground
  g.updateMatrixWorld(true); _hp.set(sn, .15, cs);
  const run = st === 'run', stF = run ? .4 : .58, S = run ? .62 : .46, W = walk ? clamp(A.spd / (run ? 6.5 : 3.6), .1, 1.1) : 0;
  const wide = { lift: .1, saw: .24, haul: .3, pull: .2, thrust: .34, swing: .28, punch: .22, throw: .3 }[st] || 0;
  for (let i = 0; i < 2; i++) {
    const sd = i ? 1 : -1; let lx = sd * .135 + (walk ? 0 : hx * .2), lz = wide * -sd * .55, ly = 0;
    if (walk) { let t = ph / 6.2832 + (i ? .5 : 0) + .25; t -= Math.floor(t); if (t < stF) lz = S * W * (.5 - t / stF); else { const q = (t - stF) / (1 - stF), e = q * q * (3 - 2 * q); lz = S * W * (e - .5); ly = Math.sin(Math.PI * q) * (run ? .2 : .1) * W + (run ? (1 - q) * .1 * W : 0); } if (Math.abs(A.sd) > .25 || A.fd < .6) { lx += lz * A.sd * .8; lz *= A.fd; } }
    if (st === 'dance' && Math.sin(GFX.t * 8) * sd > .3) ly = .05; if (st === 'cheer') ly = B.position.y * .8;
    _hw.set(G.x + lx * cs + lz * sn, 0, G.z - lx * sn + lz * cs); const gy = groundAt(_hw.x, _hw.z) - G.y; _hw.y = G.y + clamp(gy, -.2, .24) + ly;
    ik2(i ? p.legR : p.legL, i ? p.shinR : p.shinL, LEG, _hw, 1, _hp, walk ? damp(40, dt) : damp(20, dt));
  }
  if (st === 'haul' && u.aim) {                  // hand over hand along the rope
    g.updateMatrixWorld(true); _it.copy(u.aim).sub(_ib.set(G.x, G.y + .95, G.z)).normalize(); const o = _hn.set(G.x, G.y + .95, G.z); const base = o.clone();
    for (let i = 0; i < 2; i++) { let t = ph / 6.2832 + i * .5; t -= Math.floor(t); const r = t < .62 ? lerp(.5, .16, t / .62) : lerp(.16, .5, sstep(.62, 1, t)), lift = t < .62 ? 0 : Math.sin((t - .62) / .38 * Math.PI) * .1; _hw.copy(base).addScaledVector(_it, r); _hw.y += lift; _hp.set(cs * (i ? .5 : -.5), -1, -sn * (i ? .5 : -.5)); ik2(i ? p.armR : p.armL, i ? p.foreR : p.foreL, ARM, _hw, -1, _hp, damp(26, dt)); }
  }
}
// ---- climbing rock. The wall is described in climber's axes: a - to the side, b - up along the rock, n - straight out of it.
// Every limb holds one spot of the real rock while the body moves, then swings to the next: hand and opposite foot together.
const ROCK_STEP = .74, ROCK_AIR = .36, ARM_S = 1.34, ARM_L = [ARM[0] * ARM_S, ARM[1] * ARM_S], ROCK_GAIT = { armL: 0, legR: .08, armR: .5, legL: .58 }, _rf = { rx: 0, rz: 0, gx: 0, gz: 0, ca: 0, sa: 1 }, _rj = {}, _rk = new THREE.Vector3();
function rockAt(G, a, b) {                       // how far the rock sticks out (+) or sinks in (-) at a,b from the flat plane through the feet
  const F = _rf, X = G.x + F.rx * a + F.gx * F.ca * b, Y = G.y + F.sa * b, Z = G.z + F.rz * a + F.gz * F.ca * b, f = t => Y + F.ca * t - getH(X - F.gx * F.sa * t, Z - F.gz * F.sa * t);
  let t0 = 0, f0 = f(0); const dir = f0 > 0 ? -1 : 1; for (let i = 0; i < 9; i++) { const t1 = t0 + dir * .1, f1 = f(t1); if (f1 * dir > 0) { const m = t0 + (t1 - t0) * Math.abs(f0) / (Math.abs(f0) + Math.abs(f1) + 1e-6); return m; } t0 = t1; f0 = f1; } return t0;
}
function rockPt(G, a, b, n, o) { const F = _rf; return o.set(G.x + F.rx * a + F.gx * (F.ca * b - F.sa * n), G.y + F.sa * b + F.ca * n, G.z + F.rz * a + F.gz * (F.ca * b - F.sa * n)); }
function rockLoc(G, v, o) { const F = _rf, x = v.x - G.x, y = v.y - G.y, z = v.z - G.z, h = x * F.gx + z * F.gz; o.a = x * F.rx + z * F.rz; o.b = h * F.ca + y * F.sa; o.n = -h * F.sa + y * F.ca; return o; }
function climbPose(g, u, A, st, dt, moving, tired, k) {
  if (A.hk !== 1) { A.hk = 1; A.hold = {}; }      // holds on a trunk and on rock are different things
  const p = u.p, G = g.position, B = u.body, F = _rf, sl = slopeAt(G.x, G.z); let gx = Math.sin(g.rotation.y), gz = Math.cos(g.rotation.y); if (sl.ang > .2) { gx = sl.gx; gz = sl.gz; }
  A.ang = A.ang == null || A.t <= dt * 1.5 ? clamp(sl.ang, .3, 1.5) : A.ang + (clamp(sl.ang, .3, 1.5) - A.ang) * damp(9, dt);
  F.gx = gx; F.gz = gz; F.rx = -gz; F.rz = gx; F.ca = Math.cos(A.ang); F.sa = Math.sin(A.ang);
  // ---- how fast and which way along the rock
  if (A.cx == null || A.t <= dt * 1.5) { A.cx = G.x; A.cy = G.y; A.cz = G.z; A.cu = A.cs = 0; } const dX = G.x - A.cx, dY = G.y - A.cy, dZ = G.z - A.cz, du = (dX * gx + dZ * gz) * F.ca + dY * F.sa, da = dX * F.rx + dZ * F.rz; A.cx = G.x; A.cy = G.y; A.cz = G.z;
  A.cu += (clamp(du / dt, -8, 8) - A.cu) * damp(11, dt); A.cs += (clamp(da / dt, -5, 5) - A.cs) * damp(11, dt); const v = Math.hypot(A.cu, A.cs), dash = A.cu > 3.6; A.P = (A.P || 0) + Math.min(.2, Math.hypot(du, da)) / ROCK_STEP;
  const uu = v > .15 ? A.cu / v : 0, us = v > .15 ? A.cs / v : 0, lead = v > .15 ? ROCK_STEP * (1 - ROCK_AIR) * .5 : 0, dur = clamp(ROCK_STEP * ROCK_AIR / Math.max(v, .1), .13, .34); A.dw = (A.dw || 0) + ((v < .15 ? 1 : 0) - (A.dw || 0)) * damp(3, dt);
  // ---- body follows the rock in front of it: bends over an edge, leans back under a bulge
  const t1 = rockAt(G, 0, .1), t2 = rockAt(G, 0, .7), t3 = rockAt(G, 0, 1.2), tl = clamp(Math.PI / 2 - A.ang - Math.atan((t3 - t1) / 1.1), -.12, 1.25), kb = damp(10, dt); A.tl = A.tl == null || A.t <= dt * 1.5 ? tl * .6 : A.tl + (tl - A.tl) * damp(7, dt);
  const hL = A.hold.armL, hR = A.hold.armR, bias = dash ? 0 : (hL && hL.t < 1 ? -1 : 0) + (hR && hR.t < 1 ? 1 : 0); A.sw = (A.sw || 0) + (bias - (A.sw || 0)) * damp(9, dt);
  const sw = A.sw, br = Math.sin(GFX.t * (1.9 + tired * 4)), sh = tired ? Math.sin(GFX.t * 34) * .02 : 0, pull = v > .15 ? Math.cos(A.P * Math.PI * 4) * .03 : br * .007, side = clamp(A.cs * .09, -.16, .16);
  if (A.out == null || A.t <= dt * 1.5) A.out = .2;
  _iu.set(A.tl * .5, 0, sw * .07 + side + sh); B.quaternion.slerp(_iq.setFromEuler(_iu), kb); B.position.x += (-sw * .05 - B.position.x) * kb; B.position.y += (A.out * F.ca - .02 - B.position.y) * kb; B.position.z += (-A.out * F.sa - B.position.z) * kb;
  p.hips.position.y += (u.hipY - .05 + pull - A.dw * .03 - p.hips.position.y) * k; p.hips.position.x += (sw * .045 - p.hips.position.x) * k; p.torso.scale.set(1, 1, 1 + br * .008);
  poseQ(p.hips, A.tl * .12, sw * .2, sw * .16, k); poseQ(p.torso, A.tl * .28 - .06 - A.dw * .05 + br * .014 - (dash ? .12 : 0), -sw * .32, -sw * .2, k);
  const lk = u.look || [0, 0], climbUp = clamp(A.cu, -1, 1); poseQ(p.head, clamp(-.1 - A.tl * .45 - Math.max(0, climbUp) * .22 + Math.max(0, -climbUp) * .3 + lk[1] * .5, -.75, .5), clamp(lk[0] + sw * .2 - clamp(A.cs, -1, 1) * .4, -.95, .95), -sw * .06, damp(8, dt));
  p.armL.scale.setScalar(ARM_S); p.armR.scale.setScalar(ARM_S); g.updateMatrixWorld(true);
  // keep chest, face and hips clear of the rock, but close to it
  { let e = 9; for (const [q, y, w] of [[p.torso, .28, .25], [p.head, .22, .3], [p.hips, 0, .19]]) { rockLoc(G, _rk.set(0, y, 0).applyMatrix4(q.matrixWorld), _rj); e = Math.min(e, _rj.n - rockAt(G, _rj.a, _rj.b) - w); } A.out = clamp(A.out - clamp(e, -.3, .3) * damp(9, dt), -.1, .85); }
  // ---- limbs
  const rope = ropeNear(G.x, G.z, true); let ra = null; if (rope && rope.x != null) ra = clamp((rope.x - G.x) * F.rx + (rope.z - G.z) * F.rz, -.4, .4);
  for (const n of LIMB) {
    const arm = n[0] === 'a', L_ = n[3] === 'L', o = L_ ? 1 : -1, J = p[n], gap = arm ? .04 : .055; rockLoc(G, _rk.setFromMatrixPosition(J.matrixWorld), _rj); const ja = _rj.a, jb = _rj.b, jd = _rj.n - rockAt(G, _rj.a, _rj.b + (arm ? .3 : -.25));
    let H = A.hold[n]; const cyc = Math.floor(A.P + ROCK_GAIT[n]), man = arm && A.man && A.man.n === n ? A.man : null;
    // arms: from just under the chin to as high as they go; legs: from stretched to a high step with the knee out
    const top = arm ? jb + Math.sqrt(Math.max(.05, .73 * .73 - jd * jd - .006)) : jb - .1, mid = arm ? top - .25 : jb - .32, rest = arm ? (L_ ? .2 : -.12) : (L_ ? -.15 : .06);
    let ga = (arm && ra != null ? ra + o * .03 : ja + o * (arm ? .09 : .12)) + us * lead, gb = mid + (v > .15 ? uu * lead : rest); if (dash) gb = arm ? top : jb - .42; if (man) { gb = mid + man.up * .27; ga += man.lat * .24; }
    if (!H) { const b0 = mid + rest, n0 = rockAt(G, ga, b0); H = A.hold[n] = { p: rockPt(G, ga, b0, n0, new THREE.Vector3()), f: new THREE.Vector3(), t: 1, c: cyc }; H.f.copy(H.p); }
    rockLoc(G, H.p, _rj); const ea = _rj.a - ja - o * (arm ? .09 : .12), eb = _rj.b - mid;
    if (H.t >= 1 && (man && !man.on || H.c !== cyc && v > .15 || dash || eb > .33 || eb < -.36 || Math.abs(ea) > .34)) { H.c = cyc; H.f.copy(H.p); H.t = 0; if (man) man.on = 1; }
    let lift = 0; if (H.t < 1) {
      H.t = Math.min(1, H.t + dt / (man ? .19 : dash ? .1 : dur)); const e = sstep(0, 1, H.t); rockPt(G, ga, gb, rockAt(G, ga, gb), _rk); H.p.lerpVectors(H.f, _rk, e); lift = Math.sin(H.t * Math.PI) * (arm ? .13 : .1);
      if (H.t >= 1) { if (man) A.man = null; if (g === ME.g && v > .2 && !(arm && FP()) && (arm || Math.random() < .5)) dust(H.p.x, H.p.y, H.p.z, arm ? 2 : 3, dustColor(H.p.x, H.p.z), { s: .07, sp: .35, up: -.4, life: .55, a: .55 }); }
    }
    const off = gap + lift; _hw.set(H.p.x - F.gx * F.sa * off, H.p.y + F.ca * off, H.p.z - F.gz * F.sa * off);
    if (arm) _hp.set(F.rx * o * .75 - gx * .4, -.75, F.rz * o * .75 - gz * .4); else _hp.set(F.rx * o * 1.15 + gx * F.ca * .5, F.sa * .55, F.rz * o * 1.15 + gz * F.ca * .5);
    ik2(J, p[(arm ? 'fore' : 'shin') + n[3]], arm ? ARM_L : LEG, _hw, arm ? -1 : 1, _hp, A.t < .3 ? damp(16, dt) : damp(42, dt));
  }
}

// ---- climbing a trunk: arms round it, knees out, soles on the bark. A limb holds one spot while the body rises, then reaches for the next.
// Fast way down = a slide with everything wrapped round the trunk.
const _tk1 = {}, _tk2 = {}, _tk3 = {}, _sh = new THREE.Vector3(), STRIDE = .62, REACH = .32, GAIT = { armL: 0, legR: .1, armR: .5, legL: .6 };
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
function lookTrunk() { return { n: 'lookout', x: L.lookout.x, z: L.lookout.z, y: L.lookout.y - .2, s: 1, ry: 0, h: 14, r: .96, c: LOOK_K }; }
function trunkOf(u, G) { return u.trunk || (dist2(G.x, G.z, L.lookout.x, L.lookout.z) < 2.6 ? lookTrunk() : trunkNear(G.x, G.z, G.y, 2.2)); }
// how far round the trunk a limb gets: lat - joint to the side, dep - joint to the trunk's middle, len - reach
function wrapFor(R, lat, dep, len, wide, side) { const top = Math.min(wide, Math.asin(Math.min(1, side / R))); for (let w = top; w > .12; w -= .06) if (Math.hypot(R * Math.sin(w) - lat, dep - R * Math.cos(w)) <= len) return w; return .12; }
function trunkPose(g, u, A, T, dt, moving, tired, k) {
  if (A.hk !== 2) { A.hk = 2; A.hold = {}; }      // holds on a trunk and on rock are different things
  const p = u.p, G = g.position, B = u.body, gx = Math.sin(g.rotation.y), gz = Math.cos(g.rotation.y), rx = -gz, rz = gx, h = G.y - T.y; trunkAt(T, h + .1, _tk1); trunkAt(T, h + 1.3, _tk2);
  const a0 = Math.atan2(G.x - _tk1.x, G.z - _tk1.z), lx = (_tk2.x - _tk1.x) / 1.2, lz = (_tk2.z - _tk1.z) / 1.2, lf = Math.atan(lx * gx + lz * gz), ls = Math.atan(lx * rx + lz * rz);
  let dh = A.th == null ? 0 : h - A.th, da = A.ta == null ? 0 : wrapA(a0 - A.ta); if (Math.abs(dh) > 1 || Math.abs(da) > 1) dh = da = 0; A.th = h; A.ta = a0; const arc = da * (_tk1.r + TRUNK_GAP);
  A.uh = (A.uh || 0) + (clamp(dh / dt, -6, 6) - (A.uh || 0)) * damp(10, dt); A.ua = (A.ua || 0) + (clamp(arc / dt, -4, 4) - (A.ua || 0)) * damp(10, dt); const v = Math.hypot(A.uh, A.ua);
  const slide = A.uh < -1.9; A.sl = (A.sl || 0) + ((slide ? 1 : 0) - (A.sl || 0)) * damp(9, dt); if (!slide) A.P = (A.P || 0) + Math.hypot(dh, arc) / STRIDE;
  const uh = v > .1 ? A.uh / v : 0, ua = v > .1 ? A.ua / v : 0, lead = v > .1 ? STRIDE * (1 - REACH) * .5 : 0, dur = clamp(STRIDE * REACH / Math.max(v, .1), .12, .34), sl = A.sl;
  // ---- body: along the trunk, leaning back on the arms, rolling towards the arm that holds
  const hL = A.hold.armL, hR = A.hold.armR, bias = sl > .5 ? 0 : (hL && hL.t < 1 ? -1 : 0) + (hR && hR.t < 1 ? 1 : 0); A.sw = (A.sw || 0) + (bias - (A.sw || 0)) * damp(8, dt);
  const sw = A.sw, br = Math.sin(GFX.t * (2 + tired * 4)), shake = tired ? Math.sin(GFX.t * 34) * .02 : sl * Math.sin(GFX.t * 41) * .012, kb = damp(12, dt), push = v > .15 && sl < .5 ? Math.cos(A.P * Math.PI * 4) * .022 : br * .006;
  _iu.set(lf - .02 * (1 - sl), 0, ls + sw * .05 + shake); B.quaternion.slerp(_iq.setFromEuler(_iu), kb); B.position.x += (-sw * .035 - B.position.x) * kb; B.position.y += (.02 - B.position.y) * kb; B.position.z += (-.02 * (1 - sl) - B.position.z) * kb;
  p.hips.position.y += (u.hipY + push - .03 * sl - p.hips.position.y) * k; p.hips.position.x += (sw * .03 - p.hips.position.x) * k; p.torso.scale.set(1, 1, 1 + br * .008);
  poseQ(p.hips, .12, sw * .1, sw * .1, k); poseQ(p.torso, -.08 + br * .012 + sl * .06, -sw * .2, -sw * .16, k);
  const lk = u.look || [0, 0], up = clamp(A.uh, -1, 1); poseQ(p.head, clamp(-.12 - Math.max(0, up) * .2 + sl * .08 + lk[1] * .5, -.6, .5), clamp(lk[0] + sw * .15 + sl * .55, -1, 1), sw * .05, damp(8, dt));
  g.updateMatrixWorld(true);
  // ---- limbs
  for (const n of LIMB) {
    const arm = n[0] === 'a', L_ = n[3] === 'L', o = L_ ? 1 : -1, J = p[n], wide = arm ? 1.4 : .95, base = arm ? 1.12 : .14; _sh.setFromMatrixPosition(J.matrixWorld);
    trunkAt(T, _sh.y - T.y, _tk3); const jx = _sh.x - _tk3.x, jz = _sh.z - _tk3.z, lat = Math.abs(jx * rx + jz * rz), dep = -(jx * gx + jz * gz), R0 = _tk3.r + (arm ? .035 : .055);
    const w = wrapFor(R0, lat, dep, arm ? .47 : .38, wide, arm ? .46 : .36), goalH = h + base - (arm ? sl * .06 : -sl * .1) + uh * lead, goalA = a0 + o * w + ua * lead / (_tk1.r + TRUNK_GAP);
    let H = A.hold[n]; const cyc = Math.floor((A.P || 0) + GAIT[n]);
    if (!H) { const d = (GAIT[n] < .3 ? .12 : -.1); H = A.hold[n] = { h: h + base + d, a: a0 + o * w, fh: h + base + d - .25, fa: a0 + o * w * .5, t: 0, c: cyc }; }
    if (sl > .5) { H.h += (goalH - H.h) * damp(25, dt); H.a += wrapA(goalA - H.a) * damp(25, dt); H.t = 1; H.c = cyc; }
    else {
      const eh = H.h - h - base, ea = wrapA(H.a - a0 - o * w); if (H.t >= 1 && (H.c !== cyc || Math.abs(eh) > .34 || Math.abs(ea) > .8)) { H.c = cyc; H.fh = H.h; H.fa = H.a; H.t = 0; }
      if (H.t < 1) { H.t = Math.min(1, H.t + dt / dur); const e = sstep(0, 1, H.t); H.h = lerp(H.fh, goalH, e); H.a = H.fa + wrapA(goalA - H.fa) * e; if (H.t >= 1 && arm && g === ME.g && A.t > .3) { sfx('step'); trunkAt(T, H.h, _tk3); dust(_tk3.x + Math.sin(H.a) * _tk3.r, T.y + H.h, _tk3.z + Math.cos(H.a) * _tk3.r, 2, 0x8a5a34, { s: .05, sp: .4, up: -.3, life: .5, a: .7 }); } }
    }
    trunkAt(T, H.h, _tk3); const off = _tk3.r + (arm ? .035 : .055) + Math.sin(H.t * Math.PI) * (H.t < 1 ? (arm ? .1 : .07) : 0); _hw.set(_tk3.x + Math.sin(H.a) * off, T.y + H.h, _tk3.z + Math.cos(H.a) * off);
    if (arm) _hp.set(rx * o - gx * .35, -.55, rz * o - gz * .35); else _hp.set(rx * o * 1.1 - gx * .1, .35, rz * o * 1.1 - gz * .1);
    ik2(J, p[(arm ? 'fore' : 'shin') + n[3]], arm ? ARM : LEG, _hw, arm ? -1 : 1, _hp, A.t < .35 ? damp(16, dt) : damp(40, dt));
  }
  if (sl > .5 && g === ME.g && Math.random() < dt * 30) { const q = A.hold[Math.random() < .5 ? 'legL' : 'legR']; trunkAt(T, q.h, _tk3); dust(_tk3.x + Math.sin(q.a) * _tk3.r, T.y + q.h, _tk3.z + Math.cos(q.a) * _tk3.r, 2, 0x8a5a34, { s: .07, sp: .6, up: .6, life: .6, a: .7 }); }
}
