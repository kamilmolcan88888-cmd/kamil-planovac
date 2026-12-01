// Mapy (džungľa, púšť) – deterministické, rovnaký kód beží na serveri aj v klientovi.
import { VEHICLE_SPAWNS } from './defs.js';

export const HALF = 200;          // mapa je 400 x 400 m
export const EYE = 1.6;           // výška očí
export const WATER_Y = -1.0;
const CELL = 16;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };

function hash(ix, iz) {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z) => vnoise(x, z) * 0.6 + vnoise(x * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3) * 0.1;
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tímy: 0 = USA, 1 = NVA
const SPAWNS = [{ x: 0, z: 175, yaw: 0 }, { x: 0, z: -175, yaw: Math.PI }];

// ------------------------------------------------------------------ definície máp
const DEFS = {
  jungle: {
    id: 'jungle', name: 'Džungľa', seed: 1337,
    noise: (x, z) => (fbm(x / 55 + 10, z / 55 + 10) - 0.5) * 16 + 3.2,
    rivers: [
      { axis: 'x', base: 30, amp: 16, per: 45, ph: 0, w: 6 },
      { axis: 'z', base: 95, amp: 22, per: 60, ph: 1, w: 5 },
      { axis: 'z', base: -125, amp: 14, per: 50, ph: 0.5, w: 4 },
    ],
    lakes: [],
    hills: [
      { x: -135, z: -25, r: 42, h: 13 }, { x: 130, z: -95, r: 40, h: 12 }, { x: -45, z: 125, r: 34, h: 9 },
      { x: 35, z: -120, r: 30, h: 8 }, { x: 150, z: 100, r: 30, h: 10 },
    ],
    points: [
      { name: 'Dedina', x: -70, z: -85, r: 13 },
      { name: 'Ostrov', x: 0, z: 30, r: 13, h: 0.5 },
      { name: 'Kopec', x: 60, z: 100, r: 13 },
    ],
    ring: 'hut', base: 1, mud: { scale: 14, thr: 0.68, maxH: 2.2, bank: 9 },
    buildings: [
      { x: -100, z: -100, w: 9, d: 7, h: 3.2, door: 'e', style: 'house' }, { x: -48, z: -108, w: 9, d: 7, h: 3.2, door: 'w', style: 'house' },
      { x: -100, z: -65, w: 8, d: 6, h: 3.2, door: 'e', style: 'house' }, { x: -46, z: -62, w: 8, d: 6, h: 3.2, door: 'w', style: 'house' },
      { x: 68, z: 138, w: 12, d: 9, h: 3.6, door: 'n', style: 'concrete' }, { x: 28, z: 128, w: 9, d: 7, h: 3.2, door: 'n', style: 'house' },
      { x: 88, z: 75, w: 8, d: 6, h: 3.2, door: 'w', style: 'house' },
      { x: -45, z: -20, w: 12, d: 8, h: 3.6, door: 'e', style: 'concrete' }, { x: 45, z: -48, w: 9, d: 7, h: 3.2, door: 's', style: 'house' },
      { x: 142, z: -20, w: 8, d: 6, h: 3.2, door: 'w', style: 'house' }, { x: -150, z: 95, w: 8, d: 6, h: 3.2, door: 'e', style: 'house' },
      { x: 40, z: 72, w: 14, d: 9, h: 4, door: 's', style: 'concrete' }, { x: -60, z: 150, w: 9, d: 7, h: 3.2, door: 'e', style: 'house' },
      { x: 45, z: -135, w: 9, d: 7, h: 3.2, door: 'w', style: 'house' }, { x: -60, z: -140, w: 9, d: 7, h: 3.2, door: 'e', style: 'house' },
    ],
    scatter: [
      { kind: 'tree', count: 1800, r: 0.5, h: [6, 13], col: true },
      { kind: 'bush', count: 1500, s: [0.7, 1.6], col: false },
    ],
    style: { fog: 0xa9b8a0, fogDensity: 0.0085, sun: 0xfff0cc, sunI: 1.0, hemi: [0xdfeaff, 0x44552a, 0.85], water: 0x5a7a5a, hut: [0x8a6a3c, 0x6b5a2a], bush: 0x2d5a20 },
  },
  desert: {
    id: 'desert', name: 'Púšť', seed: 4242,
    noise: (x, z) => 2.6 + (fbm(x / 70 + 50, z / 70 + 50) - 0.5) * 9 + 2.3 * Math.sin((x * 0.55 + z * 0.83) / 17 + 1.7 * Math.sin(z / 53)) * 0.8,
    rivers: [{ axis: 'x', base: -40, amp: 22, per: 70, ph: 0.3, w: 2.5 }],
    lakes: [{ x: 0, z: 10, r: 25 }],
    hills: [
      { x: 115, z: -60, r: 40, h: 17, plateau: true }, { x: -125, z: 65, r: 36, h: 14, plateau: true },
      { x: 30, z: -125, r: 28, h: 9 }, { x: -30, z: 140, r: 30, h: 8 },
    ],
    points: [
      { name: 'Dedina', x: -85, z: -80, r: 13 },
      { name: 'Oáza', x: 0, z: 10, r: 13, h: 0.5 },
      { name: 'Pevnosť', x: 75, z: 95, r: 13 },
    ],
    ring: 'adobe', base: 3, mud: { scale: 20, thr: 0.8, maxH: 4, bank: 6 },
    buildings: [
      { x: -115, z: -100, w: 9, d: 7, h: 3.2, door: 'e', style: 'adobe' }, { x: -55, z: -105, w: 9, d: 7, h: 3.2, door: 'w', style: 'adobe' },
      { x: -128, z: -82, w: 8, d: 6, h: 3.2, door: 'e', style: 'adobe' }, { x: -50, z: -84, w: 8, d: 6, h: 3.2, door: 'w', style: 'adobe' },
      { x: -85, z: -125, w: 10, d: 7, h: 3.4, door: 's', style: 'adobe' },
      { x: 100, z: 125, w: 14, d: 10, h: 4, door: 'w', style: 'concrete' }, { x: 45, z: 125, w: 10, d: 8, h: 3.4, door: 'e', style: 'ruin' },
      { x: 108, z: 70, w: 10, d: 8, h: 3.4, door: 'w', style: 'ruin' }, { x: 45, z: 70, w: 10, d: 7, h: 3.4, door: 'e', style: 'ruin' },
      { x: 45, z: -2, w: 9, d: 7, h: 3.2, door: 's', style: 'adobe' }, { x: -65, z: 10, w: 9, d: 7, h: 3.2, door: 'e', style: 'adobe' },
      { x: 62, z: 5, w: 8, d: 6, h: 3.2, door: 'w', style: 'adobe' }, { x: 130, z: 30, w: 9, d: 7, h: 3.2, door: 'w', style: 'adobe' },
      { x: -150, z: -10, w: 9, d: 7, h: 3.2, door: 'e', style: 'ruin' }, { x: -30, z: -110, w: 9, d: 7, h: 3.2, door: 'n', style: 'ruin' },
    ],
    scatter: [
      { kind: 'palm', count: 70, r: 0.4, h: [7, 11], col: true, near: [0, 10, 62], waterOk: false },
      { kind: 'dead', count: 70, r: 0.4, h: [3, 6], col: true },
      { kind: 'cactus', count: 280, r: 0.4, h: [1.8, 4], col: true },
      { kind: 'rock', count: 260, r: [0.8, 2.3], col: true },
      { kind: 'bush', count: 1000, s: [0.5, 1.2], col: false },
    ],
    style: { fog: 0xdcc9a0, fogDensity: 0.0062, sun: 0xfff2d0, sunI: 1.25, hemi: [0xfff1d8, 0x9a8458, 0.95], water: 0x4f8c8a, hut: [0xcaa56a, 0xa8895a], bush: 0x8f8a4a },
  },
};

