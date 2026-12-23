// Survivors - world definition: terrain maths, static layout, shared helpers.
'use strict';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash2(ix, iz, s) { let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(s, 982451653); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function vnoise(x, z, s) { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); return lerp(lerp(hash2(ix, iz, s), hash2(ix + 1, iz, s), u), lerp(hash2(ix, iz + 1, s), hash2(ix + 1, iz + 1, s), u), v); }
function fbm(x, z, s) { return vnoise(x, z, s) * .55 + vnoise(x * 2.1, z * 2.1, s + 7) * .3 + vnoise(x * 4.3, z * 4.3, s + 13) * .15; }

const WB = { x0: -150, x1: 150, z0: -100, z1: 1260, c: 2 };
const JUNGLE_END = 335;
// everything below is regenerated from a seed by genWorld(): every game gets a new jungle, new tasks order and a new mountain
let SEED = -1, NS = 0, PA = [26, 52, 10, 21, 1.3, 0], HWP = 0, STREAMS = [], GATE_Z = 132, TREE_Z = 196, Z_MAX = 545, WALLS = [], WX = [], LAVA = [], OASES = [], VENTS = [], SPORES = [], BIO_Z = [335, 1e9, 1e9, 1e9, 1e9, 1e9], PITS = [], OBST = [], L = null;

