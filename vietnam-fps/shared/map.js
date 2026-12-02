// Mapy (džungľa, púšť, Normandia, Paríž) – deterministické, rovnaký kód beží na serveri aj v klientovi.
// Každá hra si vytvorí vlastnú inštanciu (steny sa dajú zničiť, preto je stav meniteľný).
import { VEHICLE_SPAWNS, VEHICLE_SPAWNS_GROUND } from './defs.js';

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

// Tímy: 0 = USA / Spojenci / Obrancovia, 1 = NVA / Nemecko / Obliehatelia
const SPAWNS = [{ x: 0, z: 175, yaw: 0 }, { x: 0, z: -175, yaw: Math.PI }];

// Materiály budov: hp na 8 m steny, mat = odolnosť proti prieniku, farba
const STYLES = {
  house: { hp: 220, mat: 1.0, col: 0x9a7a4a, roof: 'pitched' }, adobe: { hp: 300, mat: 1.2, col: 0xc9a46a, roof: 'flat' },
  ruin: { hp: 140, mat: 0.8, col: 0xb89a66, roof: 'none' }, concrete: { hp: 900, mat: 3, col: 0x8d8d85, roof: 'flat' },
  stone: { hp: 480, mat: 1.8, col: 0xb1a78f, roof: 'pitched' }, bunker: { hp: 2200, mat: 5, col: 0x77776f, roof: 'flat' },
};

// ------------------------------------------------------------------ pomocné: Paríž (mesto)
function parisBuildings() {
  const r = mulberry32(99), list = [];
  const riverZ = (x) => 15 + 22 * Math.sin(x / 100 + 0.4);
  for (let gx = -4; gx <= 4; gx++) for (let gz = -4; gz <= 4; gz++) {
    const cx = gx * 42 + (r() - 0.5) * 8, cz = gz * 36 + (r() - 0.5) * 6;
    if (Math.abs(cz - riverZ(cx)) < 30) continue;
    if (Math.hypot(cx + 40, cz - 72) < 52) continue;          // námestie pod vežou
    if (Math.abs(cx) < 16 && cz > 80 && cz < 170) continue;   // dráha
    if (Math.abs(cx) < 16 && cz < -80 && cz > -170) continue;
    if (Math.hypot(cx - 75, cz + 90) < 26 || Math.hypot(cx - 40, cz - 31) < 26) continue;
    if (Math.abs(cz) > 160 || Math.abs(cx) > 175) continue;
    if (r() < 0.18) continue;
    const w = 15 + Math.floor(r() * 7), d = 10 + Math.floor(r() * 3);
    const st = r() < 0.3 ? 'ruin' : r() < 0.12 ? 'concrete' : 'stone';
    const doors = ['n', 's', 'e', 'w'];
    list.push({ x: cx, z: cz, w, d, h: st === 'ruin' ? 8 : 9 + Math.floor(r() * 3), door: doors[Math.floor(r() * 4)], style: st, winCount: 1 });
  }
  return list;
}
function beachBunkers() {
  return [-85, 10, 105, -170, 185].filter((x) => Math.abs(x) < 190).map((x) => ({ x, z: 68, w: 8, d: 6, h: 3.2, door: 'n', style: 'bunker', winSides: ['s'], winCount: 1, winW: 2.6 }));
}
function normandyVillage() {
  const r = mulberry32(5), list = [];
  for (let i = 0; i < 16; i++) {
    const x = -120 + (i % 6) * 42 + (r() - 0.5) * 14, z = -52 - Math.floor(i / 6) * 38 - (r() - 0.5) * 10;
    if (Math.hypot(x + 10, z + 62) < 22 || Math.abs(z - (-100 + 10 * Math.sin(x / 70 + 1))) < 18) continue;
    list.push({ x, z, w: 9 + Math.floor(r() * 4), d: 7 + Math.floor(r() * 3), h: 4, door: ['n', 's', 'e', 'w'][Math.floor(r() * 4)], style: r() < 0.2 ? 'ruin' : 'stone' });
  }
  list.push({ x: 20, z: -112, w: 14, d: 8, h: 7, door: 's', style: 'stone', winCount: 2 }); // kostol
  return list;
}

