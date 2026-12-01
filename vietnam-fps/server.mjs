// Vietnam Strike – herný server (HTTP + WebSocket, autoritatívne zásahy, boti, Conquest body)
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { MAPS } from './shared/map.js';
import { WEAPONS, GRENADE, CLASSES, VEHICLES, seatWorld } from './shared/defs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const MAX_ROOMS = Number(process.env.MAX_ROOMS ?? 30);
const MAX_HUMANS = 16;
const START_TICKETS = 150;
const TICK = 20, DT = 1 / TICK;
const MAX_RANGE = 150;

// ---------- statické súbory ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};
const ROUTES = [
  ['/vendor/three/', path.join(__dirname, 'node_modules/three/build/')],
  ['/vendor/three-addons/', path.join(__dirname, 'node_modules/three/examples/jsm/')],
  ['/shared/', path.join(__dirname, 'shared/')],
  ['/', path.join(__dirname, 'public/')],
];
const TLS_KEY = process.env.TLS_KEY || path.join(__dirname, 'certs/key.pem');
const TLS_CERT = process.env.TLS_CERT || path.join(__dirname, 'certs/cert.pem');
const useTls = fs.existsSync(TLS_KEY) && fs.existsSync(TLS_CERT);
function lanUrls() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) {
    if (i.family === 'IPv4' && !i.internal) out.push(`${useTls ? 'https' : 'http'}://${i.address}:${PORT}`);
  }
  return out;
}
const handler = (req, res) => {
  let url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/healthz') { res.end('ok'); return; }
  if (url === '/lan') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ urls: lanUrls() })); return; }
  if (url.endsWith('/')) url += 'index.html';
  for (const [prefix, dir] of ROUTES) {
    if (!url.startsWith(prefix)) continue;
    const file = path.normalize(path.join(dir, url.slice(prefix.length)));
    if (!file.startsWith(dir)) break;
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('Not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(data);
    });
    return;
  }
  res.writeHead(404); res.end('Not found');
};
const server = useTls ? https.createServer({ key: fs.readFileSync(TLS_KEY), cert: fs.readFileSync(TLS_CERT) }, handler) : http.createServer(handler);

function createRoom(code, mapId, botsPerTeam) {
  const M = MAPS[mapId];
// ---------- stav hry ----------
const players = new Map();
let nextId = 1;
const game = { tickets: [START_TICKETS, START_TICKETS], pts: M.POINTS.map(() => ({ owner: -1, prog: 0 })), over: false, overAt: 0, bleedT: 0 };

const rnd = (a, b) => a + Math.random() * (b - a);
const r2 = (v) => Math.round(v * 100) / 100;
const send = (p, obj) => { if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(obj)); };
const broadcast = (obj, except) => { const s = JSON.stringify(obj); for (const p of players.values()) if (p.ws && p !== except && p.ws.readyState === 1) p.ws.send(s); };
const humans = () => [...players.values()].filter((p) => !p.bot);

const BOT_NAMES = ['Tan', 'Minh', 'Jones', 'Miller', 'Hoang', 'Smith', 'Linh', 'Davis', 'Bao', 'Brown', 'Quan', 'Wilson', 'Nam', 'Clark', 'Duc', 'Moore'];

function roster() {
  broadcast({ t: 'roster', list: [...players.values()].map((p) => [p.id, p.name, p.team, p.kills, p.deaths, p.bot ? 1 : 0, p.primary]) });
}

function spawn(p) {
  if (p.seat) leaveSeat(p);
  p.primary = p.bot ? (p.team === 0 ? 'm16' : 'ak47') : CLASSES[p.cls].pick(p.team);
  p.nades = GRENADE.count;
  const s = M.SPAWNS[p.team];
  p.x = s.x + rnd(-14, 14); p.z = s.z + rnd(-5, 5);
  const c = M.collide(p.x, p.z, 0.5); p.x = c.x; p.z = c.z;
  p.y = M.heightAt(p.x, p.z);
  p.yaw = s.yaw; p.pitch = 0; p.hp = 100; p.alive = true; p.lastDmg = 0; p.target = null; p.goal = null;
  send(p, { t: 'spawn', x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: p.yaw, w: p.primary, n: p.nades });
}