function pathX(z) { const a = sstep(45, 80, z) * (1 - sstep(300, 335, z)); return a * (PA[0] * Math.sin(z / PA[1] + PA[5]) + PA[2] * Math.sin(z / PA[3] + PA[4])); }
function halfW(z) {
  let w = 20 + 5 * Math.sin(z / 29 + HWP);
  for (const zb of [GATE_Z, TREE_Z]) w = lerp(5, w, sstep(3, 16, Math.abs(z - zb)));
  if (z > JUNGLE_END - 20) w = lerp(w, 26, sstep(JUNGLE_END - 20, JUNGLE_END + 10, z));
  if (z > JUNGLE_END) w = lerp(w, 44 + 7 * Math.sin(z / 41 + HWP), sstep(JUNGLE_END, JUNGLE_END + 30, z));   // the mountain is wide: plateaus, not a corridor
  if (z > BIO_Z[4] - 12) w *= 1 - .42 * biomeW(z, 4);                       // the storm ridge is narrow and exposed
  return lerp(92, w, sstep(38, 64, z));
}
// ---- mountain walls. Each wall: [start z, run, rise] in WALLS and its shape in WX:
// a wavy, ribbed face; rock shelves part-way up (rest + traverse); on some walls a long scree ramp up to the first shelf.
function bandOf(b, x) { return sstep(b.x0 - 3, b.x0, x) * (1 - sstep(b.x1, b.x1 + 3, x)); }
function wallOff(i, x) { const W = WX[i]; return W.a1 * Math.sin(x / W.f1 + W.p1) + 1.1 * Math.sin(x / 2.7 + W.p2) + .6 * Math.sin(x / 1.3 + W.p1 * 2); }
function wallFrac(i, x, u) {                    // 0..1 of the wall's rise at distance u past its foot
  const W = WX[i], run = WALLS[i][1], rb = W.ramp ? bandOf(W.ramp, x) : 0; let prev = 0;
  for (let k = 0; k <= W.sh.length; k++) {
    const sh = W.sh[k], t = sh ? sh.t : 1; let seg = (t - prev) * run;
    if (k === 0 && rb) seg = lerp(seg, W.ramp.len, rb);
    if (u < seg) return prev + (t - prev) * sstep(0, seg, u);
    u -= seg; prev = t; if (!sh) return 1;
    const d = sh.d * bandOf(sh, x); if (u < d) return t; u -= d;
  }
  return 1;
}
function wallLen(i, x) {                        // horizontal length of the wall incl. shelves and ramp at x
  const W = WX[i], run = WALLS[i][1], rb = W.ramp ? bandOf(W.ramp, x) : 0; let L0 = 0, prev = 0;
  for (let k = 0; k <= W.sh.length; k++) { const sh = W.sh[k], t = sh ? sh.t : 1; let seg = (t - prev) * run; if (k === 0 && rb) seg = lerp(seg, W.ramp.len, rb); L0 += seg; prev = t; if (sh) L0 += sh.d * bandOf(sh, x); }
  return L0;
}
function wallH(z, x) {
  let h = 0; if (!WALLS.length || z < WALLS[0][0] - 9) return 0;
  for (let i = 0; i < WALLS.length; i++) {
    const z0 = WALLS[i][0] + wallOff(i, x); if (z < z0) break;
    h += WALLS[i][2] * wallFrac(i, x, z - z0);
  }
  return h;
}
function wallEnd(i, x) { return WALLS[i][0] + wallOff(i, x) + wallLen(i, x); }
// biomes on the way up (-1 = beach / jungle):
// 0 alpine meadows, 1 dark roots (fog, poison spores), 2 red canyon (heat, oases), 3 icy slopes (cold), 4 storm ridge (wind gusts, lightning), 5 volcano (lava, steam vents)
const BIOMES = ['alpine', 'roots', 'mesa', 'snow', 'storm', 'volcano'], B_ALP = 0, B_ROOT = 1, B_MESA = 2, B_SNOW = 3, B_STORM = 4, B_VOLC = 5;
const WALL_BIO = [0, 0, 0, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5, 5, 5], BIO_FIRST = [0, 3, 5, 8, 11, 13];
function biomeAt(z) { if (z < JUNGLE_END - 5) return -1; let b = 0; while (b < 5 && z >= BIO_Z[b + 1]) b++; return b; }
function biomeW(z, b) { const z0 = BIO_Z[b], z1 = b < 5 ? BIO_Z[b + 1] : 1e9; return sstep(z0 - 9, z0 + 9, z) * (1 - sstep(z1 - 9, z1 + 9, z)); }
const wallBiome = i => WALL_BIO[i];
function gustAt(t) { const k = Math.floor(t / 11), on = (t % 11) < 3.6; return { on, dir: Math.sin(k * 12.9898 + SEED % 1000) > 0 ? 1 : -1 }; }
function rawH(x, z) {
  const px = pathX(z), d = Math.abs(x - px), hw = halfW(z);
  let h = -5 + 7.5 * sstep(-78, -22, z);
  if (z > 40) h += (Math.min(z, JUNGLE_END) - 40) * .042;
  const NW = WALLS.length, mt = sstep(JUNGLE_END, JUNGLE_END + 14, z), top = sstep(WALLS[NW - 4][0] + 10, WALLS[NW - 1][0], z);
  h += wallH(z, x);
  const jn = sstep(40, 60, z) * (1 - mt);
  if (jn > 0 && d > 2) h += (fbm(x / 17, z / 17, 3 + NS) - .5) * 3.4 * jn * sstep(2, 9, d);
  h += (fbm(x / 6, z / 6, 9 + NS) - .5) * .5;
  if (mt > 0) h += ((fbm(x / 7, z / 7, 21 + NS) - .5) * 1.3 + (fbm(x / 24, z / 24, 33 + NS) - .5) * 4.5) * mt;   // rolling plateaus
  // ridges around the valley / couloir
  if (d > hw && z > 42) {
    if (top < 1) h += sstep(hw, hw + 13, d) * (sstep(42, 70, z) * (38 + 10 * fbm(x / 30, z / 30, 5 + NS)) + mt * 12) * (1 - top);
    h -= sstep(hw, hw + 34, d) * 170 * top;
  }                              // near the top the mountain becomes a real peak
  for (const s of STREAMS) h -= 3.4 * (1 - sstep(s.w / 2 - 1.6, s.w / 2 + 1.4, Math.abs(z - s.z))) * (1 - sstep(hw + 2, hw + 9, d));
  for (const p of PITS) h -= p.d * (1 - sstep(p.r, p.r + 2.4, dist2(x, z, p.x, p.z)));
  if (z > BIO_Z[1] - 20) { for (const p of OASES) h -= 1.4 * (1 - sstep(p.r - 1, p.r + 2.5, dist2(x, z, p.x, p.z))); for (const p of LAVA) h -= 1.9 * (1 - sstep(p.r - 1, p.r + 2.5, dist2(x, z, p.x, p.z))); }
  if (z < 64) h = lerp(h, -6, sstep(62, 104, Math.abs(x)) * (1 - sstep(40, 64, z)));
  h = lerp(h, -7, sstep(122, 147, Math.abs(x)));
  h -= 320 * sstep(Z_MAX + 4, Z_MAX + 70, z);
  return Math.max(h, -8);
}
const GW = Math.round((WB.x1 - WB.x0) / WB.c) + 1, GH = Math.round((WB.z1 - WB.z0) / WB.c) + 1;
const HG = new Float32Array(GW * GH);
function getH(x, z) {
  let fx = (x - WB.x0) / WB.c, fz = (z - WB.z0) / WB.c;
  fx = clamp(fx, 0, GW - 1.001); fz = clamp(fz, 0, GH - 1.001);
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * GW + i;
  const b = HG[k + 1], c = HG[k + GW]; if (u + v <= 1) return HG[k] + u * (b - HG[k]) + v * (c - HG[k]);      // the same two triangles that are drawn, so hands and feet touch the rock you see
  const d = HG[k + GW + 1]; return d + (1 - u) * (c - d) + (1 - v) * (b - d);
}
const _sl = { ang: 0, gx: 0, gz: 0 };
function slopeAt(x, z) {                        // angle (rad) + unit uphill direction
  const e = 1.0, dx = (getH(x + e, z) - getH(x - e, z)) / (2 * e), dz = (getH(x, z + e) - getH(x, z - e)) / (2 * e), m = Math.hypot(dx, dz);
  _sl.ang = Math.atan(m); _sl.gx = m > 1e-5 ? dx / m : 0; _sl.gz = m > 1e-5 ? dz / m : 1; return _sl;
}
// one step up a creased wall: mostly the way the wall as a whole goes, but always gaining height on the facet under the feet
const _cd = { x: 0, z: 1, k: 1 };
function climbDir(x, z, sl) {
  const e = .22, lx = (getH(x + e, z) - getH(x - e, z)) / (2 * e), lz = (getH(x, z + e) - getH(x, z - e)) / (2 * e), lt = Math.hypot(lx, lz), ts = Math.tan(sl.ang), ca = Math.cos(sl.ang), sa = Math.sin(sl.ang);
  _cd.x = sl.gx; _cd.z = sl.gz; _cd.k = ca; if (lt < .2) return _cd;
  for (const w of [0, .5, 1.2, 4]) { const dx = sl.gx + lx / lt * w, dz = sl.gz + lz / lt * w, m = Math.hypot(dx, dz) || 1, r = (dx * lx + dz * lz) / m; if (r >= ts * .6 || w === 4) { _cd.x = dx / m; _cd.z = dz / m; _cd.k = clamp(sa / Math.max(r, .3), ca * .35, Math.max(ca * 1.7, .3)); break; } }
  return _cd;
}
// height of the water surface at a place (sea, streams, oases), -99 = no water there
function waterY(x, z) {
  if (L) { for (let i = 0; i < STREAMS.length; i++) if (Math.abs(z - STREAMS[i].z) < STREAMS[i].w / 2 + 1 && Math.abs(x - L.bridges[i].x) < halfW(STREAMS[i].z) + 12) { const y = L.bridges[i].level; if (getH(x, z) < y) return y; } for (const o of OASES) if (dist2(x, z, o.x, o.z) < o.r + 1.4 && getH(x, z) < o.y) return o.y; }
  return getH(x, z) < 0 ? 0 : -99;
}
const wavesAt = (x, z, t) => Math.sin(x * .12 + t * 1.1) * .16 + Math.cos(z * .1 + t * .9) * .14;      // same as in the water shader
function streamLevel(i) { const s = STREAMS[i]; return getH(pathX(s.z), s.z - s.w / 2 - 3) - 1.0; }
function ledgeZ(i, x) { return wallEnd(i, x || 0) + 4; }                  // a safe spot on the plateau above wall i