// ------------------------------------------------------------------ pomocné: Topoľčany (malé mesto)
const TOPO_LANDMARKS = [
  { name: 'Kostol', x: -30, z: -34, w: 12, d: 20, h: 10, door: 's', style: 'stone', winCount: 2, r: 20 },
  { name: 'Veža kostola', x: -30, z: -49, w: 6, d: 6, h: 22, door: 'w', style: 'stone', winCount: 0, r: 8, hide: true },
  { name: 'Radnica', x: 32, z: -30, w: 18, d: 10, h: 8, door: 's', style: 'stone', winCount: 3, r: 18 },
  { name: 'Pivovar', x: 88, z: -95, w: 22, d: 14, h: 10, door: 'w', style: 'concrete', winCount: 2, r: 22 },
  { name: 'Železničná stanica', x: -95, z: 98, w: 22, d: 8, h: 6, door: 'n', style: 'stone', winCount: 4, r: 20 },
  { name: 'Krčma', x: 30, z: 30, w: 11, d: 8, h: 4, door: 'w', style: 'house', r: 14 },
  { name: 'Sídlisko', x: -150, z: -80, w: 12, d: 28, h: 16, door: 'e', style: 'concrete', winCount: 3, r: 22 },
  { name: 'Sídlisko', x: -150, z: -20, w: 12, d: 28, h: 16, door: 'e', style: 'concrete', winCount: 3, r: 22, hide: true },
  { name: 'Sídlisko', x: -150, z: 40, w: 12, d: 28, h: 16, door: 'e', style: 'concrete', winCount: 3, r: 22, hide: true },
];
function topolcanyBuildings() {
  const r = mulberry32(955), list = TOPO_LANDMARKS.map((l) => ({ x: l.x, z: l.z, w: l.w, d: l.d, h: l.h, door: l.door, style: l.style, winCount: l.winCount }));
  const keep = [[0, 0, 30], [55, -95, 22], [-95, 75, 22], ...TOPO_LANDMARKS.map((l) => [l.x, l.z, l.r + 8])];
  for (let gx = -4; gx <= 4; gx++) for (let gz = -3; gz <= 3; gz++) {
    const x = gx * 38 + 19 + (r() - 0.5) * 8, z = gz * 40 + (r() - 0.5) * 8;
    if (Math.abs(x) < 13 || Math.abs(z) > 148 || (x > 104 && x < 152) || Math.abs(x) > 180) continue;
    if (x > 95 && Math.abs(z) < 12) continue;                 // cesta k mostu
    if (keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr)) continue;
    if (r() < 0.12) continue;
    const center = Math.abs(x) < 75 && Math.abs(z) < 75;
    list.push({ x, z, w: 9 + Math.floor(r() * 4), d: 7 + Math.floor(r() * 2), h: center ? 6.5 : 3.4, door: ['n', 's', 'e', 'w'][Math.floor(r() * 4)], style: center ? 'stone' : 'house', winCount: center ? 1 : undefined });
  }
  return list;
}

