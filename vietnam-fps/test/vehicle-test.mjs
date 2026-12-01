// Test: granát exploduje, nastúpenie do vozidla (vodič + ďalší pasažier), výstup.
import WebSocket from 'ws';
const url = 'ws://localhost:' + (process.env.PORT || 3000);
const mk = (name, code) => new Promise((res) => {
  const c = { ws: new WebSocket(url), name, ev: [], state: null };
  c.ws.on('message', (r) => { const m = JSON.parse(r); if (m.t === 's') c.state = m; else { c.ev.push(m); if (m.t === 'welcome') { c.id = m.id; c.team = m.team; c.code = m.code; } if (m.t === 'spawn') c.pos = m; } });
  c.ws.on('open', () => { c.ws.send(JSON.stringify(code ? { t: 'join', name, code } : { t: 'create', name, map: process.env.MAP || 'jungle', bots: 0 })); setTimeout(() => res(c), 500); });
  c.send = (o) => c.ws.send(JSON.stringify(o));
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const assert = (c, m) => { if (!c) { console.error('FAIL:', m); process.exit(1); } console.log('ok  -', m); };
const a = await mk('A'); const b = await mk('B', a.code);
assert(a.code && a.code.length === 4, 'kód miestnosti ' + a.code);
const bad = await mk('X', 'ZZZZ').then((c) => c, () => null);
assert(bad.ev.some((m) => m.t === 'err'), 'neplatný kód vráti chybu');
// priblíž sa k vozidlu vlastného tímu (malými krokmi kvôli anti-cheat limitu)
for (const c of [a, b]) {
  const v = c.state.v.find((x) => x[1] === 0 && x[2] === c.team);
  c.v = v; let { x, y, z } = c.pos;
  for (let i = 0; i < 80; i++) { const dx = v[3] + 1.5 - x, dz = v[5] + 1.5 - z, d = Math.hypot(dx, dz); const st = Math.min(d, 1.2); x += dx / d * st || 0; z += dz / d * st || 0; c.send({ t: 'in', x, y, z, yaw: 0, pitch: 0 }); await wait(55); }
}
a.send({ t: 'enter' }); await wait(300);
if (a.team === b.team) { b.send({ t: 'enter' }); await wait(300); }
const veh = a.state.v.find((v) => v[1] === 0 && v[12].includes(a.id));
assert(veh, 'A nastúpil do jeepu'); assert(veh[12][0] === a.id, 'A je vodič (sedadlo 0)');
if (a.team === b.team) assert(veh[12].includes(b.id), 'B nastúpil ako pasažier (viac ľudí v jednom vozidle)');
a.send({ t: 'nade', d: [0, 0.5, -1] }); await wait(3200);
assert(a.ev.some((m) => m.t === 'boom' && m.g), 'granát vybuchol');
a.send({ t: 'exit' }); await wait(300);
assert(!a.state.v.some((v) => v[12].includes(a.id)), 'A vystúpil');
process.exit(0);
