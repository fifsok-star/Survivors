// Survivors - climbing gear, ropes between players, tree climbing, weapons, pings and emotes.
'use strict';
Object.assign(ITEMS, { hook: { ic: '🪝' }, axe: { ic: '🪓', w: 2 }, chalk: { ic: '🧂' }, chute: { ic: '🪂' }, spear: { ic: '🔱', w: 3, reach: 4.3 }, sling: { ic: '🎯' }, bomb: { ic: '💣' }, torch: { ic: '🔥', w: 2 } });
ITEMS.shovel.w = 2;
const WEAPON_ANIM = { shovel: 'swing', axe: 'swing', torch: 'swing', spear: 'thrust' };
const TOW_LEN = 18, LINE_LEN = 16, HOOK_RANGE = 18, HOOK_USES = 10;   // ropes are short on purpose: a big wall takes several steps
let TOW = [];                                    // [[puller, pulled], ...] from the host
const towOf = id => { const t = TOW.find(q => q[1] === id); return t ? t[0] : null; }, towBy = id => { const t = TOW.find(q => q[0] === id); return t ? t[1] : null; };
const who = id => id === ME.id ? ME : OTH.get(id);
const climbSpeed = () => has('axe') ? 1.25 : 1, climbCost = () => (has('axe') ? .75 : 1) * (ME.chalk > 0 ? .5 : 1);
function gearReset() { TOW = []; Object.assign(ME, { chalk: 0, hookN: HOOK_USES, torchT: 150, zip: null, pulled: null, hauling: false, trunk: null, hop: null, glide: false, emote: null, atk: 'punch', cd: 0, trunkA: 0 }); for (const p of PROJ) worldG.remove(p.m); PROJ.length = 0; for (const p of PINGS) scene.remove(p.g); PINGS.length = 0; MARKS.length = 0; LINEV.forEach(v => worldG.remove(v)); LINEV.clear(); }

// ---------------------------------------------------------------- models
function gearModels(grp, cyl, sph, cone, rock) {
  const box = (a, b, c) => new THREE.BoxGeometry(a, b, c), W = '#8a5a34', S = '#b9c4cf', D = '#3a3f48';
  grp('it_hook', [[box(.075, .3, .085), '#e0562f', 0, .02], [box(.055, .1, .19), D, 0, -.1, -.1, .22], [cyl(.034, .034, .24, 8), S, 0, .26, .012], [cyl(.044, .044, .05, 8), D, 0, .36, .012], [cyl(.085, .085, .07, 12), '#d8b56a', 0, .05, -.085, 0, 0, 1.57], [cyl(.1, .1, .016, 12), D, .043, .05, -.085, 0, 0, 1.57], [cyl(.1, .1, .016, 12), D, -.043, .05, -.085, 0, 0, 1.57], [box(.02, .07, .02), S, 0, -.02, -.075], [box(.018, .05, .03), '#ffd34d', 0, .12, .055]]);
  grp('hook_head', [[cyl(.026, .026, .26), S, 0, -.02], [cone(.04, .12, 6), S, 0, .16], ...[0, 1, 2].map(k => [cone(.026, .2, 5), S, Math.cos(k * 2.09) * .075, .03, Math.sin(k * 2.09) * .075, Math.sin(k * 2.09) * -2.5, 0, Math.cos(k * 2.09) * 2.5])]);
  grp('it_axe', [[cyl(.028, .034, .62), '#d0453a', 0, .2], [box(.36, .05, .035), S, .04, .5], [cone(.035, .2, 6), S, .3, .47, 0, 0, 0, -1.9], [box(.09, .1, .04), D, -.15, .5], [cyl(.038, .038, .16), D, 0, -.05]]);
  grp('it_chalk', [[cyl(.13, .11, .22, 10), '#3f7fc4', 0, .11], [cyl(.135, .135, .04, 10), '#f4f1e6', 0, .22], [sph(.11), '#ffffff', 0, .23, 0, 0, 0, 0, 1, .45, 1], [cyl(.137, .125, .05, 10), '#f2c33a', 0, .12]]);
  grp('it_chute', [[box(.3, .34, .16), '#e0562f', 0, .17], [box(.22, .12, .18), '#ffd34d', 0, .24], [box(.05, .38, .17), D, -.1, .17], [box(.05, .38, .17), D, .1, .17], [new THREE.TorusGeometry(.05, .014, 5, 10), S, 0, .1, .1]]);
  grp('it_spear', [[cyl(.026, .03, 1.5), W, 0, .15], [cone(.075, .3, 4), S, 0, 1.03], [cyl(.045, .045, .09), '#d8b56a', 0, .86], [cone(.05, .16, 4), '#d0453a', .05, .78, 0, 0, 0, 2.6], [cone(.05, .16, 4), '#d0453a', -.05, .78, 0, 0, 0, -2.6]]);
  grp('it_sling', [[cyl(.032, .036, .26), W, 0, 0], [cyl(.026, .028, .22), W, .07, .2, 0, 0, 0, -.62], [cyl(.026, .028, .22), W, -.07, .2, 0, 0, 0, .62], [box(.26, .018, .018), '#c0353a', 0, .28, -.03], [box(.07, .05, .03), D, 0, .28, -.05]]);
  grp('it_bomb', [[sph(.16, 12, 9), '#5b3b22', 0, .16], [new THREE.TorusGeometry(.16, .02, 5, 14), '#d0453a', 0, .16, 0, 1.57, 0, 0], [cyl(.015, .015, .12, 5), '#e8d9a8', .02, .36, 0, 0, 0, -.3], [sph(.035, 6, 4), '#ffb03a', .04, .43]]);
  grp('it_torch', [[cyl(.032, .026, .56), W, 0, .1], [cyl(.07, .05, .16), '#4a3424', 0, .42], [cone(.085, .24, 7), '#ff7a1a', 0, .58], [cone(.05, .15, 6), '#ffd84a', 0, .56]]);
  grp('stone', [[rock(.07, 3, 0), '#8d9097']]);
  const N = 6, seg = []; for (let k = 0; k < N; k++) { const a = -1.05 + (k + .5) * 2.1 / N; seg.push([box(.62, .07, 1.5), k % 2 ? '#ffd34d' : '#e0562f', Math.sin(a) * 1.55, Math.cos(a) * 1.0, 0, 0, 0, -a * .8]); }
  for (const q of [-1, 1]) for (const z of [-.6, .6]) seg.push([cyl(.008, .008, 1.55, 4), '#e8e2d0', q * .75, -.02, z * .5, z * .42, 0, q * -.86]);
  grp('canopy', seg);
}
// how a thing sits in the hand (group = forearm: the hand is at y -.3)
const LONG = new Set(['saw', 'shovel', 'spear', 'axe', 'torch', 'hook', 'sling']), _pb = new THREE.Vector3();
// small things: shrunk to fit and held by their middle. rx = tilt in the hand, (y, z) = where the palm is
function poseSmall(m, rx, y, z) { const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, k = Math.min(1, .3 / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)); m.scale.setScalar(k); m.rotation.set(rx, 0, 0); b.getCenter(_pb).multiplyScalar(-k).applyEuler(m.rotation); m.position.set(_pb.x, _pb.y + y, _pb.z + z); }
function poseHeld(m, t) { if (!LONG.has(t)) return poseSmall(m, 1.57, -.33, .05); m.position.set(0, -.29, .03); m.rotation.set(1.57, 0, 0); if (t === 'saw') m.rotation.set(0, 0, 1.57); else if (t === 'shovel') m.rotation.set(3.14, 0, 0); else if (t === 'spear') { m.rotation.set(1.45, 0, 0); m.position.set(0, -.32, .02); } else if (t === 'axe' || t === 'torch') { m.rotation.set(1.35, t === 'axe' ? -1.57 : 0, 0); m.position.set(0, -.33, .04); } else if (t === 'hook') { m.rotation.set(3.14, 3.14, 0); m.position.set(0, -.31, 0); } else if (t === 'bomb' || t === 'chalk') { m.rotation.set(1.57, 0, 0); m.position.set(0, -.33, .07); } }

