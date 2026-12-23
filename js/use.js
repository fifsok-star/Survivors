// Survivors - using what you hold. Press = start, hold = do it (eat, bandage, hammer) or aim (slingshot, bomb), release = shoot.
'use strict';
let USE = null;                                  // { t, kind: 'aim' | 'do' | 'tool' | 'hit', q: 0..1, key: 'F' | 'M', n: bites so far }
const USE_AIM = { sling: { t: .75, v0: 17, v1: 42, sta: 3, cd: .3 }, bomb: { t: .8, v0: 8, v1: 19, sta: 6, cd: .7 } };
const USE_DO = { meat: 1.4, coconut: 1.2, banana: 1.0, can: 1.5, drink: .9, tea: 1.2, medkit: 1.9, piton: .9, chalk: .8, flare: .45 };
const USE_POSE = { meat: 'eat', coconut: 'eat', banana: 'eat', can: 'eat', drink: 'drink', tea: 'drink', medkit: 'heal', chalk: 'heal', piton: 'hammer', flare: 'flare' };
const CRUMB = { meat: 0xb4542c, coconut: 0xffffff, banana: 0xffe27a, can: 0xd08a4a };
const curItem = () => ME.quick[ME.sel];
function useBlocked(t) {                         // a reason why it can't be used right now (key of a hint) or ''
  const me = ME, d = ITEMS[t] || {};
  if (d.food) return me.hun < 2 && me.heat < 10 ? 'u_full' : '';
  if (t === 'medkit') return me.inj < 3 && me.poison < 3 && !healTarget() ? 't_healthy' : '';
  if (t === 'piton') return me.steep ? '' : 'h_piton';
  if (t === 'bomb') return inPit(me.x, me.y, me.z) >= 0 ? 'h_pit' : me.steep ? 'u_nowall' : '';
  if (t === 'sling') return me.steep ? 'u_nowall' : '';
  if (t === 'flare') return me.steep ? 'u_nowall' : '';
  return '';
}
function healTarget() {                          // a hurt teammate in front of me
  if (curItem() !== 'medkit' || ME.steep) return null; let b = null, bd = 2.6; for (const { id, o } of teammates()) { const d = Math.hypot(o.x - ME.x, o.y - ME.y, o.z - ME.z), f = Math.sin(CAM.yaw) * (o.x - ME.x) + Math.cos(CAM.yaw) * (o.z - ME.z); if (d < bd && f > d * .35 && (o.k || (o.mx || 100) < 97)) { bd = d; b = { id, o }; } } return b;
}
const toolHere = t => !!(curI && curI.tool && curI.tool === t && !ME.steep && !ME.air && !(t === 'rope' && (towTarget() || towBy(ME.id))));      // a mate below comes before tying the rope
function useStart(key) {
  const me = ME, t = curItem(); if (phase !== 'play' || me.ko || me.held >= 0 || USE || invOpen || ui.paused) return;
  if (mapOpen >= 0) { showMap(mapOpen); return; }
  if (me.zip) { if (me.zip.gun) useGear('hook'); return; }
  if (toolHere(t)) { USE = { t, kind: 'tool', q: 0, key }; return; }        // dig, saw, tie: the tool in hand does the job
  if (USE_AIM[t] || USE_DO[t]) { const why = useBlocked(t); if (why) return hint(why); if (me.mode === 'trunk' || me.air && USE_DO[t]) return; if (USE_AIM[t]) { if (me.cd > 0 || me.punch > 0) return; if (me.sta < 5) return hint('t_tired'); } USE = { t, kind: USE_AIM[t] ? 'aim' : 'do', q: 0, key, n: 0, heal: t === 'medkit' ? healTarget() : null }; if (t === 'sling') sfx('stretch'); return; }
  if (!t || ITEMS[t].w) { USE = { t, kind: 'hit', q: 0, key }; attack(t); return; }
  useItem();
}
function useEnd(key) { if (!USE || (key && USE.key !== key)) return; const u = USE; USE = null; if (u.kind === 'aim' && curItem() === u.t) fireAim(u); }
function useCancel() { const w = USE; USE = null; return !!w; }
function aimShot(t, q) {                         // start point and speed of the shot
  const c = USE_AIM[t], p = Math.max(.25, q), d = aimDir(), o = eyePos().addScaledVector(d, .55); o.y -= .08; const v = d.multiplyScalar(lerp(c.v0, c.v1, p)); if (t === 'bomb') v.y += 2.6; return { w: t, x: o.x, y: o.y, z: o.z, vx: v.x, vy: v.y, vz: v.z };
}
function fireAim(u) {
  const me = ME, c = USE_AIM[u.t], s = aimShot(u.t, u.q); if (me.boost <= 0) me.sta = Math.max(0, me.sta - c.sta); me.cd = c.cd; if (u.t === 'bomb') { me.atk = 'throw'; me.punch = .3; me.quick[me.sel] = null; drawInv(); }
  VM.kick = 1; sfx(u.t === 'sling' ? 'twang' : 'whoosh'); const a = { k: 'shoot', w: u.t, q: +u.q.toFixed(2) }; for (const k of ['x', 'y', 'z', 'vx', 'vy', 'vz']) a[k] = +s[k].toFixed(2); act(a);
}
const useSlow = () => USE && (USE.kind === 'aim' || USE.kind === 'do');
function updateUse(dt) {
  const me = ME, box = $('useBox'); VM.kick = Math.max(0, (VM.kick || 0) - dt * 5);
  if (USE) {
    const u = USE; if (curItem() !== u.t || me.ko || me.held >= 0 || invOpen || ui.paused || me.zip || (u.kind === 'do' && me.air)) USE = null;
    else if (u.kind === 'aim') { u.q = Math.min(1, u.q + dt / USE_AIM[u.t].t); if (!me.steep) me.ry = CAM.yaw; }
    else if (u.kind === 'hit') { if (me.punch <= 0 && me.sta >= 6) attack(u.t); }                          // keep swinging while held
    else if (u.kind === 'do') {
      u.q += dt / USE_DO[u.t]; const beat = Math.floor(u.q * USE_DO[u.t] / .32); if (beat > u.n && u.q < 1) { u.n = beat; const fx = me.x + Math.sin(CAM.yaw) * .4, fz = me.z + Math.cos(CAM.yaw) * .4; if (CRUMB[u.t]) { sfx('eat'); dust(fx, me.y + 1.32, fz, 4, CRUMB[u.t], { s: .05, sp: .5, up: .3, g: 5, life: .5, gr: 0 }); } else if (u.t === 'drink' || u.t === 'tea') sfx('gulp'); else if (u.t === 'piton') { sfx('hammer'); dust(fx, me.y + 1.5, fz, 3, 0xffe9a0, { s: .05, sp: 1.2, life: .25, gr: 0 }); } else if (u.t === 'chalk') { sfx('step'); dust(fx, me.y + 1.1, fz, 4, 0xffffff, { s: .05, sp: .4, gr: .15, a: .5 }); } else sfx('step'); }
      if (u.q >= 1) { USE = null; const h = u.t === 'medkit' && u.heal && OTH.get(u.heal.id) && healTarget() ? u.heal : null; if (h) { me.quick[me.sel] = null; drawInv(); act({ k: 'heal', to: h.id }); sfx('ok'); } else { useItem(); } }
    }
  }
  const u = USE; if (box) { const on = u && (u.kind === 'aim' || u.kind === 'do'); box.style.display = on ? 'block' : 'none'; if (on) box.style.background = `conic-gradient(${u.kind === 'aim' ? (u.q >= 1 ? '#ff7a3a' : '#ffd34d') : '#8dff7a'} ${u.q * 360}deg, rgba(20,20,20,.35) 0)`; }
  drawAim(dt); drawBand(dt); useLine(dt);
}
// ---- dotted flight path + where it lands; also where a rope would hang
const DOT = { m: null, n: 46, ring: null, t: 0, rope: null };
function drawAim(dt) {
  if (!DOT.m) { DOT.m = new THREE.InstancedMesh(new THREE.SphereGeometry(.045, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: .85 }), DOT.n); DOT.m.frustumCulled = false; scene.add(DOT.m); DOT.ring = new THREE.Mesh(new THREE.TorusGeometry(.35, .05, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffd34d, fog: false, depthTest: false, transparent: true })); DOT.ring.renderOrder = 20; scene.add(DOT.ring); }
  const pts = []; let hit = null, foe = false; const t = curItem(), me = ME;
  if (USE && USE.kind === 'aim') {
    const p = aimShot(USE.t, USE.q); let last = 0; for (let i = 0; i < 260; i++) { const x0 = p.x, y0 = p.y, z0 = p.z, end = projStep(p, .016), d = Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z), s = skelNear(p.x, p.y, p.z, .95); foe = s >= 0 && p.y < SKV[s].y + 3.1 && p.y > SKV[s].y - .2 || USE.t === 'sling' && preyOnPath(x0, y0, z0, p.x, p.y, p.z) >= 0; if (d - last > (d < 12 ? .8 : 1.8) && d > 1.4) { last = d; pts.push([p.x, p.y, p.z, clamp(d / 9, .7, 3.2)]); } if (end || foe) { hit = p; break; } }
  } else if (t === 'rope' && !me.air && !me.zip && !me.steep && !me.ko && phase === 'play' && !towBy(me.id) && me.mode !== 'perch') {
    DOT.t -= dt; if (DOT.t <= 0) { DOT.t = .25; DOT.rope = towTarget() ? null : planLine(); } if (DOT.rope) for (let i = 1; i < DOT.rope.length; i += 2) { const q = DOT.rope[i]; pts.push([q[0], q[1] + .15, q[2], 1.3]); }
  } else DOT.rope = null;
  let n = 0; for (const q of pts) if (n < DOT.n) { _rm.makeScale(q[3], q[3], q[3]).setPosition(q[0], q[1], q[2]); DOT.m.setMatrixAt(n++, _rm); } DOT.m.count = n; DOT.m.visible = n > 0; DOT.m.instanceMatrix.needsUpdate = true; DOT.m.material.depthTest = !!USE; DOT.m.renderOrder = USE ? 0 : 19; DOT.m.material.color.setHex(foe ? 0xff6a4a : USE ? 0xffffff : 0xffd98a);
  DOT.ring.visible = !!hit; if (hit) { DOT.ring.position.set(hit.x, hit.y + .05, hit.z); DOT.ring.quaternion.copy(camera.quaternion); DOT.ring.material.color.setHex(foe ? 0xff4a2a : 0xffd34d); DOT.ring.scale.setScalar(clamp(DOT.ring.position.distanceTo(camera.position) / 9, .7, 5) * (USE.t === 'bomb' ? 1.8 : 1)); }
}
// ---- rubber bands of the slingshot, stretched to the other hand
const BAND = { g: null }; const _ba = new THREE.Vector3(), _bb = new THREE.Vector3(), _bc = new THREE.Vector3();
function drawBand() {
  if (!BAND.g) { const g = BAND.g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xb5302f }); BAND.r = [0, 1].map(() => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, 1, 5), m); g.add(c); return c; }); BAND.s = new THREE.Mesh(baked('stone'), vcMat); BAND.s.scale.setScalar(.6); g.add(BAND.s); scene.add(g); }
  const H = FP() ? VM.heldM : ME.g && ME.g.userData.held, on = curItem() === 'sling' && H && (FP() ? VM.held === 'sling' && VM.g && VM.g.visible : ME.g.visible && ME.g.userData.heldType === 'sling'); BAND.g.visible = !!on; if (!on) return;
  H.updateWorldMatrix(true, false); const pull = USE && USE.t === 'sling' ? 1 : 0;
  if (pull) { const h = FP() ? VM.hand.L.m : ME.g.userData.p.foreL; h.updateWorldMatrix(true, false); _bc.set(0, -.3, FP() ? .02 : -.02); h.localToWorld(_bc); } else { _bc.set(0, .21 + (VM.kick || 0) * .06, -.075 + (VM.kick || 0) * .16); H.localToWorld(_bc); }
  [-1, 1].forEach((s, i) => { _ba.set(s * .1, .262, 0); H.localToWorld(_ba); const c = BAND.r[i]; c.position.copy(_ba).lerp(_bc, .5); _bb.subVectors(_bc, _ba); const l = _bb.length() || .01; c.quaternion.setFromUnitVectors(_UP, _bb.multiplyScalar(1 / l)); c.scale.set(1 - pull * USE_q() * .35, l, 1 - pull * USE_q() * .35); });
  BAND.s.visible = !!pull; BAND.s.position.copy(_bc);
}
const USE_q = () => USE ? USE.q : 0;
// ---- one line above the slots: what the thing in my hand does right now
let useTxt = '', slotTxt = '';
function useLine() {
  const el = $('useLine'); if (!el) return; const t = curItem(), me = ME; let s = '';
  const bare = !t && phase === 'play' && !me.steep && !me.air && !me.mode && preyNear(2.2) >= 0;
  if (phase === 'play' && (t || bare) && !me.ko && !me.zip && !invOpen) {
    const k = me.steep ? 'F' : T('u_lmb'), d = ITEMS[t] || { w: 1 }; let key = d.food ? 'eat' : d.w ? 'hit' : t === 'map2' ? 'map' : t, ex = '';
    if (t === 'rope') { if (towBy(me.id)) key = 'untow'; else { const m = me.steep || me.air ? null : towTarget(); if (me.mode === 'perch') key = 'ropetree'; else if (m) { key = 'tow'; ex = ' ' + m.o.n; } else key = DOT.rope ? 'hang' : 'rope'; } }
    else if (t === 'medkit') { const h = healTarget(); if (h) { key = 'healmate'; ex = ' ' + h.o.n; } }
    if (toolHere(t)) key = 'tool'; if (t === 'hook' && !aimH) key = 'hookno';
    if (USE && USE.kind === 'aim') key = 'release'; s = T('u_' + key).replace('{k}', '<b>' + k + '</b>') + ex;
  }
  if (s !== useTxt) { useTxt = s; el.innerHTML = s; el.style.display = s ? 'block' : 'none'; }
  const c = me.quick.map(q => q === 'hook' ? me.hookN : q === 'torch' ? Math.ceil(me.torchT) + 's' : q === 'sling' ? '∞' : '').join('|'); if (c !== slotTxt) { slotTxt = c; drawInv(); }
}
const slotBadge = q => q === 'hook' ? ME.hookN : q === 'torch' ? Math.ceil(ME.torchT) + 's' : q === 'sling' ? '∞' : '';
{
  const X = {
    pl: ['LPM', 'Trzymaj {k} – zjedz', '{k} – uderz (trzymaj – bij dalej)', 'Trzymaj {k} – naciągnij, puść – strzał · PPM – anuluj', 'Trzymaj {k} – celuj, puść – rzut · PPM – anuluj', 'Puść – strzał · PPM – anuluj', 'Trzymaj {k} – wypij: siły bez zmęczenia na 16 s', 'Trzymaj {k} – wypij: rozgrzewa', 'Trzymaj {k} – opatrz się', 'Trzymaj {k} – opatrz:', 'Trzymaj {k} na ścianie – wbij hak i odpocznij', 'Trzymaj {k} – natrzyj dłonie: łatwiejsza wspinaczka przez minutę', 'Trzymaj {k} – odpal racę: ogłusza kościotrupy', '{k} – otwórz mapę', 'Działa sam: kierunek na górnym pasku', 'Zabierz go na szczyt', 'Piłuj przy wielkim drzewie, we dwoje', 'Spacja w powietrzu – otwórz spadochron', '{k} – strzel hakiem', 'Wyceluj w skałę lub pień (do 18 m)', '{k} – rzuć linę:', '{k} – puść linę', '{k} – spuść linę ze skarpy (kropki pokazują którędy)', '{k} – spuść linę z drzewa', 'Podejdź do krawędzi albo do kolegi, który jest niżej', 'Trzymaj {k} – użyj', 'Nie jesteś głodny', 'Na ścianie masz zajęte ręce', '{0} opatruje cię'],
    en: ['LMB', 'Hold {k} – eat', '{k} – hit (hold to keep hitting)', 'Hold {k} – draw, release – shoot · RMB – cancel', 'Hold {k} – aim, release – throw · RMB – cancel', 'Release – fire · RMB – cancel', 'Hold {k} – drink: no tiredness for 16 s', 'Hold {k} – drink: warms you up', 'Hold {k} – patch yourself up', 'Hold {k} – patch up:', 'Hold {k} on a wall – hammer in a piton and rest', 'Hold {k} – chalk your hands: easier climbing for a minute', 'Hold {k} – light the flare: stuns skeletons', '{k} – open the map', 'Works by itself: direction on the top bar', 'Take it to the summit', 'Saw at the big tree, two people', 'Space in mid-air – open the parachute', '{k} – fire the hook', 'Aim at rock or a trunk (up to 18 m)', '{k} – throw the rope:', '{k} – let go of the rope', '{k} – hang the rope down (dots show where)', '{k} – hang the rope from the tree', 'Go to an edge, or to a mate who is below you', 'Hold {k} – use', 'You are not hungry', 'Your hands are busy on the wall', '{0} patches you up'],
    de: ['LMT', '{k} halten – essen', '{k} – schlagen (halten – weiterschlagen)', '{k} halten – spannen, loslassen – schießen · RMT – abbrechen', '{k} halten – zielen, loslassen – werfen · RMT – abbrechen', 'Loslassen – Schuss · RMT – abbrechen', '{k} halten – trinken: 16 s keine Müdigkeit', '{k} halten – trinken: wärmt', '{k} halten – dich verbinden', '{k} halten – verbinde:', '{k} an der Wand halten – Haken einschlagen und rasten', '{k} halten – Hände einreiben: eine Minute leichter klettern', '{k} halten – Fackel zünden: betäubt Skelette', '{k} – Karte öffnen', 'Wirkt von selbst: Richtung oben in der Leiste', 'Bring es zum Gipfel', 'Am großen Baum sägen, zu zweit', 'Leertaste in der Luft – Fallschirm öffnen', '{k} – Haken schießen', 'Ziele auf Fels oder Stamm (bis 18 m)', '{k} – Seil werfen:', '{k} – Seil loslassen', '{k} – Seil herablassen (Punkte zeigen wohin)', '{k} – Seil vom Baum herablassen', 'Geh an eine Kante oder zu einem Freund weiter unten', '{k} halten – benutzen', 'Du hast keinen Hunger', 'An der Wand hast du keine Hand frei', '{0} verbindet dich'],
    fr: ['Clic G', 'Maintenir {k} – manger', '{k} – frapper (maintenir pour continuer)', 'Maintenir {k} – tendre, relâcher – tirer · clic D – annuler', 'Maintenir {k} – viser, relâcher – lancer · clic D – annuler', 'Relâcher – tir · clic D – annuler', 'Maintenir {k} – boire : aucune fatigue pendant 16 s', 'Maintenir {k} – boire : réchauffe', 'Maintenir {k} – te soigner', 'Maintenir {k} – soigner :', 'Maintenir {k} sur la paroi – planter un piton et se reposer', 'Maintenir {k} – magnésie : grimpe plus facile une minute', 'Maintenir {k} – allumer la fusée : étourdit les squelettes', '{k} – ouvrir la carte', 'Automatique : direction dans la barre du haut', 'Emporte-le au sommet', 'Scier au grand arbre, à deux', 'Espace en l’air – ouvrir le parachute', '{k} – tirer le grappin', 'Vise la roche ou un tronc (18 m max)', '{k} – lancer la corde :', '{k} – lâcher la corde', '{k} – dérouler la corde (les points montrent où)', '{k} – dérouler la corde depuis l’arbre', 'Va au bord, ou vers un ami plus bas', 'Maintenir {k} – utiliser', 'Tu n’as pas faim', 'Tes mains sont prises sur la paroi', '{0} te soigne'],
    uk: ['ЛКМ', 'Тримай {k} – з’їсти', '{k} – удар (тримай – бити далі)', 'Тримай {k} – натягни, відпусти – постріл · ПКМ – скасувати', 'Тримай {k} – цілься, відпусти – кидок · ПКМ – скасувати', 'Відпусти – постріл · ПКМ – скасувати', 'Тримай {k} – випити: 16 с без втоми', 'Тримай {k} – випити: зігріває', 'Тримай {k} – перев’язатися', 'Тримай {k} – перев’язати:', 'Тримай {k} на стіні – забий гак і відпочинь', 'Тримай {k} – натри руки: хвилину легше лізти', 'Тримай {k} – запали фаєр: глушить скелетів', '{k} – відкрити карту', 'Діє сам: напрямок на верхній смузі', 'Віднеси його на вершину', 'Пиляй біля великого дерева, удвох', 'Пробіл у повітрі – відкрити парашут', '{k} – вистрілити гаком', 'Цілься у скелю або стовбур (до 18 м)', '{k} – кинути мотузку:', '{k} – відпустити мотузку', '{k} – спустити мотузку (крапки показують куди)', '{k} – спустити мотузку з дерева', 'Підійди до краю або до друга, що нижче', 'Тримай {k} – використати', 'Ти не голодний', 'На стіні руки зайняті', '{0} перев’язує тебе']
  }, K = ['lmb', 'eat', 'hit', 'sling', 'bomb', 'release', 'drink', 'tea', 'medkit', 'healmate', 'piton', 'chalk', 'flare', 'map', 'compass', 'idol', 'saw', 'chute', 'hook', 'hookno', 'tow', 'untow', 'hang', 'ropetree', 'rope', 'tool', 'full', 'nowall', 'healed'];
  for (const l in X) X[l].forEach((v, i) => { I18N[l]['u_' + K[i]] = v; });
}
