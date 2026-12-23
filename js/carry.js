// Survivors - carrying: a log rests on the shoulders of the people under it. Everybody has a place along the log, the log keeps
// them the right distance apart, does not go through trees and is laid down where it fits. Also: things picked up fly to the hand.
'use strict';
const LOG_R = .28, LOG_SIDE = .5, LOG_Y = 1.27, FLY = [];
const logHalf = g => Math.min(g.len / 2 - .9, 3.1), logDir = g => [Math.cos(g.ry), -Math.sin(g.ry)], logPerp = g => { const s = g.sd || 1; return [Math.sin(g.ry) * s, Math.cos(g.ry) * s]; };      // perp: from the log towards the people
const manOf = id => id === ME.id ? ME : OTH.get(id);
const logMen = g => g.car.map(manOf).filter(Boolean);
function logSlots(g) { const h = logHalf(g), d = logDir(g), p = logPerp(g); return (g.need > 2 ? [-h, h, 0] : [-h, h]).map(o => ({ o, x: g.x + d[0] * o + p[0] * .56, z: g.z + d[1] * o + p[1] * .56, lx: g.x + d[0] * o, lz: g.z + d[1] * o })); }
function logFree(g, x, z) {                      // nearest place at the log nobody holds yet
  if (g.br >= 0 || g.car.length >= g.need) return null; const men = logMen(g).filter(m => m !== ME), S = logSlots(g), taken = new Set(); for (const m of men) { let b = -1, bd = 1e9; S.forEach((s, i) => { const d = Math.hypot(m.x - s.x, m.z - s.z); if (!taken.has(i) && d < bd) { bd = d; b = i; } }); taken.add(b); }
  let r = null, rd = 2; S.forEach((s, i) => { if (taken.has(i)) return; const d = Math.hypot(x - s.lx, z - s.lz); if (d < rd) { rd = d; r = i; } }); return r == null ? null : { i: r, d: rd, s: S[r] };
}
function logPair(men, dx, dz) {                  // the two people at the ends, ordered along the log
  let a = men[0], b = men[1] || men[0], m = -1; for (let i = 0; i < men.length; i++) for (let j = i + 1; j < men.length; j++) { const d = Math.hypot(men[i].x - men[j].x, men[i].z - men[j].z); if (d > m) { m = d; a = men[i]; b = men[j]; } } return (b.x - a.x) * dx + (b.z - a.z) * dz < 0 ? [b, a] : [a, b];
}
function logGrab(g, f) { act({ k: 'log', id: g.id }); ME.logS = f.i; ME.logT = 0; ME.carT = 0; ME.cf = 0; sfx('step'); }
// ---- me, waiting at my end for the others: squat with both hands on the wood
function carryWait(n, dt, g) { const S = logSlots(g), s = S[ME.logS] || S[0], k = Math.min(1, dt * 9), p = logPerp(g); n.x = ME.x + (s.x - ME.x) * k; n.z = ME.z + (s.z - ME.z) * k; ME.ry = Math.atan2(-p[0], -p[1]); ME.cf = 0; ME.logT = (ME.logT || 0) + dt; if (ME.logT < .5) { CAM.yaw += angTo(CAM.yaw, ME.ry) * Math.min(1, dt * 9); if (FP()) CAM.pitch += (.72 - CAM.pitch) * Math.min(1, dt * 7); } }
// ---- me, under the log
function carryHold(n, dt, g, wx, wz, moving) {
  const me = ME, men = logMen(g), d0 = logDir(g); if (men.length < 2) return; const o = men.map(m => m === me ? { x: n.x, z: n.z, me: 1 } : m), E = logPair(o, d0[0], d0[1]), D = 2 * logHalf(g), mine = E.findIndex(e => e.me); me.logT = (me.logT || 0) + dt;
  if (mine >= 0) { const q = E[1 - mine], dx = n.x - q.x, dz = n.z - q.z, d = Math.hypot(dx, dz) || 1, err = d - D, fix = clamp(err * Math.min(1, dt * 7) * .6, -3 * dt, 3 * dt) + Math.sign(err) * Math.max(0, Math.abs(err) - .45) * Math.min(1, dt * 12); n.x -= dx / d * fix; n.z -= dz / d * fix; }
  else { const tx = (E[0].x + E[1].x) / 2, tz = (E[0].z + E[1].z) / 2, k = Math.min(1, dt * 6); n.x += (tx - n.x) * k; n.z += (tz - n.z) * k; }
  // the wood itself bumps into trees and big rocks and pushes me away from them
  const A = E[0], B = E[1], ex = B.x - A.x, ez = B.z - A.z, l = Math.hypot(ex, ez) || 1, dx = ex / l, dz = ez / l, s = g.sd || 1, ox = dz * s * LOG_SIDE, oz = -dx * s * LOG_SIDE, over = g.len / 2 - l / 2; let px = 0, pz = 0, m = 0;
  for (let t = -over; t <= l + over; t += .7) { const q = { x: A.x + dx * t + ox, z: A.z + dz * t + oz }, x0 = q.x, z0 = q.z; collide(q, LOG_R, me.y + .8); const w = mine < 0 ? .4 : clamp(mine ? t / l : 1 - t / l, .12, 1), c = Math.hypot(q.x - x0, q.z - z0) * w; if (c > m) { m = c; px = (q.x - x0) * w; pz = (q.z - z0) * w; } }
  n.x += px; n.z += pz;
  // walk along the log, forwards or backwards or sideways, but always shoulder to the wood
  const along = moving ? wx * dx + wz * dz : 0; if (!me.cf) { me.cf = dz < 0 ? -1 : 1; }      // everybody starts facing up the island
  if (along * me.cf < -.6) me.cf = -me.cf; me.ry = Math.atan2(dx * me.cf, dz * me.cf);
  me.carT = (me.carT || 0) + dt; if (me.carT < .65) { CAM.yaw += angTo(CAM.yaw, me.ry) * Math.min(1, dt * 10); if (FP()) CAM.pitch += (.08 - CAM.pitch) * Math.min(1, dt * 8); }      // look where we go, not at the bark
}
// ---- the log on the screen
function viewLog(g, m, dt) {
  const u = m.userData, men = logMen(g), up = g.br < 0 && g.car.length >= g.need && men.length >= 2, gy = (x, z) => getH(x, z) + LOG_R * 1.02; let x = g.x, z = g.z, ry = g.ry, len = g.len, y, pit; m.rotation.order = 'YXZ'; u.k = u.k || 0; u.v = u.v || 0;
  if (g.br >= 0) { const b = L.bridges[g.br]; x = b.x + (g.slot - (STREAMS[g.br].logs - 1) / 2) * .62; z = b.z; ry = Math.PI / 2; len = b.w + 4; const k = Math.min(1, dt * 7); u.k = 0; m.position.x += (x - m.position.x) * k; m.position.y += (b.y - .2 - m.position.y) * k; m.position.z += (z - m.position.z) * k; m.rotation.y += Math.atan2(Math.sin(2 * (ry - m.rotation.y)), Math.cos(2 * (ry - m.rotation.y))) / 2 * k; m.rotation.z += -m.rotation.z * k; m.scale.set(m.scale.x + (len - m.scale.x) * k, 1.05, 1.05); return; }
  const d0 = logDir(g), h = g.len / 2 * .8, y1 = gy(x - d0[0] * h, z - d0[1] * h), y2 = gy(x + d0[0] * h, z + d0[1] * h), ym = Math.max((y1 + y2) / 2, gy(x, z)), gp = Math.atan2(y2 - y1, 2 * h); y = ym; pit = gp;
  if (up) {
    if (u.k === 0) sfx('wood'); u.k = Math.min(1, u.k + dt / .6); u.v = 0; const E = logPair(men, d0[0], d0[1]), dx = E[1].x - E[0].x, dz = E[1].z - E[0].z, l = Math.hypot(dx, dz) || 1, s = g.sd || 1, q = sstep(0, 1, u.k), bob = men.some(p => p.moving || p.m) ? Math.sin(GFX.t * 9) * .018 : 0;
    const cx = (E[0].x + E[1].x) / 2 + dz / l * s * LOG_SIDE, cz = (E[0].z + E[1].z) / 2 - dx / l * s * LOG_SIDE, cy = (E[0].y + E[1].y) / 2 + LOG_Y + bob; x = lerp(x, cx, q); z = lerp(z, cz, q); y = lerp(ym, cy, q); ry = Math.atan2(-dz, dx); pit = lerp(gp, Math.atan2(E[1].y - E[0].y, l), q);
  } else if (u.k > 0) { u.v += dt * 3.2; u.k = Math.max(0, u.k - u.v * dt * 2.2); y = lerp(ym, ym + LOG_Y - LOG_R, sstep(0, 1, u.k)); if (u.k === 0) { sfx('thud'); for (const t of [-.4, 0, .4]) dust(x + d0[0] * g.len * t, ym - .2, z + d0[1] * g.len * t, 5, dustColor(x, z), { s: .22, sp: 1.3, up: .5, life: .7, a: .6 }); u.v = 0; } }
  const k = Math.min(1, dt * (up ? 22 : 14)), dr = Math.atan2(Math.sin(ry - m.rotation.y), Math.cos(ry - m.rotation.y)); m.position.x += (x - m.position.x) * k; m.position.z += (z - m.position.z) * k; m.position.y += (y - m.position.y) * (u.k > 0 ? Math.min(1, dt * 26) : k); m.rotation.y += dr * k; m.rotation.z += (pit - m.rotation.z) * k; m.scale.set(len, 1.05, 1.05);
}
// ---- arms on the wood (after the body has been posed)
const _la = new THREE.Vector3(), _ld = new THREE.Vector3(), _lp = new THREE.Vector3(), _lt = new THREE.Vector3();
function logOf(id) { const g = WS && WS.logs.find(l => l.car.includes(id)); return g && OBJ.logs ? OBJ.logs[g.id] : null; }
function armsOnLog(g, u, st, dt) {
  const m = u.log, p = u.p, G = g.position; if (!m) return; const cz = Math.cos(m.rotation.z), sn = Math.sin(g.rotation.y), cs = Math.cos(g.rotation.y); _ld.set(cz * Math.cos(m.rotation.y), Math.sin(m.rotation.z), -cz * Math.sin(m.rotation.y)); g.updateMatrixWorld(true);
  const t = (G.x - m.position.x) * _ld.x + (G.y + 1 - m.position.y) * _ld.y + (G.z - m.position.z) * _ld.z; _la.copy(m.position).addScaledVector(_ld, clamp(t, -m.scale.x / 2 + .3, m.scale.x / 2 - .3)); const lat = (_la.x - G.x) * cs - (_la.z - G.z) * sn, fw = _ld.x * sn + _ld.z * cs < 0 ? -1 : 1;
  for (let i = 0; i < 2; i++) {
    const o = i ? 1 : -1, near = lat > 0 === !!i, J = i ? p.armR : p.armL, F = i ? p.foreR : p.foreL; u.logArm = lat > 0 ? 'armR' : 'armL';
    if (st === 'carry') { if (!near) continue; _lt.copy(_la).addScaledVector(_ld, fw * .2); _lt.y += LOG_R * 1.02; _lt.x += cs * o * .1; _lt.z -= sn * o * .1; _lp.set(cs * o * .9 + sn * .3, -.5, -sn * o * .9 + cs * .3); }
    else { const w = (_ld.x * cs - _ld.z * sn) < 0 ? -o : o; _lt.copy(_la).addScaledVector(_ld, w * .24); _lt.y += LOG_R + .075; _lt.x -= sn * .21; _lt.z -= cs * .21; _lp.set(cs * o * .7 - sn * .3, -.6, -sn * o * .7 - cs * .3); }
    ik2(J, F, ARM, _lt, -1, _lp, damp(26, dt));
  }
}
// ---- picking things up
function grabAnim() { ME.atk = 'grab'; ME.punch = .46; }
function flyItem(m) {                            // an item that has just disappeared from the ground goes to whoever took it
  let o = null, bd = 3.6; for (const q of [ME, ...OTH.values()]) { const d = Math.hypot(q.x - m.position.x, q.z - m.position.z); if (d < bd && Math.abs(q.y - m.position.y) < 3) { bd = d; o = q; } } if (!o || phase !== 'play') return worldG.remove(m); FLY.push({ m, o, t: 0, x: m.position.x, y: m.position.y, z: m.position.z });
}
function updateFly(dt) {
  for (let i = FLY.length - 1; i >= 0; i--) { const f = FLY[i], o = f.o; f.t += dt / .34; const q = sstep(.25, 1, f.t); if (o === ME && FP()) camera.localToWorld(_lt.set(.32, -.42, -.6)); else _lt.set(o.x + Math.sin(o.ry) * .35, o.y + .95, o.z + Math.cos(o.ry) * .35); f.m.position.set(lerp(f.x, _lt.x, q), lerp(f.y, _lt.y, q) + Math.sin(q * Math.PI) * .25, lerp(f.z, _lt.z, q)); f.m.scale.setScalar(lerp(1.25, .45, q)); f.m.rotation.y += dt * 8; if (f.t >= 1) { worldG.remove(f.m); FLY.splice(i, 1); } }
}
// ---- host: where a dropped log ends up lying (turned a little if something is in the way)
function layLog(g) {
  let best = null; const bad = (x, z, ry) => { let n = 0; for (let t = -g.len / 2; t <= g.len / 2; t += .6) { const a = x + Math.cos(ry) * t, b = z - Math.sin(ry) * t; if (colHit(a, b, LOG_R)) n += 2; if (slopeAt(a, b).ang > .6) n++; } return n; };
  for (const r of [0, .8, 1.6]) for (let k = 0; k < (r ? 8 : 1); k++) for (const da of [0, .2, -.2, .45, -.45, .8, -.8]) { const x = g.x + Math.cos(k * .785) * r, z = g.z + Math.sin(k * .785) * r, c = bad(x, z, g.ry + da) + Math.abs(da) * .8 + r * .5; if (!best || c < best.c) best = { c, x, z, ry: g.ry + da }; } g.x = best.x; g.z = best.z; g.ry = best.ry;
}