// ---------------------------------------------------------------- ropes on screen
const _ra = new THREE.Vector3(), _rb = new THREE.Vector3(), _rc = new THREE.Vector3(), _rm = new THREE.Matrix4(), _rq = new THREE.Quaternion(), _rs = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
let ropeMat = null, ropeGeo = null; const RV = new Map();
function ropeMesh(n) { if (!ropeMat) { ropeMat = toon(new THREE.Color(0xe0bd72).convertSRGBToLinear()); ropeGeo = new THREE.CylinderGeometry(.05, .05, 1, 6); } const m = new THREE.InstancedMesh(ropeGeo, ropeMat, n); m.frustumCulled = false; m.castShadow = true; return m; }
function ropeSet(m, pts) { let n = 0; for (let i = 0; i + 1 < pts.length && n < m.instanceMatrix.count; i++) { _ra.copy(pts[i]); _rb.copy(pts[i + 1]); _rc.subVectors(_rb, _ra); const l = _rc.length(); if (l < 1e-4) continue; _rq.setFromUnitVectors(_UP, _rc.multiplyScalar(1 / l)); _rm.compose(_ra.lerp(_rb, .5), _rq, _rs.set(1, l * 1.03, 1)); m.setMatrixAt(n++, _rm); } m.count = n; m.instanceMatrix.needsUpdate = true; }
function ropeLive(id, a, b, sag) { let v = RV.get(id); if (!v) { v = ropeMesh(16); scene.add(v); RV.set(id, v); } v.userData.seen = GFX.t; const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14, q = new THREE.Vector3().lerpVectors(a, b, t); q.y -= Math.sin(t * Math.PI) * sag; const h = getH(q.x, q.z) + .06; if (q.y < h) q.y = h; P.push(q); } P[0].copy(a); P[14].copy(b); ropeSet(v, P); v.visible = true; }
const handPos = (o, up) => new THREE.Vector3(o.x + Math.sin(o.ry) * .3, o.y + (up == null ? 1 : up), o.z + Math.cos(o.ry) * .3);
const LINEV = new Map();
function drawLines(W) {                          // ropes hung down a wall
  const ids = new Set(); for (const l of W.lines || []) { ids.add(l.id); if (LINEV.has(l.id)) continue; const g = new THREE.Group(), m = ropeMesh(l.p.length); ropeSet(m, l.p.map(q => new THREE.Vector3(q[0], q[1] + .1, q[2]))); g.add(m); g.add(prop('it_piton', l.p[0][0], l.p[0][1] + .05, l.p[0][2], 0, 1.7)); worldG.add(g); LINEV.set(l.id, g); }
  for (const [id, v] of LINEV) if (!ids.has(id)) { worldG.remove(v); LINEV.delete(id); }
}

