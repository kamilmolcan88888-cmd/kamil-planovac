// Vietnam Strike – herný server (HTTP + WebSocket, autoritatívne zásahy, boti, Conquest body)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import * as M from './shared/map.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const BOTS_PER_TEAM = Number(process.env.BOTS_PER_TEAM ?? 5);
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
  ['/shared/', path.join(__dirname, 'shared/')],
  ['/', path.join(__dirname, 'public/')],
];
const server = http.createServer((req, res) => {
  let url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/healthz') { res.end('ok'); return; }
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
});

// ---------- stav hry ----------
const wss = new WebSocketServer({ server, maxPayload: 2048 });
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
  broadcast({ t: 'roster', list: [...players.values()].map((p) => [p.id, p.name, p.team, p.kills, p.deaths, p.bot ? 1 : 0]) });
}

function spawn(p) {
  const s = M.SPAWNS[p.team];
  p.x = s.x + rnd(-14, 14); p.z = s.z + rnd(-5, 5);
  const c = M.collide(p.x, p.z, 0.5); p.x = c.x; p.z = c.z;
  p.y = M.heightAt(p.x, p.z);
  p.yaw = s.yaw; p.pitch = 0; p.hp = 100; p.alive = true; p.lastDmg = 0; p.target = null; p.goal = null;
  send(p, { t: 'spawn', x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: p.yaw });
}

function addPlayer(fields) {
  const p = {
    id: nextId++, name: 'Vojak', team: 0, bot: false, ws: null, x: 0, y: 0, z: 0, yaw: 0, pitch: 0,
    hp: 100, alive: false, kills: 0, deaths: 0, lastShot: 0, lastIn: Date.now(), respawnAt: 0, lastDmg: 0,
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
    const want = Math.max(0, BOTS_PER_TEAM - teamCount(team, true));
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

// ---------- streľba ----------
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const lx = cx - ox, ly = cy - oy, lz = cz - oz;
  const tca = lx * dx + ly * dy + lz * dz;
  if (tca < 0) return -1;
  const d2 = lx * lx + ly * ly + lz * lz - tca * tca;
  if (d2 > r * r) return -1;
  return tca - Math.sqrt(r * r - d2);
}

function fire(shooter, dx, dy, dz, dmg) {
  const len = Math.hypot(dx, dy, dz) || 1; dx /= len; dy /= len; dz /= len;
  const ox = shooter.x, oy = shooter.y + M.EYE, oz = shooter.z;
  let best = null, bestT = MAX_RANGE, head = false;
  for (const v of players.values()) {
    if (v === shooter || !v.alive || v.team === shooter.team) continue;
    for (const [h, r, isHead] of [[1.62, 0.26, true], [1.1, 0.5, false], [0.45, 0.45, false]]) {
      const t = raySphere(ox, oy, oz, dx, dy, dz, v.x, v.y + h, v.z, r);
      if (t >= 0 && t < bestT) { bestT = t; best = v; head = isHead; }
    }
  }
  const wallT = M.rayBlocked(ox, oy, oz, dx, dy, dz, bestT);
  let endT = Math.min(wallT, bestT);
  if (!best || wallT < bestT) best = null;
  broadcast({ t: 'shot', id: shooter.id, o: [r2(ox), r2(oy), r2(oz)], e: [r2(ox + dx * endT), r2(oy + dy * endT), r2(oz + dz * endT)] });
  if (!best) return;

  const damage = head ? dmg * 1.8 : dmg;
  best.hp -= damage; best.lastDmg = Date.now();
  const kill = best.hp <= 0;
  if (!shooter.bot) send(shooter, { t: 'hit', head, kill });
  if (!best.bot) send(best, { t: 'dmg', hp: Math.max(0, Math.round(best.hp)), fx: r2(shooter.x), fz: r2(shooter.z) });
  if (kill) {
    best.hp = 0; best.alive = false; best.deaths++; shooter.kills++;
    best.respawnAt = Date.now() + (best.bot ? 5000 : 4000);
    if (!game.over) game.tickets[best.team] = Math.max(0, game.tickets[best.team] - 1);
    broadcast({ t: 'kill', k: shooter.id, v: best.id, head });
    roster();
  }
}

// ---------- boti ----------
function botThink(b, dt, now) {
  if (!b.alive) return;
  b.thinkT -= dt;
  if (b.thinkT <= 0) {
    b.thinkT = 0.25 + Math.random() * 0.3;
    let best = null, bd = 70;
    for (const v of players.values()) {
      if (!v.alive || v.team === b.team) continue;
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
      fire(b, -Math.sin(ya) * Math.cos(pa), Math.sin(pa), -Math.cos(ya) * Math.cos(pa), 12);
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
  for (const p of players.values()) { p.kills = 0; p.deaths = 0; spawn(p); }
  broadcast({ t: 'reset' });
  roster();
}

// ---------- hlavný cyklus ----------
let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;
  if (!humans().length) return; // nikto nehrá → šetríme CPU
  for (const p of players.values()) {
    if (!p.alive && !game.over && now >= p.respawnAt) spawn(p);
    if (p.bot && !game.over) botThink(p, dt, now);
    if (p.alive && p.hp < 100 && now - p.lastDmg > 6000) p.hp = Math.min(100, p.hp + 12 * dt); // regenerácia
  }
  if (!game.over) updatePoints(dt);
  checkEnd(now);
  const msg = JSON.stringify({
    t: 's',
    p: [...players.values()].map((p) => [p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), r2(p.pitch), Math.round(p.hp), p.alive ? 1 : 0]),
    pts: game.pts.map((s) => [s.owner, r2(s.prog)]),
    tk: game.tickets,
  });
  for (const p of players.values()) if (p.ws && p.ws.readyState === 1) p.ws.send(msg);
}, 1000 / TICK);