// ------------------------------------------------------------------ definície máp
const RUNWAYS = (m = 14) => [
  { cx: 0, cz: 122, axis: 'z', hl: 44, hw: 9, m }, { cx: 0, cz: -122, axis: 'z', hl: 44, hw: 9, m },
];
const RUNWAY_CLEAR = [{ cx: 0, cz: 122, hx: 12, hz: 46 }, { cx: 0, cz: -122, hx: 12, hz: 46 }];
const gully = (x) => Math.max(...[-135, -35, 60, 155].map((c) => sstep((15 - Math.abs(x - c)) / 12)));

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
    strips: RUNWAYS(), clear: RUNWAY_CLEAR,
    points: [
      { name: 'Dedina', x: -70, z: -85, r: 13 },
      { name: 'Ostrov', x: 0, z: 30, r: 13, h: 0.5 },
      { name: 'Kopec', x: 60, z: 100, r: 13 },
    ],
    base: 1, mud: { scale: 14, thr: 0.68, maxH: 2.2, bank: 9 },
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
    style: { fog: 0xa9b8a0, fogDensity: 0.0085, sun: 0xfff0cc, sunI: 1.0, hemi: [0xdfeaff, 0x44552a, 0.85], water: 0x5a7a5a, hut: [0x8a6a3c, 0x6b5a2a], bush: 0x2d5a20, teams: ['USA', 'NVA'] },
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
    strips: RUNWAYS(), clear: RUNWAY_CLEAR,
    points: [
      { name: 'Dedina', x: -85, z: -80, r: 13 },
      { name: 'Oáza', x: 0, z: 10, r: 13, h: 0.5 },
      { name: 'Pevnosť', x: 75, z: 95, r: 13 },
    ],
    base: 3, mud: { scale: 20, thr: 0.8, maxH: 4, bank: 6 },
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
      { kind: 'palm', count: 70, r: 0.4, h: [7, 11], col: true, near: [0, 10, 62] },
      { kind: 'dead', count: 70, r: 0.4, h: [3, 6], col: true },
      { kind: 'cactus', count: 280, r: 0.4, h: [1.8, 4], col: true },
      { kind: 'rock', count: 260, r: [0.8, 2.3], col: true },
      { kind: 'bush', count: 1000, s: [0.5, 1.2], col: false },
    ],
    style: { fog: 0xdcc9a0, fogDensity: 0.0062, sun: 0xfff2d0, sunI: 1.25, hemi: [0xfff1d8, 0x9a8458, 0.95], water: 0x4f8c8a, hut: [0xcaa56a, 0xa8895a], bush: 0x8f8a4a, teams: ['USA', 'NVA'] },
  },
  normandy: {
    id: 'normandy', name: 'Normandia', seed: 1944, spawns: [{ x: 0, z: 178, yaw: 0 }, { x: 0, z: -175, yaw: Math.PI }],
    noise: (x, z) => {
      const g = gully(x);
      let h = -2.4 + sstep((136 - z) / 30) * 3.8;
      h += sstep((92 - z) / 48) * 11 * (1 - 0.88 * g);
      h -= sstep((-10 - z) / 110) * 4.5;
      return h + (fbm(x / 40 + 7, z / 40 + 7) - 0.5) * (z < 100 ? 3.2 : 0.4);
    },
    rivers: [{ axis: 'x', base: -100, amp: 10, per: 70, ph: 1, w: 2.5 }], lakes: [], hills: [],
    strips: [], clear: [{ cx: 0, cz: 178, hx: 40, hz: 22 }],
    points: [
      { name: 'Pláž', x: 0, z: 112, r: 13 },
      { name: 'Bunker', x: 40, z: 36, r: 13 },
      { name: 'Dedina', x: -10, z: -62, r: 13 },
    ],
    base: 3, mud: { scale: 16, thr: 0.78, maxH: 3, bank: 7 },
    buildings: [...beachBunkers(), ...normandyVillage()],
    vehicles: [
      { type: 0, team: 0, x: -10, z: 166 }, { type: 0, team: 0, x: 10, z: 166 }, { type: 2, team: 0, x: -24, z: 174 }, { type: 2, team: 0, x: 24, z: 174 },
      { type: 0, team: 1, x: 8, z: -165 }, { type: 0, team: 1, x: -8, z: -165 }, { type: 2, team: 1, x: 30, z: -166 }, { type: 2, team: 1, x: -30, z: -166 },
    ],
    scatter: [
      { kind: 'hedgehog', count: 110, r: 0.9, h: [1.5, 1.7], col: true, waterOk: true, where: (x, z) => z > 100 && z < 156 && Math.abs(x) < 190 },
      { kind: 'tree', count: 380, r: 0.5, h: [6, 12], col: true, where: (x, z) => z < 20 },
      { kind: 'bush', count: 700, s: [0.6, 1.4], col: false, where: (x, z) => z < 95 },
      { kind: 'rock', count: 60, r: [0.8, 1.8], col: true, where: (x, z) => z > 85 && z < 120 },
    ],
    custom(api) {
      // morský múr a živé ploty
      for (let x = -190; x < 190; x += 12) if (gully(x) < 0.1 && Math.abs(x) > 6) api.wall(x + 6, 92, 6, 0.5, 1.7, 'concrete', 700);
      const r = mulberry32(31);
      for (let i = 0; i < 26; i++) {
        const z = -40 - i * 5.3 + (r() - 0.5) * 8, x0 = -185 + r() * 330, len = 18 + r() * 28;
        if (Math.abs(x0 + len / 2 - -10) < 25 && Math.abs(z + 62) < 26) continue;
        api.hedge(x0 + len / 2, z, len / 2, 0.6);
      }
      for (let i = 0; i < 9; i++) api.hedge(-175 + i * 42, -110 - (i % 3) * 22, 0.6, 14 + (i % 4) * 4);
    },
    style: { fog: 0xb9c4cc, fogDensity: 0.0066, sun: 0xe8eef5, sunI: 0.88, hemi: [0xd0dce8, 0x56604a, 0.92], water: 0x5d7488, hut: [0xa59f90, 0x8a4b3a], bush: 0x3f5f2f, teams: ['SPOJENCI', 'NEMECKO'], sea: true },
  },
  paris: {
    id: 'paris', name: 'Paríž – obliehanie', seed: 1871,
    noise: (x, z) => 1.8 + (fbm(x / 90 + 3, z / 90 + 3) - 0.5) * 3,
    rivers: [{ axis: 'x', base: 15, amp: 22, per: 100, ph: 0.4, w: 9 }], lakes: [],
    hills: [{ x: 140, z: -110, r: 34, h: 9 }],
    strips: [
      ...RUNWAYS(),
      { cx: 40, cz: 31, axis: 'z', hl: 26, hw: 5.5, h: 1.4, mu: 3, mv: 1.2, bridge: true },
      { cx: -110, cz: 1, axis: 'z', hl: 26, hw: 5.5, h: 1.4, mu: 3, mv: 1.2, bridge: true },
      { cx: 150, cz: 36, axis: 'z', hl: 26, hw: 5.5, h: 1.4, mu: 3, mv: 1.2, bridge: true },
    ],
    clear: [...RUNWAY_CLEAR, { cx: 40, cz: 31, hx: 7, hz: 28 }, { cx: -110, cz: 1, hx: 7, hz: 28 }, { cx: 150, cz: 36, hx: 7, hz: 28 }],
    tower: { x: -40, z: 72, r: 24, base: 30, h: 82 },
    points: [
      { name: 'Eiffelova veža', x: -40, z: 72, r: 13 },
      { name: 'Most', x: 40, z: 31, r: 12, h: 1.4 },
      { name: 'Námestie', x: 75, z: -90, r: 13 },
    ],
    base: 0, mud: { scale: 16, thr: 0.99, maxH: 0, bank: 1 },
    buildings: parisBuildings(),
    scatter: [
      { kind: 'tree', count: 160, r: 0.5, h: [6, 11], col: true },
      { kind: 'hedgehog', count: 70, r: 0.9, h: [1.5, 1.7], col: true },
      { kind: 'rubble', count: 120, r: [0.8, 2.0], col: true },
      { kind: 'bush', count: 260, s: [0.6, 1.2], col: false },
    ],
    custom(api) {
      // barikády (vrecia s pieskom) a pylóny veže
      const r = mulberry32(77);
      for (let i = 0; i < 22; i++) { const x = (r() - 0.5) * 330, z = (r() - 0.5) * 300; if (api.free(x, z, 6)) api.sandbag(x, z, r() < 0.5); }
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) api.pylon(-40 + dx * 12, 72 + dz * 12, 2.6, 70);
    },
    style: { fog: 0xb8b4ac, fogDensity: 0.0068, sun: 0xffe0b0, sunI: 0.85, hemi: [0xe6e0d4, 0x6a6458, 0.9], water: 0x59706c, hut: [0x9a8f7a, 0x6a5a4a], bush: 0x4a6a35, teams: ['OBRANCOVIA', 'OBLEHATELIA'], city: true },
  },
  topolcany: {
    id: 'topolcany', name: 'Topoľčany', seed: 955,
    noise: (x, z) => 1.7 + (fbm(x / 80 + 21, z / 80 + 21) - 0.5) * 2.2,
    rivers: [{ axis: 'z', base: 128, amp: 9, per: 80, ph: 0, w: 7 }], lakes: [], hills: [],
    strips: [{ cx: 128, cz: 0, axis: 'x', hl: 24, hw: 5.5, h: 1.4, mu: 3, mv: 1.2, bridge: true }],
    clear: [{ cx: 128, cz: 0, hx: 27, hz: 8 }, { cx: 0, cz: 150, hx: 45, hz: 40 }, { cx: 0, cz: -150, hx: 45, hz: 40 }],
    points: [
      { name: 'Námestie', x: 0, z: 0, r: 13 },
      { name: 'Pivovar', x: 55, z: -95, r: 13 },
      { name: 'Stanica', x: -95, z: 75, r: 13 },
    ],
    base: 0, mud: { scale: 16, thr: 0.99, maxH: 0, bank: 1 },
    buildings: topolcanyBuildings(),
    vehicles: VEHICLE_SPAWNS.filter((s) => s.type !== 3),
    landmarks: [...TOPO_LANDMARKS.filter((l) => !l.hide).map((l) => ({ name: l.name, x: l.x, z: l.z })), { name: 'Rieka Nitra', x: 150, z: -60 }, { name: 'Most', x: 128, z: 0 }],
    npcs: [
      { name: 'Starosta', role: 'guide', x: 14, z: -16, coat: 0x2b3550, hat: 0x222222, lines: ['Vitaj v Topoľčanoch! Námestie treba udržať za každú cenu.', 'Označil som ti na mape bod, ktorý ešte nie je náš. Choď podľa šípky.', 'Radnica stojí už stáročia. Nech stojí aj zajtra.'] },
      { name: 'Lekárka Zuzana', role: 'medic', x: -16, z: -18, coat: 0xe8e8e8, hat: 0xcc3333, lines: ['Ukáž, ošetrím ťa. Hotovo – si ako nový.', 'Dávaj na seba pozor, obväzov nemám nazvyš.', 'Keď budeš ranený, príď. Som pri kostole.'] },
      { name: 'Zbrojár Jano', role: 'ammo', x: 60, z: -80, coat: 0x4b4034, hat: 0x3a3a2a, lines: ['Tu máš plné zásobníky a granáty.', 'Zbraň si čisti, inak ťa nechá v štichu.', 'V pivovare mám sklad. Príď, keď ti dôjde.'] },
      { name: 'Krčmár Fero', role: 'talk', x: 20, z: 24, coat: 0x7a2f2f, hat: 0x553311, lines: ['Pivo dnes nečapujem, ale radu dám: na moste ťa vidno zo všetkých strán.', 'Hovorí sa, že od stanice ide tank. Ja by som tam pešo nešiel.', 'Po boji je prvé kolo na mňa.'] },
      { name: 'Výpravca Milan', role: 'guide', x: -95, z: 86, coat: 0x1f3a6b, hat: 0xaa2222, lines: ['Vlaky dnes nechodia. Stanicu ale treba držať.', 'Ukážem ti na mape, kam sa oplatí ísť.', 'Koľaje vedú na sever – odtiaľ prichádzajú posily.'] },
      { name: 'Babka Anna', role: 'talk', x: -44, z: 28, coat: 0x5a3f6b, hat: 0x8a6fa0, lines: ['Jaj, synak, toľko streľby som nezažila ani za mlada.', 'Do kostolnej veže choď, ak chceš vidieť celé mesto.', 'Opatruj sa a nechoď cez rieku brodom, je tam blato.'] },
      { name: 'Rybár Štefan', role: 'talk', x: 108, z: 34, coat: 0x3f5a3a, hat: 0x6b6b4a, lines: ['Nitra je dnes kalná. Ryby neberú, keď sa strieľa.', 'Cez most prejdeš suchou nohou, inde sa zaboríš.', 'Videl som vrtuľník letieť ponad pivovar.'] },
    ],
    scatter: [
      { kind: 'tree', count: 240, r: 0.5, h: [6, 11], col: true },
      { kind: 'bush', count: 320, s: [0.6, 1.2], col: false },
    ],
    custom(api) {
      api.pylon(100, -84, 1.5, 26);   // komín pivovaru
      const r = mulberry32(12);
      for (let i = 0; i < 14; i++) { const x = (r() - 0.5) * 300, z = (r() - 0.5) * 260; if (api.free(x, z, 6)) api.sandbag(x, z, r() < 0.5); }
    },
    style: { fog: 0xbfc9cf, fogDensity: 0.006, sun: 0xfff2d8, sunI: 1.05, hemi: [0xdfe8f2, 0x5a6048, 0.95], water: 0x5f7a6a, hut: [0x9a8a70, 0x8a4b3a], bush: 0x3f6a30, teams: ['DOMOBRANA', 'ÚTOČNÍCI'], city: true },
  },
};