// ------------------------------------------------------------------ výroba mapy
function createMap(def) {
  const rnd = mulberry32(def.seed);
  const { rivers, lakes, hills, points: POINTS } = def;
  const TREES = [], BOXES = [], BUSHES = [], BUILDINGS = [];
  const grid = new Map();
  const key = (i, j) => i * 4096 + j;
  const cellOf = (v) => Math.floor((v + HALF + 40) / CELL);
  const put = (i, j, o) => { const k = key(i, j); let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(o); };

  // vzdialenosť od najbližšej vody (záporná = v jadre koryta/jazera)
  function waterDist(x, z) {
    let m = 1e9;
    for (const r of rivers) {
      const t = r.axis === 'x' ? x : z, o = r.axis === 'x' ? z : x;
      const d = Math.abs(o - (r.base + r.amp * Math.sin(t / r.per + r.ph))) - r.w;
      if (d < m) m = d;
    }
    for (const l of lakes) { const d = Math.hypot(x - l.x, z - l.z) - l.r; if (d < m) m = d; }
    return m;
  }
  function baseHeight(x, z) {
    let h = def.noise(x, z);
    for (const hl of hills) {
      const q = Math.hypot(x - hl.x, z - hl.z) / hl.r;
      if (q < 1) { if (hl.plateau) h += hl.h * sstep((1 - q) / 0.3); else { const t = 1 - q * q; h += hl.h * t * t; } }
    }
    const s = sstep((10 - waterDist(x, z)) / 10);
    return h * (1 - s) + -2.6 * s;
  }
  // zóny, ktoré sa vyrovnajú (body, základne, budovy)
  const ZONES = [
    ...POINTS.map((p) => ({ x: p.x, z: p.z, r: 15, h: p.h })),
    ...SPAWNS.map((s) => ({ x: s.x, z: s.z, r: 20 })),
    ...def.buildings.map((b) => ({ x: b.x, z: b.z, r: Math.hypot(b.w, b.d) / 2 + 3 })),
  ];
  for (const zn of ZONES) if (zn.h === undefined) zn.h = Math.max(0.6, baseHeight(zn.x, zn.z));
  function heightAt(x, z) {
    let h = baseHeight(x, z);
    for (let i = 0; i < ZONES.length; i++) {
      const zn = ZONES[i];
      const dx = x - zn.x, dz = z - zn.z;
      const t = clamp01((zn.r * 1.7 - Math.sqrt(dx * dx + dz * dz)) / (zn.r * 0.7));
      if (t > 0) { const s = t * t * (3 - 2 * t); h = h * (1 - s) + zn.h * s; }
    }
    return h;
  }

  // povrch pod bodom: 0 pevná zem, 1 tráva, 2 blato / mäkká zem, 3 piesok, 4 voda (depth = hĺbka blata 0..1)
  const surf = { id: 1, depth: 0 };
  const mudDef = def.mud || { scale: 16, thr: 0.8, maxH: 2, bank: 6 };
  function surfaceAt(x, z) {
    const h = heightAt(x, z);
    surf.depth = 0;
    if (h < WATER_Y - 0.1) { surf.id = 4; surf.depth = 1; return surf; }
    for (let i = 0; i < ZONES.length; i++) { const zn = ZONES[i]; if ((x - zn.x) ** 2 + (z - zn.z) ** 2 < (zn.r * 1.15) ** 2) { surf.id = 0; return surf; } }
    let mud = 0;
    const wd = waterDist(x, z);
    if (wd < mudDef.bank && h < 1.3) mud = 1 - wd / mudDef.bank;
    const n = vnoise(x / mudDef.scale + 200, z / mudDef.scale + 200);
    if (n > mudDef.thr && h < mudDef.maxH) mud = Math.max(mud, Math.min(1, (n - mudDef.thr) / 0.1));
    if (mud > 0.2) { surf.id = 2; surf.depth = Math.min(1, mud); return surf; }
    surf.id = def.base ?? 1; surf.depth = 1; return surf;
  }

  function addBox(x, z, hx, hz, h, kind, o = {}) {
    const y0 = o.y0 ?? Math.min(heightAt(x - hx, z - hz), heightAt(x + hx, z - hz), heightAt(x - hx, z + hz), heightAt(x + hx, z + hz)) - 0.3;
    const b = { x, z, hx, hz, y0, h, kind, nc: !!o.nc, col: o.col };
    BOXES.push(b);
    for (let i = cellOf(x - hx); i <= cellOf(x + hx); i++) for (let j = cellOf(z - hz); j <= cellOf(z + hz); j++) put(i, j, b);
    return b;
  }

  // ---- budovy: steny s dverami a oknami; strecha (len pre strely, nekoliduje)
  const COLORS = { house: 0x9a7a4a, concrete: 0x8d8d85, adobe: 0xc9a46a, ruin: 0xb89a66 };
  function addBuilding(b) {
    const T = 0.18, floor = heightAt(b.x, b.z) - 0.05, H = b.h, ruin = b.style === 'ruin', col = COLORS[b.style];
    const sides = [
      { id: 'n', len: b.w, cx: b.x, cz: b.z - b.d / 2, alongX: true }, { id: 's', len: b.w, cx: b.x, cz: b.z + b.d / 2, alongX: true },
      { id: 'w', len: b.d, cx: b.x - b.w / 2, cz: b.z, alongX: false }, { id: 'e', len: b.d, cx: b.x + b.w / 2, cz: b.z, alongX: false },
    ];
    const seg = (s, a0, a1, y0, h, nc) => { // a0..a1 pozdĺž steny od jej stredu
      if (a1 - a0 < 0.05 || h <= 0.02) return;
      const m = (a0 + a1) / 2, half = (a1 - a0) / 2;
      if (s.alongX) addBox(s.cx + m, s.cz, half, T, h, 'bwall', { y0: y0, nc, col });
      else addBox(s.cx, s.cz + m, T, half, h, 'bwall', { y0: y0, nc, col });
    };
    for (const s of sides) {
      const ops = [];
      if (b.door === s.id) ops.push({ c: 0, w: 1.9, door: true });
      if (!ruin) {
        const n = Math.max(0, Math.floor((s.len - 3) / 3.4));
        for (let i = 0; i < n; i++) {
          const c = ((i + 1) / (n + 1) - 0.5) * s.len;
          if (b.door === s.id && Math.abs(c) < 2.2) continue;
          ops.push({ c, w: 1.4, door: false });
        }
      } else if (b.door !== s.id) ops.push({ c: (rnd() - 0.5) * s.len * 0.5, w: 2.4 + rnd() * 1.4, door: false, gap: true });
      ops.sort((p, q) => p.c - q.c);
      let cur = -s.len / 2 - T;
      for (const o of ops) {
        const a = o.c - o.w / 2, e = o.c + o.w / 2;
        const hh = ruin ? H * (0.45 + rnd() * 0.5) : H;
        seg(s, cur, a, floor, hh, false);
        if (o.door) seg(s, a, e, floor + 2.4, H - 2.4, true);
        else if (!o.gap) { seg(s, a, e, floor, 1.0, false); seg(s, a, e, floor + 2.2, H - 2.2, true); }
        cur = e;
      }
      seg(s, cur, s.len / 2 + T, floor, ruin ? H * (0.45 + rnd() * 0.5) : H, false);
    }
    if (!ruin) addBox(b.x, b.z, b.w / 2 + 0.25, b.d / 2 + 0.25, 0.35, 'roof', { y0: floor + H, nc: true, col });
    BUILDINGS.push({ ...b, floor, col, roofCol: b.style === 'concrete' ? 0x6e6e68 : b.style === 'house' ? def.style.hut[1] : 0xa8895a });
  }
  def.buildings.forEach(addBuilding);

  // ---- okolie bodov: chatrče a vrecia s pieskom; základne
  for (const p of POINTS) {
    for (let k = 0; k < 3; k++) {
      const a = (k * 2 * Math.PI) / 3 + rnd() * 0.6, rad = 10 + rnd() * 4;
      addBox(p.x + Math.cos(a) * rad, p.z + Math.sin(a) * rad, 2.2, 1.9, 2.5, 'hut');
    }
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + 0.3, along = rnd() < 0.5;
      addBox(p.x + Math.cos(a) * 5.5, p.z + Math.sin(a) * 5.5, along ? 1.8 : 0.35, along ? 0.35 : 1.8, 1.1, 'wall');
    }
  }
  for (const s of SPAWNS) for (const k of [-3, -2, 2, 3]) addBox(s.x + k * 7, s.z + (s.z > 0 ? -14 : 14), 2.2, 0.4, 1.1, 'wall'); // medzera uprostred pre vozidlá

  // ---- vegetácia, skaly
  const keepOut = [...POINTS.map((p) => [p.x, p.z, 22]), ...SPAWNS.map((s) => [s.x, s.z, 26])];
  const inBuilding = (x, z, m) => def.buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + m && Math.abs(z - b.z) < b.d / 2 + m);
  for (const sp of def.scatter) {
    let placed = 0, tries = 0;
    while (placed < sp.count && tries++ < sp.count * 6) {
      let x = (rnd() * 2 - 1) * (HALF - 6), z = (rnd() * 2 - 1) * (HALF - 6);
      if (sp.near) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * sp.near[2]; x = sp.near[0] + Math.cos(a) * d; z = sp.near[1] + Math.sin(a) * d; }
      const wd = waterDist(x, z);
      if (sp.kind !== 'bush' && wd < 7) continue;
      if (sp.kind === 'bush' && wd < 1.5) continue;
      if (inBuilding(x, z, sp.col ? 4 : 1.5)) continue;
      const ko = sp.kind === 'bush' ? 8 : 0;
      if (keepOut.some(([kx, kz, kr]) => (x - kx) ** 2 + (z - kz) ** 2 < (ko || kr) ** 2)) continue;
      const y = heightAt(x, z);
      if (y < WATER_Y + 0.3) continue;
      const v = rnd();
      if (sp.col) {
        const r = Array.isArray(sp.r) ? sp.r[0] + rnd() * (sp.r[1] - sp.r[0]) : sp.r;
        const h = sp.h ? sp.h[0] + rnd() * (sp.h[1] - sp.h[0]) : r * 1.1;
        const t = { x, z, y, r, h, kind: sp.kind, v };
        TREES.push(t); put(cellOf(x), cellOf(z), t);
      } else BUSHES.push({ x, z, y, s: sp.s[0] + v * (sp.s[1] - sp.s[0]), v, kind: sp.kind });
      placed++;
    }
  }

  // ---- kolízie
  const out = { x: 0, z: 0 };
  function collide(x, z, r, noTrees) {
    for (let it = 0; it < 2; it++) {
      const ci = cellOf(x), cj = cellOf(z);
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
        const cell = grid.get(key(i, j)); if (!cell) continue;
        for (let n = 0; n < cell.length; n++) {
          const o = cell[n];
          if (o.hx === undefined) {
            if (noTrees && o.kind !== 'rock') continue;
            const dx = x - o.x, dz = z - o.z, rr = r + o.r, d2 = dx * dx + dz * dz;
            if (d2 < rr * rr) { const d = Math.sqrt(d2) || 0.001; x = o.x + (dx / d) * rr; z = o.z + (dz / d) * rr; }
          } else {
            if (o.nc) continue;
            const qx = Math.max(o.x - o.hx, Math.min(x, o.x + o.hx)), qz = Math.max(o.z - o.hz, Math.min(z, o.z + o.hz));
            const dx = x - qx, dz = z - qz, d2 = dx * dx + dz * dz;
            if (d2 < r * r) {
              if (d2 > 1e-6) { const d = Math.sqrt(d2); x = qx + (dx / d) * r; z = qz + (dz / d) * r; }
              else { const px = o.hx - Math.abs(x - o.x), pz = o.hz - Math.abs(z - o.z); if (px < pz) x = o.x + Math.sign(x - o.x || 1) * (o.hx + r); else z = o.z + Math.sign(z - o.z || 1) * (o.hz + r); }
            }
          }
        }
      }
    }
    out.x = x; out.z = z; return out;
  }
  function rayBlocked(ox, oy, oz, dx, dy, dz, maxT) {
    for (let t = 1; t < maxT; t += 1) {
      const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
      if (y < heightAt(x, z)) return t;
      const cell = grid.get(key(cellOf(x), cellOf(z)));
      if (!cell) continue;
      for (let n = 0; n < cell.length; n++) {
        const o = cell[n];
        if (o.hx === undefined) { const ex = x - o.x, ez = z - o.z; if (ex * ex + ez * ez < (o.r + 0.1) ** 2 && y < o.y + o.h && y > o.y - 0.5) return t; }
        else if (Math.abs(x - o.x) < o.hx && Math.abs(z - o.z) < o.hz && y < o.y0 + o.h && y >= o.y0) return t;
      }
    }
    return Infinity;
  }

  // dráhy riek pre minimapu
  const RIVER_PATHS = rivers.map((r) => {
    const pts = [];
    for (let t = -HALF; t <= HALF; t += 10) { const c = r.base + r.amp * Math.sin(t / r.per + r.ph); pts.push(r.axis === 'x' ? [t, c] : [c, t]); }
    return { w: r.w, pts };
  });

  return {
    id: def.id, name: def.name, style: def.style, HALF, EYE, WATER_Y, POINTS, SPAWNS, TREES, BOXES, BUSHES, BUILDINGS,
    RIVER_PATHS, LAKES: lakes, VEHICLE_SPAWNS: def.vehicles || VEHICLE_SPAWNS, heightAt, collide, rayBlocked, waterDist, surfaceAt,
  };
}

export const MAPS = { jungle: createMap(DEFS.jungle), desert: createMap(DEFS.desert) };
export const MAP_LIST = Object.values(DEFS).map((d) => ({ id: d.id, name: d.name }));