// ---------- spojenia ----------
wss.on('connection', (ws) => {
  let me = null;
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join' && !me) {
      const a = teamCount(0, true), b = teamCount(1, true);
      const team = a < b ? 0 : b < a ? 1 : Math.round(Math.random());
      const name = String(m.name || '').replace(/[^\p{L}\p{N} _.-]/gu, '').slice(0, 14) || `Vojak${nextId}`;
      me = addPlayer({ ws, name, team });
      rebalanceBots();
      send(me, { t: 'welcome', id: me.id, team: me.team });
      spawn(me);
      roster();
      return;
    }
    if (!me) return;
    if (m.t === 'in' && me.alive && !game.over) {
      const now = Date.now();
      const dt = Math.max(0.03, (now - me.lastIn) / 1000);
      me.lastIn = now;
      let x = +m.x, y = +m.y, z = +m.z;
      if (![x, y, z, m.yaw, m.pitch].every(Number.isFinite)) return;
      const maxD = 14 * dt + 1.5;
      const d = Math.hypot(x - me.x, z - me.z);
      if (d > maxD) { x = me.x + ((x - me.x) / d) * maxD; z = me.z + ((z - me.z) / d) * maxD; send(me, { t: 'fix', x: r2(x), z: r2(z) }); }
      me.x = clampW(x); me.z = clampW(z);
      const g = M.heightAt(me.x, me.z);
      me.y = Math.max(g, Math.min(g + 12, y));
      me.yaw = +m.yaw; me.pitch = Math.max(-1.5, Math.min(1.5, +m.pitch));
    } else if (m.t === 'shoot' && me.alive && !game.over) {
      const now = Date.now();
      if (now - me.lastShot < 60) return;
      me.lastShot = now;
      const d = m.d;
      if (!Array.isArray(d) || d.length !== 3 || !d.every(Number.isFinite)) return;
      fire(me, d[0], d[1], d[2], 24);
    }
  });
  ws.on('close', () => {
    if (!me) return;
    players.delete(me.id);
    rebalanceBots();
  });
});
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false; ws.ping();
  }
}, 15000);

rebalanceBots();
server.listen(PORT, '0.0.0.0', () => console.log(`Vietnam Strike beží na http://0.0.0.0:${PORT}  (boty na tím: ${BOTS_PER_TEAM})`));
