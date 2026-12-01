import * as THREE from 'three';
import * as M from '/shared/map.js';
import { WEAPONS, CLASSES, VEHICLES, seatWorld } from '/shared/defs.js';
import * as Mo from '/models.js';

const $ = (id) => document.getElementById(id);
const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
document.body.classList.toggle('touch', isTouch);
const TEAM_NAME = ['USA', 'NVA'];
const TEAM_COL = ['#4da3ff', '#ff5a4d'];
const TEAM_HEX = [0x4da3ff, 0xff5a4d];
const VIEW_SCALE = { m16: 0.8, ak47: 0.8, sniper: 0.75, shotgun: 0.8, smg: 1.2, pistol: 1.7 };

$('help').innerHTML = isTouch
  ? 'Ľavý palec: pohyb (plná páka = šprint) · pravý: obzeranie · PAĽBA (prst môžeš ťahať a mieriť) · NASTÚP pri vozidle · vo vozidle ľavý palec riadi'
  : 'WASD pohyb · myš · ĽTM paľba · PTM zoom · Medzerník skok/stúpať · Shift šprint · R nabiť · G granát · 1/2 zbraň · F nastúpiť/vystúpiť · V sedadlo · C klesať · TAB skóre';
$('name').value = localStorage.getItem('vs_name') || '';
$('sens').value = localStorage.getItem('vs_sens') || 9;
let cls = Number(localStorage.getItem('vs_cls') || 0);
let ws = null;
function buildClsButtons(el, onPick) {
  el.innerHTML = '';
  CLASSES.forEach((c, i) => {
    const b = document.createElement('button');
    b.innerHTML = `${c.name}<small>${c.desc}</small>`;
    b.className = i === cls ? 'sel' : '';
    b.addEventListener('click', () => {
      cls = i; localStorage.setItem('vs_cls', i);
      document.querySelectorAll('.cls').forEach((box) => [...box.children].forEach((x, j) => x.classList.toggle('sel', j === i)));
      onPick(i);
    });
    el.appendChild(b);
  });
}
buildClsButtons($('clsBtns'), () => {});
buildClsButtons($('deathClsBtns'), (i) => ws?.readyState === 1 && ws.send(JSON.stringify({ t: 'cls', cls: i })));

// ============ Renderer / scéna ============
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2));
const FOG = 0xa9b8a0;
const scene = new THREE.Scene();
scene.background = new THREE.Color(FOG);
scene.fog = new THREE.FogExp2(FOG, 0.0085);
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 420);
camera.rotation.order = 'YXZ';
scene.add(camera);
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();
scene.add(new THREE.HemisphereLight(0xdfeaff, 0x44552a, 0.85));
const sun = new THREE.DirectionalLight(0xfff0cc, 1.0);
sun.position.set(80, 120, 40);
scene.add(sun);

const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const boxMesh = Mo.box;

// ---- terén ----
const flagMats = [];
function buildWorld() {
  const geo = new THREE.PlaneGeometry(400, 400, 160, 160);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const dirtZones = [...M.POINTS.map((p) => [p.x, p.z, 17]), ...M.SPAWNS.map((s) => [s.x, s.z, 22])];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = M.heightAt(x, z);
    pos.setY(i, h);
    const n = (Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
    let r, g, b;
    if (h < -0.4) { r = 0.3; g = 0.27; b = 0.17; }
    else if (h < 0.7) { r = 0.33; g = 0.45; b = 0.17; }
    else { const t = Math.min(1, (h - 0.7) / 6); r = 0.17 + t * 0.14; g = 0.33 + t * 0.1; b = 0.11 + t * 0.04; }
    for (const [zx, zz, zr] of dirtZones) {
      const d = Math.hypot(x - zx, z - zz);
      if (d < zr) { const k = 1 - d / zr; r += (0.45 - r) * k; g += (0.36 - g) * k; b += (0.22 - b) * k; }
    }
    const j = n * 0.04;
    col[i * 3] = r + j; col[i * 3 + 1] = g + j; col[i * 3 + 2] = b + j * 0.5;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  scene.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })));
  const water = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x5a7a5a, transparent: true, opacity: 0.72 }));
  water.rotation.x = -Math.PI / 2; water.position.y = M.WATER_Y; scene.add(water);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), mat(0x2f4a22));
  far.rotation.x = -Math.PI / 2; far.position.y = -3.5; scene.add(far);

  const n = M.TREES.length;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.3, 1, 5).translate(0, 0.5, 0), mat(0x5b4426), n);
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff), n * 2);
  const o = new THREE.Object3D(); const c = new THREE.Color();
  M.TREES.forEach((t, i) => {
    o.position.set(t.x, t.y - 0.2, t.z); o.rotation.set(0, t.v * 6, 0); o.scale.set(1, t.h * 0.7, 1); o.updateMatrix(); trunk.setMatrixAt(i, o.matrix);
    const s = 2.2 + t.v * 1.6;
    o.position.set(t.x, t.y + t.h * 0.62, t.z); o.scale.set(s, s * 0.7, s); o.updateMatrix(); crown.setMatrixAt(i * 2, o.matrix);
    c.setRGB(0.1 + t.v * 0.1, 0.28 + t.v * 0.18, 0.08 + t.v * 0.05); crown.setColorAt(i * 2, c);
    o.position.set(t.x + 0.4, t.y + t.h * 0.88, t.z - 0.3); o.scale.set(s * 0.65, s * 0.5, s * 0.65); o.updateMatrix(); crown.setMatrixAt(i * 2 + 1, o.matrix);
    c.setRGB(0.14 + t.v * 0.08, 0.34 + t.v * 0.15, 0.1); crown.setColorAt(i * 2 + 1, c);
  });
  scene.add(trunk, crown);

  for (const b of M.BOXES) {
    if (b.kind === 'hut') {
      scene.add(boxMesh(b.hx * 2, b.h, b.hz * 2, 0x8a6a3c, b.x, b.y0 + b.h / 2, b.z));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(b.hx, b.hz) * 1.55, 2, 4), mat(0x6b5a2a));
      roof.rotation.y = Math.PI / 4; roof.position.set(b.x, b.y0 + b.h + 1, b.z); scene.add(roof);
    } else scene.add(boxMesh(b.hx * 2, b.h, b.hz * 2, 0x9b8f6a, b.x, b.y0 + b.h / 2, b.z));
  }
  M.POINTS.forEach((p) => {
    const y = M.heightAt(p.x, p.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 7, 6), mat(0x999999)); pole.position.set(p.x, y + 3.5, p.z); scene.add(pole);
    const fm = new THREE.MeshBasicMaterial({ color: 0xcccccc, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), fm); flag.position.set(p.x + 1.2, y + 6.2, p.z); scene.add(flag);
    const rm = new THREE.MeshBasicMaterial({ color: 0xcccccc, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(p.r - 0.5, p.r, 48), rm); ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, y + 0.15, p.z); scene.add(ring);
    flagMats.push([fm, rm]);
  });
}
buildWorld();

