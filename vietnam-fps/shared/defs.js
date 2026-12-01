// Zdieľané definície zbraní, tried a vozidiel (server aj klient).

// model = súbor v /assets/guns, len = dĺžka v metroch (zbraň sa preškáluje)
export const WEAPONS = {
  m16:     { name: 'M16A1',   model: 'AssaultRifle2_1', len: 1.0,  dmg: 24, rof: 0.095, mag: 30, reload: 2.2, recoil: 0.011, spread: 0.004, pellets: 1, auto: true },
  ak47:    { name: 'AK-47',   model: 'AssaultRifle_2',  len: 0.9,  dmg: 27, rof: 0.11,  mag: 30, reload: 2.5, recoil: 0.015, spread: 0.006, pellets: 1, auto: true },
  sniper:  { name: 'Odstrelovač', model: 'SniperRifle_2', len: 1.15, dmg: 85, rof: 1.1, mag: 5,  reload: 3.0, recoil: 0.05,  spread: 0.0005, pellets: 1, auto: false, zoom: 3.2 },
  shotgun: { name: 'Brokovnica', model: 'Shotgun_3',    len: 1.0,  dmg: 11, rof: 0.85,  mag: 6,  reload: 3.0, recoil: 0.06,  spread: 0.045, pellets: 8, auto: false },
  smg:     { name: 'Samopal', model: 'SubmachineGun_3', len: 0.5,  dmg: 17, rof: 0.065, mag: 32, reload: 2.0, recoil: 0.008, spread: 0.012, pellets: 1, auto: true },
  pistol:  { name: 'Pištoľ',  model: 'Pistol_1',        len: 0.22, dmg: 22, rof: 0.22,  mag: 12, reload: 1.4, recoil: 0.02,  spread: 0.006, pellets: 1, auto: false },
  mg:      { name: 'Guľomet', model: null, len: 0, dmg: 24, rof: 0.085, mag: 9999, reload: 0, recoil: 0.004, spread: 0.01, pellets: 1, auto: true },
  cannon:  { name: 'Kanón',   model: null, len: 0, dmg: 0,  rof: 2.6,   mag: 9999, reload: 0, recoil: 0.02,  spread: 0,     pellets: 1, auto: false },
};
export const GRENADE = { count: 2, fuse: 2.6, radius: 6.5, dmg: 130, vdmg: 150, cool: 1.2 };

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
];

// Základné pozície vozidiel (x, z sú pre tím 0; tím 1 je zrkadlovo).
export const VEHICLE_SPAWNS = [
  { type: 0, team: 0, x: -8, z: 165 }, { type: 0, team: 0, x: 8, z: 165 },
  { type: 2, team: 0, x: -30, z: 166 }, { type: 1, team: 0, x: 26, z: 168 },
  { type: 0, team: 1, x: 8, z: -165 }, { type: 0, team: 1, x: -8, z: -165 },
  { type: 2, team: 1, x: 30, z: -166 }, { type: 1, team: 1, x: -26, z: -168 },
];

// Prepočet lokálneho bodu vozidla na svet (len yaw; stačí na sedadlá).
export function seatWorld(v, s) {
  const c = Math.cos(v.yaw), si = Math.sin(v.yaw);
  return { x: v.x + s.x * c + s.z * si, y: v.y + s.y, z: v.z - s.x * si + s.z * c };
}
