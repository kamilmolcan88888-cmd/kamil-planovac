// Zdieľané definície zbraní, tried a vozidiel (server aj klient).

// model = súbor v /assets/guns, len = dĺžka v metroch (zbraň sa preškáluje)
// Balistika: v = úsťová rýchlosť (m/s), zero = vzdialenosť, na ktorej sa dráha kríži s mieridlom,
// range = max. dolet, fs..fe = pokles škody (min. násobok minMul), hs = násobok na hlavu, pen = prienik stenami,
// wall = poškodenie stien na zásah, vm = násobok proti vozidlám, spread = rozptyl (rad), moveSpread = prirážka v pohybe, bloom = narastanie pri dávke
const ROCKET_REF = { radius: 6.5, dmg: 125, vdmg: 270, wall: 330 };
const CANNON_REF = { radius: 7, dmg: 170, vdmg: 360, wall: 420 };
export const WEAPONS = {
  m16:     { name: 'M16A1 (5,56 mm)',   model: 'AssaultRifle2_1', len: 1.0,  dmg: 24, rof: 0.095, mag: 30, reload: 2.2, recoil: 0.011, spread: 0.0025, moveSpread: 0.009, bloom: 0.35, pellets: 1, auto: true,  v: 940, zero: 100, range: 700,  fs: 60,  fe: 350, minMul: 0.6,  hs: 2.0, pen: 1.0, wall: 4,  vm: 0.5 },
  ak47:    { name: 'AK-47 (7,62 mm)',   model: 'AssaultRifle_2',  len: 0.9,  dmg: 30, rof: 0.11,  mag: 30, reload: 2.5, recoil: 0.015, spread: 0.004,  moveSpread: 0.011, bloom: 0.5,  pellets: 1, auto: true,  v: 715, zero: 100, range: 600,  fs: 40,  fe: 300, minMul: 0.55, hs: 2.0, pen: 1.5, wall: 6,  vm: 0.55 },
  sniper:  { name: 'Odstrelovač (.30-06)', model: 'SniperRifle_2', len: 1.15, dmg: 95, rof: 1.1,   mag: 5,  reload: 3.0, recoil: 0.05,  spread: 0.0002, moveSpread: 0.03,  bloom: 0,    pellets: 1, auto: false, v: 850, zero: 250, range: 1200, fs: 400, fe: 900, minMul: 0.85, hs: 3.0, pen: 3.0, wall: 14, vm: 1.1, zoom: 3.2 },
  shotgun: { name: 'Brokovnica (12 ga)', model: 'Shotgun_3',      len: 1.0,  dmg: 12, rof: 0.85,  mag: 6,  reload: 3.0, recoil: 0.06,  spread: 0.04,   moveSpread: 0.01,  bloom: 0,    pellets: 8, auto: false, v: 380, zero: 25,  range: 160,  fs: 8,   fe: 35,  minMul: 0.08, hs: 1.3, pen: 0.3, wall: 2.5, vm: 0.2 },
  smg:     { name: 'Samopal (9 mm)',     model: 'SubmachineGun_3', len: 0.5,  dmg: 18, rof: 0.065, mag: 32, reload: 2.0, recoil: 0.008, spread: 0.011,  moveSpread: 0.012, bloom: 0.5,  pellets: 1, auto: true,  v: 400, zero: 40,  range: 300,  fs: 15,  fe: 80,  minMul: 0.35, hs: 1.7, pen: 0.5, wall: 2.5, vm: 0.25 },
  pistol:  { name: 'Pištoľ (9 mm)',      model: 'Pistol_1',        len: 0.22, dmg: 24, rof: 0.22,  mag: 12, reload: 1.4, recoil: 0.02,  spread: 0.006,  moveSpread: 0.012, bloom: 0.4,  pellets: 1, auto: false, v: 350, zero: 25,  range: 200,  fs: 10,  fe: 50,  minMul: 0.4,  hs: 2.2, pen: 0.4, wall: 2,  vm: 0.2 },
  mg:      { name: 'Guľomet (7,62 mm)',  model: null, len: 0, dmg: 26, rof: 0.085, mag: 9999, reload: 0, recoil: 0.004, spread: 0.005, moveSpread: 0, bloom: 0.25, pellets: 1, auto: true,  v: 840, zero: 200, range: 900, fs: 100, fe: 500, minMul: 0.6, hs: 1.5, pen: 2.0, wall: 7, vm: 0.9 },
  cannon:  { explosive: CANNON_REF, name: 'Kanón (90 mm)',      model: null, len: 0, dmg: 0,  rof: 2.6,   mag: 9999, reload: 0, recoil: 0.02,  spread: 0.0008, moveSpread: 0, bloom: 0, pellets: 1, auto: false, v: 300, zero: 250, range: 900, fs: 9999, fe: 9999, minMul: 1, hs: 1, pen: 0, wall: 0, vm: 1 },
  rocket:  { name: 'Raketa 70 mm',       model: null, len: 0, dmg: 0,  rof: 0.25,  mag: 9999, reload: 0, recoil: 0,     spread: 0.002,  moveSpread: 0, bloom: 0, pellets: 1, auto: false, v: 250, zero: 400, range: 1100, fs: 9999, fe: 9999, minMul: 1, hs: 1, pen: 0, wall: 0, vm: 1, explosive: ROCKET_REF },
  jetgun:  { name: 'Kanón 20 mm',        model: null, len: 0, dmg: 34, rof: 0.05,  mag: 9999, reload: 0, recoil: 0,     spread: 0.004,  moveSpread: 0, bloom: 0.2,  pellets: 1, auto: true,  v: 1050, zero: 350, range: 1000, fs: 150, fe: 700, minMul: 0.6, hs: 1.3, pen: 2.5, wall: 12, vm: 1.5 },
};
export const GRENADE = { count: 2, fuse: 2.6, radius: 6.5, dmg: 130, vdmg: 150, wall: 220, cool: 1.2 };
export const BOMB = { count: 4, radius: 15, dmg: 230, vdmg: 520, wall: 900 };
export const ROCKET = { count: 12, radius: 6.5, dmg: 125, vdmg: 270, wall: 330 };
export const CANNON = { radius: 7, dmg: 170, vdmg: 360, wall: 420 };