const SYMS = ['▲', '●', '■', '✚', '★', '◆'];
function genWorld(seed) {                    // tries nearby variants until the island passes the sanity checks (same result on every client)
  seed = (seed >>> 0) || 1;
  for (let k = 0; k < 40; k++) { genTry(seed, k); if (worldOK()) break; }
  SEED = seed;
}
function genTry(seed, k) {
  const r = rng(seed * 7919 + 13 + k * 104729), sg = () => r() < .5 ? -1 : 1;
  NS = ((seed + k * 131) % 997) * 31;
  PA = [18 + r() * 12, 44 + r() * 20, 6 + r() * 7, 17 + r() * 9, r() * 6.28, r() * 6.28]; HWP = r() * 6.28;
  // jungle: four obstacles in a random order
  const slots = [82, 132, 196, 252].map(z => z + (r() * 2 - 1) * 3), kinds = ['s0', 'gate', 'tree', 's1'];
  for (let i = 3; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = kinds[i]; kinds[i] = kinds[j]; kinds[j] = t; }
  OBST = kinds.map((k, i) => ({ k, z: slots[i] }));
  const zOf = k => OBST.find(o => o.k === k).z;
  STREAMS = [{ z: zOf('s0'), w: 9, logs: 2, rope: false }, { z: zOf('s1'), w: 11, logs: 3, rope: true }]; GATE_Z = zOf('gate'); TREE_Z = zOf('tree');
  // mountain: sixteen walls in six biomes, with shelves and ramps, separated by wide rolling plateaus
  const base = [10, 18, 24, 26, 28, 30, 32, 34, 36, 38, 40, 40, 42, 44, 46, 50]; let z = 350 + r() * 5; WALLS = []; WX = [];
  for (let i = 0; i < base.length; i++) {
    const bi = wallBiome(i), rise = base[i] * (.82 + r() * .38), steep = bi === B_MESA || bi === B_STORM || bi === B_VOLC;
    const run = Math.max(5, rise / (steep ? 4.3 : Math.min(4.3, 2.2 + i * .2 + r() * .45)));
    const W = { a1: bi === B_MESA ? 1.5 + r() * 1.5 : bi === B_STORM ? 3 + r() * 4 : 2.5 + r() * 4, f1: 7 + r() * 8, p1: r() * 6.28, p2: r() * 6.28, sh: [], ramp: null };
    const nsh = i === 0 ? 0 : bi === B_MESA ? 2 + (r() < .5 ? 1 : 0) : bi === B_STORM ? 2 : bi === B_VOLC ? 1 : rise > 30 && r() < .6 ? 2 : 1;
    for (let k = 0; k < nsh; k++) {
      const t = nsh === 1 ? (bi === B_VOLC ? .24 + r() * .16 : .38 + r() * .3) : (k + .55 + r() * .3) / (nsh + .4), w = (bi === B_MESA ? 22 : bi === B_STORM ? 10 : 14) + r() * 26, c = (r() * 2 - 1) * (bi === B_STORM ? 14 : 26);
      W.sh.push({ t, d: (bi === B_MESA ? 3.2 : bi === B_STORM ? 2.2 : 2.6) + r() * 2.2, x0: c - w / 2, x1: c + w / 2 });
    }
    const rampP = [.55, .7, 0, .85, 0, .25][bi];
    if (nsh && r() < rampP) {                                      // scree / root / snow ramp to the first shelf: walkable, longer, costs stamina
      const s0 = W.sh[0], rw = 6 + r() * 4, rx = r() < .5 ? s0.x0 + 1 : s0.x1 - 1 - rw, cap = bi === B_SNOW ? 32 : 26;
      s0.t = Math.max(.2, Math.min(s0.t, cap * .45 / rise));
      W.ramp = { x0: rx, x1: rx + rw, len: rise * s0.t / .45 };
    }
    WALLS.push([z, run, rise]); WX.push(W);
    const longest = run + W.sh.reduce((a, b) => a + b.d, 0) + (W.ramp ? W.ramp.len : 0) + 7;
    z += Math.max(longest + 10, run + 20 + r() * 12) + [0, 4, 3, 0, 0, 6][bi];
  }
  const NW = WALLS.length;
  Z_MAX = Math.max(...[-30, -15, 0, 15, 30].map(x => wallEnd(NW - 1, x))) + 34;
  BIO_Z = [JUNGLE_END, 0, 0, 0, 0, 0];
  for (let b = 1; b < 6; b++) { const f = BIO_FIRST[b]; BIO_Z[b] = (wallEnd(f - 1, 0) + WALLS[f][0] + wallOff(f, 0)) / 2; }
  const pitLedge = 1 + ((r() * 2) | 0), leverLedge = pitLedge + 1;
  const pitSide = sg(), pz = OBST[2].z + 16, pEnd = wallEnd(pitLedge, -14);
  PITS = [{ x: pathX(pz) + 10 * pitSide, z: pz, r: 3.6, d: 8 }, { x: -14, z: (pEnd + WALLS[pitLedge + 1][0] + wallOff(pitLedge + 1, -14)) / 2, r: 3.6, d: 8 }];
  const offRamp = (wi, x) => { const rp = WX[wi].ramp; return !rp || x < rp.x0 - 6 || x > rp.x1 + 6; };
  // mountain campfires (checkpoints): foot, then the plateau above these walls; x chosen away from ramps, the pit and the levers
  const campWalls = [1, 2, 4, 6, 7, 9, 10, 12, 14], campXZ = [[6, 342]];
  for (const wi of campWalls) { let x = wi === pitLedge ? 6 : wi === leverLedge ? -10 : 0; if (!x) for (let q = 0; q < 20; q++) { x = sg() * (3 + r() * 9); if (offRamp(wi, x) && (wi + 1 >= NW || offRamp(wi + 1, x))) break; } campXZ.push([x, ledgeZ(wi, x) + 3]); }
  const stakeXZ = [];
  for (let wi = 2; wi < NW; wi++) { let x = 0; for (let q = 0; q < 30; q++) { x = (wi === pitLedge ? 1 : wi === leverLedge ? -1 : sg()) * (3 + r() * 11); if (offRamp(wi, x) && Math.min(...campXZ.map(c => Math.abs(c[0] - x) + Math.abs(c[1] - wallEnd(wi, x) - 6.5))) > 6) break; } stakeXZ.push([x, wallEnd(wi, x) + 6.5, wi]); }
  const resv = [...campXZ, ...stakeXZ, [8, ledgeZ(leverLedge, 8) + 7, 0, 9], [PITS[1].x, PITS[1].z, 0, 6], [16, ledgeZ(5, 16) + 4], [-14, ledgeZ(4, -14) + 2]];
  const busy = (x, z, m) => resv.some(c => dist2(c[0], c[1], x, z) < m + (c[3] || 0));
  const plateau = i => { const x = (r() * 2 - 1) * 24, z0 = wallEnd(i, x) + 6, z1 = WALLS[i + 1] ? WALLS[i + 1][0] + wallOff(i + 1, x) - 6 : Z_MAX - 30; return z1 > z0 + 4 ? [x, z0 + r() * (z1 - z0)] : null; };
  OASES = []; LAVA = []; VENTS = []; SPORES = [];
  for (const i of [2, 3, 3, 4]) for (let q = 0; q < 16; q++) { const p = plateau(i), rr = 3.5 + r() * 1.8; if (p && p[1] > BIO_Z[1] + rr + 2 && p[1] < BIO_Z[2] - rr - 2 && !busy(p[0], p[1], rr + 5) && !SPORES.some(o => dist2(o.x, o.z, p[0], p[1]) < o.r + rr + 4)) { SPORES.push({ x: p[0], z: p[1], r: rr }); break; } }
  for (const i of [4, 5, 6, 7]) for (let q = 0; q < 16; q++) { const p = plateau(i), rr = 4 + r() * 1.5; if (p && p[1] > BIO_Z[2] + rr + 4 && p[1] < BIO_Z[3] - rr - 4 && !busy(p[0], p[1], rr + 8)) { OASES.push({ x: p[0], z: p[1], r: rr }); break; } }
  for (const i of [12, 13, 13, 14, 14, 15]) for (let q = 0; q < 16; q++) { const p = plateau(i), rr = 4.5 + r() * 3.5; if (p && p[1] > BIO_Z[5] + rr + 4 && p[1] < Z_MAX - 40 && !busy(p[0], p[1], rr + 9) && !LAVA.some(l => dist2(l.x, l.z, p[0], p[1]) < l.r + rr + 6)) { LAVA.push({ x: p[0], z: p[1], r: rr }); break; } }
  // steam vents at the foot of volcano walls: they throw you up onto the first shelf
  for (let i = BIO_FIRST[5]; i < NW; i++) { const sh = WX[i].sh[0]; if (!sh) continue; for (let q = 0; q < 6; q++) { const x = clamp((sh.x0 + sh.x1) / 2 + (r() * 2 - 1) * 6, sh.x0 + 3, sh.x1 - 3), z = WALLS[i][0] + wallOff(i, x) - 2.6; if (offRamp(i, x) && !busy(x, z, 4) && !LAVA.some(l => dist2(l.x, l.z, x, z) < l.r + 4)) { VENTS.push({ x, z, wi: i }); resv.push([x, z, 0, 2]); break; } } }
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) HG[j * GW + i] = rawH(WB.x0 + i * WB.c, WB.z0 + j * WB.c);
  // nudge mountain campfires onto the flattest nearby ground
  for (let k = 0; k < campXZ.length; k++) { const c = campXZ[k]; let best = null, bs = 9; for (let dz = 0; dz <= 10; dz += 1) for (let dx = -4; dx <= 4; dx += 2) { const x = c[0] + dx, z = c[1] + dz, a = slopeAt(x, z).ang + Math.abs(dx) * .01 + dz * .01; if (a < bs && ![...LAVA, ...OASES].some(l => dist2(l.x, l.z, x, z) < l.r + 8) && !stakeXZ.some(st => dist2(st[0], st[1], x, z) < 4)) { bs = a; best = [x, z]; } } if (best) campXZ[k] = best; }
  for (const o of OASES) o.y = getH(o.x, o.z) + .9;
  for (const o of LAVA) o.y = getH(o.x, o.z) + .95;
  for (const v of VENTS) {                       // launch speed that lands you on the shelf above
    const sh = WX[v.wi].sh[0]; let tz = v.z; const hT = getH(v.x, v.z - 6) + WALLS[v.wi][2] * sh.t;
    for (let q = 0; q < 400 && getH(v.x, tz) < hT - .05; q++) tz += .2;
    tz += Math.min(1.6, sh.d * .45); v.y = getH(v.x, v.z); const H = Math.max(3, getH(v.x, tz) - v.y + 1.6);
    v.vy = Math.sqrt(2 * 23 * H); v.vz = (tz - v.z) / (v.vy / 23 + Math.sqrt(2 * 1.6 / 23)); v.ok = H < 26;
  }
  VENTS = VENTS.filter(v => v.ok);
  // ---- static layout
  const P = (x, z) => ({ x, z, y: getH(x, z) }), o = {};
  o.spawn = P(6, -6); o.plane = P(0, 2); o.tail = P(-24, -16); o.wing = P(19, 14);
  const c1 = Math.max(OBST[0].z + 9, OBST[1].z - 40), lookSide = -pitSide;
  o.camps = [P(8, 10), P(pathX(c1) - 6, c1), P(pathX(300), 300), ...campXZ.map(c => P(c[0], c[1])), P(-9, Z_MAX - 23)];
  o.lookout = P(pathX(GATE_Z - 34) + 11 * lookSide, GATE_Z - 34);
  o.gate = P(pathX(GATE_Z), GATE_Z);
  o.totems = [[-11, -11], [11, -15], [-8, -22], [13, -25]].map(([dx, dz]) => P(pathX(GATE_Z + dz) + dx, GATE_Z + dz));
  o.plates = [[13 * pitSide, -28], [-12 * pitSide, -33], [0, -18]].map(([dx, dz]) => P(pathX(TREE_Z + dz) + dx, TREE_Z + dz));
  o.vault = P(pathX(TREE_Z - 24) + 2, TREE_Z - 24);
  o.tree = P(pathX(TREE_Z), TREE_Z);
  o.bridges = STREAMS.map((s, i) => { const x = pathX(s.z); return { x, z: s.z, w: s.w, y: getH(x, s.z - s.w / 2 - 2.5) + .15, level: streamLevel(i) }; });
  const s0 = STREAMS[0].z, s1 = STREAMS[1].z;
  o.logs = [[-9, s0 - 16, 8, 2], [10, s0 - 12, 8, 2], [-12, s1 - 16, 9, 2], [9, s1 - 20, 9, 2], [2, s1 - 26, 10, 3]].map(([dx, z, len, need]) => ({ ...P(pathX(z) + dx, z), len, need }));
  o.pits = PITS.map(p => ({ x: p.x, z: p.z, r: p.r, y: getH(p.x, p.z), top: getH(p.x + (p.x > pathX(p.z) ? -1 : 1) * (p.r + 4), p.z) }));
  o.stakes = [];                              // rope anchors: 0,1 pits; 2.. tops of walls 2..11
  o.pits.forEach((p, i) => { const side = i === 0 && p.x > pathX(p.z) ? -1 : 1; o.stakes.push({ ...P(p.x + side * (p.r + 3.4), p.z), pit: i }); });
  for (const [x, z, wi] of stakeXZ) o.stakes.push({ ...P(x, z), wall: wi, baseZ: WALLS[wi][0] + wallOff(wi, x) - 4 });
  o.levers = [-6, -2, 2, 6].map(dx => P(dx + 8, Math.max(...[2, 6, 10, 14].map(x => ledgeZ(leverLedge, x))) + 6));
  o.leverChest = P(8, o.levers[0].z + 3.5);
  o.tablet = P(o.pits[1].x - 1.5, o.pits[1].z + 1.5);
  o.pitChests = [P(o.pits[0].x + 1, o.pits[0].z - 1), P(o.pits[1].x + 1.2, o.pits[1].z - 1)];
  o.digs = [P(pathX(50) - 15 * lookSide, 50), P(16, ledgeZ(5, 16) + 4)];
  o.radio = P(4, Z_MAX - 13); o.heli = P(-10, Z_MAX - 11);
  const ca = OBST[1].z + 12, cb = OBST[3].z + 14;
  o.crates = [P(-18 * sg(), 20), P(pathX(ca) + 9 * sg(), ca), P(pathX(cb) + 9 * sg(), cb), (x => P(x, ledgeZ(0, x) + 2))(-16 * sg()), P(-14, ledgeZ(4, -14) + 2)];
  o.vents = VENTS; o.lava = LAVA; o.oases = OASES; o.spores = SPORES;
  // ---- lost luggage: hidden off the path, at the far ends of shelves and in plateau corners
  const taken = [o.plane, o.tail, o.wing, o.lookout, o.gate, o.vault, o.tree, o.leverChest, o.tablet, o.radio, o.heli, ...o.camps, ...o.totems, ...o.plates, ...o.logs, ...o.stakes, ...o.levers, ...o.digs, ...o.crates, ...o.pitChests];
  const freeAt = (x, z) => { const y = getH(x, z); if (y < .6 || slopeAt(x, z).ang > .55) return false; if (taken.some(p => dist2(p.x, p.z, x, z) < 4)) return false;
    if (o.pits.some(p => dist2(p.x, p.z, x, z) < p.r + 3) || LAVA.some(p => dist2(p.x, p.z, x, z) < p.r + 3) || OASES.some(p => dist2(p.x, p.z, x, z) < p.r + 2)) return false;
    for (const st of STREAMS) if (Math.abs(z - st.z) < st.w / 2 + 3) return false; return true; };
  o.bags = [];
  const bag = (x, z) => { if (!freeAt(x, z)) return false; const b = P(x, z); b.b = biomeAt(z); b.ry = r() * 6.28; o.bags.push(b); taken.push(b); return true; };
  for (let q = 0; q < 30 && o.bags.length < 1; q++) bag(sg() * (38 + r() * 30), -6 + r() * 34);
  for (let k = 0; k < 5; k++) for (let q = 0; q < 14; q++) { const z = 58 + k * 54 + r() * 34, s2 = sg(); if (bag(pathX(z) + s2 * (halfW(z) + 1 - r() * 5), z)) break; }
  for (let i = 1; i < NW; i++) for (let q = 0; q < 14; q++) {
    const sh = WX[i].sh[(r() * WX[i].sh.length) | 0];
    if (sh && r() < .55) { const x = r() < .5 ? sh.x0 + 2 : sh.x1 - 2; let tz = WALLS[i][0] + wallOff(i, x); const hT = getH(x, tz - 6) + WALLS[i][2] * sh.t; for (let k = 0; k < 400 && getH(x, tz) < hT - .05; k++) tz += .2; if (bag(x, tz + sh.d * bandOf(sh, x) * .5)) break; }
    else { const x = sg() * (halfW(wallEnd(i, 0)) - 3 - r() * 6), z0 = wallEnd(i, x) + 5, z1 = WALLS[i + 1] ? WALLS[i + 1][0] + wallOff(i + 1, x) - 5 : Z_MAX - 30; if (z1 > z0 && bag(x, z0 + r() * (z1 - z0))) break; }
  }
  // giant skeletons: one or two in the jungle and one on a plateau of every mountain biome (host decides which ones wake up)
  o.skels = [];
  const skel = (x, z) => { if (!freeAt(x, z) || o.skels.some(q => dist2(q.x, q.z, x, z) < 40) || dist2(x, z, o.spawn.x, o.spawn.z) < 60) return false; const p = P(x, z); o.skels.push(p); taken.push(p); return true; };
  for (const zc of [120, 230]) for (let q = 0; q < 20; q++) { const z = zc + (r() * 2 - 1) * 35; if (skel(pathX(z) + (r() * 2 - 1) * halfW(z) * .55, z)) break; }
  for (let b = 0; b < 6; b++) for (let q = 0; q < 20; q++) { const i = Math.min(NW - 2, BIO_FIRST[b] + 1), x = (r() * 2 - 1) * 16, z0 = wallEnd(i, x) + 8, z1 = WALLS[i + 1][0] + wallOff(i + 1, x) - 8; if (z1 > z0 && skel(x, z0 + r() * (z1 - z0))) break; }
  L = o;
}
function worldOK() {
  const pts = [], flat = (p, m) => slopeAt(p.x, p.z).ang <= m && p.y > .3; let ok = true;
  const add = (p, m, inside) => { pts.push(p); if (!flat(p, m) || (inside && p.z > 64 && Math.abs(p.x - pathX(p.z)) > halfW(p.z) + 1)) ok = false; };
  L.camps.forEach(p => add(p, .55, true)); add(L.lookout, .6, true); L.totems.forEach(p => add(p, .6, true)); L.plates.forEach(p => add(p, .6, true)); add(L.vault, .6, true);
  L.logs.forEach(p => add(p, .7, true)); L.stakes.forEach(p => add(p, .7, true)); L.levers.forEach(p => add(p, .6, true)); add(L.leverChest, .6, true); L.digs.forEach(p => add(p, .6, true));
  add(L.radio, .6, true); add(L.heli, .6, true); L.crates.forEach(p => add(p, .7, true));
  if (!ok) return false;
  for (const p of [...L.lava, ...L.oases, ...L.spores]) for (const q of pts) if (dist2(q.x, q.z, p.x, p.z) < p.r + 3) return false;
  if (L.vents.length < 1) return false;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (dist2(pts[i].x, pts[i].z, pts[j].x, pts[j].z) < 2.6 && !(L.levers.includes(pts[i]) && L.levers.includes(pts[j]))) return false;
  for (const p of L.pits) { if (p.top - p.y < 6) return false; for (const q of pts) if (!L.stakes.includes(q) && dist2(q.x, q.z, p.x, p.z) < p.r + 3.2) return false; }
  for (let z = 46; z < JUNGLE_END; z += 1) {
    const x = pathX(z); let skip = false; for (const s of STREAMS) if (Math.abs(z - s.z) < s.w / 2 + 2.5) skip = true;
    for (const p of PITS) if (dist2(x, z, p.x, p.z) < p.r + 2.8) return false;
    if (!skip && slopeAt(x, z).ang > .68) return false;
  }
  const NW = WALLS.length; for (let i = 0; i < NW; i++) { let best = 0; for (const x of [-20, -8, 0, 8, 20]) { let f = 0; const z0 = wallEnd(i, x), z1 = i < NW - 1 ? WALLS[i + 1][0] + wallOff(i + 1, x) : Z_MAX; for (let z = z0; z < z1; z += .5) if (slopeAt(x, z).ang < .6) f += .5; best = Math.max(best, f); } if (best < 10) return false; }
  if (Z_MAX > WB.z1 - 75) return false;
  return true;
}
genWorld(1);
function ropeBottom(st) { return st.wall != null ? { x: st.x, z: st.baseZ, y: getH(st.x, st.baseZ) } : null; }