// ============ Vojaci ============
function buildSoldier(team) {
  const g = new THREE.Group();
  const uni = team === 0 ? 0x4b5e2f : 0x9a8f5a, pants = team === 0 ? 0x3e4d27 : 0x7d7448;
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.13, 0.85, 0); legR.position.set(0.13, 0.85, 0);
  legL.add(boxMesh(0.2, 0.85, 0.24, pants, 0, -0.42, 0)); legR.add(boxMesh(0.2, 0.85, 0.24, pants, 0, -0.42, 0));
  legL.add(boxMesh(0.22, 0.14, 0.3, 0x2a2118, 0, -0.84, -0.03)); legR.add(boxMesh(0.22, 0.14, 0.3, 0x2a2118, 0, -0.84, -0.03));
  g.add(legL, legR);
  g.add(boxMesh(0.52, 0.62, 0.3, uni, 0, 1.17, 0));
  g.add(boxMesh(0.54, 0.1, 0.32, 0x3a3020, 0, 0.88, 0));
  g.add(boxMesh(0.4, 0.5, 0.14, team === 0 ? 0x3f4a28 : 0x6f6a45, 0, 1.2, 0.2));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), mat(0xd9a77a)); head.position.y = 1.62; g.add(head);
  if (team === 0) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x3b4a22)); h.position.y = 1.65; g.add(h);
  } else {
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 8), mat(0xc8b980)); h.position.y = 1.76; g.add(h);
    g.add(boxMesh(0.06, 0.06, 0.02, 0xdd2222, 0, 1.7, -0.19));
  }
  const gunSlot = new THREE.Group(); gunSlot.position.set(0.14, 1.22, -0.2); g.add(gunSlot);
  const armL = boxMesh(0.14, 0.55, 0.16, uni, -0.34, 1.2, -0.2); armL.rotation.x = -1.2; g.add(armL);
  const armR = boxMesh(0.14, 0.55, 0.16, uni, 0.34, 1.2, -0.2); armR.rotation.x = -1.2; g.add(armR);
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  flash.position.set(0.14, 1.22, -1.1); flash.visible = false; g.add(flash);
  return { g, legL, legR, flash, gunSlot, armL, armR };
}
function setSoldierGun(s, wid) {
  s.gunSlot.clear(); s.wid = wid;
  if (!wid) return;
  const gun = Mo.makeGun(wid); const Wp = WEAPONS[wid];
  gun.position.z = -0.02 - 0.35 * (Wp?.len || 0.8);
  s.gunSlot.add(gun);
}
function nameSprite(text, color) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const x = cv.getContext('2d'); x.font = 'bold 34px sans-serif'; x.textAlign = 'center';
  x.lineWidth = 6; x.strokeStyle = '#000'; x.strokeText(text, 128, 44); x.fillStyle = color; x.fillText(text, 128, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, fog: false }));
  s.scale.set(2.4, 0.6, 1); s.position.y = 2.15; return s;
}

// ============ Stav ============
const input = { mx: 0, my: 0, fire: false, fireEdge: false, jump: false, reload: false, sprint: false, up: false, down: false, lookDX: 0, lookDY: 0 };
const me = {
  id: 0, team: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, hp: 100, alive: false,
  weapon: 'm16', primary: 'm16', ammo: {}, cool: 0, reloadT: 0, onGround: true, bob: 0, kick: 0, flashT: 0, nades: 2, zoom: false,
  seat: null,
};
const roster = new Map();
const remotes = new Map();
const vehs = new Map();
const seatOf = new Map();
const nadeObjs = new Map();
let mode = 'menu', over = null, tickets = [150, 150], pts = [[-1, 0], [-1, 0], [-1, 0]];
let sens = 0.005, deathT = 0, lastSend = 0, lastVSend = 0, hitT = 0, dmgA = 0, scoreOn = false, shake = 0;
const W = () => WEAPONS[me.weapon];
const ammoOf = (id) => (me.ammo[id] ??= WEAPONS[id].mag);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const angLerp = (a, b, k) => a + angDiff(a, b) * k;
const turnTo = (a, b, step) => a + Math.max(-step, Math.min(step, angDiff(a, b)));
const viewDir = (yaw, pitch) => new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

// ============ Viewmodel ============
const gunRoot = new THREE.Group();
let gunFlash = null;
camera.add(gunRoot);
function buildViewGun() {
  gunRoot.clear();
  const wp = W(); const g = Mo.makeGun(me.weapon, true);
  const sc = VIEW_SCALE[me.weapon] || 0.8;
  g.scale.setScalar(sc);
  g.position.set(0, 0, -0.2 - 0.35 * wp.len * sc);
  gunRoot.add(g);
  gunFlash = new THREE.Mesh(new THREE.PlaneGeometry(0.3 / sc, 0.3 / sc), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  gunFlash.position.set(0, 0.02, -wp.len * 0.65 - 0.06); gunFlash.visible = false; g.add(gunFlash);
  gunRoot.position.set(0.14, -0.16, 0);
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.2), new THREE.MeshLambertMaterial({ color: 0xc89a70, fog: false }));
  hand.position.set(0, -0.07, -0.2 - 0.12 * wp.len * sc); gunRoot.add(hand);
}

// ============ Zvuk ============
let actx = null, noiseBuf = null, engine = null;
function initAudio() {
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.7, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  } catch { actx = null; }
}
function playNoise(vol, freq, rate = 1) {
  if (!actx || vol < 0.02) return;
  const s = actx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = rate;
  const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = actx.createGain(); g.gain.value = Math.min(1, vol) * 0.7;
  s.connect(f); f.connect(g); g.connect(actx.destination); s.start();
}
function playShot(vol, wid) { playNoise(vol, wid === 'mg' ? 1500 : wid === 'sniper' ? 900 : wid === 'pistol' ? 3000 : 2000, wid === 'sniper' ? 0.6 : 1); }
function beep(freq, dur, vol = 0.15) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain();
  o.frequency.value = freq; g.gain.value = vol; g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
}
function engineSound(type, speed01) {
  if (!actx) return;
  if (!engine) {
    const o = actx.createOscillator(), g = actx.createGain(), f = actx.createBiquadFilter();
    o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 400; g.gain.value = 0;
    o.connect(f); f.connect(g); g.connect(actx.destination); o.start(); engine = { o, g, f };
  }
  if (type < 0) { engine.g.gain.value = 0; return; }
  const base = type === 1 ? 38 : type === 2 ? 30 : 48;
  engine.o.frequency.value = base + speed01 * (type === 1 ? 24 : 60);
  engine.g.gain.value = 0.07 + speed01 * 0.05;
}

// ============ Efekty ============
const fx = [];
const tracers = [];
const tracerGeo = new THREE.BoxGeometry(0.03, 0.03, 1);
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.8, fog: false });
function addTracer(a, b) {
  const len = a.distanceTo(b); if (len < 1) return;
  const m = new THREE.Mesh(tracerGeo, tracerMat);
  m.position.copy(a).lerp(b, 0.5); m.scale.z = len; m.lookAt(b);
  m.userData.life = 0.06; scene.add(m); tracers.push(m);
}
const boomGeo = new THREE.SphereGeometry(1, 10, 8);
function addBoom(x, y, z, r, big) {
  const m = new THREE.Mesh(boomGeo, new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.95, depthWrite: false }));
  m.position.set(x, y, z); scene.add(m); fx.push({ m, life: 0.45, max: 0.45, kind: 'fire', r: r * (big ? 1 : 0.8) });
  const n = big ? 10 : 6;
  for (let i = 0; i < n; i++) {
    const s = new THREE.Mesh(boomGeo, new THREE.MeshBasicMaterial({ color: 0x2a2a2a, transparent: true, opacity: 0.7, depthWrite: false }));
    s.position.set(x + (Math.random() - 0.5) * r * 0.8, y + Math.random() * 1.5, z + (Math.random() - 0.5) * r * 0.8);
    scene.add(s); fx.push({ m: s, life: 1.4 + Math.random() * 0.8, max: 2, kind: 'smoke', r: 1 + Math.random() * r * 0.35, vy: 2 + Math.random() * 2 });
  }
}
function smokePuff(x, y, z, fire) {
  const s = new THREE.Mesh(boomGeo, new THREE.MeshBasicMaterial({ color: fire ? 0xff7a20 : 0x222222, transparent: true, opacity: fire ? 0.8 : 0.55, depthWrite: false }));
  s.position.set(x + (Math.random() - 0.5), y, z + (Math.random() - 0.5)); scene.add(s);
  fx.push({ m: s, life: fire ? 0.5 : 1.8, max: fire ? 0.5 : 1.8, kind: 'smoke', r: fire ? 0.8 : 1.6, vy: fire ? 2.5 : 3.5 });
}
function updateFx(dt) {
  for (let i = tracers.length - 1; i >= 0; i--) { const t = tracers[i]; t.userData.life -= dt; if (t.userData.life <= 0) { scene.remove(t); tracers.splice(i, 1); } }
  for (let i = fx.length - 1; i >= 0; i--) {
    const e = fx[i]; e.life -= dt;
    const k = 1 - e.life / e.max;
    if (e.kind === 'fire') { e.m.scale.setScalar(0.5 + e.r * Math.min(1, k * 2.2)); e.m.material.opacity = Math.max(0, 0.95 * (1 - k)); }
    else { e.m.scale.setScalar(0.5 + e.r * k * 1.5); e.m.position.y += e.vy * dt; e.m.material.opacity = Math.max(0, 0.65 * (1 - k)); }
    if (e.life <= 0) { scene.remove(e.m); e.m.material.dispose(); fx.splice(i, 1); }
  }
}