function addPlayer(fields) {
  const p = {
    id: nextId++, name: 'Vojak', team: 0, bot: false, ws: null, x: 0, y: 0, z: 0, yaw: 0, pitch: 0,
    hp: 100, alive: false, kills: 0, deaths: 0, lastShot: 0, cls: 0, primary: 'm16', nades: 2, seat: null, lastNade: 0, lastAttacker: 0, lastIn: Date.now(), respawnAt: 0, lastDmg: 0,
    target: null, goal: null, thinkT: 0, strafe: 1, strafeT: 0, stuckT: 0, lx: 0, lz: 0, avoidT: 0, avoidDir: 1, wanderT: 0,
    ...fields,
  };
  players.set(p.id, p);
  if (p.bot) spawn(p);
  return p;
}

function teamCount(team, onlyHumans) {
  let n = 0;
  for (const p of players.values()) if (p.team === team && (!onlyHumans || !p.bot)) n++;
  return n;
}
function rebalanceBots() {
  for (const team of [0, 1]) {
    const want = Math.max(0, botsPerTeam - teamCount(team, true));
    let have = [...players.values()].filter((p) => p.bot && p.team === team);
    while (have.length < want) {
      const name = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
      have.push(addPlayer({ bot: true, team, name: `[BOT] ${name}` }));
    }
    while (have.length > want) {
      have.sort((a, b) => Number(a.alive) - Number(b.alive));
      const b = have.shift();
      b.alive = false; players.delete(b.id);
    }
  }
  roster();
}

// ---------- vozidlá ----------
const vehicles = [];
let nextVid = 1;
function makeVehicle(sp) {
  const def = VEHICLES[sp.type];
  const v = { id: nextVid++, type: sp.type, team: sp.team, x: sp.x, z: sp.z, y: M.heightAt(sp.x, sp.z), yaw: sp.team ? Math.PI : 0, pitch: 0, roll: 0,
    hp: def.hp, tyaw: sp.team ? Math.PI : 0, tpitch: 0, seats: def.seats.map(() => 0), dead: false, respawnAt: 0, idleT: 0, home: sp, lastAttacker: 0, sink: 0, wsp: 0, steer: 0 };
  vehicles.push(v);
  return v;
}
M.VEHICLE_SPAWNS.forEach(makeVehicle);
const vehOf = (p) => (p.seat ? vehicles.find((v) => v.id === p.seat.v) : null);
const isProtected = (p) => { const v = vehOf(p); return !!v && !VEHICLES[v.type].exposed; };

function placeSeated(p, v) {
  const w = seatWorld(v, VEHICLES[v.type].seats[p.seat.s]);
  p.x = w.x; p.y = w.y - 0.35; p.z = w.z;
}
function leaveSeat(p, silent) {
  const v = vehOf(p);
  if (v) v.seats[p.seat.s] = 0;
  p.seat = null;
  if (v && !silent && p.alive) {
    const c = Math.cos(v.yaw), si = Math.sin(v.yaw);
    const side = Math.sign(VEHICLES[v.type].seats[0].x - 0.01) || -1;
    let x = v.x + c * -2.8, z = v.z - si * -2.8;
    const cc = M.collide(x, z, 0.5); x = cc.x; z = cc.z;
    p.x = x; p.z = z;
    p.y = v.type === 1 ? Math.max(M.heightAt(x, z), v.y) : M.heightAt(x, z);
    send(p, { t: 'tp', x: r2(p.x), y: r2(p.y), z: r2(p.z) });
  }
}
function enterVehicle(p, targetSeat) {
  if (!p.alive || p.seat || game.over) return;
  let best = null, bd = 1e9;
  for (const v of vehicles) {
    if (v.dead) continue;
    const d = Math.hypot(v.x - p.x, v.z - p.z) + Math.abs(v.y - p.y) * 0.3;
    const empty = v.seats.every((s) => !s);
    if (d < VEHICLES[v.type].enterR && d < bd && (v.team === p.team || empty) && v.seats.some((s) => !s)) { best = v; bd = d; }
  }
  if (!best) return;
  const empty = best.seats.every((s) => !s);
  if (empty) best.team = p.team;
  let s = best.seats.findIndex((x) => !x);
  p.seat = { v: best.id, s }; best.seats[s] = p.id; best.idleT = 0;
  placeSeated(p, best);
}
function cycleSeat(p) {
  const v = vehOf(p); if (!v) return;
  const n = v.seats.length;
  for (let k = 1; k < n; k++) {
    const s = (p.seat.s + k) % n;
    if (!v.seats[s]) { v.seats[p.seat.s] = 0; p.seat.s = s; v.seats[s] = p.id; placeSeated(p, v); return; }
  }
}
function destroyVehicle(v, attacker) {
  if (v.dead) return;
  attacker = attacker || { team: -1, id: 0 };
  v.dead = true; v.hp = 0; v.respawnAt = Date.now() + 30000;
  for (let i = 0; i < v.seats.length; i++) {
    const p = players.get(v.seats[i]);
    v.seats[i] = 0;
    if (p) { p.seat = null; if (p.alive) damagePlayer(p, 9999, attacker || p, false, 'výbuch'); }
  }
  broadcast({ t: 'boom', x: r2(v.x), y: r2(v.y + 1), z: r2(v.z), r: 9, big: 1 });
  splash(v.x, v.y + 1, v.z, 7, 140, 0, attacker, v);
}
function damageVehicle(v, amount, attacker) {
  if (v.dead) return;
  v.hp -= amount; v.lastAttacker = attacker ? attacker.id : 0;
  if (!attacker?.bot) send(attacker || {}, { t: 'hit', head: false, kill: false, veh: 1 });
  if (v.hp <= 0) destroyVehicle(v, attacker);
}