// items: type -> { icon, kind }
const ITEMS = {
  tea: { ic: '🍵' }, rope: { ic: '🪢' }, saw: { ic: '🪚' }, shovel: { ic: '⛏️' }, map: { ic: '🗺️' }, map2: { ic: '🗺️', model: 'map' }, piton: { ic: '📌' }, medkit: { ic: '🩹' },
  coconut: { ic: '🥥', food: 15 }, banana: { ic: '🍌', food: 20 }, can: { ic: '🥫', food: 38 }, drink: { ic: '🥤' }, flare: { ic: '🧨' }, compass: { ic: '🧭' }, idol: { ic: '🗿' }
};
// initial world state (host only)
function newWorld(nPlayers) {
  const r = rng((Math.random() * 1e9) | 0);
  let id = 1;
  const W = { rev: 1, seed: SEED, n: nPlayers, items: [], logs: [], pitons: [], flares: [], lines: [], lineId: 0, picked: {}, scouted: {} };
  const it = (t, x, z, y) => W.items.push({ id: id++, t, x, z, y: y == null ? getH(x, z) : y });
  it('rope', 3, 6); it('map', -2, 9); it('medkit', 5, 3); it('can', -4, 4); it('can', 9, 0); it('compass', 2, 12); it('flare', -6, 0);
  it('shovel', L.tail.x + 3, L.tail.z - 2); it('drink', L.tail.x - 2, L.tail.z + 3); it('flare', L.wing.x, L.wing.z + 3);
  it('rope', -7, 7); it('sling', 7, 9); it('torch', L.tail.x + 1, L.tail.z - 3); it('hook', L.wing.x - 2, L.wing.z - 3); it('spear', pathX(96) + 3, 96); it('bomb', pathX(150) - 3, 150); it('bomb', pathX(152) - 3, 152); it('axe', 6, 340); it('chalk', -10, 341); it('rope', 1, 343);
  for (let i = 0; i < 7; i++) it('coconut', -60 + r() * 120, -18 + r() * 40);
  for (let z = 60; z < 320; z += 17) { const s = r() < .5 ? -1 : 1; it(r() < .5 ? 'banana' : 'coconut', pathX(z) + s * (5 + r() * 10), z + r() * 8); }
  it('piton', -5, 342); it('piton', 9, 341); it('piton', -8, ledgeZ(1, -8)); it('piton', 12, ledgeZ(2, 12) - 1); it('can', 3, ledgeZ(1, 3) + 2); it('banana', -11, ledgeZ(4, -11)); it('drink', 9, ledgeZ(5, 9));
  it('piton', -3, ledgeZ(4, -3) + 1); it('piton', 6, ledgeZ(5, 6) + 1); it('medkit', -5, ledgeZ(3, -5) + 1);
  WX.forEach((w, i) => w.sh.forEach((sh, k) => { if ((i + k) % 2) return; const x = (sh.x0 + sh.x1) / 2, u = WALLS[i][1] * sh.t; let zz = WALLS[i][0] + wallOff(i, x); for (let q = 0; q < 200 && wallH(zz, x) - wallH(WALLS[i][0] - 9, x) < WALLS[i][2] * sh.t - .05; q++) zz += .25; it(['banana', 'piton', 'drink', 'can'][(i + k) % 4], x, zz + Math.min(1.2, sh.d / 3)); }));
  for (let i = 3; i < WALLS.length; i++) { const bi = wallBiome(i), x = (r() * 2 - 1) * 14, pool = [['drink', 'coconut', 'piton'], ['medkit', 'banana', 'piton'], ['drink', 'drink', 'can', 'piton'], ['tea', 'flare', 'tea', 'piton', 'can'], ['tea', 'piton', 'rope', 'can'], ['drink', 'medkit', 'piton', 'tea']][bi]; it(pool[(r() * pool.length) | 0], x, ledgeZ(i, x) + 2 + r() * 8); }
  const LOOT = { '-1': ['banana', 'can', 'rope', 'medkit', 'flare', 'compass', 'drink', 'spear', 'bomb', 'sling', 'torch', 'chalk'], 0: ['piton', 'rope', 'can', 'drink', 'medkit', 'chalk', 'hook', 'axe', 'bomb'], 1: ['medkit', 'medkit', 'piton', 'rope', 'can', 'torch', 'bomb', 'chalk', 'spear'], 2: ['drink', 'drink', 'coconut', 'piton', 'medkit', 'chute', 'chalk', 'hook'], 3: ['tea', 'tea', 'flare', 'can', 'torch', 'rope', 'axe', 'chalk'], 4: ['tea', 'piton', 'rope', 'can', 'hook', 'chute', 'chalk', 'bomb'], 5: ['drink', 'medkit', 'rope', 'hook', 'chute', 'bomb', 'chalk'] };
  W.skel = L.skels.map(() => ({ on: r() < .7 ? 1 : 0, hp: SK_HP, dead: 0 })); if (W.skel.filter(s => s.on).length < 3) W.skel.forEach((s, i) => { if (i % 2 === 0) s.on = 1; });
  W.bags = L.bags.map(b => { const pool = LOOT[b.b], n = 2 + (r() < .45 ? 1 : 0), loot = []; for (let k = 0; k < n; k++) loot.push(pool[(r() * pool.length) | 0]); return { loot }; });
  W.logs = L.logs.map((g, i) => ({ id: i, x: g.x, z: g.z, ry: r() * 3, len: g.len, need: Math.max(2, Math.min(g.need, nPlayers)), car: [], br: -1, slot: 0 }));
  W.bridges = STREAMS.map(() => ({ logs: 0, rope: false, done: false }));
  const ord = [0, 1, 2, 3].sort(() => r() - .5), sym = [0, 1, 2, 3, 4, 5].sort(() => r() - .5).slice(0, 4);
  W.totems = { order: ord, sym, hit: [], open: false, bad: 0 };
  W.plates = { n: clamp(nPlayers, 2, 3), on: [0, 0, 0], open: false };
  const tg = [0, 0, 0, 0].map(() => r() < .5 ? 1 : 0); if (tg.every(v => !v)) tg[1] = 1;
  W.levers = { st: [0, 0, 0, 0], target: tg, open: false };
  W.saw = { p: 0, done: false };
  W.ropes = L.stakes.map(() => 0);
  W.chests = {};          // id -> opened
  W.digs = [0, 0];
  W.radio = { t: 0, heli: 0 };
  W.cp = 0; W.won = 0; W.time = 0; W.falls = 0;
  return W;
}
const CHEST_LOOT = {
  crate0: ['banana', 'piton', 'bomb'], crate1: ['can', 'flare', 'spear'], crate2: ['drink', 'medkit', 'chalk'], crate3: ['piton', 'hook', 'rope'], crate4: ['drink', 'piton', 'chalk'],
  vault: ['saw', 'can', 'axe'], pit0: ['rope', 'piton', 'piton', 'can'], pit1: ['map2', 'piton', 'piton', 'medkit'], lever: ['rope', 'piton', 'chute', 'drink'],
  dig0: ['idol', 'drink', 'hook', 'chute'], dig1: ['idol', 'drink', 'bomb', 'bomb', 'medkit']
};
