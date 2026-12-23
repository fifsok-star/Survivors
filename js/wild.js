// Survivors - animals on the ground: goats, monkeys, crabs, turtles. They walk on their own legs, turn before they go,
// stand flat on slopes and never walk through trees, rocks, people or each other. Local only: every player sees their own animals.
'use strict';
const BEAST = {                                  // r - body radius, sp - walking, run - fleeing, fear - how close people may come, step - metres per full stride, turn - rad/s
  goat: { r: .55, sp: .85, run: 5.2, fear: 6, step: .95, turn: 3.2, len: .3, s: 1, head: ['head'] },
  monkey: { r: .32, sp: .8, run: 4.6, fear: 4, step: .62, turn: 5, len: .14, s: 1.05, head: ['head', 'armL', 'armR', 'tail'] },
  crab: { r: .34, sp: .5, run: 3, fear: 4, step: .3, turn: 6, len: .1, s: .85, head: [] },
  turtle: { r: .46, sp: .22, run: .3, fear: 0, step: .34, turn: .9, len: .28, s: 1, head: [] } };
const beastGeo = {};
function makeBeast(kind) {
  const src = GFX.models[kind], g = new THREE.Group(), body = new THREE.Group(), P = { root: g, body }; g.add(body); const bp = src.children.find(c => c.name === kind + '_body').position;
  for (const c of src.children) {
    const n = c.name.slice(kind.length + 1), key = c.name, geo = beastGeo[key] || (beastGeo[key] = mergeParts(c, false)), m = new THREE.Mesh(geo, vcMat); m.castShadow = kind !== 'crab';
    if (n === 'body') { body.position.copy(c.position); body.add(m); } else if (BEAST[kind].head.includes(n)) { m.position.copy(c.position).sub(bp); body.add(m); P[n] = m; } else { m.position.copy(c.position); g.add(m); P[n] = m; }
    m.userData.p0 = m.position.clone();
  }
  P.y0 = body.position.y; g.scale.setScalar(BEAST[kind].s); return { g, P };
}
function addBeast(kind, x, z, r) {
  const q = freeSpot({ x, z }, BEAST[kind].r + .1, getH(x, z)); x = q.x; z = q.z; if (slopeAt(x, z).ang > .5) return; const b = makeBeast(kind); worldG.add(b.g);
  GFX.animals.push({ kind, wild: true, o: b.g, P: b.P, x, y: getH(x, z), z, hx: x, hz: z, t: r() * 10, ry: r() * 6.28, wr: 0, v: 0, ph: r() * 6, think: r() * 3, mode: 'rest', bx: 0, bz: 0, up: 0 });
}
const angTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
function updateBeast(a, dt, players) {
  const B = BEAST[a.kind], P = a.P, o = a.o; let fx = 0, fz = 0, near = 99;
  for (const p of players) { const d = Math.hypot(p.x - a.x, p.z - a.z); if (d < near && Math.abs((p.y || 0) - a.y) < 5) { near = d; fx = a.x - p.x; fz = a.z - p.z; } }
  // ---- what do I want
  if (a.angry > 0) goatRage(a, dt); if (a.panic > 0) a.panic -= dt; if (a.hurt > 0) { a.hurt -= dt; const q = { x: a.x + (a.kx || 0) * dt * 5, z: a.z + (a.kz || 0) * dt * 5 }; collide(q, B.r * .85, a.y); if (slopeAt(q.x, q.z).ang < .7 && getH(q.x, q.z) > .1) { a.x = q.x; a.z = q.z; } }
  if (a.angry > 0) a.think = 1;
  else if (near < B.fear || a.panic > 0 && near < 25) { a.mode = 'flee'; a.think = .8 + Math.random() * .6; a.wr = Math.atan2(fx, fz) + (a.dodge || 0); }
  else if ((a.think -= dt) <= 0) {
    if (a.mode !== 'rest') { a.mode = 'rest'; a.think = 2 + Math.random() * 5; } else { a.mode = 'walk'; a.think = 1.5 + Math.random() * 3; a.wr = Math.hypot(a.x - a.hx, a.z - a.hz) > 7 ? Math.atan2(a.hx - a.x, a.hz - a.z) : a.ry + (Math.random() - .5) * 3; }
    a.dodge = 0;
  }
  // ---- turn, then go
  const side = a.kind === 'crab' ? 1.571 : 0, off = angTo(a.ry, a.wr), go = a.mode === 'rest' ? 0 : (a.mode === 'flee' ? B.run : a.mode === 'rage' ? B.run * 1.15 : B.sp) * clamp(1.25 - Math.abs(off), .1, 1); if (a.mode !== 'rest') a.ry += clamp(off, -B.turn * dt, B.turn * dt);
  a.v += (go - a.v) * Math.min(1, dt * (go > a.v ? 5 : 8)); let moved = 0;
  if (a.v > .02) {
    const q = { x: a.x + Math.sin(a.ry) * a.v * dt, z: a.z + Math.cos(a.ry) * a.v * dt }, wx = q.x, wz = q.z; beastClear(a, q, B, players); const h = getH(q.x, q.z), far = Math.hypot(q.x - a.hx, q.z - a.hz);
    if (h > .15 && slopeAt(q.x, q.z).ang < .75 && (far < 18 || far < Math.hypot(a.x - a.hx, a.z - a.hz))) {
      moved = Math.hypot(q.x - a.x, q.z - a.z); if (Math.hypot(q.x - wx, q.z - wz) > a.v * dt * .55) { const s = a.turnS || (a.turnS = Math.random() < .5 ? -1 : 1); a.wr += s * dt * 5; a.dodge = clamp((a.dodge || 0) + s * dt * 5, -2, 2); } else a.turnS = 0; a.x = q.x; a.z = q.z;
    } else { a.wr = a.ry + (a.turnS || (a.turnS = Math.random() < .5 ? -1 : 1)) * 1.2; a.dodge = clamp((a.dodge || 0) + a.turnS * dt * 6, -2.4, 2.4); a.v *= .5; }
  } else { const q = { x: a.x, z: a.z }; beastClear(a, q, B, players); a.x += (q.x - a.x) * Math.min(1, dt * 8); a.z += (q.z - a.z) * Math.min(1, dt * 8); }
  a.y = getH(a.x, a.z); a.ph += moved / B.step * 6.2832 / B.s; const w = clamp(a.v / B.sp, 0, 1), run = clamp((a.v - B.sp * 1.6) / (B.run - B.sp), 0, 1), k = Math.min(1, dt * 10), t = a.t, ph = a.ph, S = Math.sin(ph), C = Math.cos(ph), yaw = a.ry + side;
  // ---- stand on the slope
  const sn = Math.sin(yaw), cs = Math.cos(yaw), L_ = B.len, W_ = B.r * .5; a.bx += (clamp(Math.atan2(getH(a.x - sn * L_, a.z - cs * L_) - getH(a.x + sn * L_, a.z + cs * L_), 2 * L_), -.75, .75) - a.bx) * k; a.bz += (clamp(Math.atan2(getH(a.x + cs * W_, a.z - sn * W_) - getH(a.x - cs * W_, a.z + sn * W_), 2 * W_), -.6, .6) - a.bz) * k;
  o.position.set(a.x, a.y, a.z); o.rotation.set(a.bx, yaw, a.bz, 'YXZ'); const R = (m, x, y, z) => { m.rotation.x += (x - m.rotation.x) * k; m.rotation.y += ((y || 0) - m.rotation.y) * k; m.rotation.z += ((z || 0) - m.rotation.z) * k; }, calm = 1 - w, look = Math.sin(t * .5 + a.hx) * .6 * calm;
  if (a.kind === 'goat') {
    const A = .45 * w + .35 * run, f = Math.sin(ph + .5), graze = calm * sstep(.1, .5, Math.sin(t * .42 + a.hz));
    if (run > .4) { P.legFL.rotation.x = S * A; P.legFR.rotation.x = f * A; P.legBL.rotation.x = -C * A; P.legBR.rotation.x = -Math.cos(ph + .5) * A; } else { R(P.legFL, S * A); R(P.legBR, S * A); R(P.legFR, -S * A); R(P.legBL, -S * A); }      // trot, and a gallop when scared
    P.body.position.y = P.y0 + Math.abs(C) * .02 * w + Math.max(0, S) * .1 * run; P.body.rotation.x = S * .12 * run; R(P.head, graze * 1.25 + S * .06 * w - run * .25 + (graze > .8 ? Math.sin(t * 9) * .05 : 0), look * (1 - graze), 0); P.head.position.y = P.head.userData.p0.y - graze * .12;
  } else if (a.kind === 'monkey') {              // sits and scratches when calm, bounds on all fours when it runs
    const s2 = sstep(-.2, .3, Math.sin(t * .35 + a.hx)) * calm, it = Math.sin(t * 11) * .22; a.up += ((run > .15 ? 1 : 0) - a.up) * Math.min(1, dt * 7); const u = a.up;
    P.body.rotation.x += (u * 1.05 + S * .16 * u + .05 - P.body.rotation.x) * k; P.body.position.y += (P.y0 - .11 * calm * (1 - u) + Math.abs(S) * .1 * u + Math.abs(C) * .015 * w - P.body.position.y) * k; const hy = P.body.position.y - P.y0;
    P.legL.position.y = P.legL.userData.p0.y + hy; P.legR.position.y = P.legR.userData.p0.y + hy; R(P.legL, u * S * .95 + (1 - u) * (S * .5 * w - 1.35 * calm), 0, 0); R(P.legR, u * Math.sin(ph + .7) * .95 + (1 - u) * (-S * .5 * w - 1.35 * calm), 0, 0);
    R(P.armL, u * (-1.0 - C * .8) + (1 - u) * (-S * .45 * w - .55 * calm), 0, -.12); R(P.armR, u * (-1.0 - Math.cos(ph + .7) * .8) + (1 - u) * (S * .45 * w - .55 * calm - s2 * (1.75 + it)), 0, .12 + s2 * .35); R(P.head, -u * .95 + s2 * .12, look, s2 * .18); R(P.tail, .1 * Math.sin(t * 1.7) - u * .5, Math.sin(t * 1.3) * .35, 0);
  } else if (a.kind === 'crab') {
    const m = Math.min(1, w); P.legsA.rotation.z = S * .22 * m; P.legsB.rotation.z = -S * .22 * m; P.legsA.position.y = P.legsA.userData.p0.y + Math.max(0, C) * .035 * m; P.legsB.position.y = P.legsB.userData.p0.y + Math.max(0, -C) * .035 * m; P.body.position.y = P.y0 + Math.abs(C) * .012 * m;
    const thr = near < 6 ? 1 : 0, c = Math.sin(t * 6); R(P.clawL, -thr * .75 + c * .1, 0, thr * c * .1); R(P.clawR, -thr * .75 - c * .1, 0, thr * c * .1);
  } else {
    const A = .5 * w, li = (m, q, s) => { m.rotation.y = Math.sin(ph + q) * A * s; m.rotation.z = -Math.max(0, Math.cos(ph + q)) * .3 * w * s; }; li(P.legFL, 0, -1); li(P.legBR, 0, 1); li(P.legFR, Math.PI, 1); li(P.legBL, Math.PI, -1); P.body.position.y = P.y0 + Math.abs(S) * .012 * w; P.body.rotation.z = S * .03 * w;
    const hide = near < 2.2 || a.panic > 0 ? 1 : 0; a.up += (hide - a.up) * Math.min(1, dt * 5); R(P.head, -.1 + Math.sin(t * .8) * .12, look, 0); P.head.position.z = P.head.userData.p0.z - a.up * .2;      // pulls the head in when somebody stands over it
  }
}
function beastClear(a, q, B, players) {          // out of trees, rocks, people and other animals
  collide(q, B.r * .85, a.y);
  for (const p of players) { if (Math.abs((p.y || 0) - a.y) > 1.5) continue; const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), m = B.r + .32; if (d < m && d > 1e-3) { q.x = p.x + dx / d * m; q.z = p.z + dz / d * m; } }
  for (const b of GFX.animals) { if (b === a || !b.wild || Math.abs(b.z - q.z) > 1.3 || Math.abs(b.x - q.x) > 1.3) continue; const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz), m = B.r + BEAST[b.kind].r; if (d < m && d > 1e-3) { q.x = b.x + dx / d * m; q.z = b.z + dz / d * m; } }
  for (const v of SKV) { if (!v.alive || !v.g.visible) continue; const dx = q.x - v.x, dz = q.z - v.z, d = Math.hypot(dx, dz), m = B.r + .6; if (d < m && d > 1e-3) { q.x = v.x + dx / d * m; q.z = v.z + dz / d * m; } }
}
// people are stopped by the bigger animals that cannot get out of the way
function beastBlock(n, y) { for (const a of GFX.animals) { if (!a.wild || !a.o.visible || a.kind === 'crab' || Math.abs(a.y - y) > 1.2) continue; const dx = n.x - a.x, dz = n.z - a.z, d = Math.hypot(dx, dz), m = BEAST[a.kind].r + .26; if (d < m && d > 1e-3) { n.x = a.x + dx / d * m; n.z = a.z + dz / d * m; } } }