// ============ Granáty (vizuál) ============
const nadeGeo = new THREE.SphereGeometry(0.07, 6, 5);
function spawnNade(m) {
  const mesh = new THREE.Mesh(nadeGeo, mat(0x2e3a1e)); mesh.position.set(m.x, m.y, m.z); scene.add(mesh);
  nadeObjs.set(m.id, { mesh, v: new THREE.Vector3(m.vx, m.vy, m.vz) });
}
function stepNades(dt) {
  for (const n of nadeObjs.values()) {
    n.v.y -= 18 * dt; n.mesh.position.addScaledVector(n.v, dt);
    const g = M.heightAt(n.mesh.position.x, n.mesh.position.z);
    if (n.mesh.position.y < g + 0.1) { n.mesh.position.y = g + 0.1; n.v.y = -n.v.y * 0.35; n.v.x *= 0.6; n.v.z *= 0.6; if (Math.abs(n.v.y) < 1) n.v.y = 0; }
  }
}

// ============ Vozidlá ============
const makeVehModel = (type, team) => [Mo.buildJeep, Mo.buildHuey, Mo.buildTank][type](team);
function ensureVeh(e) {
  const [id, type, team, x, y, z, yaw, pitch, roll, hp, tyaw, tpitch, seats] = e;
  let v = vehs.get(id);
  if (v && (v.team !== team || v.rebuild)) { scene.remove(v.g); vehs.delete(id); v = null; }
  if (!v) {
    const g = makeVehModel(type, team); scene.add(g);
    g.rotation.order = 'YXZ';
    v = { id, type, team, g, p: new THREE.Vector3(x, y, z), yaw, pitch, roll, tyaw, tpitch, hp, seats, dead: false, speed: 0, steer: 0, last: new THREE.Vector3(x, y, z), rotor: 0, smokeT: 0, def: VEHICLES[type], vx: 0, vz: 0, vy: 0, sim: false, wrecked: false, dist: 0, flashT: 0 };
    v.tx = x; v.ty = y; v.tz = z; v.tyawT = tyaw; v.yawT = yaw; v.pitchT = pitch; v.rollT = roll; v.tpitchT = tpitch;
    vehs.set(id, v);
  }
  return v;
}
function onVehState(list) {
  seatOf.clear();
  let mine = null;
  for (const e of list) {
    const v = ensureVeh(e);
    const [, , , x, y, z, yaw, pitch, roll, hp, tyaw, tpitch, seats, dead] = e;
    v.hp = hp; v.seats = seats; v.dead = !!dead;
    seats.forEach((pid, s) => { if (pid) { seatOf.set(pid, { v: v.id, s }); if (pid === me.id) mine = { v: v.id, s }; } });
    if (!v.sim) { v.tx = x; v.ty = y; v.tz = z; v.yawT = yaw; v.pitchT = pitch; v.rollT = roll; v.tyawT = tyaw; v.tpitchT = tpitch; }
  }
  const was = me.seat;
  me.seat = mine;
  if (mine && (!was || was.v !== mine.v)) onEnterVehicle(vehs.get(mine.v));
  if (!mine && was) onLeaveVehicle(vehs.get(was.v));
  if (mine && was && was.v === mine.v && was.s !== mine.s) { const v = vehs.get(mine.v); if (v) { v.sim = mine.s === 0; if (v.sim) simInit(v); } }
}
function simInit(v) { v.speed = 0; v.vx = v.vz = v.vy = 0; v.sim = true; }
function onEnterVehicle(v) {
  if (!v) return;
  me.zoom = false; input.fire = false;
  if (me.seat.s === 0) simInit(v);
  me.yaw = v.yaw; me.pitch = -0.15;
}
function onLeaveVehicle(v) {
  if (v) v.sim = false;
  engineSound(-1, 0);
}

function driveVehicle(v, dt) {
  const type = v.type;
  let mx = input.mx, my = input.my;
  if (!isTouch) { mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); my = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0); }
  const px = v.p.x, pz = v.p.z;
  if (type === 0 || type === 2) {
    const maxF = type === 0 ? 21 : 8.5, maxR = type === 0 ? 7 : 4, acc = type === 0 ? 14 : 6;
    const ground = M.heightAt(v.p.x, v.p.z);
    const inWater = ground < M.WATER_Y - 0.25;
    if (my > 0.05) v.speed += my * acc * dt; else if (my < -0.05) v.speed += my * (v.speed > 0 ? acc * 1.6 : acc * 0.8) * dt;
    else v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), 5 * dt);
    v.speed -= v.speed * (inWater ? 1.6 : 0.12) * dt;
    const lim = inWater ? 0.4 : 1;
    v.speed = Math.max(-maxR * lim, Math.min(maxF * lim, v.speed));
    const turn = type === 0 ? 1.5 * Math.max(-1, Math.min(1, v.speed / 4)) : 1.0 * (Math.abs(v.speed) > 0.3 ? Math.sign(v.speed || 1) : 1);
    v.yaw -= mx * turn * dt; v.steer = mx;
    const nx = v.p.x + -Math.sin(v.yaw) * v.speed * dt, nz = v.p.z + -Math.cos(v.yaw) * v.speed * dt;
    const c = M.collide(nx, nz, v.def.radius, !v.def.tree);
    if (Math.hypot(c.x - nx, c.z - nz) > 0.03) v.speed *= 0.5;
    v.p.x = Math.max(-M.HALF + 4, Math.min(M.HALF - 4, c.x)); v.p.z = Math.max(-M.HALF + 4, Math.min(M.HALF - 4, c.z));
    const gx = -Math.sin(v.yaw), gz = -Math.cos(v.yaw), rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw), L = type === 0 ? 1.4 : 2.6, Wd = type === 0 ? 0.8 : 1.5;
    const hf = M.heightAt(v.p.x + gx * L, v.p.z + gz * L), hb = M.heightAt(v.p.x - gx * L, v.p.z - gz * L);
    const hr = M.heightAt(v.p.x + rx * Wd, v.p.z + rz * Wd), hl = M.heightAt(v.p.x - rx * Wd, v.p.z - rz * Wd);
    v.pitch += (Math.atan2(hf - hb, L * 2) - v.pitch) * Math.min(1, dt * 8); v.roll += (Math.atan2(hr - hl, Wd * 2) - v.roll) * Math.min(1, dt * 8);
    v.p.y = Math.max(M.heightAt(v.p.x, v.p.z), M.WATER_Y - 0.5);
    if (type === 2) { v.tyaw = turnTo(v.tyaw, me.yaw, 1.3 * dt); v.tpitch = Math.max(-0.12, Math.min(0.5, me.pitch + 0.1)); }
  } else {
    const up = (input.up || keys.Space ? 1 : 0) - (input.down || keys.KeyC ? 1 : 0);
    v.yaw = turnTo(v.yaw, me.yaw, 1.7 * dt);
    const fx2 = -Math.sin(v.yaw), fz2 = -Math.cos(v.yaw), rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw);
    v.vx += (fx2 * my * 28 + rx * mx * 15 - v.vx) * Math.min(1, dt * 1.1); v.vz += (fz2 * my * 28 + rz * mx * 15 - v.vz) * Math.min(1, dt * 1.1);
    v.vy += (up * 9 - v.vy) * Math.min(1, dt * 2.2);
    v.p.x = Math.max(-M.HALF + 4, Math.min(M.HALF - 4, v.p.x + v.vx * dt)); v.p.z = Math.max(-M.HALF + 4, Math.min(M.HALF - 4, v.p.z + v.vz * dt));
    const g = M.heightAt(v.p.x, v.p.z);
    v.p.y = Math.max(g + 0.15, Math.min(140, v.p.y + v.vy * dt));
    if (v.p.y <= g + 0.2) { v.vx *= 0.9; v.vz *= 0.9; }
    v.pitch += (-my * 0.2 - v.pitch) * Math.min(1, dt * 3); v.roll += (-mx * 0.25 - v.roll) * Math.min(1, dt * 3);
    v.speed = Math.hypot(v.vx, v.vz);
  }
  v.dist = (v.p.x - px) * -Math.sin(v.yaw) + (v.p.z - pz) * -Math.cos(v.yaw);
}
function sendVeh(now, v) {
  if (now - lastVSend < 50) return; lastVSend = now;
  const r = (n) => Math.round(n * 100) / 100;
  ws.send(JSON.stringify({ t: 'veh', x: r(v.p.x), y: r(v.p.y), z: r(v.p.z), yaw: r(v.yaw), pitch: r(v.pitch), roll: r(v.roll), ty: r(v.tyaw), tp: r(v.tpitch) }));
}