export const CLASSES = [
  { name: 'Útočník',     desc: 'Puška – univerzálny vojak',      pick: (team) => (team === 0 ? 'm16' : 'ak47') },
  { name: 'Odstrelovač', desc: 'Ďalekonosná puška so zoomom',    pick: () => 'sniper' },
  { name: 'Ženista',     desc: 'Brokovnica – boj na blízko',     pick: () => 'shotgun' },
  { name: 'Podpora',     desc: 'Samopal – vysoká rýchlosť paľby', pick: () => 'smg' },
];

// Vozidlá. Smer dopredu = -z. Sedadlá sú v lokálnych súradniciach (x vpravo, y nahor, z dozadu).
// role: drive = vodič, mg = namontovaný guľomet, cannon = kanón (vodič tanku), pass = pasažier s vlastnou zbraňou
export const VEHICLES = [
  {
    id: 0, name: 'Jeep M151', hp: 260, dmgMul: 0.6, enterR: 4.5, radius: 1.5, exposed: true, tree: true,
    box: [0.9, 0.7, 1.8, 0.75], // pol-x, pol-y, pol-z, stred-y
    seats: [
      { x: -0.38, y: 0.45, z: -0.15, role: 'drive', name: 'Vodič' },
      { x: 0.38, y: 0.45, z: -0.15, role: 'pass', name: 'Spolujazdec' },
      { x: -0.38, y: 0.45, z: 0.95, role: 'mg', name: 'Strelec (guľomet)' },
      { x: 0.38, y: 0.45, z: 0.95, role: 'pass', name: 'Spolujazdec' },
    ],
  },
  {
    id: 1, name: 'Vrtuľník UH-1', hp: 520, dmgMul: 0.45, enterR: 7, radius: 2.2, exposed: false, tree: false,
    box: [1.2, 1.3, 3.2, 1.3],
    seats: [
      { x: 0.45, y: 0.55, z: -1.35, role: 'drive', name: 'Pilot' },
      { x: -0.45, y: 0.55, z: -1.35, role: 'mg', name: 'Druhý pilot (guľomet)' },
      { x: -1.0, y: 0.45, z: 0.5, role: 'mg', name: 'Strelec ľavý' },
      { x: 1.0, y: 0.45, z: 0.5, role: 'mg', name: 'Strelec pravý' },
      { x: -0.4, y: 0.45, z: 1.5, role: 'pass', name: 'Pasažier' },
      { x: 0.4, y: 0.45, z: 1.5, role: 'pass', name: 'Pasažier' },
    ],
  },
  {
    id: 2, name: 'Tank', hp: 900, dmgMul: 0.08, enterR: 6, radius: 2.4, exposed: false, tree: false,
    box: [1.7, 1.2, 3.2, 1.2],
    seats: [
      { x: 0, y: 1.3, z: -0.3, role: 'cannon', name: 'Strelec / vodič' },
      { x: 0, y: 2.1, z: 0.9, role: 'mg', name: 'Veliteľ (guľomet)' },
      { x: -0.9, y: 1.55, z: 2.0, role: 'pass', name: 'Na korbe' },
      { x: 0.9, y: 1.55, z: 2.0, role: 'pass', name: 'Na korbe' },
    ],
  },
  {
    id: 3, name: 'Stíhačka', hp: 380, dmgMul: 0.55, enterR: 6, radius: 2.5, exposed: false, tree: false, air: true,
    box: [1.4, 0.9, 6.0, 1.0],
    seats: [{ x: 0, y: 1.0, z: -1.2, role: 'jet', name: 'Pilot' }],
  },
];

// Základné pozície vozidiel (x, z sú pre tím 0; tím 1 je zrkadlovo).
export const VEHICLE_SPAWNS = [
  { type: 0, team: 0, x: -8, z: 165 }, { type: 0, team: 0, x: 8, z: 165 },
  { type: 2, team: 0, x: -30, z: 166 }, { type: 1, team: 0, x: 26, z: 168 }, { type: 3, team: 0, x: 0, z: 146 },
  { type: 0, team: 1, x: 8, z: -165 }, { type: 0, team: 1, x: -8, z: -165 },
  { type: 2, team: 1, x: 30, z: -166 }, { type: 1, team: 1, x: -26, z: -168 }, { type: 3, team: 1, x: 0, z: -146 },
];
// pozemné vozidlá bez lietadiel (2. svetová vojna)
export const VEHICLE_SPAWNS_GROUND = VEHICLE_SPAWNS.filter((s) => s.type === 0 || s.type === 2);

// Prepočet lokálneho bodu vozidla na svet (len yaw; stačí na sedadlá).
export function seatWorld(v, s) {
  const c = Math.cos(v.yaw), si = Math.sin(v.yaw);
  return { x: v.x + s.x * c + s.z * si, y: v.y + s.y, z: v.z - s.x * si + s.z * c };
}
