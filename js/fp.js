// Survivors - first-person view: you see only your own hands and feet.
// On a wall the hands work independently: left / right mouse button reaches with that hand where you look,
// the hand grips the rock and the body pulls up to it. Alternating hands is fastest and cheapest.
'use strict';
const VM = { g: null, feet: null, ci: -1, hand: {}, foot: {}, last: '', auto: 0, bob: 0, held: '', heldM: null };
const FP = () => SET.view !== 1;                // 0 = first person (default), 1 = third person

function vmPart(ci, name) { const g = new THREE.Group(); g.add(new THREE.Mesh(charData(ci).vm[name], charMat)); return g; }   // own hand (sleeve + fingers) or foot
function buildViewmodel(ci) {
  if (VM.g) { camera.remove(VM.g); scene.remove(VM.feet); }
  if (!camera.parent) scene.add(camera);
  VM.ci = ci; VM.g = new THREE.Group(); camera.add(VM.g); VM.feet = new THREE.Group(); scene.add(VM.feet);
  for (const s of ['L', 'R']) {
    const h = vmPart(ci, 'vh' + s); h.scale.setScalar(.95); VM.g.add(h);
    VM.hand[s] = { m: h, reach: 0, grip: null, from: new THREE.Vector3(), pos: new THREE.Vector3() };
    const f = vmPart(ci, 'vf' + s); VM.feet.add(f); VM.foot[s] = { m: f, lift: 0 };
  }
  VM.held = ''; VM.heldM = null;
}
const HAND_REST = { L: new THREE.Vector3(-.36, -.44, -.62), R: new THREE.Vector3(.36, -.44, -.62) };
const HAND_WALL = { L: new THREE.Vector3(-.32, -.06, -.62), R: new THREE.Vector3(.32, -.06, -.62) };
const _fv = new THREE.Vector3(), _fw = new THREE.Vector3();