const tmpV = new THREE.Vector3();
function updateVehicles(dt) {
  const k = 1 - Math.exp(-dt * 12);
  for (const v of vehs.values()) {
    if (!v.sim) {
      v.p.x += (v.tx - v.p.x) * k; v.p.y += (v.ty - v.p.y) * k; v.p.z += (v.tz - v.p.z) * k;
      v.yaw = angLerp(v.yaw, v.yawT, k); v.pitch += (v.pitchT - v.pitch) * k; v.roll += (v.rollT - v.roll) * k;
      v.tyaw = angLerp(v.tyaw, v.tyawT, k); v.tpitch += (v.tpitchT - v.tpitch) * k;
      v.dist = (v.p.x - v.last.x) * -Math.sin(v.yaw) + (v.p.z - v.last.z) * -Math.cos(v.yaw);
      v.speed = Math.hypot(v.p.x - v.last.x, v.p.z - v.last.z) / Math.max(dt, 0.001);
      v.steer += (angDiff(v.yaw, v.yawT) * 3 - v.steer) * 0.2;
    }
    v.last.copy(v.p);
    const g = v.g;
    g.position.copy(v.p); g.rotation.set(v.pitch, v.yaw, v.roll);
    const ud = g.userData;
    if (v.dead) {
      if (!v.wrecked) { Mo.wreck(g); v.wrecked = true; }
      v.smokeT -= dt; if (v.smokeT <= 0) { v.smokeT = 0.18; smokePuff(v.p.x, v.p.y + 1.5, v.p.z, false); if (Math.random() < 0.5) smokePuff(v.p.x, v.p.y + 1.2, v.p.z, true); }
      continue;
    }
    if (v.type === 0) {
      for (const w of ud.wheels) w.rotation.x -= v.dist / ud.wheelR;
      for (const f of ud.front) f.rotation.y = -Math.max(-0.5, Math.min(0.5, v.steer * 0.5));
    } else if (v.type === 1) {
      const target = v.seats[0] > 0 ? 1 : 0; v.rotor += (target - v.rotor) * Math.min(1, dt * 0.6);
      ud.rotor.rotation.y += v.rotor * 38 * dt; ud.trot.rotation.x += v.rotor * 50 * dt;
      ud.disc.material.opacity = Math.max(0, v.rotor - 0.25) * 0.2;
    } else if (v.type === 2 && ud.turret) ud.turret.rotation.y = ud.turretBase + (v.tyaw - v.yaw);
    if (ud.mgs) for (const [si, mg] of Object.entries(ud.mgs)) {
      const pid = v.seats[Number(si)];
      if (mg.userData.flash) mg.userData.flash.visible = v.flashT > 0 && Number(si) === v.flashSeat;
      if (!pid) continue;
      let yaw, pitch;
      if (pid === me.id) { yaw = me.yaw; pitch = me.pitch; } else { const r = remotes.get(pid); if (!r) continue; yaw = r.tyaw ?? r.yaw; pitch = r.pitch ?? 0; }
      mg.rotation.y = angDiff(v.yaw, yaw); mg.userData.pivot.rotation.x = Math.max(-0.5, Math.min(0.9, pitch));
    }
    if (v.flashT > 0) v.flashT -= dt;
  }
}

