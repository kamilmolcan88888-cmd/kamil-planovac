// Spoločná mapa pre server aj klienta (deterministická – obaja vygenerujú to isté).
export const HALF = 200;          // mapa je 400 x 400 m
export const EYE = 1.6;           // výška očí
export const WATER_Y = -1.0;
const CELL = 16;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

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

export const riverZ = (x) => 30 + 16 * Math.sin(x / 45);

// Kontrolné body (ako Conquest v Battlefielde)
export const POINTS = [
  { name: 'Dedina', x: -70, z: -85, r: 13 },
  { name: 'Ostrov', x: 0, z: 30, r: 13, h: 0.5 },
  { name: 'Kopec', x: 60, z: 100, r: 13 },
];
// Tímy: 0 = USA, 1 = NVA
export const SPAWNS = [
  { x: 0, z: 175, yaw: 0 },
  { x: 0, z: -175, yaw: Math.PI },
];

// Zóny, ktoré sa vyrovnajú (základne, body)
const ZONES = [
  ...POINTS.map((p) => ({ x: p.x, z: p.z, r: 15, h: p.h })),
  ...SPAWNS.map((s) => ({ x: s.x, z: s.z, r: 20 })),
];

function baseHeight(x, z) {
  let h = (fbm(x / 55 + 10, z / 55 + 10) - 0.5) * 16;
  const d = Math.abs(z - riverZ(x));
  const s = clamp01((16 - d) / 10);
  const k = s * s * (3 - 2 * s);
  return h * (1 - k) + -2.6 * k;
}
for (const zn of ZONES) if (zn.h === undefined) zn.h = baseHeight(zn.x, zn.z);

export function heightAt(x, z) {
  let h = baseHeight(x, z);
  for (let i = 0; i < ZONES.length; i++) {
    const zn = ZONES[i];
    const dx = x - zn.x, dz = z - zn.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    const t = clamp01((zn.r * 1.7 - d) / (zn.r * 0.7));
    if (t > 0) { const s = t * t * (3 - 2 * t); h = h * (1 - s) + zn.h * s; }
  }
  return h;
}

// ---------- objekty ----------
export const TREES = [];   // {x,z,y,r,h,kind}
export const BOXES = [];   // {x,z,hx,hz,y0,h,kind:'hut'|'wall'}
const grid = new Map();
const key = (i, j) => i * 4096 + j;
const cellOf = (v) => Math.floor((v + HALF + 40) / CELL);
function put(i, j, o) {
  const k = key(i, j);
  let c = grid.get(k);
  if (!c) grid.set(k, (c = []));
  c.push(o);
}

(function build() {
  const rnd = mulberry32(1337);
  // Chatrče + vrecia s pieskom okolo bodov, vrecia pri základniach
  for (const p of POINTS) {
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + rnd() * 0.6;
      const rad = 9 + rnd() * 5;
      const x = p.x + Math.cos(a) * rad, z = p.z + Math.sin(a) * rad;
      addBox(x, z, 2.4, 2.0, 2.7, 'hut');
    }
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + 0.3;
      const x = p.x + Math.cos(a) * 5.5, z = p.z + Math.sin(a) * 5.5;
      const along = rnd() < 0.5;
      addBox(x, z, along ? 1.8 : 0.35, along ? 0.35 : 1.8, 1.1, 'wall');
    }
  }
  for (const s of SPAWNS) {
    for (let k = -2; k <= 2; k++) {
      const front = s.z > 0 ? -1 : 1;
      addBox(s.x + k * 7, s.z + front * 14, 2.2, 0.4, 1.1, 'wall');
    }
  }
  // Stromy
  const keepOut = [...POINTS.map((p) => [p.x, p.z, 22]), ...SPAWNS.map((s) => [s.x, s.z, 24])];
  let tries = 0;
  while (TREES.length < 1500 && tries++ < 6000) {
    const x = (rnd() * 2 - 1) * (HALF - 6), z = (rnd() * 2 - 1) * (HALF - 6);
    if (Math.abs(z - riverZ(x)) < 9) continue;
    if (keepOut.some(([kx, kz, kr]) => (x - kx) ** 2 + (z - kz) ** 2 < kr * kr)) continue;
    const kind = Math.floor(rnd() * 3);
    const t = { x, z, y: heightAt(x, z), r: 0.5, h: 6 + rnd() * 7, kind, v: rnd() };
    TREES.push(t);
    put(cellOf(x), cellOf(z), t);
  }
})();

