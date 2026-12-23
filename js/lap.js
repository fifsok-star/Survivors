// Survivors - laptop mode (Settings). SET.lap: 0 off = the picture is untouched, 1 balanced, 2 as smooth as possible.
// Draws less: far plants fade out by size, ground in tiles, fewer shadows and clouds, resolution follows the frame rate.
'use strict';
const LAP = { res: 1, veg: [], tiles: [], mode: 0, building: false, f: 0, acc: 0, n: 0, fix: 0 };
const LAP_SMALL = new Set(['grass', 'flower_a', 'flower_b', 'flower_c', 'fern', 'mushroom']), LAP_BIG = new Set(['palm_a', 'palm_b', 'jtree_a', 'jtree_b', 'jtree_c', 'pine', 'pine_snow', 'mush_giant', 'cactus', 'deadtree', 'banana_plant']);
const LAP_LIM = [null, [70, 170, 380], [42, 100, 240]], LAP_SH = [45, 34, 24];
function lapApply() {                            // called whenever a graphics setting changes
  const sc = sun.shadow.camera, r = LAP_SH[SET.lap]; if (sc.right !== r) { sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.updateProjectionMatrix(); }
  renderer.shadowMap.autoUpdate = !SET.lap; renderer.shadowMap.needsUpdate = true;
  clouds.forEach((c, i) => { c.visible = !SET.lap || i % (SET.lap > 1 ? 5 : 3) === 0; });
  if (GFX.terrMat && !!(GFX.terrMat.defines && GFX.terrMat.defines.LITE != null) !== SET.lap > 1) { GFX.terrMat.defines = SET.lap > 1 ? { LITE: '' } : {}; GFX.terrMat.needsUpdate = true; }
  if (LAP.mode === SET.lap) return; const wasOn = !!LAP.mode; LAP.mode = SET.lap; LAP.res = 1; LAP.acc = LAP.n = 0; LAP.fix = 2;
  if (!SET.lap) OBJ.items.forEach(m => { m.visible = true; });
  if (terrainMesh) lapTerrain();
  if (wasOn !== !!SET.lap && LAP.veg.length) {   // plants are grouped in smaller squares in laptop mode
    for (const m of GFX.chunks) { worldG.remove(m); m.dispose(); } GFX.chunks.length = 0; LAP.building = true; for (const v of LAP.veg) instanced(v[0], v[1], v[2]); LAP.building = false;
  }
}
function lapTerrain() {                          // the same ground, cut into tiles that share its vertices
  if (SET.lap && !LAP.tiles.length) {
    const g = terrainMesh.geometry, P = g.attributes.position.array, T = 40;
    for (let tj = 0; tj < GH - 1; tj += T) for (let ti = 0; ti < GW - 1; ti += T) {
      const I = [], w = Math.min(ti + T, GW - 1), h = Math.min(tj + T, GH - 1), box = new THREE.Box3(), v = new THREE.Vector3();
      for (let j = tj; j < h; j++) for (let i = ti; i < w; i++) { const a = j * GW + i, c = a + GW; I.push(a, c, a + 1, a + 1, c, c + 1); box.expandByPoint(v.set(P[a * 3], P[a * 3 + 1], P[a * 3 + 2])); }
      for (const a of [h * GW + ti, tj * GW + w, h * GW + w]) box.expandByPoint(v.set(P[a * 3], P[a * 3 + 1], P[a * 3 + 2]));
      const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(I); q.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); q.boundingSphere.radius += 4;
      const m = new THREE.Mesh(q, terrainMesh.material); m.receiveShadow = true; worldG.add(m); LAP.tiles.push(m);
    }
  }
  terrainMesh.visible = !SET.lap; for (const m of LAP.tiles) m.visible = !!SET.lap;
}
const _lc = new THREE.Vector3();
function lapFar() { const f = clamp(2.5 / scene.fog.density, 180, [500, 800, 1200, 1800][SET.dist] || 1200); if (Math.abs(f - camera.far) > 5) { camera.far = f; camera.updateProjectionMatrix(); } }
function lapCull() {
  _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm); const lim = LAP_LIM[SET.lap], sh = LAP_SH[SET.lap] + 6, px = ME.g ? ME.x : camera.position.x, pz = ME.g ? ME.z : camera.position.z;
  for (const m of GFX.chunks) { const s = m.userData.cs, d = s.center.distanceTo(camera.position) - s.radius; m.visible = d < Math.min(lim[m.userData.cls], camera.far) && _fr.intersectsSphere(s); m.castShadow = m.visible && m.userData.cast && m.userData.cls > (SET.lap > 1 ? 1 : 0) && Math.hypot(s.center.x - px, s.center.z - pz) - s.radius < sh; }
}
function lapFrame(dt) {
  LAP.f++; if (SET.shadows && LAP.f % (SET.lap > 1 ? 3 : 2) === 0) renderer.shadowMap.needsUpdate = true;
  for (const m of OBJ.items.values()) m.visible = Math.abs(m.position.z - camera.position.z) < 80 && Math.abs(m.position.x - camera.position.x) < 80;
  if (LAP.fix > 0) { LAP.fix -= dt; return; }    // let things settle after a change before judging the speed
  if (dt > .25 || document.hidden) return; LAP.acc += dt; if (++LAP.n < 45) return; const a = LAP.acc / LAP.n, lo = SET.lap > 1 ? .5 : .7; LAP.acc = LAP.n = 0;
  const r = a > 1 / 38 ? Math.max(lo, LAP.res * .88) : a < 1 / 56 ? Math.min(1, LAP.res * 1.06) : LAP.res; if (Math.abs(r - LAP.res) > .015) { LAP.res = r; LAP.fix = .5; resizeRenderer(); }
}