// ============ Sieť ============
function connect() {
  const name = $('name').value.trim();
  localStorage.setItem('vs_name', name); localStorage.setItem('vs_sens', $('sens').value);
  sens = 0.0011 * Number($('sens').value) * (isTouch ? 1 : 0.5);
  $('status').textContent = 'Pripájam sa…'; $('play').disabled = true;
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, cls }));
  ws.onmessage = (e) => onMsg(JSON.parse(e.data));
  ws.onclose = () => {
    if (mode === 'play') { mode = 'menu'; showMenu('Spojenie so serverom sa prerušilo.'); }
    else { $('status').textContent = 'Nepodarilo sa pripojiť k serveru.'; $('play').disabled = false; }
  };
}
function showMenu(msg) {
  $('menu').style.display = 'flex'; $('play').disabled = false; $('status').textContent = msg || '';
  document.body.classList.remove('playing'); $('deathCls').style.display = 'none';
  engineSound(-1, 0);
  if (document.pointerLockElement) document.exitPointerLock();
}
function setWeapon(id) {
  me.weapon = id; me.reloadT = 0; me.cool = 0.15; me.zoom = false;
  buildViewGun(); updateButtons();
}
function onMsg(m) {
  switch (m.t) {
    case 'welcome':
      me.id = m.id; me.team = m.team; mode = 'play';
      $('menu').style.display = 'none'; document.body.classList.add('playing');
      if (isTouch && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
      }
      break;
    case 'roster':
      roster.clear();
      for (const [id, name, team, kills, deaths, bot, wid] of m.list) roster.set(id, { name, team, kills, deaths, bot, wid });
      for (const [id, r] of remotes) if (!roster.has(id)) { scene.remove(r.g); remotes.delete(id); }
      for (const [id, r] of remotes) { const ro = roster.get(id); if (ro && r.wid !== ro.wid) setSoldierGun(r, ro.wid); }
      break;
    case 'spawn':
      me.x = m.x; me.y = m.y; me.z = m.z; me.yaw = m.yaw; me.pitch = 0; me.vx = me.vz = me.vy = 0;
      me.hp = 100; me.alive = true; me.primary = m.w; me.nades = m.n ?? 2; me.ammo = {}; me.seat = null; me.reloadT = 0;
      $('msg').innerHTML = ''; $('killmsg').style.opacity = 0; $('deathCls').style.display = 'none';
      $('teamlbl').innerHTML = `<b style="color:${TEAM_COL[me.team]}">${TEAM_NAME[me.team]}</b> · ${CLASSES.find((c) => c.pick(me.team) === m.w)?.name || ''}`;
      setWeapon(m.w);
      break;
    case 'tp': me.x = m.x; me.y = m.y; me.z = m.z; me.vx = me.vz = me.vy = 0; me.onGround = false; buildViewGun(); break;
    case 'fix': me.x = m.x; me.z = m.z; break;
    case 's': onState(m); break;
    case 'shot': onShot(m); break;
    case 'nade': spawnNade(m); break;
    case 'nades': me.nades = m.n; break;
    case 'boom': {
      addBoom(m.x, m.y, m.z, m.r, m.big);
      if (m.g) { const n = nadeObjs.get(m.g); if (n) { scene.remove(n.mesh); nadeObjs.delete(m.g); } }
      const d = Math.hypot(m.x - camera.position.x, m.y - camera.position.y, m.z - camera.position.z);
      playNoise((m.big ? 1.2 : 0.9) / (1 + d / 25), 500, 0.5);
      if (d < 30) shake = Math.max(shake, (m.big ? 0.5 : 0.3) * (1 - d / 30));
      break;
    }
    case 'vreset': { const v = vehs.get(m.id); if (v) v.rebuild = true; break; }
    case 'hit': {
      const h = $('hitm'); h.className = 'hud' + (m.head ? ' head' : ''); h.style.opacity = 1; hitT = 0.18;
      beep(m.veh ? 500 : m.head ? 1400 : 900, 0.07);
      if (m.kill) { const k = $('killmsg'); k.textContent = m.head ? 'HEADSHOT!' : 'ZABITÝ'; k.style.opacity = 1; setTimeout(() => (k.style.opacity = 0), 1100); }
      break;
    }
    case 'dmg': me.hp = m.hp; dmgA = 1; break;
    case 'kill': {
      const k = roster.get(m.k), v = roster.get(m.v);
      if (k && v) {
        const f = document.createElement('div');
        f.innerHTML = `<span style="color:${TEAM_COL[k.team]}">${k.name}</span> ${m.w ? `<small>[${m.w}]</small> ` : ''}${m.head ? '🎯' : '›'} <span style="color:${TEAM_COL[v.team]}">${v.name}</span>`;
        $('feed').appendChild(f); $('feed').appendChild(document.createElement('br'));
        setTimeout(() => { f.nextSibling?.remove(); f.remove(); }, 5000);
        while ($('feed').children.length > 10) $('feed').firstChild.remove();
      }
      if (m.v === me.id) {
        me.alive = false; deathT = 0; input.fire = false; me.zoom = false;
        $('msg').innerHTML = `Padol si<small>${k ? 'Zabil ťa ' + k.name : ''} · vyber triedu na ďalší život</small>`;
        $('deathCls').style.display = 'block';
      }
      break;
    }
    case 'over': over = m.w; $('msg').innerHTML = `${TEAM_NAME[m.w]} vyhráva!<small>Nové kolo začne o 12 s</small>`; scoreOn = true; renderScore(); break;
    case 'reset': over = null; $('msg').innerHTML = ''; scoreOn = false; $('score').style.display = 'none'; break;
  }
}
function onState(m) {
  tickets = m.tk; pts = m.pts;
  if (m.v) onVehState(m.v);
  for (const e of m.p) {
    const [id, x, y, z, yaw, pitch, hp, alive] = e;
    if (id === me.id) { if (!alive && me.alive) me.alive = false; if (alive) me.hp = hp; continue; }
    const ro = roster.get(id); if (!ro) continue;
    let r = remotes.get(id);
    if (!r) {
      const s = buildSoldier(ro.team);
      r = { ...s, team: ro.team, p: new THREE.Vector3(x, y, z), yaw, pitch, alive, speed: 0, phase: 0, flashT: 0, label: null, wid: null };
      if (ro.team === me.team) { r.label = nameSprite(ro.name, TEAM_COL[ro.team]); s.g.add(r.label); }
      setSoldierGun(r, ro.wid);
      s.g.position.set(x, y, z); scene.add(s.g); remotes.set(id, r);
    }
    r.tx = x; r.ty = y; r.tz = z; r.tyaw = yaw; r.pitch = pitch; r.alive = !!alive;
    if (!r.init) { r.p.set(x, y, z); r.yaw = yaw; r.init = true; }
  }
}
function onShot(m) {
  const a = new THREE.Vector3(...m.o), b = new THREE.Vector3(...m.e);
  const d = a.distanceTo(camera.position);
  const seat = seatOf.get(m.id);
  if (m.w === 'cannon') { addBoom(a.x, a.y, a.z, 2.2, 0); playNoise(1 / (1 + d / 40), 700, 0.45); }
  else if (m.id !== me.id) { addTracer(a, b); playShot(1 / (1 + d / 12), m.w); }
  if (m.w === 'mg' && seat) { const v = vehs.get(seat.v); if (v) { v.flashT = 0.05; v.flashSeat = seat.s; } }
  const r = remotes.get(m.id); if (r) r.flashT = 0.05;
}

// ============ Ovládanie ============
const keys = {};
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'KeyR') input.reload = true;
  if (e.code === 'Space') { input.jump = true; e.preventDefault(); }
  if (e.code === 'Tab') { e.preventDefault(); scoreOn = true; renderScore(); }
  if (mode !== 'play') return;
  if (e.code === 'KeyF') action('enter');
  if (e.code === 'KeyV') action('seat');
  if (e.code === 'KeyG') action('gren');
  if (e.code === 'Digit1' && !me.seat) setWeapon(me.primary);
  if (e.code === 'Digit2' && !me.seat) setWeapon('pistol');
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'Tab' && !over) { scoreOn = false; $('score').style.display = 'none'; } });
const canvas = $('c');
canvas.addEventListener('click', () => { if (!isTouch && mode === 'play') canvas.requestPointerLock?.(); });
document.addEventListener('mousemove', (e) => { if (document.pointerLockElement) { input.lookDX += e.movementX; input.lookDY += e.movementY; } });
document.addEventListener('mousedown', (e) => {
  if (isTouch || !document.pointerLockElement) return;
  if (e.button === 0) { input.fire = true; input.fireEdge = true; }
  if (e.button === 2) action('zoom');
});
document.addEventListener('mouseup', (e) => { if (e.button === 0) input.fire = false; });

function action(a) {
  if (mode !== 'play' || !me.alive || ws?.readyState !== 1) return;
  if (a === 'enter') ws.send(JSON.stringify({ t: me.seat ? 'exit' : 'enter' }));
  else if (a === 'seat') { if (me.seat) ws.send(JSON.stringify({ t: 'seat' })); }
  else if (a === 'gren') {
    if (me.seat || me.nades <= 0) return;
    const d = viewDir(me.yaw, me.pitch);
    ws.send(JSON.stringify({ t: 'nade', d: [d.x, d.y, d.z] }));
  } else if (a === 'swap') { if (!me.seat) setWeapon(me.weapon === 'pistol' ? me.primary : 'pistol'); }
  else if (a === 'zoom') { if (!me.seat && W().zoom) me.zoom = !me.zoom; }
}