// ---------- zásahy ----------
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = cx - ox, ly = cy - oy, lz = cz - oz;
  const tca = lx * dx + ly * dy + lz * dz;
  if (tca < 0) return -1;
  const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
  if (d2 > r * r) return -1;
  return tca - Math.sqrt(r * r - d2);
}
// lúč vs. otočený box vozidla (iba yaw)
function rayVehicle(v, ox, oy, oz, dx, dy, dz) {
  const [hx, hy, hz, cy] = VEHICLES[v.type].box;
  const c = Math.cos(v.yaw), si = Math.sin(v.yaw);
  // do lokálnych súradníc: x_l = dx*c - dz*si ; z_l = dx*si + dz*c
  const px = ox - v.x, py = oy - (v.y + cy), pz = oz - v.z;
  const lo = [px * c - pz * si, py, px * si + pz * c], ld = [dx * c - dz * si, dy, dx * si + dz * c];
  const h = [hx, hy, hz];
  let t0 = 0, t1 = 1e9;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-9) { if (Math.abs(lo[i]) > h[i]) return -1; continue; }
    let a = (-h[i] - lo[i]) / ld[i], b = (h[i] - lo[i]) / ld[i];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return -1;
  }
  return t0;
}

function damagePlayer(victim, amount, shooter, head, weapon) {
  if (!victim.alive) return;
  victim.hp -= amount; victim.lastDmg = Date.now(); victim.lastAttacker = shooter.id;
  if (!victim.bot) send(victim, { t: 'dmg', hp: Math.max(0, Math.round(victim.hp)), fx: r2(shooter.x), fz: r2(shooter.z) });
  const kill = victim.hp <= 0;
  if (shooter !== victim && !shooter.bot) send(shooter, { t: 'hit', head, kill });
  if (!kill) return;
  victim.hp = 0; victim.alive = false; victim.deaths++;
  if (shooter !== victim) shooter.kills++;
  victim.respawnAt = Date.now() + (victim.bot ? 5000 : 4000);
  if (victim.seat) leaveSeat(victim, true);
  if (!game.over) game.tickets[victim.team] = Math.max(0, game.tickets[victim.team] - 1);
  broadcast({ t: 'kill', k: shooter.id, v: victim.id, head, w: weapon || '' });
  roster();
}

function splash(x, y, z, r, dmg, vdmg, shooter, skipVeh) {
  for (const p of players.values()) {
    if (!p.alive) continue;
    if (p.team === shooter.team && p !== shooter) continue;
    const d = Math.hypot(p.x - x, p.y + 1 - y, p.z - z);
    if (d >= r) continue;
    if (isProtected(p) && d > 2) continue;
    damagePlayer(p, dmg * (1 - d / r) * (p === shooter ? 0.5 : 1), shooter, false, 'výbuch');
  }
  if (vdmg) for (const v of vehicles) {
    if (v === skipVeh || v.dead || v.team === shooter.team) continue;
    const d = Math.hypot(v.x - x, v.y + 1 - y, v.z - z);
    if (d < r + 2.5) damageVehicle(v, vdmg * (1 - d / (r + 2.5)), shooter);
  }
}

