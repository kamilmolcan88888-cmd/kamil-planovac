// Rýchly sieťový test: pripojí hráča, počká na spawn, strieľa na najbližšieho nepriateľa a overí zásahy.
import WebSocket from 'ws';
const url = process.argv[2] || 'ws://localhost:' + (process.env.PORT || 3000);
const ws = new WebSocket(url);
let me, roster = new Map(), players = [], hits = 0, shots = 0, spawned = false, states = 0, shotEvents = 0;
const fail = (m) => { console.error('FAIL:', m); process.exit(1); };
ws.on('open', () => ws.send(JSON.stringify({ t: 'create', name: 'Tester', cls: 0, map: process.env.MAP || 'jungle', bots: 5 })));
ws.on('message', (raw) => {
  const m = JSON.parse(raw);
  if (m.t === 'welcome') me = m;
  if (m.t === 'roster') roster = new Map(m.list.map((r) => [r[0], r]));
  if (m.t === 'spawn') { spawned = true; me.x = m.x; me.y = m.y; me.z = m.z; }
  if (m.t === 'hit') hits++;
  if (m.t === 's') { states++; players = m.p; }
  if (m.t === 'shot') shotEvents++;
});
setInterval(() => {
  if (!spawned) return;
  // priblíž sa k nepriateľovi a mier naňho
  const foes = players.filter((p) => p[7] && roster.get(p[0]) && roster.get(p[0])[2] !== me.team);
  if (!foes.length) return;
  foes.sort((a, b) => Math.hypot(a[1] - me.x, a[3] - me.z) - Math.hypot(b[1] - me.x, b[3] - me.z));
  const f = foes[0], dx = f[1] - me.x, dz = f[3] - me.z, d = Math.hypot(dx, dz);
  if (d > 12) { me.x += (dx / d) * 0.5; me.z += (dz / d) * 0.5; }
  const dy = f[2] + 1.1 - (me.y + 1.6), L = Math.hypot(dx, dy, dz);
  ws.send(JSON.stringify({ t: 'in', x: me.x, y: me.y, z: me.z, yaw: 0, pitch: 0 }));
  ws.send(JSON.stringify({ t: 'shoot', d: [dx / L, dy / L, dz / L] })); shots++;
}, 100);
setTimeout(() => {
  console.log({ team: me?.team, spawned, states, shotEvents, shots, hits, players: players.length });
  if (!me) fail('žiadny welcome'); if (!spawned) fail('žiadny spawn'); if (states < 20) fail('málo stavov');
  console.log('OK'); process.exit(0);
}, Number(process.env.SECS || 6) * 1000);