const touches = new Map();
const joyBase = $('joyBase'), joyKnob = $('joyKnob');
document.addEventListener('touchstart', (e) => {
  if (mode !== 'play') return;
  if ([...e.changedTouches].some((t) => t.target.closest?.('.ui'))) return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    const btn = t.target.closest?.('[data-btn]')?.dataset.btn;
    if (btn === 'fire') { touches.set(t.identifier, { role: 'fire', x: t.clientX, y: t.clientY }); input.fire = true; input.fireEdge = true; t.target.closest('.tb').classList.add('on'); }
    else if (btn === 'up' || btn === 'down') { touches.set(t.identifier, { role: 'hold', k: btn }); input[btn] = true; }
    else if (btn === 'jump') input.jump = true;
    else if (btn === 'reload') input.reload = true;
    else if (btn === 'score') { scoreOn = !scoreOn; if (scoreOn) renderScore(); else $('score').style.display = 'none'; }
    else if (btn) action(btn);
    else if (t.clientX < window.innerWidth * 0.42) {
      if ([...touches.values()].some((v) => v.role === 'move')) continue;
      touches.set(t.identifier, { role: 'move', ox: t.clientX, oy: t.clientY });
      joyBase.style.display = 'block'; joyBase.style.left = t.clientX + 'px'; joyBase.style.top = t.clientY + 'px';
    } else touches.set(t.identifier, { role: 'look', x: t.clientX, y: t.clientY });
  }
}, { passive: false });
document.addEventListener('touchmove', (e) => {
  if (mode !== 'play') return;
  if ([...e.changedTouches].some((t) => t.target.closest?.('.ui'))) return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    const s = touches.get(t.identifier); if (!s) continue;
    if (s.role === 'move') {
      let dx = t.clientX - s.ox, dy = t.clientY - s.oy; const R = 55, len = Math.hypot(dx, dy);
      if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
      input.mx = dx / R; input.my = -dy / R; input.sprint = len > R * 0.95;
      joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
    } else if (s.role === 'look' || s.role === 'fire') {
      input.lookDX += t.clientX - s.x; input.lookDY += t.clientY - s.y; s.x = t.clientX; s.y = t.clientY;
    }
  }
}, { passive: false });
const endTouch = (e) => {
  for (const t of e.changedTouches) {
    const s = touches.get(t.identifier); if (!s) continue;
    if (s.role === 'move') { input.mx = input.my = 0; input.sprint = false; joyBase.style.display = 'none'; joyKnob.style.transform = ''; }
    if (s.role === 'fire') { input.fire = [...touches.entries()].some(([id, v]) => id !== t.identifier && v.role === 'fire'); document.querySelectorAll('.tb.on').forEach((n) => n.classList.remove('on')); }
    if (s.role === 'hold') input[s.k] = false;
    touches.delete(t.identifier);
  }
};
document.addEventListener('touchend', endTouch); document.addEventListener('touchcancel', endTouch);
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ============ Hráč ============
function nearestEnterable() {
  if (me.seat || !me.alive) return null;
  let best = null, bd = 1e9;
  for (const v of vehs.values()) {
    if (v.dead) continue;
    const d = Math.hypot(v.p.x - me.x, v.p.z - me.z) + Math.abs(v.p.y - me.y) * 0.3;
    const empty = v.seats.every((s) => !s);
    if (d < v.def.enterR && d < bd && (v.team === me.team || empty) && v.seats.some((s) => !s)) { best = v; bd = d; }
  }
  return best;
}
function updateButtons() {
  const seated = !!me.seat, v = seated ? vehs.get(me.seat.v) : null;
  const near = nearestEnterable();
  const show = (id, on) => { $(id).style.display = on ? 'flex' : 'none'; };
  show('bEnter', seated || !!near);
  $('bEnter').textContent = seated ? 'VYSTÚP' : 'NASTÚP';
  show('bSeat', seated && !!v && v.def.seats.length > 1);
  show('bUp', seated && v?.type === 1 && me.seat.s === 0); show('bDown', seated && v?.type === 1 && me.seat.s === 0);
  show('bZoom', !seated && !!W().zoom);
  show('bJump', !seated); show('bRel', !seated); show('bGren', !seated); show('bSwap', !seated);
  const p = $('prompt');
  if (!seated && near && !isTouch) { p.style.display = 'block'; p.textContent = `F – nastúpiť (${near.def.name})`; } else p.style.display = 'none';
  const vb = $('vbox');
  if (seated && v) {
    vb.style.display = 'block';
    vb.innerHTML = `${v.def.name} · ${v.def.seats[me.seat.s].name}<div class="bar"><div style="width:${Math.max(0, (v.hp / v.def.hp) * 100)}%"></div></div>`;
  } else vb.style.display = 'none';
}