function fire(shooter, dx, dy, dz, wid, opt = {}) {
  const W = WEAPONS[wid]; if (!W) return;
  const len = Math.hypot(dx, dy, dz) || 1; dx /= len; dy /= len; dz /= len;
  const ox = opt.o ? opt.o[0] : shooter.x, oy = opt.o ? opt.o[1] : shooter.y + M.EYE, oz = opt.o ? opt.o[2] : shooter.z;
  const ownVeh = vehOf(shooter);
  const scale = opt.scale ?? 1;
  let first = null;
  for (let pel = 0; pel < W.pellets; pel++) {
    let ex = dx, ey = dy, ez = dz;
    if (W.pellets > 1) { ex += (Math.random() - 0.5) * W.spread * 2; ey += (Math.random() - 0.5) * W.spread * 2; ez += (Math.random() - 0.5) * W.spread * 2; const l = Math.hypot(ex, ey, ez); ex /= l; ey /= l; ez /= l; }
    let best = null, bestT = opt.range || 150, head = false, bestV = null;
    for (const v of players.values()) {
      if (v === shooter || !v.alive || v.team === shooter.team || isProtected(v)) continue;
      for (const [h, r, isHead] of [[1.62, 0.26, true], [1.1, 0.5, false], [0.45, 0.45, false]]) {
        const t = raySphere(ox, oy, oz, ex, ey, ez, v.x, v.y + h, v.z, r);
        if (t >= 0 && t < bestT) { bestT = t; best = v; head = isHead; bestV = null; }
      }
    }
    for (const v of vehicles) {
      if (v === ownVeh || v.dead || (v.team === shooter.team && v.seats.some((s) => s))) continue;
      const t = rayVehicle(v, ox, oy, oz, ex, ey, ez);
      if (t >= 0 && t < bestT) { bestT = t; best = null; bestV = v; }
    }
    const wallT = M.rayBlocked(ox, oy, oz, ex, ey, ez, bestT);
    const endT = Math.min(wallT, bestT);
    const hitSomething = wallT >= bestT && (best || bestV);
    if (pel === 0) first = [ox + ex * endT, oy + ey * endT, oz + ez * endT];
    if (wid === 'cannon') {
      const px = ox + ex * endT, py = oy + ey * endT, pz = oz + ez * endT;
      broadcast({ t: 'boom', x: r2(px), y: r2(py), z: r2(pz), r: 7, big: 0 });
      splash(px, py, pz, 7, 170, 360, shooter, null);
      continue;
    }
    if (!hitSomething) continue;
    let amount = W.dmg * scale;
    if (W.pellets > 1) amount *= Math.max(0.25, 1 - Math.max(0, endT - 12) / 35);
    if (best) damagePlayer(best, amount * (head ? 1.8 : 1), shooter, head, W.name);
    else if (bestV) damageVehicle(bestV, amount * VEHICLES[bestV.type].dmgMul, shooter);
  }
  if (first) broadcast({ t: 'shot', id: shooter.id, w: wid, o: [r2(ox), r2(oy), r2(oz)], e: first.map(r2) });
}

// ---------- granáty ----------
const nades = [];
let nextNade = 1;
function throwNade(p, d) {
  const now = Date.now();
  if (!p.alive || p.nades <= 0 || now - p.lastNade < GRENADE.cool * 1000) return;
  const l = Math.hypot(...d) || 1;
  p.nades--; p.lastNade = now;
  const n = { id: nextNade++, owner: p, x: p.x + (d[0] / l) * 0.6, y: p.y + M.EYE + (d[1] / l) * 0.6, z: p.z + (d[2] / l) * 0.6,
    vx: (d[0] / l) * 17, vy: (d[1] / l) * 17 + 3.5, vz: (d[2] / l) * 17, t: 0 };
  nades.push(n);
  broadcast({ t: 'nade', id: n.id, x: r2(n.x), y: r2(n.y), z: r2(n.z), vx: r2(n.vx), vy: r2(n.vy), vz: r2(n.vz) });
  send(p, { t: 'nades', n: p.nades });
}
function stepNades(dt) {
  for (let i = nades.length - 1; i >= 0; i--) {
    const n = nades[i];
    n.t += dt; n.vy -= 18 * dt;
    n.x += n.vx * dt; n.y += n.vy * dt; n.z += n.vz * dt;
    const g = M.heightAt(n.x, n.z);
    if (n.y < g + 0.1) { n.y = g + 0.1; n.vy = -n.vy * 0.35; n.vx *= 0.6; n.vz *= 0.6; if (Math.abs(n.vy) < 1) n.vy = 0; }
    if (n.t >= GRENADE.fuse) {
      nades.splice(i, 1);
      broadcast({ t: 'boom', x: r2(n.x), y: r2(n.y), z: r2(n.z), r: GRENADE.radius, big: 0, g: n.id });
      splash(n.x, n.y, n.z, GRENADE.radius, GRENADE.dmg, GRENADE.vdmg, n.owner, null);
    }
  }
}