// ---------------------------------------------------------------- my special moves: returns true when it handled this frame
function towHauled() { const by = towOf(ME.id), o = by && OTH.get(by); return o && (o.f & 4) && !o.k ? o : null; }
function gearMove(dt) {
  const me = ME; me.hauling = false; me.cd = Math.max(0, me.cd - dt); if (me.chalk > 0) me.chalk -= dt;
  if (me.quick[me.sel] === 'torch') { me.torchT -= dt; if (me.torchT <= 0) { me.quick[me.sel] = null; me.torchT = 150; toast(T('t_torch_out')); drawInv(); } }
  if (me.held >= 0) { me.zip = me.pulled = null; if (me.mode === 'trunk' || me.mode === 'perch') me.mode = ''; return false; }
  if (me.pulled) {                               // a teammate drags me over the edge
    const P = me.pulled; P.t = Math.min(1, P.t + dt / P.d); const e = sstep(0, 1, P.t); me.x = lerp(P.fx, P.x, e); me.z = lerp(P.fz, P.z, e); me.y = Math.max(getH(me.x, me.z), lerp(P.fy, P.y, Math.min(1, e * 1.25))); me.ry = Math.atan2(P.x - P.fx, P.z - P.fz); me.steep = false; me.moving = true; if (!me.ko) me.anim = P.t < .85 ? 'climb' : 'walk';
    if (P.t >= 1) { me.pulled = null; me.y = getH(me.x, me.z); me.air = me.slide = false; me.sta = Math.min(maxSta(), me.sta + 10); dust(me.x, me.y, me.z, 6, dustColor(me.x, me.z)); } return true;
  }
  const by = towOf(me.id), pu = by && OTH.get(by);
  if (pu && !me.zip) {                           // on a rope: hauled up, or held when I fall
    const dx = pu.x - me.x, dz = pu.z - me.z, d = Math.hypot(dx, dz), d3 = Math.hypot(d, pu.y - me.y);
    if (towHauled() && (d > 1.35 || (pu.y - me.y > 1.2 && d > .05))) {
      if (me.mode) me.mode = ''; const sl = slopeAt(me.x, me.z), ux = dx / d, uz = dz / d, along = Math.max(0, sl.gx * ux + sl.gz * uz) * Math.tan(Math.min(sl.ang, 1.45)), help = me.steep && !invOpen && KEY.KeyW ? 1.6 : 1, sp = 2.7 * help / Math.sqrt(1 + along * along), n = { x: me.x + ux * sp * dt, z: me.z + uz * sp * dt }, pz = me.z;
      constrain(pz, n); me.x = n.x; me.z = n.z; const g = groundAt(me.x, me.z); me.y = me.y > g + .4 ? Math.max(g, me.y - 5 * dt) : g; me.air = me.slide = false; me.vy = 0; me.moving = true; me.ry = Math.atan2(ux, uz); me.steep = sl.ang > .6; if (!me.ko) { me.anim = sl.ang > .6 ? 'climb' : 'walk'; me.sta = Math.min(maxSta(), me.sta + 4 * dt); } return true;
    }
    if (me.air && !me.ko && me.peak - me.y > 2 && d3 > 3) { if (!me.caught) { me.caught = true; toast(T('t_caught', [pu.n]), 'ev'); sfx('rope'); } me.noFall = true; me.vy = Math.max(me.vy, -4.5); me.vx *= .96; me.vz *= .96; } else if (!me.air) me.caught = false;
  }
  if (me.ko) return false;
  if (me.zip) { swingMove(dt); return true; }
  if (me.mode === 'trunk' || me.mode === 'perch') { trunkMove(dt); return true; }
  if (me.air) { if (KEY.Space && !KEY._jl && has('chute') && me.vy < 3) { KEY._jl = true; me.glide = !me.glide; if (me.glide) sfx('whoosh'); } } else me.glide = false;
  return false;
}
function glideAir(dt) {                          // called while falling: the parachute steers where you look
  const me = ME; if (!me.glide) return; me.vy = Math.max(me.vy + 9 * dt, Math.min(me.vy + 30 * dt, -2.7)); const k = damp(1.8, dt), f = KEY.KeyS ? 3 : 7.5; me.vx += (Math.sin(CAM.yaw) * f - me.vx) * k; me.vz += (Math.cos(CAM.yaw) * f - me.vz) * k; me.ry = Math.atan2(me.vx, me.vz); me.noFall = true; me.peak = me.y;
}
// ---- hanging on a rope: a pendulum. Z = { x, y, z: anchor; len; gun: winds itself in; line: id of a hung rope; max: how much rope there is }
const HOLD = 1.45, KNOT = v => +v.toFixed(2);
function ropeStart(Z) { const me = ME; Object.assign(Z, { vx: me.air ? me.vx || 0 : 0, vy: me.air ? me.vy || 0 : 0, vz: me.air ? me.vz || 0 : 0, stuck: 0 }); me.zip = Z; me.mode = ''; me.air = me.slide = me.glide = false; me.steep = false; me.lunge = 0; }
function ropeRelease(jump) { const me = ME, Z = me.zip; if (!Z) return; me.zip = null; me.air = true; me.peak = me.y; me.noFall = false; me.vx = clamp(Z.vx, -13, 13); me.vz = clamp(Z.vz, -13, 13); me.vy = Z.vy + (jump ? 4.6 : 0); if (jump) { me.sta = Math.max(0, me.sta - 3); sfx('whoosh'); } }
function swingMove(dt) {
  const me = ME, Z = me.zip, free = !invOpen && !ui.paused, jump = KEY.Space && !KEY._jl; me.steep = false;
  if (Z.w > 0) { Z.w -= dt; if (me.anim === 'air') { me.vy -= 23 * dt; me.y = Math.max(groundAt(me.x, me.z), me.y + me.vy * dt); } else me.anim = 'point'; me.ry = Math.atan2(Z.x - me.x, Z.z - me.z); me.moving = false; if (Z.w <= 0) { sfx('click'); dust(Z.x, Z.y, Z.z, 8, dustColor(Z.x, Z.z), { s: .14, sp: 1.6 }); Z.len = Math.min(Z.max, Math.hypot(Z.x - me.x, Z.y - me.y - HOLD, Z.z - me.z)); } return; }
  if (jump) { KEY._jl = true; ropeRelease(true); return; }
  let ix = 0, iz = 0; if (free) { iz = (KEY.KeyW || KEY.ArrowUp ? 1 : 0) - (KEY.KeyS || KEY.ArrowDown ? 1 : 0); ix = (KEY.KeyD || KEY.ArrowRight ? 1 : 0) - (KEY.KeyA || KEY.ArrowLeft ? 1 : 0); }
  const out = free && KEY.ShiftLeft, fx = Math.sin(CAM.yaw), fz = Math.cos(CAM.yaw); let px = -fz * ix, pz_ = fx * ix, reel = 0;
  if (Z.gun) { px += fx * iz; pz_ += fz * iz; reel = out ? 4 : Z.on ? -5.2 : 0; } else reel = iz > 0 ? -2.1 * climbSpeed() : iz < 0 ? 3.2 : 0;
  Z.len = clamp(Z.len + reel * dt, .5, Z.max); if (me.boost <= 0) me.sta -= (Z.gun ? .9 : iz > 0 ? 4.2 * climbCost() : 1.4) * dt;
  if (me.sta <= 0) { me.sta = 0; toast(T('t_slip'), 'bad'); ropeRelease(false); return; }
  { const al = px * Z.vx + pz_ * Z.vz; if (al > 0) { px *= 1.35; pz_ *= 1.35; } }                 // pushing along with the swing builds it up
  const ox = me.x, oy = me.y, oz = me.z, N = 4, h = dt / N; let touch = false, taut = false, sl = null;
  for (let q = 0; q < N; q++) {
    Z.vy -= 20 * h; Z.vx += px * 8.5 * h; Z.vz += pz_ * 8.5 * h; const fr = Math.exp(-h * .22); Z.vx *= fr; Z.vy *= fr; Z.vz *= fr;
    let x = me.x + Z.vx * h, y = me.y + Z.vy * h, z = me.z + Z.vz * h; const dx = x - Z.x, dy = y + HOLD - Z.y, dz = z - Z.z, d = Math.hypot(dx, dy, dz) || 1e-3;
    if (d > Z.len) { taut = true; const k = Math.max(Z.len, d - 8 * h) / d, vr = (Z.vx * dx + Z.vy * dy + Z.vz * dz) / d; x = Z.x + dx * k; y = Z.y + dy * k - HOLD; z = Z.z + dz * k; if (vr > 0) { Z.vx -= vr * dx / d; Z.vy -= vr * dy / d; Z.vz -= vr * dz / d; } }
    const n = { x, z }; constrain(me.z, n); if (Math.abs(n.x - x) > 1e-3) Z.vx *= .4; if (Math.abs(n.z - z) > 1e-3) Z.vz *= .4; me.x = n.x; me.z = n.z; me.y = y; const g = groundAt(me.x, me.z);
    if (me.y < g) { touch = true; me.y = g; sl = slopeAt(me.x, me.z); const sa = Math.sin(sl.ang), nx = -sl.gx * sa, ny = Math.cos(sl.ang), nz = -sl.gz * sa, vn = Z.vx * nx + Z.vy * ny + Z.vz * nz; if (vn < 0) { if (vn < -5 && !Z.hitT) { sfx('thud'); dust(me.x, g + .4, me.z, 5, dustColor(me.x, me.z)); Z.hitT = .4; } Z.vx -= vn * nx; Z.vy -= vn * ny; Z.vz -= vn * nz; } const f = Math.exp(-h * (sl.ang < .6 ? 7 : 1.1)); Z.vx *= f; Z.vy *= f; Z.vz *= f; }
  }
  Z.hitT = Math.max(0, (Z.hitT || 0) - dt) || 0; const dx = Z.x - me.x, dy = Z.y - me.y - HOLD, dz = Z.z - me.z, d = Math.hypot(dx, dy, dz), sp = Math.hypot(me.x - ox, me.y - oy, me.z - oz) / dt;
  if (Z.gun && Z.on) { if (Math.random() < dt * 14) sfx('step'); Z.len = Math.min(Z.len, d + .6); Z.stuck = sp < .5 ? Z.stuck + dt : 0; if (Z.stuck > 1.2) { Z.on = false; Z.stuck = 0; } }      // jammed: the winch stops by itself
  me.ry = touch && Math.hypot(dx, dz) > .4 ? Math.atan2(dx, dz) : CAM.yaw; me.moving = touch ? sp > .4 : true; me.anim = touch && sl && sl.ang < .6 && !taut ? 'idle' : 'hang'; me.peak = me.y;
  if (Z.gun && d < 1.25 + (touch ? .5 : 0)) {    // arrived: hold the rock or the trunk
    if (Z.tree) { me.zip = null; me.steep = false; me.x += dx * .3; me.z += dz * .3; trunkStart(Z.tree); me.treeH = clamp(Z.y - Z.tree.y - .6, .35, Z.tree.h - .1); return; }
    const L_ = Math.hypot(dx, dz) || 1, n = { x: Z.x + dx / L_ * .35, z: Z.z + dz / L_ * .35 }; constrain(me.z, n); me.zip = null; if (Math.abs(groundAt(n.x, n.z) - me.y) < 3.2) { me.x = n.x; me.z = n.z; me.y = groundAt(n.x, n.z); me.air = false; me.vx = me.vy = me.vz = 0; } else ropeRelease(false); dust(me.x, me.y + .3, me.z, 6, dustColor(me.x, me.z)); sfx('ok'); return;
  }
  if (!Z.gun && iz > 0 && Z.len < 1.1 && Math.abs(getH(Z.x, Z.z) - Z.y) < 1) { me.zip = null; me.x = Z.x; me.z = Z.z; me.y = getH(Z.x, Z.z); me.air = false; me.vx = me.vy = me.vz = 0; sfx('ok'); return; }      // over the edge
  if (touch && sl && sl.ang < .55 && !(Z.gun && Z.on) && !(!Z.gun && iz > 0) && d < Z.len + .3 && !ix && sp < 3) { me.zip = null; me.air = false; me.vx = me.vy = me.vz = 0; me.y = groundAt(me.x, me.z); }      // standing on flat ground again
}
// a rope within reach that I could swing on: one hung by a player or one tied to a stake
function ropeToGrab() {
  const me = ME, W = WS, hy = me.y + 1.1; let b = null, bd = 1.7;
  for (const l of W.lines || []) for (const q of l.p) { const d = Math.hypot(q[0] - me.x, (q[1] - hy) * .6, q[2] - me.z); if (d < bd) { bd = d; b = { x: l.p[0][0], y: l.p[0][1] + .15, z: l.p[0][2], line: l.id, max: LINE_LEN }; } }
  for (let i = 2; i < L.stakes.length; i++) { const s = L.stakes[i]; if (!W.ropes[i] || Math.abs(me.x - s.x) > 1.6 || me.z < s.baseZ - 1.5 || me.z > s.z - .8) continue; const y = getH(s.x, s.z) + .3; if (y - me.y > 1.5) return { x: s.x, y, z: s.z, max: Math.hypot(y - getH(s.x, s.baseZ), s.z - s.baseZ) + 1 }; }
  return b && b.y - hy > .8 ? b : null;
}
function grabRope(Z) { Z.len = Math.min(Z.max, Math.hypot(Z.x - ME.x, Z.y - ME.y - HOLD, Z.z - ME.z)); ropeStart(Z); if (ME.y - groundAt(ME.x, ME.z) < .3) { Z.len = Math.max(1, Z.len - .5); ME.y += .25; } sfx('rope'); hint('h_swing'); }
// what the hook would catch: rock or a tree trunk
function hookRay() {
  const o = eyePos(), d = aimDir(), q = new THREE.Vector3(), g = rayGround(o, d, HOOK_RANGE), md = g ? g.distanceTo(o) : HOOK_RANGE;
  for (let t = 2; t < md; t += .3) { q.copy(o).addScaledVector(d, t); const k = trunkNear(q.x, q.z, q.y, .22); if (k && q.y > k.y + 1.2) return { x: q.x, y: Math.min(q.y, k.y + k.h), z: q.z, tree: k }; }
  return g ? { x: g.x, y: g.y, z: g.z } : null;
}
// ---- any tree: up, down, around the trunk, a seat at the top
const _tk = {};
function trunkHop(d) { ME.hop = { x: ME.x, y: ME.y, z: ME.z, t: 0, d, a: ME.trunkA }; }      // glide from where I stand into the new place instead of jumping there
function trunkStart(t) { ME.mode = 'trunk'; ME.trunk = t; ME.treeH = clamp(ME.y - t.y, .35, 2); ME.treeV = 0; trunkAt(t, ME.treeH, _tk); ME.trunkA = Math.atan2(ME.x - _tk.x, ME.z - _tk.z); trunkHop(.34); ME.slide = ME.air = false; sfx('wood'); }
const PERCH = {};
function perchTop(t) {                           // where the leaves really end, so nobody sits inside them
  if (PERCH[t.n] == null) { const m = new THREE.Mesh(baked(t.n), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(), C = t.c, c = C[C.length - 1]; let b = TREE_K[t.n].h; for (const [ox, oz] of [[0, 0], [.18, 0], [-.18, 0], [0, .18], [0, -.18]]) { rc.set(new THREE.Vector3(c[1] + ox, 40, c[2] + oz), new THREE.Vector3(0, -1, 0)); const h = rc.intersectObject(m)[0]; if (h) b = Math.max(b, h.point.y); } PERCH[t.n] = b; }
  return PERCH[t.n] * t.s;
}
function trunkFace(dt, da) { CAM.yaw += da; const H = ME.hop; if (H && H.t < 1) CAM.yaw += wrapA(ME.trunkA + Math.PI - CAM.yaw) * damp(9, dt); }      // look at the trunk while grabbing it and turn together with it
function trunkHopMove(dt) { const me = ME, H = me.hop; if (!H) return; H.t = Math.min(1, H.t + dt / H.d); const e = sstep(0, 1, H.t); me.x = lerp(H.x, me.x, e); me.y = lerp(H.y, me.y, e) + Math.sin(H.t * Math.PI) * .1; me.z = lerp(H.z, me.z, e); if (H.t >= 1) me.hop = null; }
function trunkMove(dt) {
  const me = ME, t = me.trunk, mx = maxSta(); if (!t || mx <= 5) { me.mode = ''; return; }
  let iz = 0, ix = 0; if (!invOpen && !ui.paused) { iz = (KEY.KeyW || KEY.ArrowUp ? 1 : 0) - (KEY.KeyS || KEY.ArrowDown ? 1 : 0); ix = (KEY.KeyD || KEY.ArrowRight ? 1 : 0) - (KEY.KeyA || KEY.ArrowLeft ? 1 : 0); }
  const jump = KEY.Space && !KEY._jl; me.steep = false;
  if (me.mode === 'perch') {
    trunkAt(t, t.h, _tk); me.x = _tk.x; me.z = _tk.z; me.y = t.y + perchTop(t); for (const q of OTH.values()) if (q.a === 'sit' && Math.abs(q.y - me.y) < 1 && Math.hypot(q.x - me.x, q.z - me.z) < .6 && String(q.n) + q.c > String(ME.id)) { me.x += .75; break; } me.ry = CAM.yaw; me.anim = 'sit'; me.sit = true; me.moving = false; me.hun = Math.min(60, me.hun); me.sta = Math.min(mx, me.sta + 8 * dt); trunkHopMove(dt);
    if (iz < 0 && !me.hop) { me.mode = 'trunk'; me.treeH = t.h - .15; me.treeV = 0; me.trunkA = CAM.yaw + Math.PI; trunkHop(.45); }
  } else {
    if (me.hop) iz = ix = 0;
    // pull with the arms, push with the legs: the speed pulses with the reaching; holding S lets go into a slide
    const an = me.g && me.g.userData.an, beat = an ? 1 - .38 * Math.cos((an.P || 0) * Math.PI * 4) : 1, want = iz > 0 ? 1.55 * climbSpeed() * beat : iz < 0 ? -3.3 : 0; me.treeV = (me.treeV || 0) + (want - (me.treeV || 0)) * damp(iz < 0 ? 5 : 14, dt);
    trunkAt(t, Math.max(0, me.treeH), _tk); const da = -ix * .95 * dt / Math.max(.45, _tk.r + TRUNK_GAP); me.trunkA += da; me.treeH += me.treeV * dt;
    for (const q of OTH.values()) if (q.a === 'tree' && Math.hypot(q.x - me.x, q.z - me.z) < 1.1) { const dy = q.y - (t.y + me.treeH); if (dy > 0 && dy < 1.75 && me.treeV > 0) { me.treeH -= me.treeV * dt; me.treeV = 0; } else if (dy <= 0 && dy > -1.75 && me.treeV < 0) { me.treeH -= me.treeV * dt; me.treeV = 0; } }      // one above the other, not one inside the other
    me.moving = !!(iz || ix); if (me.boost <= 0) me.sta -= (iz > 0 ? 3 : ix ? 1.8 : iz < 0 ? .9 : .5) * climbCost() * dt; trunkFace(dt, da);
    trunkAt(t, Math.max(0, me.treeH), _tk); const r = _tk.r + TRUNK_GAP; me.x = _tk.x + Math.sin(me.trunkA) * r; me.z = _tk.z + Math.cos(me.trunkA) * r; me.y = t.y + me.treeH; me.ry = me.trunkA + Math.PI; me.anim = 'tree'; const ground = getH(me.x, me.z); trunkHopMove(dt);
    if (me.treeH >= t.h) { me.mode = 'perch'; trunkHop(.5); sfx('ok'); hint('h_perch'); return; }
    if (!me.hop && (me.treeH <= .05 || (iz < 0 && me.y <= ground))) { if (me.treeV < -2) { sfx('step'); dust(me.x, ground + .1, me.z, 6, dustColor(me.x, me.z), { s: .16, sp: 1.2, up: .5, life: .6, a: .5 }); } me.mode = ''; me.x = _tk.x + Math.sin(me.trunkA) * (r + .25); me.z = _tk.z + Math.cos(me.trunkA) * (r + .25); me.y = getH(me.x, me.z); return; }
    if (me.sta <= 0) { me.sta = 0; me.mode = ''; me.hop = null; me.air = true; me.peak = me.y; me.vy = 0; me.vx = Math.sin(me.trunkA) * 1.6; me.vz = Math.cos(me.trunkA) * 1.6; toast(T('t_slip'), 'bad'); return; }
  }
  if (jump) { KEY._jl = true; me.mode = ''; me.hop = null; me.air = true; me.peak = me.y; me.noFall = false; me.vy = 5.2; me.vx = Math.sin(CAM.yaw) * 5; me.vz = Math.cos(CAM.yaw) * 5; me.sta = Math.max(0, me.sta - 4); sfx('whoosh'); }
}
function trunkInteract() {
  const me = ME, t = me.trunk, W = WS; if (me.mode === 'trunk') return { label: T('i_tree_keys'), go: () => { } };
  const palm = t.n.startsWith('palm'), leafy = t.n.startsWith('jtree');
  if ((palm || leafy) && !W.picked[t.key]) return { label: T('i_fruit') + ' ' + itemPic(palm ? 'coconut' : 'banana'), hold: .6, anim: 'sit', go: () => { if (invFull()) return hint('t_full'); act({ k: 'fruit', key: t.key, it: palm ? 'coconut' : 'banana' }); } };
  if (!W.scouted[t.key]) return { label: '👀 ' + T('i_scout'), hold: 1.2, anim: 'sit', go: () => act({ k: 'scout', key: t.key, x: me.x, z: me.z }) };
  return { label: T('i_climbdown'), go: () => { me.mode = 'trunk'; me.treeH = t.h - .2; me.treeV = 0; me.trunkA = CAM.yaw + Math.PI; trunkHop(.45); } };
}

// ---------------------------------------------------------------- using things
const eyePos = () => new THREE.Vector3(ME.x, ME.y + 1.5, ME.z);
function aimDir() { const p = CAM.pitch - (FP() ? 0 : .12); return new THREE.Vector3(Math.sin(CAM.yaw) * Math.cos(p), -Math.sin(p), Math.cos(CAM.yaw) * Math.cos(p)); }
function rayGround(from, d, max) { const q = new THREE.Vector3(); for (let t = 1; t < max; t += .25) { q.copy(from).addScaledVector(d, t); if (q.y <= getH(q.x, q.z)) { for (let k = 0; k < 5; k++) { q.addScaledVector(d, -.05); if (q.y > getH(q.x, q.z)) break; } q.y = getH(q.x, q.z); return q; } } return null; }
function attack(t) {
  const me = ME, d = ITEMS[t] || {}; if (me.punch > 0 || me.steep || me.air) return; if (me.sta < 6) return hint('t_tired');
  me.sta -= 6; me.atk = WEAPON_ANIM[t] || 'punch'; me.punch = .46; sfx('whoosh'); const si = skelNear(me.x, me.y, me.z, d.reach || 2.9); if (si >= 0) { const v = SKV[si]; me.ry = Math.atan2(v.x - me.x, v.z - me.z); setTimeout(() => act({ k: 'hit', i: si, w: t || '' }), 170); } else preyStrike(t);
}
function towTarget() {                           // the best teammate to throw the rope to: below me or in trouble, preferably where I look
  let b = null, bs = -1e9; const a = aimDir(); for (const { id, o } of teammates()) { const dx = o.x - ME.x, dy = o.y - ME.y, dz = o.z - ME.z, d = Math.hypot(dx, dy, dz); if (d > TOW_LEN - 1 || d < 1.5 || dy > 1.5) continue; if (!(dy < -1 || o.k || o.a === 'climb' || o.a === 'slide' || o.a === 'swim')) continue; const sc = (dx * a.x + dy * a.y + dz * a.z) / d * 8 - d * .2; if (sc > bs) { bs = sc; b = { id, o }; } } return b;
}
function planLine() {                            // from here down the steepest drop: points of a rope lying on the rock
  const me = ME; let ba = null, bd = -99; for (let k = 0; k < 16; k++) { const a = k / 16 * 6.2832; for (const r of [2.5, 4]) { const drop = me.y - getH(me.x + Math.sin(a) * r, me.z + Math.cos(a) * r), sc = Math.min(drop, 6) + Math.cos(a - CAM.yaw) * 5; if (drop > 2.4 && sc > bd) { bd = sc; ba = a; } } } if (ba == null) return null;
  const P = [[me.x, getH(me.x, me.z), me.z]]; let x = me.x, z = me.z, y = P[0][1], len = 0, dx = Math.sin(ba), dz = Math.cos(ba), flat = 0;
  while (len < LINE_LEN && P.length < 90) { const s = slopeAt(x, z); if (s.ang > .5) { dx = lerp(dx, -s.gx, .5); dz = lerp(dz, -s.gz, .5); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; } const st = .55 * Math.max(.22, Math.cos(s.ang)); x += dx * st; z += dz * st; const h = getH(x, z); if (h > y + .15) break; len += Math.hypot(st, h - y); flat = y - h < .12 ? flat + 1 : 0; y = h; P.push([+x.toFixed(2), +h.toFixed(2), +z.toFixed(2)]); if (flat > 3 && P[0][1] - y > 3) break; }
  return P[0][1] - y > 2 ? P : null;
}
function useGear(t) {                            // true = handled
  const me = ME;
  if (t === 'rope') {
    if (me.mode === 'perch') { const t = me.trunk, x = me.x + Math.sin(CAM.yaw) * 1.3, z = me.z + Math.cos(CAM.yaw) * 1.3, y0 = me.y - .4, y1 = Math.max(getH(x, z) + .5, y0 - LINE_LEN), P = []; for (let y = y0; y > y1; y -= .5) P.push([KNOT(x), KNOT(y), KNOT(z)]); if (P.length < 3) return true; me.quick[me.sel] = null; drawInv(); act({ k: 'line', p: P }); hint('h_swing'); return true; }
    if (me.zip) return true; if (towBy(me.id)) { act({ k: 'untow' }); return true; } if (me.steep || me.air) { hint('h_rope'); return true; }
    const m = towTarget(); if (m) { act({ k: 'tow', to: m.id }); me.atk = 'throw'; me.punch = .46; sfx('whoosh'); return true; }
    const p = planLine(); if (!p) { hint('h_rope'); return true; } me.quick[me.sel] = null; drawInv(); act({ k: 'line', p }); me.atk = 'throw'; me.punch = .46; return true;
  }
  if (t === 'hook') {
    if (me.zip) { if (me.zip.gun && !(me.zip.w > 0)) { me.zip.on = !me.zip.on; me.zip.stuck = 0; sfx('click'); } return true; } if (me.cd > 0) return true;
    if (inPit(me.x, me.y, me.z) >= 0) { hint('h_pit'); return true; } if (me.sta < 8) { hint('t_tired'); return true; }
    const h = hookRay(); if (!h || Math.hypot(h.x - me.x, h.y - me.y - 1, h.z - me.z) < 2.5) { hint('h_hook'); return true; }
    if (me.boost <= 0) me.sta -= 5; const D_ = Math.hypot(h.x - me.x, h.y - me.y - HOLD, h.z - me.z), wasAir = me.air; ropeStart({ x: h.x, y: h.y, z: h.z, tree: h.tree, gun: true, on: true, max: HOOK_RANGE + 1, len: D_, w: .06 + D_ / 55, w0: .06 + D_ / 55 }); me.anim = wasAir ? 'air' : 'point'; me.cd = .6; sfx('hook'); hint('h_gun');
    if (--me.hookN <= 0) { me.hookN = HOOK_USES; me.quick[me.sel] = null; toast(T('t_hook_broke'), 'bad'); drawInv(); } return true;
  }
  if (t === 'chalk') { me.chalk = 60; me.quick[me.sel] = null; drawInv(); sfx('ok'); toast(T('t_chalk')); dust(me.x, me.y + 1.1, me.z, 14, 0xffffff, { s: .16, sp: .8 }); return true; }
  if (t === 'chute') { hint('h_chute'); return true; }
  if (!t || ITEMS[t].w) { attack(t); return true; }
  return false;
}

// ---------------------------------------------------------------- flying things (same flight on every screen, only the host decides what was hit)
const PROJ = [];
const projStep = (p, dt) => { p.vy -= (p.w === 'bomb' ? 18 : 9) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.t = (p.t || 0) + dt; return p.y <= getH(p.x, p.z) || p.t > 6 || (p.t > .05 && solidAt(p.x, p.y, p.z)); };
function boom(x, y, z) {
  dust(x, y + .3, z, 26, 0xffb347, { s: .7, sp: 6, up: 3, life: .45, gr: 2.5, a: .95 }); dust(x, y + .3, z, 22, 0x4a4340, { s: .8, sp: 3.4, up: 2.6, life: 1.3, gr: 1.8, a: .7 }); dust(x, y + .3, z, 14, 0x7a5a3a, { s: .16, sp: 6, up: 7, g: 14, life: 1.1, gr: 0, a: 1 }); sfx('boom');
  const d = Math.hypot(ME.x - x, ME.y - y, ME.z - z); CAM.shake = Math.max(CAM.shake || 0, clamp(1 - d / 30, 0, 1)); if (d < 4.2 && !ME.ko && ME.held < 0 && inPit(ME.x, ME.y, ME.z) < 0) { ME.mode = ''; ME.zip = null; ME.slide = false; ME.air = true; ME.noFall = true; ME.peak = ME.y; ME.vy = 11 - d; ME.vx = (ME.x - x) * 1.6; ME.vz = (ME.z - z) * 1.6; ME.inj = Math.min(90, ME.inj + 5); }
}
// ---------------------------------------------------------------- pings, scouted suitcases
const PINGS = [], MARKS = [];
function pingSprite(ic, name, hex) { const g = new THREE.Group(), s = labelSprite(ic, '#fff'); s.scale.set(3.6, .9, 1); s.position.y = 2.1; g.add(s); if (name) { const n = labelSprite(name, hex || '#ffe9a8'); n.scale.set(2, .5, 1); n.position.y = 1.4; g.add(n); } const r = new THREE.Mesh(new THREE.TorusGeometry(.7, .05, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffd34d, fog: false, transparent: true, opacity: .9 })); r.rotation.x = Math.PI / 2; r.position.y = .15; g.add(r); g.userData.r = r; return g; }
function doPing() { const o = eyePos(), d = aimDir(), h = rayGround(o, d, 160); if (!h) return; let ic = '👇'; if (skelNear(h.x, h.y, h.z, 5) >= 0) ic = '💀'; else if (L.bags.some((b, i) => !WS.chests['bag' + i] && dist2(b.x, b.z, h.x, h.z) < 4)) ic = '🧳'; else if (h.y - ME.y > 6) ic = '⛰️'; act({ k: 'ping', ic, x: +h.x.toFixed(1), y: +h.y.toFixed(1), z: +h.z.toFixed(1) }); }
function onGearEv(e) {
  if (e.k === 'beast') { onBeast(e); return true; }
  if (e.k === 'proj') { const m = new THREE.Mesh(baked(e.w === 'bomb' ? 'it_bomb' : 'stone'), vcMat); m.castShadow = true; m.position.set(e.x, e.y, e.z); worldG.add(m); PROJ.push(Object.assign({}, e, { m, t: 0 })); return true; }
  if (e.k === 'boom') { boom(e.x, e.y, e.z); if (smashAt(e.x, e.y, e.z, true)) sfx('wood'); for (const p of PROJ) if (p.id === e.id) { p.t = 99; if (p.o === ME.id) preyBoom(e.x, e.y, e.z); } return true; }
  if (e.k === 'spark') { dust(e.x, e.y, e.z, 7, 0xfff1c8, { s: .13, sp: 2.4, life: .35 }); for (const p of PROJ) if (p.id === e.id) p.t = 99; if (e.hit) sfx('bonk'); return true; }
  if (e.k === 'hitfx') { const v = SKV[e.i]; if (v) { v.flash = .18; dust(v.x, v.y + 1.8, v.z, 9, 0xfff6dc, { s: .15, sp: 2.6, up: 1.6, life: .45 }); if (Math.hypot(v.x - ME.x, v.z - ME.z) < 6) CAM.shake = Math.max(CAM.shake || 0, .25); } return true; }
  if (e.k === 'ping') { const g = pingSprite(e.ic, e.n); g.position.set(e.x, e.y, e.z); scene.add(g); PINGS.push({ g, t: 7 }); while (PINGS.length > 8) scene.remove(PINGS.shift().g); sfx('pick'); return true; }
  if (e.k === 'marks') { for (const i of e.l) if (!MARKS.some(m => m.i === i)) { const b = L.bags[i], g = pingSprite('🧳'); g.position.set(b.x, b.y, b.z); scene.add(g); MARKS.push({ i, g }); PINGS.push({ g, t: 150, bag: i }); } return true; }
  if (e.k === 'heal') { if (ME.ko) { ME.ko = false; ME.sta = maxSta() * .5; } ME.inj = Math.max(0, ME.inj - 55); ME.poison = 0; ME.sta = Math.max(ME.sta, maxSta() * .5); sfx('ok'); toast(T('u_healed', [e.by]), 'ev'); dust(ME.x, ME.y + 1, ME.z, 8, 0x9dff8a, { s: .14, sp: .7, up: 1 }); return true; }
  if (e.k === 'towed') { sfx('rope'); if (e.on) toast(T('t_tow_me', [e.by]), 'ev'); return true; }
  return false;
}
const EMOTES = ['wave', 'cheer', 'point', 'dance'];
function doEmote(i) { ME.emote = { a: EMOTES[i], t: EMOTES[i] === 'dance' ? 5 : 2.4 }; if (i === 1) sfx('ok'); }
// every frame: ropes, projectiles, markers, canopies, dust
let stepT = 0, aimM = null, aimT = 0, aimH = null; const HOOKV = [];
function updateGear(dt) {
  updateRubble(dt);
  for (let i = PROJ.length - 1; i >= 0; i--) { const p = PROJ[i], x0 = p.x, y0 = p.y, z0 = p.z; let end = p.t > 90 || projStep(p, dt); if (p.o === ME.id && p.w !== 'bomb' && p.t < 90) { const b = preyOnPath(x0, y0, z0, p.x, p.y, p.z); if (b >= 0) { preyHit(b, p.q > .85 ? 2 : 1, x0, z0); end = true; } } p.m.position.set(p.x, p.y, p.z); p.m.rotation.x += dt * 11; if (p.w === 'bomb') dust(p.x, p.y + .2, p.z, 1, 0xffc26a, { s: .1, sp: .2, life: .3 }); if (end) { worldG.remove(p.m); PROJ.splice(i, 1); } }
  for (let i = PINGS.length - 1; i >= 0; i--) { const p = PINGS[i]; p.t -= dt; const d = p.g.position.distanceTo(camera.position), k = clamp(d / 11, 1, 7); p.g.scale.setScalar(k); p.g.userData.r.scale.setScalar(1 + Math.sin(GFX.t * 5) * .18); if (p.t <= 0 || (p.bag != null && WS && WS.chests['bag' + p.bag])) { scene.remove(p.g); PINGS.splice(i, 1); } }
  // ropes held between players and the grappling hook line
  for (const [a, b] of TOW) { const A_ = who(a), B_ = who(b); if (!A_ || !B_) continue; const pa = a === ME.id && FP() ? eyePos().add(new THREE.Vector3(Math.sin(CAM.yaw) * .55, -.5, Math.cos(CAM.yaw) * .55)) : handPos(A_), pb = b === ME.id && FP() ? eyePos().add(new THREE.Vector3(Math.sin(CAM.yaw) * .4, -.75, Math.cos(CAM.yaw) * .4)) : handPos(B_, .85), hl = a === ME.id ? ME.hauling : A_.f & 4; ropeLive('t' + b, pa, pb, hl ? .08 : Math.min(1.6, pa.distanceTo(pb) * .12)); }
  const busy = new Set(), tail = new THREE.Vector3(); let hi = 0;
  const swing = (id, q, a, line, left, part) => { const me_ = q === ME, fp = me_ && FP(), R_ = new THREE.Vector3(Math.sin(CAM.yaw - 1.57), 0, Math.cos(CAM.yaw - 1.57)), an = new THREE.Vector3(a[0], a[1], a[2]), hand = fp ? (line == null ? eyePos().addScaledVector(R_, .08).add(aimDir().multiplyScalar(1.05)).addScaledVector(_rs.set(0, 1, 0).applyQuaternion(camera.quaternion), -.21) : eyePos().add(tail.set(Math.sin(CAM.yaw) * .86, -.02, Math.cos(CAM.yaw) * .86))) : new THREE.Vector3(q.x + Math.sin(q.ry) * .2, q.y + HOLD + .1, q.z + Math.cos(q.ry) * .2), end = part < 1 ? hand.clone().lerp(an, part) : an;
    ropeLive('z' + id, hand, end, 0); if (line) busy.add(line); if (left > .6) ropeLive('y' + id, hand, new THREE.Vector3(hand.x - (q === ME && ME.zip ? ME.zip.vx * .08 : 0), hand.y - Math.min(left, 12), hand.z - (q === ME && ME.zip ? ME.zip.vz * .08 : 0)), 0);
    if (line == null) { let m = HOOKV[hi]; if (!m) { m = HOOKV[hi] = new THREE.Mesh(baked('hook_head'), vcMat); m.castShadow = true; scene.add(m); } hi++; m.visible = true; m.scale.setScalar(1.5); m.position.copy(end); _rc.subVectors(an, hand).normalize(); m.quaternion.setFromUnitVectors(_UP, _rc); } };
  if (ME.zip) { const Z = ME.zip; swing('me', ME, [Z.x, Z.y, Z.z], Z.gun ? null : Z.line || 0, Z.gun ? 0 : Z.max - Z.len, Z.w > 0 ? 1 - Z.w / Z.w0 : 1); }
  for (const [id, o] of OTH) if (o.zp) swing(id, o, o.zp, o.zp[3] < 0 ? null : o.zp[3], o.zp[4], 1);
  for (; hi < HOOKV.length; hi++) HOOKV[hi].visible = false; for (const [id, v] of LINEV) v.children[0].visible = !busy.has(id);
  // where the hook would land
  if (!aimM) { aimM = new THREE.Mesh(new THREE.TorusGeometry(.32, .045, 6, 24), new THREE.MeshBasicMaterial({ color: 0x8dff7a, fog: false, transparent: true, opacity: .95, depthTest: false })); aimM.renderOrder = 20; scene.add(aimM); }
  if (ME.quick[ME.sel] === 'hook' && !ME.zip && !ME.ko && ME.held < 0) { aimT -= dt; if (aimT <= 0) { aimT = .08; aimH = hookRay(); } } else aimH = null;
  aimM.visible = !!aimH; if (aimH) { aimM.position.set(aimH.x, aimH.y, aimH.z); aimM.quaternion.copy(camera.quaternion); aimM.scale.setScalar(Math.max(.6, aimM.position.distanceTo(camera.position) / 9)); }
  for (const v of RV.values()) if (v.userData.seen !== GFX.t) v.visible = false;
  // canopies + dust under running feet
  const one = (g, a, dx) => { if (!g) return; let c = g.userData.canopy; const on = a === 'glide' && !dx; if (on && !c) { c = g.userData.canopy = prop('canopy', 0, 2.35, -.1, 0, 1); g.add(c); } if (c) { const s = c.scale.x + ((on ? 1 : 0) - c.scale.x) * damp(9, dt); c.scale.setScalar(Math.max(.01, s)); c.visible = s > .05; c.rotation.z = Math.sin(GFX.t * 1.7) * .07; } };
  one(ME.g, ME.anim, ME.zip); for (const o of OTH.values()) one(o.g, o.a, o.zp);
  stepT += dt; if (stepT > .13) { stepT = 0; for (const q of [ME, ...OTH.values()]) { const a = q === ME ? ME.anim : q.a; if (a === 'run') dust(q.x, q.y + .04, q.z, 1, dustColor(q.x, q.z), { s: .16, sp: .5, up: .5, life: .6, a: .45 }); if (a === 'slide') dust(q.x, q.y + .1, q.z, 3, dustColor(q.x, q.z), { s: .3, sp: 1, up: .8 }); } }
  // light of the closest torch
  let tq = null; for (const q of [ME, ...OTH.values()]) { const h = q === ME ? ME.quick[ME.sel] : q.h; if (h === 'torch' && (!tq || dist2(q.x, q.z, ME.x, ME.z) < dist2(tq.x, tq.z, ME.x, ME.z))) tq = q; }
  if (tq && GFX.fireLight) { GFX.fireLight.position.set(tq.x + Math.sin(tq.ry) * .5, tq.y + 1.5, tq.z + Math.cos(tq.ry) * .5); GFX.fireLight.intensity = 1.5 + Math.sin(GFX.t * 17) * .2; if (Math.random() < dt * 9) dust(tq.x + Math.sin(tq.ry) * .55, tq.y + 1.45, tq.z + Math.cos(tq.ry) * .55, 1, 0xffa040, { s: .09, sp: .15, up: 1.4, life: .5, gr: -.1 }); }
  updateBars();
}
// health bars above skeletons that have been hit
function updateBars() {
  SKV.forEach((v, i) => { const w = WS && WS.skel[i], on = w && w.on && !w.dead && w.hp < SK_HP; if (!on) { if (v.bar) v.bar.visible = false; } else { if (!v.bar) { v.bar = new THREE.Group(); const mk = (c, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .16), new THREE.MeshBasicMaterial({ color: c, fog: false, depthTest: false, transparent: true })); m.renderOrder = 21 + z; v.bar.add(m); return m; }; mk(0x1b1512, 0).scale.set(1.06, 1.5, 1); v.bar.userData.f = mk(0xff5a3a, 1); scene.add(v.bar); } v.bar.visible = v.g.visible; v.bar.position.set(v.x, v.y + 3.35, v.z); v.bar.quaternion.copy(camera.quaternion); const f = v.bar.userData.f, k = clamp(w.hp / SK_HP, 0, 1); f.scale.x = Math.max(.01, k); f.position.x = -(1 - k) * .8; }
    if (v.flash > 0) { v.flash -= 1 / 60; v.g.scale.setScalar(1 + Math.max(0, v.flash) * .5); } });
}