function updateMe(dt) {
  me.yaw -= input.lookDX * sens * (me.zoom ? 0.35 : 1); me.pitch -= input.lookDY * sens * (me.zoom ? 0.35 : 1);
  input.lookDX = input.lookDY = 0;
  me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch));
  if (!me.alive) { deathT += dt; return; }
  const sv = me.seat ? vehs.get(me.seat.v) : null;
  if (sv) { updateSeated(dt, sv); return; }

  let mx = input.mx, my = input.my, sprint = input.sprint;
  if (!isTouch) { mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); my = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0); sprint = !!keys.ShiftLeft; }
  const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; }
  const fx2 = -Math.sin(me.yaw), fz2 = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  let speed = sprint && my > 0.3 && !me.zoom ? 8 : 5.2;
  if (me.zoom) speed *= 0.5;
  const ground = M.heightAt(me.x, me.z);
  if (ground < M.WATER_Y + 0.35) speed *= 0.55;
  if (me.reloadT > 0) speed *= 0.9;
  const k = Math.min(1, dt * (me.onGround ? 14 : 3));
  me.vx += ((fx2 * my + rx * mx) * speed - me.vx) * k;
  me.vz += ((fz2 * my + rz * mx) * speed - me.vz) * k;
  const c = M.collide(me.x + me.vx * dt, me.z + me.vz * dt, 0.42);
  me.x = Math.max(-M.HALF + 4, Math.min(M.HALF - 4, c.x)); me.z = Math.max(-M.HALF + 4, Math.min(M.HALF - 4, c.z));
  const g = M.heightAt(me.x, me.z);
  if (input.jump && me.onGround) { me.vy = 7.2; me.onGround = false; }
  input.jump = false;
  me.vy -= 22 * dt; me.y += me.vy * dt;
  if (me.y <= g) { me.y = g; me.vy = 0; me.onGround = true; }
  else if (me.onGround && me.y - g < 0.6 && me.vy <= 0) { me.y = g; me.vy = 0; }
  else if (me.y - g > 0.05) me.onGround = false;
  const moving = Math.hypot(me.vx, me.vz);
  if (me.onGround) me.bob += moving * dt * 1.5;
  weaponLogic(dt, moving);
}
function updateSeated(dt, v) {
  const seat = v.def.seats[me.seat.s];
  if (me.seat.s === 0) driveVehicle(v, dt);
  const sw = seatWorld({ x: v.p.x, y: v.p.y, z: v.p.z, yaw: v.yaw }, seat);
  me.x = sw.x; me.y = sw.y - 0.35; me.z = sw.z; me.vx = me.vz = me.vy = 0;
  const ratio = v.type === 1 ? Math.min(1, v.speed / 25) : Math.min(1, Math.abs(v.speed) / (v.type === 0 ? 20 : 8));
  engineSound(v.type, v.type === 1 ? 0.5 + 0.5 * ratio : ratio);
  me.cool -= dt;
  if (seat.role === 'drive') { input.fire = false; input.fireEdge = false; return; }
  vehicleFire(v, seat);
}
function aimTarget() {
  const d = viewDir(me.yaw, me.pitch);
  const cp = camera.position;
  const t = Math.min(M.rayBlocked(cp.x, cp.y, cp.z, d.x, d.y, d.z, 220), 220);
  return new THREE.Vector3(cp.x + d.x * t, cp.y + d.y * t, cp.z + d.z * t);
}
function vehicleFire(v, seat) {
  const wid = seat.role === 'mg' ? 'mg' : seat.role === 'cannon' ? 'cannon' : me.primary;
  const Wp = WEAPONS[wid];
  const want = Wp.auto ? input.fire : input.fireEdge;
  input.fireEdge = false;
  if (!want || me.cool > 0) return;
  me.cool = Wp.rof;
  const eye = new THREE.Vector3(me.x, me.y + M.EYE, me.z);
  const T = aimTarget(); const d = T.clone().sub(eye).normalize();
  ws.send(JSON.stringify({ t: 'shoot', w: wid, d: [d.x, d.y, d.z].map((n) => Math.round(n * 10000) / 10000) }));
  playShot(0.8, wid === 'cannon' ? 'sniper' : wid);
  shake = Math.max(shake, wid === 'cannon' ? 0.35 : 0.05);
  if (wid === 'mg') { v.flashT = 0.05; v.flashSeat = me.seat.s; addTracer(eye.clone().addScaledVector(d, 1.2), T); }
}
function weaponLogic(dt, moving) {
  const wp = W();
  me.cool -= dt; me.kick *= Math.pow(0.0005, dt);
  if (me.reloadT > 0) { me.reloadT -= dt; if (me.reloadT <= 0) me.ammo[me.weapon] = wp.mag; }
  if (input.reload && me.reloadT <= 0 && ammoOf(me.weapon) < wp.mag) startReload();
  input.reload = false;
  const want = wp.auto ? input.fire : input.fireEdge;
  input.fireEdge = false;
  if (want && me.cool <= 0 && me.reloadT <= 0) { if (ammoOf(me.weapon) > 0) shoot(moving); else startReload(); }
}
function startReload() { const wp = W(); me.reloadT = wp.reload; me.zoom = false; beep(300, 0.08, 0.1); setTimeout(() => beep(450, 0.06, 0.1), wp.reload * 800); }
function shoot(moving) {
  const wp = W();
  me.cool = wp.rof; me.ammo[me.weapon] = ammoOf(me.weapon) - 1;
  const sp = wp.spread * (me.zoom ? 0.3 : 1) + (wp.pellets > 1 ? 0 : (moving > 1 ? 0.008 : 0) + (me.onGround ? 0 : 0.03));
  const ya = me.yaw + (Math.random() - 0.5) * sp * 2, pa = me.pitch + (Math.random() - 0.5) * sp * 2;
  const d = viewDir(ya, pa);
  ws.send(JSON.stringify({ t: 'shoot', w: me.weapon, d: [d.x, d.y, d.z].map((n) => Math.round(n * 10000) / 10000) }));
  me.pitch += wp.recoil * (0.8 + Math.random() * 0.5); me.yaw += (Math.random() - 0.5) * wp.recoil * 0.7;
  me.kick = 1;
  const o = { x: me.x, y: me.y + M.EYE, z: me.z };
  const t = Math.min(M.rayBlocked(o.x, o.y, o.z, d.x, d.y, d.z, 120), 120);
  const start = new THREE.Vector3(o.x, o.y - 0.15, o.z).add(new THREE.Vector3(Math.cos(me.yaw) * 0.2, 0, -Math.sin(me.yaw) * 0.2));
  if (me.weapon !== 'shotgun') addTracer(start, new THREE.Vector3(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t));
  if (gunFlash) { gunFlash.visible = true; gunFlash.rotation.z = Math.random() * 6; gunFlash.scale.setScalar(0.8 + Math.random() * 0.6); me.flashT = 0.04; }
  playShot(0.9, me.weapon);
  if (ammoOf(me.weapon) === 0) startReload();
}
function sendInput(now) {
  if (!me.alive || !ws || ws.readyState !== 1 || now - lastSend < 50) return;
  lastSend = now;
  const r = (v) => Math.round(v * 100) / 100;
  ws.send(JSON.stringify({ t: 'in', x: r(me.x), y: r(me.y), z: r(me.z), yaw: r(me.yaw), pitch: r(me.pitch) }));
  if (me.seat?.s === 0) { const v = vehs.get(me.seat.v); if (v?.sim) sendVeh(now, v); }
}

// ============ Aktualizácia sveta ============
let selfBody = null, selfTeam = -1;
function seatedPose(r, v, si, yaw) {
  const seat = v.def.seats[si];
  tmpV.set(seat.x, seat.y - 0.4, seat.z); v.g.updateMatrixWorld(); v.g.localToWorld(tmpV);
  r.g.position.copy(tmpV);
  r.g.rotation.set(0, (seat.role === 'mg' || seat.role === 'cannon') ? yaw : v.yaw, 0);
  r.legL.rotation.x = r.legR.rotation.x = -1.35;
}
function updateRemotes(dt) {
  const k = 1 - Math.exp(-dt * 14);
  for (const [id, r] of remotes) {
    if (r.tx === undefined) continue;
    const seat = seatOf.get(id); const v = seat && vehs.get(seat.v);
    if (v && r.alive) {
      r.p.set(r.tx, r.ty, r.tz); r.yaw = angLerp(r.yaw, r.tyaw, k);
      seatedPose(r, v, seat.s, r.yaw);
      r.g.visible = !(v.type === 2 && v.def.seats[seat.s].role === 'cannon');
      if (r.label) r.label.visible = true;
      r.flash.visible = false;
      continue;
    }
    r.g.visible = true;
    const px = r.p.x, pz = r.p.z;
    r.p.x += (r.tx - r.p.x) * k; r.p.y += (r.ty - r.p.y) * k; r.p.z += (r.tz - r.p.z) * k;
    r.yaw = angLerp(r.yaw, r.tyaw, k);
    r.speed += (Math.hypot(r.p.x - px, r.p.z - pz) / Math.max(dt, 0.001) - r.speed) * Math.min(1, dt * 8);
    r.phase += r.speed * dt * 2.1;
    const sw = Math.sin(r.phase) * 0.8 * Math.min(1, r.speed / 4);
    r.legL.rotation.x = sw; r.legR.rotation.x = -sw;
    r.g.position.copy(r.p); r.g.rotation.set(r.alive ? 0 : -Math.PI / 2, r.yaw, 0);
    if (!r.alive) r.g.position.y = r.p.y + 0.15;
    if (r.label) r.label.visible = r.alive;
    r.flash.visible = r.flashT > 0; r.flashT -= dt;
    r.flash.rotation.z = Math.random() * 6;
  }
  const sv = me.seat && vehs.get(me.seat.v);
  if (sv && me.alive && mode === 'play') {
    if (selfTeam !== me.team) { if (selfBody) scene.remove(selfBody.g); selfBody = buildSoldier(me.team); scene.add(selfBody.g); selfTeam = me.team; }
    selfBody.g.visible = sv.def.seats[me.seat.s].role !== 'cannon';
    seatedPose(selfBody, sv, me.seat.s, me.yaw);
    if (selfBody.wid !== me.primary) setSoldierGun(selfBody, me.primary);
  } else if (selfBody) selfBody.g.visible = false;
}
function updateFlags() {
  M.POINTS.forEach((p, i) => {
    const [owner, prog] = pts[i] || [-1, 0];
    const col = owner >= 0 ? TEAM_HEX[owner] : prog > 0.02 ? TEAM_HEX[0] : prog < -0.02 ? TEAM_HEX[1] : 0xcccccc;
    flagMats[i][0].color.setHex(col); flagMats[i][1].color.setHex(col);
    flagMats[i][1].opacity = owner >= 0 ? 0.55 : 0.3 + Math.abs(prog) * 0.2;
  });
}
let cameraT = 0;
function updateCamera(dt) {
  if (mode !== 'play') {
    cameraT += dt * 0.05;
    camera.position.set(Math.cos(cameraT) * 130, 45, Math.sin(cameraT) * 130 + 20);
    camera.rotation.set(-0.3, -cameraT + Math.PI / 2 + 0.2, 0);
    gunRoot.visible = false;
    return;
  }
  const sv = me.seat && me.alive ? vehs.get(me.seat.v) : null;
  const wantFov = sv ? 75 : me.zoom ? 72 / (W().zoom || 1) : 72;
  if (Math.abs(camera.fov - wantFov) > 0.1) { camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 12); camera.updateProjectionMatrix(); }
  $('scope').style.display = me.zoom && !sv ? 'block' : 'none';
  gunRoot.visible = me.alive && !sv && !me.zoom;
  if (sv) {
    const type = sv.type, ay = type === 0 ? 2.1 : type === 1 ? 3.4 : 3.2, dist = type === 0 ? 7.5 : type === 1 ? 15 : 11;
    const d = viewDir(me.yaw, me.pitch);
    let cx = sv.p.x - d.x * dist, cy = sv.p.y + ay - d.y * dist, cz = sv.p.z - d.z * dist;
    cy = Math.max(cy, M.heightAt(cx, cz) + 0.8);
    camera.position.set(cx, cy, cz); camera.rotation.set(me.pitch, me.yaw, 0);
  } else if (me.alive) {
    const bobY = Math.sin(me.bob * 2) * 0.035 * Math.min(1, Math.hypot(me.vx, me.vz) / 4);
    camera.position.set(me.x, me.y + M.EYE + bobY, me.z);
    camera.rotation.set(me.pitch, me.yaw, 0);
  } else {
    const h = Math.max(0.35, M.EYE - deathT * 1.6);
    camera.position.set(me.x, me.y + h, me.z);
    camera.rotation.set(Math.max(-0.5, me.pitch - deathT * 0.3), me.yaw, Math.min(0.9, deathT * 0.8));
  }
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 1.2); }
  const rel = me.reloadT > 0 ? Math.sin((1 - me.reloadT / W().reload) * Math.PI) : 0;
  gunRoot.position.set(0.14 + Math.sin(me.bob) * 0.006, -0.16 + Math.abs(Math.sin(me.bob)) * -0.005 - rel * 0.2, me.kick * 0.05);
  gunRoot.rotation.set(me.kick * 0.05 + rel * 0.6, 0, 0);
  if (gunFlash && me.flashT > 0) { me.flashT -= dt; if (me.flashT <= 0) gunFlash.visible = false; }
}