// ---------- boti ----------
function botThink(b, dt, now) {
  if (!b.alive || b.seat) return;
  b.thinkT -= dt;
  if (b.thinkT <= 0) {
    b.thinkT = 0.25 + Math.random() * 0.3;
    let best = null, bd = 70;
    for (const v of players.values()) {
      if (!v.alive || v.team === b.team || isProtected(v)) continue;
      const d = Math.hypot(v.x - b.x, v.z - b.z);
      if (d >= bd) continue;
      const dx = v.x - b.x, dy = v.y + 1.1 - (b.y + M.EYE), dz = v.z - b.z;
      const L = Math.hypot(dx, dy, dz);
      if (M.rayBlocked(b.x, b.y + M.EYE, b.z, dx / L, dy / L, dz / L, L - 0.5) === Infinity) { best = v; bd = d; }
    }
    b.target = best;
  }
  b.strafeT -= dt;
  if (b.strafeT <= 0) { b.strafeT = 0.8 + Math.random() * 1.6; b.strafe = Math.random() < 0.5 ? -1 : 1; }

  let moveF = 0, moveS = 0, speed = 4.4;
  const tgt = b.target && b.target.alive ? b.target : null;
  if (tgt) {
    const dx = tgt.x - b.x, dz = tgt.z - b.z, d = Math.hypot(dx, dz);
    const wantYaw = Math.atan2(-dx, -dz);
    b.yaw = turnTo(b.yaw, wantYaw, 5 * dt);
    b.pitch = Math.atan2(tgt.y + 1.1 - (b.y + M.EYE), d);
    moveF = d > 28 ? 1 : d < 10 ? -0.7 : 0; moveS = b.strafe * 0.6;
    let diff = Math.abs(angDiff(b.yaw, wantYaw));
    if (now - b.lastShot > 220 && diff < 0.12) {
      b.lastShot = now;
      const sp = 0.03 + d * 0.0009;
      const ya = b.yaw + (Math.random() - 0.5) * sp * 2, pa = b.pitch + (Math.random() - 0.5) * sp * 2;
      fire(b, -Math.sin(ya) * Math.cos(pa), Math.sin(pa), -Math.cos(ya) * Math.cos(pa), b.primary, { scale: 0.5 });
    }
  } else {
    b.wanderT -= dt;
    if (!b.goal || b.wanderT <= 0) {
      const enemyPts = M.POINTS.map((p, i) => ({ p, i })).filter(({ i }) => game.pts[i].owner !== b.team);
      const list = enemyPts.length ? enemyPts : M.POINTS.map((p, i) => ({ p, i }));
      list.sort((A, B) => Math.hypot(A.p.x - b.x, A.p.z - b.z) - Math.hypot(B.p.x - b.x, B.p.z - b.z));
      const pick = list[Math.random() < 0.7 ? 0 : Math.floor(Math.random() * list.length)].p;
      b.goal = { x: pick.x + rnd(-8, 8), z: pick.z + rnd(-8, 8) };
      b.wanderT = 6 + Math.random() * 6;
    }
    const dx = b.goal.x - b.x, dz = b.goal.z - b.z, d = Math.hypot(dx, dz);
    if (d > 3) { b.yaw = turnTo(b.yaw, Math.atan2(-dx, -dz), 3 * dt); moveF = 1; b.pitch *= 0.9; }
  }
  // zaseknutie → obchádzanie
  b.stuckT += dt;
  if (b.stuckT > 1) {
    if (Math.hypot(b.x - b.lx, b.z - b.lz) < 1 && moveF !== 0) { b.avoidT = 1; b.avoidDir = Math.random() < 0.5 ? -1 : 1; }
    b.lx = b.x; b.lz = b.z; b.stuckT = 0;
  }
  if (b.avoidT > 0) { b.avoidT -= dt; b.yaw += b.avoidDir * 2.2 * dt; moveF = 1; }

  const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
  if (b.y < M.WATER_Y + 0.4) speed *= 0.55;
  let nx = b.x + (fx * moveF + rx * moveS) * speed * dt, nz = b.z + (fz * moveF + rz * moveS) * speed * dt;
  const c = M.collide(nx, nz, 0.4);
  b.x = clampW(c.x); b.z = clampW(c.z);
  b.y = M.heightAt(b.x, b.z);
}
const clampW = (v) => Math.max(-M.HALF + 5, Math.min(M.HALF - 5, v));
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const turnTo = (a, b, maxStep) => { const d = angDiff(a, b); return a + Math.max(-maxStep, Math.min(maxStep, d)); };

