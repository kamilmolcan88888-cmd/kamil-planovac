// Test: balistika (let strely), diery a zrútenie steny po ~2 zásobníkoch, prienik, rozdielne zbrane.
import WebSocket from 'ws';
const url = 'ws://localhost:' + (process.env.PORT || 3000);
const ws = new WebSocket(url); const ev = []; let me, spawn, state;
ws.on('message', (r) => { const m = JSON.parse(r); if (m.t === 's') state = m; else { ev.push(m); if (m.t === 'welcome') me = m; if (m.t === 'spawn') spawn = m; } });
const send = (o) => ws.send(JSON.stringify(o)); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { console.log(c ? 'ok  -' : 'FAIL -', m); if (!c) process.exit(1); };
await new Promise((r) => ws.on('open', r));
send({ t: 'create', name: 'Strelec', cls: 0, map: process.env.MAP || 'jungle', bots: 0 }); await wait(800);
// budova 0 – priblíž sa na 14 m na tej strane, kde je plná stena
import('../shared/map.js').then(async ({ createMapById }) => {
  const M = createMapById(process.env.MAP || 'jungle');
  const b = M.BUILDINGS.find((q) => q.style === 'house' || q.style === 'adobe' || q.style === 'stone') || M.BUILDINGS[0];
  const side = b.door === 'n' ? 's' : 'n'; // opačná strana než dvere
  const tz = side === 'n' ? b.z - b.d / 2 - 14 : b.z + b.d / 2 + 14;
  let { x, z } = spawn; const y = spawn.y;
  for (let i = 0; i < 400; i++) { const dx = b.x - x, dz = tz - z, d = Math.hypot(dx, dz); if (d < 1) break; const st = Math.min(d, 1.5); x += dx / d * st; z += dz / d * st; send({ t: 'in', x, y: M.heightAt(x, z), z, yaw: 0, pitch: 0 }); await wait(55); }
  const eyeY = M.heightAt(x, z) + 1.6, ty = b.floor + 1.6;
  const dir = [b.x - x, ty - eyeY, (side === 'n' ? b.z - b.d / 2 : b.z + b.d / 2) - z];
  const t0 = Date.now(); let shots = 0;
  for (let i = 0; i < 160; i++) { send({ t: 'shoot', w: 'm16', d: dir }); shots++; await wait(100); if (ev.some((m) => m.t === 'wall')) break; }
  await wait(600);
  const shotEv = ev.filter((m) => m.t === 'shot'), imps = ev.filter((m) => m.t === 'imps').flatMap((m) => m.l);
  const walls = ev.filter((m) => m.t === 'wall');
  console.log({ shots, shotEv: shotEv.length, impacts: imps.length, wallHits: imps.filter((i) => i[0] === 1).length, collapsed: walls.length });
  ok(shotEv.length > 0 && shotEv[0].v, 'strela má rýchlosť/dráhu');
  ok(imps.some((i) => i[0] === 1), 'diery po strelách v stene');
  ok(walls.length > 0, `stena sa zrútila po ${shots} nábojoch (${(shots / 30).toFixed(1)} zásobníka)`);
  process.exit(0);
});