// LMB / RMB on a wall: reach with that hand
function handGrab(side) {
  const me = ME; if (!FP() || !me.steep || me.zip || me.pulled || me.mode || me.slide || me.air || me.ko || me.held >= 0) return false;
  const H = VM.hand[side]; if (!H || H.reach > 0) return true;
  if (me.sta < 2) { hint('t_tired'); return true; }
  H.reach = .2; H.from.copy(H.m.position); H.grip = null; H.manual = true; return true;
}
// called by the climbing code when a manual reach finishes: move the body along the wall towards where you look
function handStep(side, sl, ca, rx, rz) {
  const me = ME, same = VM.last === side; VM.last = side;
  const up = clamp(.9 - CAM.pitch * 1.6, -1, 1);                   // look up = climb up, look down = climb down
  let rel = CAM.yaw - Math.atan2(sl.gx, sl.gz); rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  const lat = clamp(-Math.sin(rel) * 1.7, -1, 1), d = (same ? .3 : .62) * climbSpeed(), rope = ropeNear(me.x, me.z);
  const n = { x: me.x + (sl.gx * up * ca + rx * lat * .9) * d * (rope ? 1.4 : 1), z: me.z + (sl.gz * up * ca + rz * lat * .9) * d * (rope ? 1.4 : 1) };
  constrain(me.z, n); me.x = n.x; me.z = n.z; me.y = groundAt(me.x, me.z);
  if (me.boost <= 0) me.sta -= (up < 0 ? .6 : same ? 2.6 : 1.5) * (rope ? .4 : 1) * climbCost() * (me.bio === B_SNOW || me.bio === B_STORM ? 1.2 : 1);
  sfx('step');
}
function updateViewmodel(dt) {
  const fp = FP() && phase === 'play'; if (!VM.g) return;
  VM.g.visible = fp && ME.held < 0 && ME.anim !== 'ko' && ME.anim !== 'swim'; VM.feet.visible = fp && ME.anim !== 'ko' && ME.anim !== 'tree' && ME.mode !== 'perch';
  if (ME.g) ME.g.visible = !fp;
  if (!fp) return;
  const climb = ME.anim === 'climb' || ME.anim === 'tree', moving = ME.moving, k = Math.min(1, dt * 12);
  VM.bob += dt * (ME.anim === 'run' ? 11 : moving ? 7.5 : 1.5);
  // auto climbing (W/S) swaps hands by itself
  if (climb && moving && !VM.hand.L.reach && !VM.hand.R.reach) { VM.auto -= dt; if (VM.auto <= 0) { VM.auto = .32; const s = VM.last === 'L' ? 'R' : 'L'; VM.last = s; const H = VM.hand[s]; H.reach = .18; H.from.copy(H.m.position); H.grip = null; H.manual = false; } }
  const doing = climb && USE && USE.kind === 'do' && ME.anim === 'climb';                  // one hand lets go of the wall to use something
  for (const s of ['L', 'R']) {
    const H = VM.hand[s], m = H.m, sg = s === 'L' ? -1 : 1;
    let target, rx;
    if (climb && !(doing && s === 'R')) {
      if (H.reach > 0) {                         // reaching up to a new hold
        H.reach -= dt; const t = 1 - Math.max(0, H.reach) / .2, up = clamp(.9 - CAM.pitch * 1.6, -1, 1);
        target = _fv.copy(HAND_WALL[s]); if (ME.anim === 'tree') { target.x *= .8; target.z += .17; } target.y += .32 * up * Math.sin(t * Math.PI * .5) + Math.sin(t * Math.PI) * .08; target.z -= .12 * t;
        m.position.lerpVectors(H.from, target, Math.min(1, t * 1.1));
        if (H.reach <= 0) { H.grip = m.position.clone(); camera.localToWorld(H.grip); H.ready = H.manual; }
      } else if (H.grip) {                       // gripping: the hand stays on the rock while the body moves
        _fw.copy(H.grip); camera.worldToLocal(_fw);
        if (_fw.y < -.7 || _fw.length() > 1.2 || _fw.z > -.3) H.grip = null; else m.position.lerp(_fw, Math.min(1, dt * 30));
      } else m.position.lerp(_fv.copy(HAND_WALL[s]).setY(HAND_WALL[s].y - .1), k);
      rx = Math.PI / 2 + .55; m.rotation.set(rx, 0, sg * -.25);
    } else {
      H.reach = 0; H.grip = null;
      target = _fv.copy(HAND_REST[s]);
      if (moving) { target.y += Math.sin(VM.bob + (s === 'L' ? 0 : Math.PI)) * .035; target.z += Math.cos(VM.bob + (s === 'L' ? 0 : Math.PI)) * .05; }
      else target.y += Math.sin(VM.bob) * .008;
      if (ME.anim === 'carry') { target.y += .45; target.z -= .05; }
      let pit = 0, yaw = 0, fast = 0, rol = 0;
      if (ME.punch > 0) {                        // wind up, strike, come back
        const q = 1 - ME.punch / .46, w = sstep(0, .34, q) * (1 - sstep(.36, .56, q)), h = sstep(.34, .56, q) * (1 - sstep(.72, 1, q)); fast = 1;
        if (s === 'R') { if (ME.atk === 'swing') { target.x += .12 * w - .5 * h; target.y += .52 * w + .02 * h; target.z += .12 * w - .22 * h; pit = 1.15 * w - .7 * h; yaw = -.5 * w + .9 * h; } else if (ME.atk === 'thrust') { target.x += .04 * w - .22 * h; target.y += .16 * w + .26 * h; target.z += .3 * w - .5 * h; pit = -.1 * h; } else if (ME.atk === 'throw') { target.y += .55 * w + .2 * h; target.z += .2 * w - .42 * h; target.x -= .15 * h; pit = 1.3 * w - .5 * h; } else { target.x += .06 * w - .28 * h; target.y += .1 * w + .3 * h; target.z += .2 * w - .36 * h; } }
        else { target.y += .1 * w; target.z += .06 * h; }
      }
      if (USE && ME.punch <= 0) {
        const u = USE, q = u.q, beat = Math.abs(Math.sin(GFX.t * 9.8)), R = s === 'R', P = u.kind === 'do' ? USE_POSE[u.t] : ''; if (P || u.kind === 'aim') fast = 1;
        if (u.kind === 'aim' && u.t === 'sling') { if (R) { target.set(.1, -.42, -.78); pit = .95; rol = .12; } else { target.set(-.2 + q * .03, -.46 + q * .03, -.74 + q * .4); pit = .72; rol = .85; } }
        else if (u.kind === 'aim') { if (R) { target.set(.4, -.42 + q * .05, -.62 + q * .1); pit = .95 + q * .3; rol = -.1; } else { target.set(-.26, -.4, -.7); pit = .35; } }
        else if (P === 'eat') { if (R) { target.set(.2, -.52 + beat * .03 + sstep(0, .2, q) * .07, -.52); pit = 1.02 + beat * .06; rol = -.62; } }
        else if (P === 'drink') { if (R) { target.set(.18, -.5 + sstep(0, .25, q) * .1, -.5); pit = 1.1 + q * .3; rol = -.55; } }
        else if (P === 'heal') { const b = Math.sin(GFX.t * 9); target.set(sg * (.3 + b * sg * .03), -.5, -.62 + b * sg * .05); pit = .62; rol = -sg * .72; }
        else if (P === 'hammer') { if (R) { target.set(.26, -.42 + beat * .14, -.6); pit = .7 + beat * .45; rol = -.4; } }
        else if (P === 'flare') { if (R) { target.set(.28, -.22, -.6); pit = 1.2; } }
      }
      if (VM.kick > 0 && VM.held === 'sling') target.z -= VM.kick * .08;
      if (ME.anim === 'haul') { let t = GFX.t * .8 + (s === 'L' ? .5 : 0); t -= Math.floor(t); const r = t < .62 ? t / .62 : 1 - (t - .62) / .38; target.set(sg * .07, -.3 + (t > .62 ? .07 : 0), -.88 + r * .34); fast = 1; }
      if (ME.zip && ME.zip.gun) { if (s === 'R') { target.set(.33, -.46, -.62); rol = -.3; const e = ME.zip; pit = clamp(Math.atan2(e.y - ME.y - 1.5, Math.hypot(e.x - ME.x, e.z - ME.z)) + CAM.pitch, -.1, .5); } else { target.set(-.36, -.52, -.62); pit = .5; rol = .75; } }
      else if (ME.anim === 'hang') { const c = Math.sin(GFX.t * 8) * sg * (KEY.KeyW || KEY.KeyS ? .09 : 0); target.set(sg * .27, -.5 + sg * .04 + c, -.72); pit = .98; rol = -sg * .75; }
      if (ME.anim === 'glide') { target.set(sg * .36, .3, -.42); pit = 1.1; }
      if (ME.anim === 'wave' && s === 'R') { target.set(.34 + Math.sin(GFX.t * 9) * .1, .04, -.66); pit = 1; } if (ME.anim === 'cheer') { target.set(sg * .34, .06 + Math.abs(Math.sin(GFX.t * 7)) * .12, -.62); pit = 1; } if (ME.anim === 'point' && s === 'R') target.set(.14, -.12, -.85); if (ME.anim === 'dance') target.y += .2 + Math.sin(GFX.t * 8) * sg * .14;
      if (ME.anim === 'air' && !ME.glide) { target.y += .14 + Math.sin(GFX.t * 11 + sg) * .03; target.x += sg * .06; pit = .35; }
      if (ME.sawing && ME.anim === 'saw') { target.z += Math.sin(GFX.t * 18) * .12; target.x -= sg * .08; }
      if (ME.anim === 'pull') { target.y += .1; target.z -= .1; }
      const kk = fast ? Math.min(1, dt * 26) : k; m.position.lerp(target, kk);
      m.rotation.x += (Math.PI / 2 - .3 + pit - (ME.anim === 'carry' ? .9 : 0) - m.rotation.x) * kk; m.rotation.y += (yaw - m.rotation.y) * kk; m.rotation.z += ((sg * -.18) + rol - m.rotation.z) * k;
    }
  }
  // item in the right hand
  const want = (climb && !doing) || ME.anim === 'carry' || ME.anim === 'swim' ? '' : (ME.quick[ME.sel] || '');
  if (want !== VM.held) { const h = VM.hand.R.m; if (VM.heldM) h.remove(VM.heldM); VM.heldM = null; VM.held = want; if (want) { const def = ITEMS[want], it = new THREE.Mesh(baked(want === 'sling' ? 'sling_fork' : 'it_' + (def.model || want)), vcMat); poseHeld(it, want); if (want === 'hook') { it.rotation.set(3.14, 0, 0); it.position.set(0, -.34, -.05); } if (!LONG.has(want)) poseSmall(it, -1.85, -.34, -.075); else if (want !== 'saw' && want !== 'shovel' && want !== 'hook') { it.rotation.x = -1.85; it.position.set(0, -.33, want === 'spear' ? 0 : -.07); } h.add(it); VM.heldM = it; } }
  if (VM.heldM && VM.held === 'spear') VM.heldM.rotation.x += ((ME.punch > 0 && ME.atk === 'thrust' ? -2.85 : -1.95) - VM.heldM.rotation.x) * Math.min(1, dt * 22);
  // feet: below you, facing where you walk; on a wall they push up one after the other
  const ry = ME.g ? ME.g.rotation.y : ME.ry; VM.feet.position.set(ME.x, ME.y, ME.z); VM.feet.rotation.y = ry;
  for (const s of ['L', 'R']) {
    const F = VM.foot[s], m = F.m, sg = s === 'L' ? -1 : 1, ph = VM.bob + (s === 'L' ? 0 : Math.PI);
    let y = .24, z = 0, rx = 0;
    if (climb) { y = .3 + Math.max(0, Math.sin(ph)) * (moving ? .22 : 0); z = -.18; rx = -.5 + (moving ? Math.sin(ph) * .4 : 0); }
    else if (moving) { z = Math.sin(ph) * .22; y = .24 + Math.max(0, Math.cos(ph)) * .06; rx = Math.sin(ph) * .35; }
    m.position.set(sg * .13, y, z + .05); m.rotation.set(rx, 0, 0);
  }
}
function updateCameraFP(dt) {
  const me = ME, fx = Math.sin(CAM.yaw), fz = Math.cos(CAM.yaw), p = clamp(CAM.pitch, -1.4, 1.4);
  let eh = 1.62, ox = 0, oz = 0;
  if (me.anim === 'climb' || me.anim === 'slide') { const sl = slopeAt(me.x, me.z); ox = -sl.gx * .5; oz = -sl.gz * .5; eh = 1.45; }
  else if (me.anim === 'ko') eh = .45; else if (me.anim === 'sit') eh = 1.05; else if (me.anim === 'swim') eh = .55;
  else if (me.moving && !me.air) eh += Math.abs(Math.sin(VM.bob)) * .045;
  const x = me.x + ox, y = Math.max(me.y + eh, getH(me.x + ox, me.z + oz) + .35), z = me.z + oz;
  if (me.anim === 'tree') { camera.position.set(x - Math.sin(me.ry) * .42, me.y + 1.45, z - Math.cos(me.ry) * .42); camera.lookAt(camera.position.x + fx * Math.cos(p), camera.position.y - Math.sin(p), camera.position.z + fz * Math.cos(p)); return; }
  camera.position.set(x, y, z);
  camera.lookAt(x + fx * Math.cos(p), y - Math.sin(p), z + fz * Math.cos(p));
}