function resetVehicle(v) {
  const def = VEHICLES[v.type];
  v.x = v.home.x; v.z = v.home.z; v.y = M.heightAt(v.x, v.z); v.yaw = v.tyaw = v.home.team ? Math.PI : 0; v.pitch = v.roll = v.tpitch = 0;
  v.hp = def.hp; v.dead = false; v.team = v.home.team; v.idleT = 0; v.sink = v.wsp = v.steer = 0;
  broadcast({ t: 'vreset', id: v.id });
}

// ---------- Conquest ----------
function updatePoints(dt) {
  game.pts.forEach((st, i) => {
    const p = M.POINTS[i];
    const c = [0, 0];
    for (const v of players.values()) if (v.alive && (v.x - p.x) ** 2 + (v.z - p.z) ** 2 < p.r * p.r) c[v.team]++;
    if (c[0] > 0 && c[1] === 0) st.prog = Math.min(1, st.prog + 0.08 * Math.min(c[0], 3) * dt);
    else if (c[1] > 0 && c[0] === 0) st.prog = Math.max(-1, st.prog - 0.08 * Math.min(c[1], 3) * dt);
    if (st.prog >= 1) st.owner = 0;
    else if (st.prog <= -1) st.owner = 1;
    else if (st.owner === 0 && st.prog <= 0) st.owner = -1;
    else if (st.owner === 1 && st.prog >= 0) st.owner = -1;
  });
  game.bleedT += dt;
  if (game.bleedT >= 4) {
    game.bleedT = 0;
    const own = [0, 0];
    game.pts.forEach((s) => { if (s.owner >= 0) own[s.owner]++; });
    if (own[0] > own[1]) game.tickets[1] = Math.max(0, game.tickets[1] - (own[0] - own[1]));
    if (own[1] > own[0]) game.tickets[0] = Math.max(0, game.tickets[0] - (own[1] - own[0]));
  }
}

function checkEnd(now) {
  if (game.over) {
    if (now >= game.overAt) newRound();
    return;
  }
  const dead = game.tickets.findIndex((t) => t <= 0);
  if (dead >= 0) {
    game.over = true; game.overAt = now + 12000;
    broadcast({ t: 'over', w: 1 - dead });
    roster();
  }
}
function newRound() {
  game.tickets = [START_TICKETS, START_TICKETS];
  game.pts.forEach((s) => { s.owner = -1; s.prog = 0; });
  game.over = false; game.bleedT = 0;
  vehicles.forEach((v) => { for (const pid of v.seats) { const p = players.get(pid); if (p) p.seat = null; } v.seats = v.seats.map(() => 0); resetVehicle(v); });
  for (const p of players.values()) { p.kills = 0; p.deaths = 0; spawn(p); }
  broadcast({ t: 'reset' });
  roster();
}

