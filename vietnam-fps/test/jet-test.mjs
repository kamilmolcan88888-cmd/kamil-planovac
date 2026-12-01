// Test: nastúpenie do stíhačky, rakety, bomba, dopĺňanie munície po státí na zemi.
import WebSocket from 'ws';
import { createMapById } from '../shared/map.js';
const url = 'ws://localhost:' + (process.env.PORT || 3000);
const ws = new WebSocket(url); const ev = []; let me, spawn, state;
ws.on('message', (r) => { const m = JSON.parse(r); if (m.t === 's') state = m; else { ev.push(m); if (m.t === 'welcome') me = m; if (m.t === 'spawn') spawn = m; } });
const send = (o) => ws.send(JSON.stringify(o)); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { console.log(c ? 'ok  -' : 'FAIL -', m); if (!c) process.exit(1); };
await new Promise((r) => ws.on('open', r));
const MAP = process.env.MAP || 'jungle', M = createMapById(MAP);
send({ t: 'create', name: 'Pilot', cls: 0, map: MAP, bots: 0 }); await wait(800);
const jet = () => state.v.find((v) => v[1] === 3 && v[2] === me.team);
let { x, z } = spawn; const j = jet();
for (let i = 0; i < 200; i++) { const dx = j[3] + 4 - x, dz = j[5] - z, d = Math.hypot(dx, dz); if (d < 1) break; const st = Math.min(d, 1.5); x += dx / d * st; z += dz / d * st; send({ t: 'in', x, y: M.heightAt(x, z), z, yaw: 0, pitch: 0 }); await wait(55); }
send({ t: 'enter' }); await wait(500);
ok(jet()[12][0] === me.id, 'pilot nastúpil do stíhačky');
ok(ev.some((m) => m.t === 'ammo' && m.r === 12 && m.b === 4), 'munícia 4 bomby / 12 rakiet');
for (let i = 0; i < 3; i++) { send({ t: 'rocket' }); await wait(300); }
const ammo = ev.filter((m) => m.t === 'ammo').pop();
ok(ammo.r === 9, 'vystrelené 3 rakety (zostáva 9)');
ok(ev.filter((m) => m.t === 'shot' && m.w === 'rocket').length === 3, 'rakety letia (udalosti shot)');
send({ t: 'bomb' }); await wait(1500);
ok(ev.some((m) => m.t === 'nade' && m.bomb), 'bomba zhodená'); ok(ev.some((m) => m.t === 'boom' && m.big), 'bomba vybuchla');
send({ t: 'veh', x: j[3], y: j[4], z: j[5], yaw: j[6], pitch: 0, roll: 0, ty: 0, tp: 0, ws: 0 }); await wait(300);
send({ t: 'rearm' }); await wait(400);
const a2 = ev.filter((m) => m.t === 'ammo').pop();
ok(a2.r === 12 && a2.b === 4, 'dopĺňanie munície na základni');
process.exit(0);