// ============ HUD ============
const mini = $('mini').getContext('2d');
let hudT = 0;
function updateHud(dt) {
  const wp = W();
  $('hpfill').style.width = Math.max(0, me.hp) + '%';
  $('hpfill').style.background = me.hp > 50 ? '#5bd35b' : me.hp > 25 ? '#e0b030' : '#e04030';
  const sv = me.seat && vehs.get(me.seat.v);
  $('ammo').innerHTML = sv ? `<small>${me.seat.s === 0 && sv.type !== 2 ? 'RIADENIE' : 'ZBRAŇ VOZIDLA'}</small>`
    : me.reloadT > 0 ? '<small>NABÍJAM…</small>' : `${ammoOf(me.weapon)}<small> / ${wp.mag} · ${wp.name}</small>`;
  $('nades').textContent = `💣 ${me.nades}`;
  $('tkUS').textContent = tickets[0]; $('tkNVA').textContent = tickets[1];
  const pe = $('pts').children;
  for (let i = 0; i < 3; i++) {
    const [owner, prog] = pts[i];
    const c = owner >= 0 ? TEAM_COL[owner] : prog > 0.02 ? TEAM_COL[0] : prog < -0.02 ? TEAM_COL[1] : '#888';
    pe[i].style.borderColor = c; pe[i].style.background = owner >= 0 ? c : 'rgba(0,0,0,.5)'; pe[i].style.opacity = owner >= 0 ? 1 : 0.75;
  }
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('hitm').style.opacity = 0; }
  dmgA = Math.max(0, dmgA - dt * 1.2);
  $('dmg').style.opacity = Math.max(dmgA, me.alive && me.hp < 30 ? 0.35 + 0.15 * Math.sin(performance.now() / 150) : 0);
  hudT -= dt; if (hudT <= 0) { hudT = 0.12; updateButtons(); }
  if (scoreOn) renderScore();
  drawMini();
}
function drawMini() {
  const c = mini, R = 0.55;
  c.clearRect(0, 0, 120, 120);
  c.save(); c.beginPath(); c.arc(60, 60, 58, 0, 7); c.clip();
  const cs = Math.cos(me.yaw), sn = Math.sin(me.yaw);
  const toScr = (x, z) => { const dx = x - me.x, dz = z - me.z; return [60 + (dx * cs - dz * sn) * R, 60 + (dx * sn + dz * cs) * R]; };
  c.strokeStyle = 'rgba(90,150,200,.55)'; c.lineWidth = 9 * R * 2; c.beginPath();
  for (let x = me.x - 120; x <= me.x + 120; x += 10) { const [sx, sy] = toScr(x, M.riverZ(x)); x === me.x - 120 ? c.moveTo(sx, sy) : c.lineTo(sx, sy); }
  c.stroke();
  M.POINTS.forEach((p, i) => {
    const [sx, sy] = toScr(p.x, p.z); const [owner] = pts[i];
    c.fillStyle = owner >= 0 ? TEAM_COL[owner] : '#aaa'; c.beginPath(); c.arc(sx, sy, 7, 0, 7); c.fill();
    c.fillStyle = '#000'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.fillText('ABC'[i], sx, sy + 3);
  });
  for (const r of remotes.values()) {
    if (!r.alive || r.team !== me.team) continue;
    const [sx, sy] = toScr(r.p.x, r.p.z); c.fillStyle = TEAM_COL[r.team]; c.beginPath(); c.arc(sx, sy, 2.5, 0, 7); c.fill();
  }
  for (const v of vehs.values()) {
    if (v.dead || v.team !== me.team) continue;
    const [sx, sy] = toScr(v.p.x, v.p.z); c.fillStyle = '#ffd24d'; c.fillRect(sx - 3, sy - 3, 6, 6);
  }
  c.restore();
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(60, 53); c.lineTo(55, 65); c.lineTo(65, 65); c.fill();
}
function renderScore() {
  const list = [...roster.entries()].map(([id, r]) => ({ id, ...r })).sort((a, b) => b.kills - a.kills);
  let html = '<table><tr><th>Hráč</th><th>Tím</th><th>Zabití</th><th>Smrti</th></tr>';
  for (const r of list) html += `<tr class="${r.team ? 'nva' : 'us'}${r.id === me.id ? ' me' : ''}"><td>${r.name}</td><td>${TEAM_NAME[r.team]}</td><td>${r.kills}</td><td>${r.deaths}</td></tr>`;
  $('scoreBox').innerHTML = html + '</table>'; $('score').style.display = 'flex';
}

// ============ Hlavný cyklus ============
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (mode === 'play') { updateMe(dt); sendInput(now); updateHud(dt); }
  updateVehicles(dt); updateRemotes(dt); stepNades(dt); updateFx(dt); updateFlags(); updateCamera(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

$('play').addEventListener('click', () => { initAudio(); connect(); });
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !$('play').disabled) $('play').click(); });
const ready = () => { $('play').disabled = false; $('play').textContent = 'HRAŤ'; };
Promise.all([Mo.loadGuns(), Mo.loadTank()]).then(ready).catch(ready);
window.__vs = { me, remotes, vehs, M, action };