// ---------------------------------------------------------------- birds: they stay above cliffs and tree tops, gulls come down to the beach
function addBird(kind, cx, cz, rad, h, sp, r) {
  const o = rig(kind, false); worldG.add(o); const a = { kind, bird: true, o, P: o.userData.parts, cx, cz, rad, h, sp, x: cx, y: 0, z: cz, hx: cx, hz: cz, t: r() * 60, w: 1, alt: [], hd: 0 }, base = getH(cx, cz) + h, N = 24, raw = [];
  for (let k = 0; k < N; k++) { const an = k / N * 6.2832, x = cx + Math.sin(an) * rad, z = cz + Math.cos(an) * rad * .7; let y = Math.max(base, getH(x, z) + 5); for (const t of TRUNK.all) if (Math.abs(t.x - x) < 7 && Math.abs(t.z - z) < 7 && Math.hypot(t.x - x, t.z - z) < 4.2 * t.s) y = Math.max(y, t.y + perchTop(t) + 1.2); raw.push(y); }
  for (let k = 0; k < N; k++) { let m = 0; for (let q = -2; q <= 2; q++) m = Math.max(m, raw[(k + q + N) % N]); a.alt.push(m); }
  if (kind === 'gull') for (let k = 0; k < 40 && !a.spot; k++) { const x = -45 + r() * 90, z = -34 + r() * 34, y = getH(x, z); if (y > .5 && y < 4 && slopeAt(x, z).ang < .3 && !colHit(x, z, .8)) a.spot = { x, y, z }; }
  GFX.animals.push(a);
}
function updateBird(a, dt, players) {
  const ang = a.t * a.sp, N = a.alt.length, u = ((ang / 6.2832 % 1) + 1) % 1 * N, i = Math.floor(u), f = u - i, fx = a.cx + Math.sin(ang) * a.rad, fz = a.cz + Math.cos(ang) * a.rad * .7, fy = lerp(a.alt[i % N], a.alt[(i + 1) % N], f * f * (3 - 2 * f)) + Math.sin(a.t * .7) * .8, S = a.spot; a.scare = Math.max(0, (a.scare || 0) - dt);
  let down = false; if (S) { if (a.w < .5 && players.some(p => Math.hypot(p.x - S.x, p.z - S.z) < 3.2)) a.scare = 9; down = !a.scare && a.t % 46 < 24; } a.w = clamp(a.w + (down ? -dt / 4.5 : dt / 2.6), 0, 1); const e = S ? a.w * a.w * (3 - 2 * a.w) : 1, ox = a.x, oz = a.z;
  a.x = S ? lerp(S.x, fx, e) : fx; a.z = S ? lerp(S.z, fz, e) : fz; a.y = S ? lerp(S.y + .22, fy, Math.pow(e, .8)) : fy; const vx = a.x - ox, vz = a.z - oz, land = a.w < .02; if (Math.hypot(vx, vz) > .005 * Math.min(1, dt * 60)) a.hd += angTo(a.hd, Math.atan2(vx, vz)) * Math.min(1, dt * 6);
  const o = a.o, fl = land ? 0 : Math.sin(a.t * (a.kind === 'gull' ? (a.w < .98 ? 13 : 5) : 14)) * .7, wl = a.P[a.kind + '_wingL'], wr = a.P[a.kind + '_wingR'], peck = land ? sstep(.75, .95, Math.sin(a.t * 1.9 + a.hx)) : 0; a.fold = (a.fold || 0) + ((land ? 1 : 0) - (a.fold || 0)) * Math.min(1, dt * 8);
  o.position.set(a.x, a.y, a.z); o.rotation.set(peck * .7, a.hd + (land ? Math.sin(a.t * .6) * .8 : 0), 0, 'YXZ'); o.scale.setScalar(a.kind === 'gull' ? 2.2 : 1.6); if (wl) { wl.rotation.z = -fl + a.fold * 1.25; wr.rotation.z = fl - a.fold * 1.25; wl.scale.x = wr.scale.x = 1 - a.fold * .55; }
}