// ---------- hlavný cyklus ----------
let lastTick = Date.now();
function tick() {
  const now = Date.now();
  const dt = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;
  if (!humans().length) return; // nikto nehrá → šetríme CPU
  for (const p of players.values()) {
    if (!p.alive && !game.over && now >= p.respawnAt) spawn(p);
    if (p.bot && !game.over) botThink(p, dt, now);
    if (p.alive && p.hp < 100 && now - p.lastDmg > 6000) p.hp = Math.min(100, p.hp + 12 * dt); // regenerácia
  }
  stepNades(dt);
  for (const v of vehicles) {
    if (v.dead) { if (now >= v.respawnAt) resetVehicle(v); continue; }
    const occ = v.seats.some((x) => x);
    if (occ) v.idleT = 0; else { v.idleT += dt; if (v.idleT > 60 && Math.hypot(v.x - v.home.x, v.z - v.home.z) > 6) resetVehicle(v); }
    v.seats.forEach((pid) => { const p = players.get(pid); if (p && p.seat) placeSeated(p, v); });
  }
  if (!game.over) updatePoints(dt);
  checkEnd(now);
  const msg = JSON.stringify({
    t: 's',
    p: [...players.values()].map((p) => [p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), r2(p.pitch), Math.round(p.hp), p.alive ? 1 : 0]),
    pts: game.pts.map((s) => [s.owner, r2(s.prog)]),
    tk: game.tickets,
    v: vehicles.map((v) => [v.id, v.type, v.team, r2(v.x), r2(v.y), r2(v.z), r2(v.yaw), r2(v.pitch), r2(v.roll), Math.round(v.hp), r2(v.tyaw), r2(v.tpitch), v.seats, v.dead ? 1 : 0, r2(v.sink), r2(v.wsp), r2(v.steer)]),
  });
  for (const p of players.values()) if (p.ws && p.ws.readyState === 1) p.ws.send(msg);
}
const timer = setInterval(tick, 1000 / TICK);


// ---------- API miestnosti ----------
let emptySince = Date.now();
function onJoin(ws, rawName, rawCls) {
  const a = teamCount(0, true), b = teamCount(1, true);
  const team = a < b ? 0 : b < a ? 1 : Math.round(Math.random());
  const name = String(rawName || '').replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 14) || `Vojak${nextId}`;
  const me = addPlayer({ ws, name, team, cls: Math.max(0, Math.min(CLASSES.length - 1, Number(rawCls) | 0)) });
  rebalanceBots();
  send(me, { t: 'welcome', id: me.id, team: me.team, code, map: mapId });
  spawn(me);
  roster();
  return me;
}
function onMessage(me, m) {
    if (m.t === 'cls') { me.cls = Math.max(0, Math.min(CLASSES.length - 1, Number(m.cls) | 0)); return; }
    if (!me.alive || game.over) return;
    const now = Date.now();
    if (m.t === 'in') {
      if (![m.yaw, m.pitch].every(Number.isFinite)) return;
      me.yaw = +m.yaw; me.pitch = Math.max(-1.5, Math.min(1.5, +m.pitch));
      if (me.seat) return; // poloha sa odvodzuje od vozidla
      const dt = Math.max(0.03, (now - me.lastIn) / 1000);
      me.lastIn = now;
      let x = +m.x, y = +m.y, z = +m.z;
      if (![x, y, z].every(Number.isFinite)) return;
      const maxD = 14 * dt + 1.5;
      const d = Math.hypot(x - me.x, z - me.z);
      if (d > maxD) { x = me.x + ((x - me.x) / d) * maxD; z = me.z + ((z - me.z) / d) * maxD; send(me, { t: 'fix', x: r2(x), z: r2(z) }); }
      me.x = clampW(x); me.z = clampW(z);
      const g = M.heightAt(me.x, me.z);
      me.y = Math.max(g, Math.min(g + 200, y));
    } else if (m.t === 'veh') {
      const v = vehOf(me);
      if (!v || v.seats[0] !== me.id || v.dead) return;
      const f = [m.x, m.y, m.z, m.yaw, m.pitch, m.roll, m.ty, m.tp].map(Number);
      if (!f.every(Number.isFinite)) return;
      const dt = Math.max(0.03, (now - (v.lastUp || now - 50)) / 1000); v.lastUp = now;
      const maxD = 45 * dt + 2, d = Math.hypot(f[0] - v.x, f[2] - v.z);
      let [x, y, z] = f;
      if (d > maxD) { x = v.x + ((x - v.x) / d) * maxD; z = v.z + ((z - v.z) / d) * maxD; }
      v.x = clampW(x); v.z = clampW(z);
      const g = M.heightAt(v.x, v.z);
      v.y = Math.max(g - 1, Math.min(g + 160, y));
      v.yaw = f[3]; v.pitch = f[4]; v.roll = f[5]; v.tyaw = f[6]; v.tpitch = Math.max(-0.4, Math.min(0.8, f[7]));
      const cl = (n, a, b) => Math.max(a, Math.min(b, Number.isFinite(+n) ? +n : 0));
      v.sink = cl(m.sk, 0, 1.5); v.wsp = cl(m.ws, -60, 60); v.steer = cl(m.st, -1, 1);
    } else if (m.t === 'enter') enterVehicle(me);
    else if (m.t === 'exit') { if (me.seat) leaveSeat(me); }
    else if (m.t === 'seat') { if (me.seat) cycleSeat(me); }
    else if (m.t === 'nade') {
      if (!Array.isArray(m.d) || m.d.length !== 3 || !m.d.every(Number.isFinite)) return;
      throwNade(me, m.d);
    } else if (m.t === 'shoot') {
      const d = m.d;
      if (!Array.isArray(d) || d.length !== 3 || !d.every(Number.isFinite)) return;
      const v = vehOf(me);
      let wid = m.w, opt = {};
      if (v) {
        const role = VEHICLES[v.type].seats[me.seat.s].role;
        if (role === 'drive') return;
        if (role === 'mg') wid = 'mg';
        else if (role === 'cannon') {
          wid = 'cannon';
          const cp = Math.cos(v.tpitch);
          const fx = -Math.sin(v.tyaw) * cp, fz = -Math.cos(v.tyaw) * cp, fy = Math.sin(v.tpitch);
          opt = { o: [v.x + fx * 3.8, v.y + 2.2 + fy * 3.8, v.z + fz * 3.8], range: 260 };
          d[0] = fx; d[1] = fy; d[2] = fz;
        }
      }
      if (wid !== me.primary && wid !== 'pistol' && wid !== 'mg' && wid !== 'cannon') wid = me.primary;
      const W = WEAPONS[wid];
      if (now - me.lastShot < W.rof * 800) return;
      me.lastShot = now;
      fire(me, d[0], d[1], d[2], wid, opt);
    }
}
function onLeave(me) {
  if (me.seat) leaveSeat(me, true);
  players.delete(me.id);
  rebalanceBots();
  if (!humans().length) emptySince = Date.now();
}
rebalanceBots();
return {
  code, mapId, humans, onJoin, onMessage, onLeave,
  get emptyFor() { return humans().length ? 0 : Date.now() - emptySince; },
  destroy() { clearInterval(timer); },
};
}