// ---------------------------------------------------------------- host side
function gearHostAct(pid, a, st) {               // true = handled
  const W = Host.W;
  switch (a.k) {
    case 'tow': { const t = Host.S.get(a.to); if (!t || a.to === pid || Math.hypot(t.x - st.x, t.y - st.y, t.z - st.z) > TOW_LEN) return true; Host.tow = Host.tow.filter(q => q[0] !== pid && q[1] !== pid && q[1] !== a.to && q[0] !== a.to); Host.tow.push([pid, a.to]); hostEv(a.to, { k: 'towed', on: 1, by: name(pid) }); hostEv('*', { k: 'sfx', s: 'rope' }); return true; }
    case 'untow': Host.tow = Host.tow.filter(q => q[0] !== pid && q[1] !== pid); return true;
    case 'line': if (!Array.isArray(a.p) || a.p.length < 2) return true; if (W.lines.length >= 24) { hostEv(pid, { k: 'got', it: 'rope' }); return true; } W.lines.push({ id: ++W.lineId, p: a.p.slice(0, 90) }); hostToast('t_rope_set', [name(pid)]); Host.dirty = true; return true;
    case 'unline': { const i = W.lines.findIndex(l => l.id === a.id); if (i < 0) return true; W.lines.splice(i, 1); hostEv(pid, { k: 'got', it: 'rope' }); Host.dirty = true; return true; }
    case 'fruit': if (W.picked[a.key] || !['coconut', 'banana'].includes(a.it)) return true; W.picked[a.key] = 1; hostEv(pid, { k: 'got', it: a.it }); Host.dirty = true; return true;
    case 'scout': { if (W.scouted[a.key]) return true; W.scouted[a.key] = 1; Host.dirty = true; const l = []; L.bags.forEach((b, i) => { if (!W.chests['bag' + i] && dist2(b.x, b.z, a.x, a.z) < 85) l.push(i); }); hostToast(l.length ? 't_scout' : 't_scout0', [name(pid), l.length]); if (l.length) hostEv('*', { k: 'marks', l }); return true; }
    case 'beast': beastHostAct(pid, a); return true;
    case 'heal': hostEv(a.to, { k: 'heal', by: name(pid) }); return true;
    case 'ping': hostEv('*', { k: 'ping', ic: String(a.ic).slice(0, 4), n: name(pid), x: +a.x, y: +a.y, z: +a.z }); return true;
    case 'shoot': { const p = { id: ++Host.projId, w: a.w === 'bomb' ? 'bomb' : 'sling', x: +a.x, y: +a.y, z: +a.z, vx: +a.vx, vy: +a.vy, vz: +a.vz, q: +a.q || 0, t: 0, o: pid }; Host.proj.push(p); hostEv('*', Object.assign({ k: 'proj' }, p)); return true; }
  }
  return false;
}
function gearHostInit() { Host.tow = []; Host.proj = []; Host.projId = 0; Host.prey = {}; }
function gearHostTick(dt, P) {
  Host.tow = Host.tow.filter(([a, b]) => { const A_ = P.find(p => p.i === a), B_ = P.find(p => p.i === b); if (!A_ || !B_ || A_.k) return false; const d = Math.hypot(A_.x - B_.x, A_.y - B_.y, A_.z - B_.z); if (d > TOW_LEN + 4) return false; if (d < 1.9 && Math.abs(A_.y - B_.y) < 1.4) { hostToast('t_towed', [name(a), name(b)]); hostEv('*', { k: 'sfx', s: 'ok' }); return false; } return true; });
  for (let i = Host.proj.length - 1; i >= 0; i--) {
    const p = Host.proj[i]; let gone = false;
    for (let s = 0, n = Math.ceil(dt / .016); s < n && !gone; s++) {
      let hit = -1; const ground = projStep(p, dt / n); (Host.SK || []).forEach((k, j) => { const w = Host.W.skel[j]; if (w && w.on && !w.dead && Math.hypot(k.x - p.x, k.z - p.z) < .95 && p.y > k.y - .2 && p.y < k.y + 3.1) hit = j; });
      if (!ground && hit < 0) continue; gone = true;
      if (p.w === 'bomb') { const q = [p.x, Math.max(p.y, getH(p.x, p.z)), p.z].map(v => Math.round(v * 100) / 100); hostEv('*', { k: 'boom', id: p.id, x: q[0], y: q[1], z: q[2] }); (Host.W.booms = Host.W.booms || []).push(q); Host.dirty = true; (Host.SK || []).forEach((k, j) => { const d = Math.hypot(k.x - p.x, k.z - p.z); if (d < 5.2 && Math.abs(k.y - p.y) < 5) skelDamage(j, d < 2.5 ? 6 : 4, p.x, p.z, 1.6); }); }
      else { hostEv('*', { k: 'spark', id: p.id, x: p.x, y: p.y, z: p.z, hit: hit >= 0 ? 1 : 0 }); if (hit >= 0) skelDamage(hit, p.q > .85 ? 2 : 1, p.x - p.vx, p.z - p.vz, .3); }
    }
    if (gone) Host.proj.splice(i, 1);
  }
}