// ---------------------------------------------------------------- hunting: fists, weapons, slingshot, bombs. The host counts the hits, everybody sees the same animal fall
const PREY = { goat: { hp: 5, loot: ['meat', 'meat'] }, monkey: { hp: 3, loot: ['banana'] }, crab: { hp: 2, loot: ['meat'] }, turtle: { hp: 5, loot: ['meat'] }, gull: { hp: 1, loot: ['meat'] }, parrot: { hp: 1, loot: ['meat'] } }, PREY_BACK = 90;
Object.assign(ITEMS, { meat: { ic: '🍖', food: 35 } });
const preyR = a => a.bird ? .5 : BEAST[a.kind].r, preyY = a => a.y + (a.bird ? 0 : a.kind === 'goat' ? .75 : a.kind === 'monkey' ? .45 : .2);
const preyOn = a => PREY[a.kind] && !a.dead && a.o.visible;
function preyNear(reach) {                       // the animal I would hit from here
  const me = ME; let b = -1, bd = 1e9; GFX.animals.forEach((a, i) => { if (!preyOn(a)) return; const dx = a.x - me.x, dz = a.z - me.z, d = Math.hypot(dx, dz) - preyR(a); if (d > reach || Math.abs(preyY(a) - me.y - .8) > 1.7) return; if (d > .5 && (dx * Math.sin(CAM.yaw) + dz * Math.cos(CAM.yaw)) < (d + preyR(a)) * .35) return; if (d < bd) { bd = d; b = i; } }); return b;
}
function preyHit(i, dmg, fx, fz) { const a = GFX.animals[i]; if (!a) return; act({ k: 'beast', i, d: dmg, x: +a.x.toFixed(2), y: +a.y.toFixed(2), z: +a.z.toFixed(2), kx: +(a.x - fx).toFixed(2), kz: +(a.z - fz).toFixed(2) }); }
function preyStrike(t) { const d = ITEMS[t] || {}, i = preyNear(d.reach ? d.reach - 1.2 : 1.7); if (i < 0) return false; const a = GFX.animals[i]; ME.ry = Math.atan2(a.x - ME.x, a.z - ME.z); setTimeout(() => { if (preyOn(a)) preyHit(i, d.w || 1, ME.x, ME.z); }, 170); return true; }
const _pa = new THREE.Vector3(), _pd = new THREE.Vector3(), _pq = new THREE.Vector3();
function preyOnPath(x0, y0, z0, x1, y1, z1) {    // first animal a stone flying from 0 to 1 touches
  _pa.set(x0, y0, z0); _pd.set(x1 - x0, y1 - y0, z1 - z0); const l2 = _pd.lengthSq() || 1e-6; let b = -1, bt = 2; GFX.animals.forEach((a, i) => { if (!preyOn(a) || Math.abs(a.x - x0) > 6 || Math.abs(a.z - z0) > 6) return; _pq.set(a.x, preyY(a), a.z).sub(_pa); const t = clamp(_pq.dot(_pd) / l2, 0, 1); if (_pq.addScaledVector(_pd, -t).length() < (a.bird ? .85 : preyR(a) + .18) && t < bt) { bt = t; b = i; } }); return b;
}
function preyBoom(x, y, z) { GFX.animals.forEach((a, i) => { if (preyOn(a) && Math.hypot(a.x - x, a.y - y, a.z - z) < 4.8) preyHit(i, 4, x, z); }); }
function beastHostAct(pid, m) {
  const a = GFX.animals[m.i], D = a && PREY[a.kind]; if (!D) return; const H = Host.prey || (Host.prey = {}), now = Host.W.time; let h = H[m.i]; if (!h || (h.t && now > h.t)) h = H[m.i] = { hp: D.hp, t: 0 }; if (h.t) return;
  h.hp -= clamp(+m.d || 1, 1, 6); const dead = h.hp <= 0; if (dead) { h.t = now + PREY_BACK; D.loot.forEach((t, k) => { const q = freeSpot({ x: +m.x + k * .5, z: +m.z }, .25, getH(+m.x, +m.z)); spawnItem(t, q.x, q.z, +m.y + .3); }); } hostEv('*', { k: 'beast', i: m.i, dead: dead ? 1 : 0, x: +m.x, y: +m.y, z: +m.z, kx: +m.kx || 0, kz: +m.kz || 0, by: pid });
}
function onBeast(e) {
  const a = GFX.animals[e.i]; if (!a) return; const l = Math.hypot(e.kx, e.kz) || 1; sfx('bonk'); dust(e.x, e.y + (a.bird ? .1 : .5), e.z, 6, a.kind === 'gull' ? 0xffffff : a.kind === 'parrot' ? 0xff5a4a : 0xfff1c8, { s: .1, sp: 1.8, up: 1, life: .5 });
  a.kx = e.kx / l; a.kz = e.kz / l; if (e.dead) { a.x = e.x; a.y = e.y; a.z = e.z; a.dead = .001; a.side = Math.random() < .5 ? -1 : 1; a.angry = 0; return; }
  a.hurt = .3; a.scare = 14; a.mode = 'flee'; a.think = 4; a.wr = Math.atan2(e.kx, e.kz); a.panic = 5; if (a.kind === 'goat' && e.by === ME.id) { a.angry = 7; a.panic = 0; }
}
// true = this animal is busy falling or gone
function preyState(a, dt, players) {
  if (!a.dead) return false; const o = a.o; a.dead += dt; const t = a.dead;
  if (t < .75) { const g = getH(a.x, a.z), q = sstep(0, .35, t); if (a.bird) { a.y = Math.max(g + .15, a.y - 11 * t * dt * 3); if (a.y > g + .2 && t > .6) a.dead = .6; } else { a.x += a.kx * dt * 2.2 * (1 - q); a.z += a.kz * dt * 2.2 * (1 - q); a.y = getH(a.x, a.z); } o.position.set(a.x, a.y + (a.bird ? 0 : Math.sin(Math.min(1, t / .4) * Math.PI) * .35 + q * preyR(a) * .35), a.z); o.rotation.z = a.side * q * 1.5; if (a.bird) o.rotation.x += dt * 9; o.visible = true; return true; }
  if (o.visible) { o.visible = false; dust(a.x, a.y + .3, a.z, 14, 0xffffff, { s: .3, sp: 1.5, up: .9, life: .7, a: .8 }); }
  if (t > PREY_BACK + 1 && !players.some(p => Math.hypot(p.x - a.hx, p.z - a.hz) < 22)) { a.dead = 0; a.hurt = a.scare = a.panic = 0; a.w = 1; if (!a.bird) { a.x = a.hx; a.z = a.hz; a.y = getH(a.x, a.z); a.mode = 'rest'; a.think = 3; } o.rotation.set(0, 0, 0); } return true;
}
function goatRage(a, dt) {                       // a goat gives it back
  const me = ME; a.angry -= dt; const dx = me.x - a.x, dz = me.z - a.z, d = Math.hypot(dx, dz); if (me.ko || me.mode || me.held >= 0 || me.steep || Math.abs(me.y - a.y) > 2 || d > 16) { a.angry = 0; return; }
  a.mode = 'rage'; a.wr = Math.atan2(dx, dz); if (d < 1.2 && a.v > 1.5 && !me.air) { a.angry = 0; a.panic = 3; a.mode = 'flee'; a.wr += Math.PI; a.v = 0; me.air = true; me.noFall = false; me.peak = me.y; me.vy = 5.4; me.vx = dx / d * 6.5; me.vz = dz / d * 6.5; hurt(6.5); sfx('thud'); CAM.shake = Math.max(CAM.shake || 0, .5); toast(T('t_goat'), 'bad'); }
}
{
  const X = { pl: ['Mięso', 'Koza oddała!'], en: ['Meat', 'The goat hit back!'], de: ['Fleisch', 'Die Ziege schlägt zurück!'], fr: ['Viande', 'La chèvre riposte !'], uk: ['М\'ясо', 'Коза дала здачі!'] };
  for (const l in X) Object.assign(I18N[l], { it_meat: X[l][0], t_goat: X[l][1] });
}