function addBox(x, z, hx, hz, h, kind) {
  const y0 = Math.min(
    heightAt(x - hx, z - hz), heightAt(x + hx, z - hz), heightAt(x - hx, z + hz), heightAt(x + hx, z + hz),
  ) - 0.3;
  const b = { x, z, hx, hz, y0, h, kind };
  BOXES.push(b);
  for (let i = cellOf(x - hx); i <= cellOf(x + hx); i++)
    for (let j = cellOf(z - hz); j <= cellOf(z + hz); j++) put(i, j, b);
}

// Vytlačí kruh (x,z,r) z stromov a budov. Vráti zdieľaný objekt {x,z}.
const out = { x: 0, z: 0 };
export function collide(x, z, r, noTrees) {
  for (let it = 0; it < 2; it++) {
    const ci = cellOf(x), cj = cellOf(z);
    for (let i = ci - 1; i <= ci + 1; i++) {
      for (let j = cj - 1; j <= cj + 1; j++) {
        const cell = grid.get(key(i, j));
        if (!cell) continue;
        for (let n = 0; n < cell.length; n++) {
          const o = cell[n];
          if (o.hx === undefined) {
            if (noTrees) continue;
            const dx = x - o.x, dz = z - o.z, rr = r + o.r;
            const d2 = dx * dx + dz * dz;
            if (d2 < rr * rr) {
              const d = Math.sqrt(d2) || 0.001;
              x = o.x + (dx / d) * rr; z = o.z + (dz / d) * rr;
            }
          } else {
            const qx = Math.max(o.x - o.hx, Math.min(x, o.x + o.hx));
            const qz = Math.max(o.z - o.hz, Math.min(z, o.z + o.hz));
            const dx = x - qx, dz = z - qz;
            const d2 = dx * dx + dz * dz;
            if (d2 < r * r) {
              if (d2 > 1e-6) {
                const d = Math.sqrt(d2);
                x = qx + (dx / d) * r; z = qz + (dz / d) * r;
              } else { // stred je vnútri boxu
                const px = o.hx - Math.abs(x - o.x), pz = o.hz - Math.abs(z - o.z);
                if (px < pz) x = o.x + Math.sign(x - o.x || 1) * (o.hx + r);
                else z = o.z + Math.sign(z - o.z || 1) * (o.hz + r);
              }
            }
          }
        }
      }
    }
  }
  out.x = x; out.z = z;
  return out;
}

// Lúč vs. terén/stromy/budovy. Vráti vzdialenosť prvej prekážky alebo Infinity.
export function rayBlocked(ox, oy, oz, dx, dy, dz, maxT) {
  for (let t = 1; t < maxT; t += 1) {
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    if (y < heightAt(x, z)) return t;
    const cell = grid.get(key(cellOf(x), cellOf(z)));
    if (!cell) continue;
    for (let n = 0; n < cell.length; n++) {
      const o = cell[n];
      if (o.hx === undefined) {
        const ex = x - o.x, ez = z - o.z;
        if (ex * ex + ez * ez < (o.r + 0.1) ** 2 && y < o.y + o.h && y > o.y - 0.5) return t;
      } else if (Math.abs(x - o.x) < o.hx && Math.abs(z - o.z) < o.hz && y < o.y0 + o.h) return t;
    }
  }
  return Infinity;
}