// ---------------------------------------------------------------- texts
const _gx = {
  pl: { s_lap: 'Tryb laptopa', s_lap1: 'Zrównoważony', s_lap2: 'Maks. płynność', s_fx: 'Efekty (blask, promienie słońca)', it_hook: 'Pistolet z hakiem', it_axe: 'Czekany', it_chalk: 'Magnezja', it_chute: 'Spadochron', it_spear: 'Włócznia', it_sling: 'Proca', it_bomb: 'Kokosowa bomba', it_torch: 'Pochodnia',
    i_trunk: 'Wespnij się na drzewo', i_tree_keys: 'W/S góra–dół · A/D dookoła · Spacja – zeskocz', i_fruit: 'Zerwij', i_scout: 'Rozejrzyj się za walizkami', i_climbdown: 'Zejdź (Spacja – zeskocz)', i_tow: 'Rzuć linę:', i_hauling: 'Ciągnij linę:', i_hang: '[F] Spuść linę ze skarpy',
    h_rope: 'Lina: F przy krawędzi spuszcza ją w dół. Gdy kolega jest niżej, F rzuca mu ją – potem trzymaj E i ciągnij.', h_hook: 'Wyceluj w skałę albo pień drzewa. Lina ma 18 m – zielone kółko pokazuje, gdzie hak się złapie.', h_gun: 'Zwija się sam · WASD – bujaj · LPM/F – stop/zwijaj · Shift – popuść · Spacja – puść się', i_grab: 'Chwyć linę i bujaj się', h_swing: 'A/D – bujaj się · W/S – góra–dół · Spacja – puść się z rozpędu', h_chute: 'Spadochron otwierasz Spacją w powietrzu.', h_perch: 'Siedzisz w koronie – tu odzyskasz siły i zobaczysz więcej.', t_chalk: 'Magnezja: przez minutę wspinasz się dwa razy oszczędniej', t_hook_broke: 'Kotwiczka się zużyła', t_torch_out: 'Pochodnia zgasła', t_caught: 'Lina gracza {0} cię trzyma!', t_tow_me: '{0} rzuca ci linę! Trzymaj się', t_towed: '{0} wciąga gracza {1} na górę!', t_scout: '{0} wypatruje z drzewa walizki: {1}', t_scout0: '{0} rozgląda się, ale w pobliżu nie ma walizek' },
  en: { s_lap: 'Laptop mode', s_lap1: 'Balanced', s_lap2: 'Max smoothness', s_fx: 'Effects (glow, sun rays)', it_hook: 'Grapple gun', it_axe: 'Ice axes', it_chalk: 'Chalk', it_chute: 'Parachute', it_spear: 'Spear', it_sling: 'Slingshot', it_bomb: 'Coconut bomb', it_torch: 'Torch',
    i_trunk: 'Climb the tree', i_tree_keys: 'W/S up–down · A/D around · Space – jump off', i_fruit: 'Pick', i_scout: 'Look around for suitcases', i_climbdown: 'Climb down (Space – jump)', i_tow: 'Throw the rope:', i_hauling: 'Pull the rope:', i_hang: '[F] Hang the rope down the edge',
    h_rope: 'Rope: F at an edge hangs it down. If a mate is below, F throws it to them – then hold E to pull.', h_hook: 'Aim at rock or a tree trunk. The rope is 18 m long – a green ring shows where the hook will catch.', h_gun: 'Winds itself in · WASD – swing · LMB/F – stop/reel · Shift – let out · Space – let go', i_grab: 'Grab the rope and swing', h_swing: 'A/D – swing · W/S – up–down · Space – let go with speed', h_chute: 'Open the parachute with Space in mid-air.', h_perch: 'You sit in the treetop – rest here and see further.', t_chalk: 'Chalk: climbing costs half the stamina for a minute', t_hook_broke: 'The hook is worn out', t_torch_out: 'The torch went out', t_caught: '{0}\'s rope catches you!', t_tow_me: '{0} throws you a rope! Hold on', t_towed: '{0} pulls {1} up!', t_scout: '{0} spots suitcases from the tree: {1}', t_scout0: '{0} looks around, but there are no suitcases nearby' },
  de: { s_lap: 'Laptop-Modus', s_lap1: 'Ausgewogen', s_lap2: 'Max. Bildrate', s_fx: 'Effekte (Leuchten, Sonnenstrahlen)', it_hook: 'Enterhakenpistole', it_axe: 'Eispickel', it_chalk: 'Magnesia', it_chute: 'Fallschirm', it_spear: 'Speer', it_sling: 'Schleuder', it_bomb: 'Kokosbombe', it_torch: 'Fackel',
    i_trunk: 'Auf den Baum klettern', i_tree_keys: 'W/S hoch–runter · A/D herum · Leertaste – abspringen', i_fruit: 'Pflücken', i_scout: 'Nach Koffern Ausschau halten', i_climbdown: 'Runterklettern (Leertaste – springen)', i_tow: 'Seil werfen:', i_hauling: 'Seil ziehen:', i_hang: '[F] Seil an der Kante herablassen',
    h_rope: 'Seil: F an einer Kante lässt es herab. Ist ein Freund weiter unten, wirft F es ihm zu – dann E halten und ziehen.', h_hook: 'Ziele auf Fels oder einen Baumstamm. Das Seil ist 18 m lang – ein grüner Ring zeigt, wo der Haken hält.', h_gun: 'Wickelt selbst auf · WASD – schwingen · LMT/F – Stopp/Aufwickeln · Umschalt – nachlassen · Leertaste – loslassen', i_grab: 'Seil greifen und schwingen', h_swing: 'A/D – schwingen · W/S – hoch–runter · Leertaste – mit Schwung loslassen', h_chute: 'Fallschirm in der Luft mit der Leertaste öffnen.', h_perch: 'Du sitzt in der Baumkrone – hier erholst du dich und siehst weiter.', t_chalk: 'Magnesia: Klettern kostet eine Minute lang nur halb so viel', t_hook_broke: 'Der Haken ist verschlissen', t_torch_out: 'Die Fackel ist erloschen', t_caught: 'Das Seil von {0} hält dich!', t_tow_me: '{0} wirft dir ein Seil zu! Halt dich fest', t_towed: '{0} zieht {1} hoch!', t_scout: '{0} entdeckt vom Baum Koffer: {1}', t_scout0: '{0} schaut sich um, aber keine Koffer in der Nähe' },
  fr: { s_lap: 'Mode portable', s_lap1: 'Équilibré', s_lap2: 'Fluidité max.', s_fx: 'Effets (lueur, rayons du soleil)', it_hook: 'Pistolet grappin', it_axe: 'Piolets', it_chalk: 'Magnésie', it_chute: 'Parachute', it_spear: 'Lance', it_sling: 'Lance-pierre', it_bomb: 'Bombe coco', it_torch: 'Torche',
    i_trunk: 'Grimper à l\'arbre', i_tree_keys: 'W/S haut–bas · A/D autour · Espace – sauter', i_fruit: 'Cueillir', i_scout: 'Repérer des valises', i_climbdown: 'Descendre (Espace – sauter)', i_tow: 'Lancer la corde :', i_hauling: 'Tirer la corde :', i_hang: '[F] Dérouler la corde au bord',
    h_rope: 'Corde : F au bord la déroule. Si un ami est plus bas, F la lui lance – puis maintenez E pour tirer.', h_hook: 'Visez la roche ou un tronc. La corde fait 18 m – un anneau vert montre où le crochet s\'accroche.', h_gun: 'S\'enroule tout seul · WASD – se balancer · clic/F – stop/enrouler · Maj – donner du mou · Espace – lâcher', i_grab: 'Saisir la corde et se balancer', h_swing: 'A/D – se balancer · W/S – haut–bas · Espace – lâcher avec élan', h_chute: 'Ouvrez le parachute avec Espace en l\'air.', h_perch: 'Vous êtes au sommet de l\'arbre – reposez-vous et voyez plus loin.', t_chalk: 'Magnésie : grimper coûte moitié moins pendant une minute', t_hook_broke: 'Le grappin est usé', t_torch_out: 'La torche s\'est éteinte', t_caught: 'La corde de {0} vous retient !', t_tow_me: '{0} vous lance une corde ! Tenez bon', t_towed: '{0} hisse {1} !', t_scout: '{0} repère des valises depuis l\'arbre : {1}', t_scout0: '{0} regarde autour, mais aucune valise à proximité' },
  uk: { s_lap: 'Режим ноутбука', s_lap1: 'Збалансований', s_lap2: 'Макс. плавність', s_fx: 'Ефекти (сяйво, промені сонця)', it_hook: 'Пістолет із гаком', it_axe: 'Льодоруби', it_chalk: 'Магнезія', it_chute: 'Парашут', it_spear: 'Спис', it_sling: 'Рогатка', it_bomb: 'Кокосова бомба', it_torch: 'Смолоскип',
    i_trunk: 'Залізти на дерево', i_tree_keys: 'W/S вгору–вниз · A/D навколо · Пробіл – стрибнути', i_fruit: 'Зірвати', i_scout: 'Пошукати очима валізи', i_climbdown: 'Злізти (Пробіл – стрибнути)', i_tow: 'Кинути мотузку:', i_hauling: 'Тягни мотузку:', i_hang: '[F] Спустити мотузку з краю',
    h_rope: 'Мотузка: F біля краю спускає її вниз. Якщо друг нижче, F кидає її йому – потім тримай E і тягни.', h_hook: 'Цілься у скелю або стовбур. Мотузка має 18 м – зелене коло показує, де зачепиться гак.', h_gun: 'Змотується сам · WASD – гойдатися · ЛКМ/F – стоп/змотати · Shift – попустити · Пробіл – відпустити', i_grab: 'Схопити мотузку й гойдатися', h_swing: 'A/D – гойдатися · W/S – вгору–вниз · Пробіл – відпустити з розгону', h_chute: 'Парашут відкривається Пробілом у повітрі.', h_perch: 'Ти на верхівці дерева – тут можна відпочити й бачити далі.', t_chalk: 'Магнезія: хвилину лазіння коштує вдвічі менше сил', t_hook_broke: 'Гак зносився', t_torch_out: 'Смолоскип згас', t_caught: 'Мотузка гравця {0} тебе тримає!', t_tow_me: '{0} кидає тобі мотузку! Тримайся', t_towed: '{0} витягує гравця {1} нагору!', t_scout: '{0} бачить з дерева валізи: {1}', t_scout0: '{0} озирається, але валіз поруч немає' }
};
const _gh = {
  pl: '\n• DRZEWA: E przy pniu – wspinasz się. Na górze odpoczniesz, zerwiesz owoc i wypatrzysz walizki dla całej ekipy.\n• LINA (F): przy krawędzi spuszcza się w dół; gdy ktoś jest niżej – rzucasz mu ją i trzymając E, wciągasz (także nieprzytomnego).\n• SPRZĘT: pistolet z hakiem (lina 18 m, sam się zwija), czekany (działają w plecaku), magnezja, spadochron (Spacja w powietrzu).\n• WALKA (LPM/F): włócznia, czekan, łopata, pochodnia, proca, kokosowa bomba.\n• Q – pokaż ekipie miejsce, 5–8 – gesty (machanie, radość, wskazanie, taniec).',
  en: '\n• TREES: E at a trunk to climb. At the top you can rest, pick fruit and spot suitcases for the whole team.\n• ROPE (F): hangs down from an edge; if a mate is below you throw it to them and hold E to pull them up (even knocked out).\n• GEAR: grapple gun (18 m rope, winds itself in), ice axes (work from the backpack), chalk, parachute (Space in mid-air).\n• FIGHTING (LMB/F): spear, ice axe, shovel, torch, slingshot, coconut bomb.\n• Q – ping a spot for the team, 5–8 – emotes (wave, cheer, point, dance).',
  de: '\n• BÄUME: E am Stamm zum Klettern. Oben ausruhen, Früchte pflücken und Koffer für das Team entdecken.\n• SEIL (F): hängt an einer Kante herab; ist jemand weiter unten, wirfst du es ihm zu und ziehst mit E (auch Bewusstlose).\n• AUSRÜSTUNG: Enterhakenpistole (18 m Seil), Eispickel (wirken im Rucksack), Magnesia, Fallschirm (Leertaste in der Luft).\n• KAMPF (LMT/F): Speer, Eispickel, Schaufel, Fackel, Schleuder, Kokosbombe.\n• Q – Ort markieren, 5–8 – Gesten (winken, jubeln, zeigen, tanzen).',
  fr: '\n• ARBRES : E au pied du tronc pour grimper. En haut : repos, fruits et valises repérées pour toute l\'équipe.\n• CORDE (F) : se déroule depuis un bord ; si un ami est plus bas, lancez-la-lui et maintenez E pour le hisser (même inconscient).\n• MATÉRIEL : pistolet grappin (corde de 18 m), piolets (actifs dans le sac), magnésie, parachute (Espace en l\'air).\n• COMBAT (clic gauche/F) : lance, piolet, pelle, torche, lance-pierre, bombe coco.\n• Q – signaler un lieu, 5–8 – gestes (saluer, fêter, montrer, danser).',
  uk: '\n• ДЕРЕВА: E біля стовбура – лізти. Нагорі можна відпочити, зірвати плід і побачити валізи для всієї команди.\n• МОТУЗКА (F): спускається з краю; якщо хтось нижче – кинь її йому і тримай E, щоб витягнути (навіть непритомного).\n• СПОРЯДЖЕННЯ: пістолет із гаком (мотузка 18 м), льодоруби (діють у рюкзаку), магнезія, парашут (Пробіл у повітрі).\n• БІЙ (ЛКМ/F): спис, льодоруб, лопата, смолоскип, рогатка, кокосова бомба.\n• Q – показати місце, 5–8 – жести (махати, радіти, вказати, танцювати).'
};
for (const l in _gx) { Object.assign(I18N[l], _gx[l]); I18N[l].how_text += _gh[l]; }