// ------------------------------------------------------------------ výroba mapy
function createMap(def) {
  const rnd = mulberry32(def.seed);
  const { rivers, lakes, hills, points: POINTS } = def;
  const SPAWN = def.spawns || SPAWNS;
  const strips = def.strips || [], clear = def.clear || [];
  const TREES = [], BOXES = [], BUSHES = [], BUILDINGS = [], WALLS = [];
  const grid = new Map();
  const key = (i, j) => i * 4096 + j;
  const cellOf = (v) => Math.floor((v + HALF + 40) / CELL);
  const put = (i, j, o) => { const k = key(i, j); let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(o); };

  function waterDist(x, z, noSea) {
    let m = 1e9;
    for (const r of rivers) {
      const t = r.axis === 'x' ? x : z, o = r.axis === 'x' ? z : x;
      const d = Math.abs(o - (r.base + r.amp * Math.sin(t / r.per + r.ph))) - r.w;
      if (d < m) m = d;
    }
    for (const l of lakes) { const d = Math.hypot(x - l.x, z - l.z) - l.r; if (d < m) m = d; }
    if (def.style.sea && !noSea) { const d = 130 - z; if (d < m) m = d; }
    return m;
  }
  function baseHeight(x, z) {
    let h = def.noise(x, z);
    for (const hl of hills) {
      const q = Math.hypot(x - hl.x, z - hl.z) / hl.r;
      if (q < 1) { if (hl.plateau) h += hl.h * sstep((1 - q) / 0.3); else { const t = 1 - q * q; h += hl.h * t * t; } }
    }
    const s = sstep((10 - waterDist(x, z, true)) / 10);
    return h * (1 - s) + -2.6 * s;
  }
  const ZONES = [
    ...POINTS.map((p) => ({ x: p.x, z: p.z, r: 15, h: p.h })),
    ...SPAWN.map((s) => ({ x: s.x, z: s.z, r: 20 })),
    ...def.buildings.map((b) => ({ x: b.x, z: b.z, r: Math.hypot(b.w, b.d) / 2 + 3 })),
    ...(def.tower ? [{ x: def.tower.x, z: def.tower.z, r: def.tower.r }] : []),
  ];
  for (const zn of ZONES) if (zn.h === undefined) zn.h = Math.max(0.6, baseHeight(zn.x, zn.z));
  for (const st of strips) if (st.h === undefined) st.h = Math.max(0.6, baseHeight(st.cx, st.cz));
  function heightAt(x, z) {
    let h = baseHeight(x, z);
    for (let i = 0; i < ZONES.length; i++) {
      const zn = ZONES[i], dx = x - zn.x, dz = z - zn.z;
      const t = clamp01((zn.r * 1.7 - Math.sqrt(dx * dx + dz * dz)) / (zn.r * 0.7));
      if (t > 0) { const s = t * t * (3 - 2 * t); h = h * (1 - s) + zn.h * s; }
    }
    for (let i = 0; i < strips.length; i++) {
      const st = strips[i], u = st.axis === 'z' ? z - st.cz : x - st.cx, v = st.axis === 'z' ? x - st.cx : z - st.cz;
      const mu = st.mu ?? st.m ?? 12, mv = st.mv ?? st.m ?? 12;
      const w = sstep((st.hl + mu - Math.abs(u)) / mu) * sstep((st.hw + mv - Math.abs(v)) / mv);
      if (w > 0) h = h * (1 - w) + st.h * w;
    }
    return h;
  }
  const inClear = (x, z, m = 0) => clear.some((c) => Math.abs(x - c.cx) < c.hx + m && Math.abs(z - c.cz) < c.hz + m);

  // ---- boxy a steny (zničiteľné)
  function newWall(hp, mat, bld, side) { const w = { id: WALLS.length, hp, hpMax: hp, mat, boxes: [], dead: false, bld, side }; WALLS.push(w); return w; }
  function addBox(x, z, hx, hz, h, kind, o = {}) {
    const y0 = o.y0 ?? Math.min(heightAt(x - hx, z - hz), heightAt(x + hx, z - hz), heightAt(x - hx, z + hz), heightAt(x + hx, z + hz)) - 0.3;
    const b = { x, z, hx, hz, y0, h, kind, nc: !!o.nc, col: o.col, dead: false, wall: o.wall ?? -1, mat: o.mat ?? 1 };
    BOXES.push(b);
    if (o.wall !== undefined && o.wall >= 0) WALLS[o.wall].boxes.push(b);
    for (let i = cellOf(x - hx); i <= cellOf(x + hx); i++) for (let j = cellOf(z - hz); j <= cellOf(z + hz); j++) put(i, j, b);
    return b;
  }
  function addBuilding(b) {
    const S = STYLES[b.style], T = 0.18, floor = heightAt(b.x, b.z) - 0.05, H = b.h, ruin = b.style === 'ruin', col = S.col;
    const bld = { ...b, index: BUILDINGS.length, floor, col, roofKind: S.roof, roofCol: b.style === 'concrete' || b.style === 'bunker' ? 0x6e6e68 : b.style === 'stone' ? 0x8a4b3a : b.style === 'house' ? def.style.hut[1] : 0xa8895a, walls: [], roofBox: null, roofDead: false };
    const sides = [
      { id: 'n', len: b.w, cx: b.x, cz: b.z - b.d / 2, alongX: true }, { id: 's', len: b.w, cx: b.x, cz: b.z + b.d / 2, alongX: true },
      { id: 'w', len: b.d, cx: b.x - b.w / 2, cz: b.z, alongX: false }, { id: 'e', len: b.d, cx: b.x + b.w / 2, cz: b.z, alongX: false },
    ];
    for (const s of sides) {
      const wall = newWall(S.hp * (s.len / 8) * (b.hpMul || 1), S.mat, bld.index, s.id); bld.walls.push(wall.id);
      const seg = (a0, a1, y0, h, nc) => {
        if (a1 - a0 < 0.05 || h <= 0.02) return;
        const m = (a0 + a1) / 2, half = (a1 - a0) / 2, o = { y0, nc, col, wall: wall.id, mat: S.mat };
        if (s.alongX) addBox(s.cx + m, s.cz, half, T, h, 'bwall', o); else addBox(s.cx, s.cz + m, T, half, h, 'bwall', o);
      };
      const ops = [];
      if (b.door === s.id) ops.push({ c: 0, w: 1.9, door: true });
      const winOk = !ruin && (!b.winSides || b.winSides.includes(s.id));
      if (winOk) {
        const n = b.winCount !== undefined ? b.winCount : Math.max(0, Math.floor((s.len - 3) / 3.4));
        for (let i = 0; i < n; i++) {
          const c = ((i + 1) / (n + 1) - 0.5) * s.len;
          if (b.door === s.id && Math.abs(c) < 2.4) continue;
          ops.push({ c, w: b.winW || 1.4, door: false });
        }
      } else if (ruin && b.door !== s.id) ops.push({ c: (rnd() - 0.5) * s.len * 0.5, w: 2.4 + rnd() * 1.4, door: false, gap: true });
      ops.sort((p, q) => p.c - q.c);
      let cur = -s.len / 2 - T;
      for (const o of ops) {
        const a = o.c - o.w / 2, e = o.c + o.w / 2, hh = ruin ? H * (0.45 + rnd() * 0.5) : H;
        seg(cur, a, floor, hh, false);
        if (o.door) seg(a, e, floor + 2.4, H - 2.4, true);
        else if (!o.gap) { seg(a, e, floor, 1.0, false); seg(a, e, floor + 2.2, H - 2.2, true); }
        cur = e;
      }
      seg(cur, s.len / 2 + T, floor, ruin ? H * (0.45 + rnd() * 0.5) : H, false);
    }
    if (!ruin) bld.roofBox = addBox(b.x, b.z, b.w / 2 + 0.25, b.d / 2 + 0.25, 0.35, 'roof', { y0: floor + H, nc: true, col, mat: S.mat });
    BUILDINGS.push(bld);
  }
  def.buildings.forEach(addBuilding);

  // ---- okolie bodov a základní
  const ringKind = def.style.hut;
  for (const p of POINTS) {
    for (let k = 0; k < 3; k++) {
      const a = (k * 2 * Math.PI) / 3 + rnd() * 0.6, rad = 10 + rnd() * 4;
      const w = newWall(160, 0.7); addBox(p.x + Math.cos(a) * rad, p.z + Math.sin(a) * rad, 2.2, 1.9, 2.5, 'hut', { wall: w.id, mat: 0.7 });
    }
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + 0.3, along = rnd() < 0.5, w = newWall(320, 1.4);
      addBox(p.x + Math.cos(a) * 5.5, p.z + Math.sin(a) * 5.5, along ? 1.8 : 0.35, along ? 0.35 : 1.8, 1.1, 'wall', { wall: w.id, mat: 1.4 });
    }
  }
  for (const s of SPAWN) for (const k of [-3, -2, 2, 3]) { const w = newWall(320, 1.4); addBox(s.x + k * 7, s.z + (s.z > 0 ? -14 : 14), 2.2, 0.4, 1.1, 'wall', { wall: w.id, mat: 1.4 }); }

  // ---- vegetácia, skaly, prekážky
  const keepOut = [...POINTS.map((p) => [p.x, p.z, 22]), ...SPAWN.map((s) => [s.x, s.z, 26]), ...(def.tower ? [[def.tower.x, def.tower.z, def.tower.r + 6]] : [])];
  const inBuilding = (x, z, m) => def.buildings.some((b) => Math.abs(x - b.x) < b.w / 2 + m && Math.abs(z - b.z) < b.d / 2 + m);
  function free(x, z, m) { return !inBuilding(x, z, m) && !inClear(x, z, m) && !keepOut.some(([kx, kz, kr]) => (x - kx) ** 2 + (z - kz) ** 2 < kr * kr) && waterDist(x, z) > 4 && heightAt(x, z) > WATER_Y + 0.3; }
  for (const sp of def.scatter) {
    let placed = 0, tries = 0;
    while (placed < sp.count && tries++ < sp.count * 8) {
      let x = (rnd() * 2 - 1) * (HALF - 6), z = (rnd() * 2 - 1) * (HALF - 6);
      if (sp.near) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * sp.near[2]; x = sp.near[0] + Math.cos(a) * d; z = sp.near[1] + Math.sin(a) * d; }
      if (sp.where && !sp.where(x, z)) continue;
      const wd = waterDist(x, z);
      if (!sp.waterOk) { if (sp.kind !== 'bush' && wd < 7) continue; if (sp.kind === 'bush' && wd < 1.5) continue; }
      if (inBuilding(x, z, sp.col ? 4 : 1.5) || inClear(x, z, sp.col ? 3 : 0)) continue;
      const ko = sp.kind === 'bush' ? 8 : 0;
      if (keepOut.some(([kx, kz, kr]) => (x - kx) ** 2 + (z - kz) ** 2 < (ko || kr) ** 2)) continue;
      const y = heightAt(x, z);
      if (!sp.waterOk && y < WATER_Y + 0.3) continue;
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
  // vlastné prvky mapy (múr, živé ploty, barikády, pylóny veže)
  if (def.custom) def.custom({
    free,
    wall: (x, z, hx, hz, h, style, hp) => { const w = newWall(hp, STYLES[style].mat); addBox(x, z, hx, hz, h, 'bwall', { wall: w.id, mat: STYLES[style].mat, col: STYLES[style].col }); },
    hedge: (x, z, hx, hz) => { const w = newWall(90, 0.25); addBox(x, z, hx, hz, 1.7, 'hedge', { wall: w.id, mat: 0.25 }); },
    sandbag: (x, z, along) => { const w = newWall(320, 1.4); addBox(x, z, along ? 1.8 : 0.35, along ? 0.35 : 1.8, 1.1, 'wall', { wall: w.id, mat: 1.4 }); },
    pylon: (x, z, r, h) => { const t = { x, z, y: heightAt(x, z), r, h, kind: 'pylon', v: 0 }; TREES.push(t); put(cellOf(x), cellOf(z), t); },
  });

  // ---- ničenie stien
  function destroyWall(i) {
    const w = WALLS[i]; if (!w || w.dead) return null;
    w.dead = true; w.hp = 0; w.boxes.forEach((b) => (b.dead = true));
    let roof = -1;
    if (w.bld !== undefined) {
      const bd = BUILDINGS[w.bld];
      if (bd && bd.roofBox && !bd.roofDead && bd.walls.filter((id) => WALLS[id].dead).length >= 2) { bd.roofDead = true; bd.roofBox.dead = true; roof = bd.index; }
    }
    return { roof };
  }
  function resetWalls() {
    for (const w of WALLS) { w.dead = false; w.hp = w.hpMax; w.boxes.forEach((b) => (b.dead = false)); }
    for (const b of BUILDINGS) { b.roofDead = false; if (b.roofBox) b.roofBox.dead = false; }
  }
  function damageWall(i, dmg) {
    const w = WALLS[i]; if (!w || w.dead) return null;
    w.hp -= dmg; return w.hp <= 0 ? destroyWall(i) || {} : null;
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
          if (o.dead) continue;
          if (o.hx === undefined) {
            if (noTrees && o.kind !== 'rock' && o.kind !== 'rubble' && o.kind !== 'pylon') continue;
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
        if (o.dead) continue;
        if (o.hx === undefined) { const ex = x - o.x, ez = z - o.z; if (ex * ex + ez * ez < (o.r + 0.1) ** 2 && y < o.y + o.h && y > o.y - 0.5) return t; }
        else if (Math.abs(x - o.x) < o.hx && Math.abs(z - o.z) < o.hz && y < o.y0 + o.h && y >= o.y0) return t;
      }
    }
    return Infinity;
  }
  // Presný test úsečky (pohyb strely): terén, steny/budovy (AABB), stromy a stĺpy. Vráti zdieľaný objekt alebo null.
  const hit = { t: 1, kind: '', obj: null, nx: 0, ny: 1, nz: 0 };
  let stamp = 0;
  function segHit(x0, y0, z0, x1, y1, z1) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.hypot(dx, dy, dz);
    let best = 2; hit.kind = ''; hit.obj = null;
    // terén
    const n = Math.max(1, Math.ceil(len / 0.7)); let lo = 0;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (y0 + dy * t < heightAt(x0 + dx * t, z0 + dz * t)) {
        let a = lo, b = t;
        for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (y0 + dy * m < heightAt(x0 + dx * m, z0 + dz * m)) b = m; else a = m; }
        best = b; hit.kind = 'ground'; hit.nx = 0; hit.ny = 1; hit.nz = 0; break;
      }
      lo = t;
    }
    stamp++;
    const i0 = cellOf(Math.min(x0, x1)), i1 = cellOf(Math.max(x0, x1)), j0 = cellOf(Math.min(z0, z1)), j1 = cellOf(Math.max(z0, z1));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const cell = grid.get(key(i, j)); if (!cell) continue;
      for (let c = 0; c < cell.length; c++) {
        const o = cell[c];
        if (o.dead || o._s === stamp) continue;
        o._s = stamp;
        if (o.hx === undefined) {
          const l2 = dx * dx + dz * dz; if (l2 < 1e-9) continue;
          const tt = clamp01(((o.x - x0) * dx + (o.z - z0) * dz) / l2);
          const px = x0 + dx * tt, pz = z0 + dz * tt, ex = px - o.x, ez = pz - o.z, y = y0 + dy * tt;
          if (ex * ex + ez * ez < o.r * o.r && y < o.y + o.h && y > o.y - 0.5 && tt < best) { best = tt; hit.kind = 'tree'; hit.obj = o; const d = Math.hypot(ex, ez) || 1; hit.nx = ex / d; hit.ny = 0; hit.nz = ez / d; }
        } else {
          let tmin = 0, tmax = 1, ax = -1, sg = 0;
          const lo3 = [o.x - o.hx, o.y0, o.z - o.hz], hi3 = [o.x + o.hx, o.y0 + o.h, o.z + o.hz], p = [x0, y0, z0], d3 = [dx, dy, dz];
          let ok = true;
          for (let k = 0; k < 3; k++) {
            if (Math.abs(d3[k]) < 1e-9) { if (p[k] < lo3[k] || p[k] > hi3[k]) { ok = false; break; } continue; }
            let a = (lo3[k] - p[k]) / d3[k], b = (hi3[k] - p[k]) / d3[k], s = -1;
            if (a > b) { const tmp = a; a = b; b = tmp; s = 1; }
            if (a > tmin) { tmin = a; ax = k; sg = s; }
            if (b < tmax) tmax = b;
            if (tmin > tmax) { ok = false; break; }
          }
          if (ok && tmin < best) {
            best = tmin; hit.kind = 'box'; hit.obj = o; hit.nx = hit.ny = hit.nz = 0;
            if (ax >= 0) { if (ax === 0) hit.nx = sg; else if (ax === 1) hit.ny = sg; else hit.nz = sg; } else hit.ny = 1;
          }
        }
      }
    }
    if (best > 1) return null;
    hit.t = best; return hit;
  }

  // ---- povrch (blato, tráva, piesok, voda)
  const surf = { id: 1, depth: 0 };
  const mudDef = def.mud || { scale: 16, thr: 0.8, maxH: 2, bank: 6 };
  function surfaceAt(x, z) {
    const h = heightAt(x, z);
    surf.depth = 0;
    if (h < WATER_Y - 0.1) { surf.id = 4; surf.depth = 1; return surf; }
    for (let i = 0; i < ZONES.length; i++) { const zn = ZONES[i]; if ((x - zn.x) ** 2 + (z - zn.z) ** 2 < (zn.r * 1.15) ** 2) { surf.id = 0; return surf; } }
    for (const st of strips) { const u = st.axis === 'z' ? z - st.cz : x - st.cx, v = st.axis === 'z' ? x - st.cx : z - st.cz; if (Math.abs(u) < st.hl && Math.abs(v) < st.hw) { surf.id = 0; return surf; } }
    if (def.style.city) { surf.id = 0; return surf; }
    let mud = 0;
    const wd = waterDist(x, z);
    if (wd < mudDef.bank && h < 1.3) mud = 1 - wd / mudDef.bank;
    const n = vnoise(x / mudDef.scale + 200, z / mudDef.scale + 200);
    if (n > mudDef.thr && h < mudDef.maxH) mud = Math.max(mud, Math.min(1, (n - mudDef.thr) / 0.1));
    if (mud > 0.2) { surf.id = 2; surf.depth = Math.min(1, mud); return surf; }
    surf.id = def.base ?? 1; surf.depth = 1; return surf;
  }

  const RIVER_PATHS = rivers.map((r) => {
    const pts = [];
    for (let t = -HALF; t <= HALF; t += 10) { const c = r.base + r.amp * Math.sin(t / r.per + r.ph); pts.push(r.axis === 'x' ? [t, c] : [c, t]); }
    return { w: r.w, pts };
  });

  return {
    id: def.id, name: def.name, style: def.style, HALF, EYE, WATER_Y, POINTS, SPAWNS: SPAWN, TREES, BOXES, BUSHES, BUILDINGS, WALLS,
    STRIPS: strips, TOWER: def.tower || null, RIVER_PATHS, LAKES: lakes,
    LANDMARKS: def.landmarks || [],
    NPCS: (def.npcs || []).map((n, i) => { const c = collide(n.x, n.z, 0.7); const x = c.x, z = c.z; return { ...n, id: i, x, z, y: heightAt(x, z) }; }),
    VEHICLE_SPAWNS: def.vehicles || (def.id === 'normandy' ? VEHICLE_SPAWNS_GROUND : VEHICLE_SPAWNS),
    heightAt, collide, rayBlocked, segHit, waterDist, surfaceAt, destroyWall, damageWall, resetWalls,
  };
}

export const MAP_LIST = Object.values(DEFS).map((d) => ({ id: d.id, name: d.name }));
export function createMapById(id) { return createMap(DEFS[id] || DEFS.jungle); }
export const MAPS = Object.fromEntries(Object.keys(DEFS).map((id) => [id, createMap(DEFS[id])]));