// ---------- spojenia ----------
const wss = new WebSocketServer({ server, maxPayload: 2048 });
const rooms = new Map();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function genCode() {
  for (let k = 0; k < 50; k++) {
    let c = ''; for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!rooms.has(c)) return c;
  }
  return null;
}
const reply = (ws, obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };

wss.on('connection', (ws) => {
  let room = null, me = null;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!room) {
      if (m.t === 'create') {
        const mapId = MAPS[m.map] ? m.map : 'jungle';
        const bots = Math.max(0, Math.min(8, Number(m.bots ?? 5) | 0));
        const code = rooms.size >= MAX_ROOMS ? null : genCode();
        if (!code) { reply(ws, { t: 'err', msg: 'Server je plný, skús to neskôr.' }); return; }
        room = createRoom(code, mapId, bots); rooms.set(code, room);
        me = room.onJoin(ws, m.name, m.cls);
        console.log(`miestnosť ${code} (${mapId}, boty ${bots}) – aktívnych: ${rooms.size}`);
      } else if (m.t === 'join') {
        const code = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        const r = rooms.get(code);
        if (!r) { reply(ws, { t: 'err', msg: `Hra s kódom „${code || '—'}“ neexistuje.` }); return; }
        if (r.humans().length >= MAX_HUMANS) { reply(ws, { t: 'err', msg: 'Hra je plná.' }); return; }
        room = r; me = room.onJoin(ws, m.name, m.cls);
      }
      return;
    }
    room.onMessage(me, m);
  });
  ws.on('close', () => { if (room && me) room.onLeave(me); });
});
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
  for (const [code, r] of rooms) if (r.emptyFor > 30000) { r.destroy(); rooms.delete(code); console.log(`miestnosť ${code} zrušená – aktívnych: ${rooms.size}`); }
}, 15000);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Vietnam Strike beží (port ${PORT}${useTls ? ', HTTPS' : ''})`);
  const urls = lanUrls();
  console.log(urls.length ? `Na domácej WiFi sa pripoj z mobilu/PC na:\n  ${urls.join('\n  ')}` : 'Nenašiel som sieťovú adresu – si pripojený k WiFi/LAN?');
});
