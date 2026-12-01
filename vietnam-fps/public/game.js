import * as THREE from 'three';
import * as M from '/shared/map.js';

const $ = (id) => document.getElementById(id);
const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
document.body.classList.toggle('touch', isTouch);
const TEAM_NAME = ['USA', 'NVA'];
const TEAM_COL = ['#4da3ff', '#ff5a4d'];
const TEAM_HEX = [0x4da3ff, 0xff5a4d];
const WEAPONS = [
  { name: 'M16', rof: 0.095, mag: 30, reload: 2.2, recoil: 0.011, spread: 0.004 },
  { name: 'AK-47', rof: 0.11, mag: 30, reload: 2.5, recoil: 0.015, spread: 0.006 },
];
$('help').innerHTML = isTouch
  ? 'Ľavý palec: pohyb (celá páka = šprint) · Pravý palec: obzeranie · Červené tlačidlo: paľba (môžeš ťahať prst a mieriť zároveň)'
  : 'WASD pohyb · myš mierenie (klikni do hry) · ĽTM paľba · Medzerník skok · Shift šprint · R nabiť · TAB skóre';
$('name').value = localStorage.getItem('vs_name') || '';
$('sens').value = localStorage.getItem('vs_sens') || 9;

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
const boxMesh = (w, h, d, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); return m; };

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
  water.rotation.x = -Math.PI / 2; water.position.y = M.WATER_Y;
  scene.add(water);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), mat(0x2f4a22));
  far.rotation.x = -Math.PI / 2; far.position.y = -3.5;
  scene.add(far);

  // stromy (instancing)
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

  // chatrče a vrecia s pieskom
  for (const b of M.BOXES) {
    if (b.kind === 'hut') {
      const g = new THREE.Group();
      g.add(boxMesh(b.hx * 2, b.h, b.hz * 2, 0x8a6a3c, b.x, b.y0 + b.h / 2, b.z));
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(b.hx, b.hz) * 1.55, 2, 4), mat(0x6b5a2a));
      roof.rotation.y = Math.PI / 4; roof.position.set(b.x, b.y0 + b.h + 1, b.z);
      g.add(roof);
      scene.add(g);
    } else {
      scene.add(boxMesh(b.hx * 2, b.h, b.hz * 2, 0x9b8f6a, b.x, b.y0 + b.h / 2, b.z));
    }
  }
  // vlajky bodov
  M.POINTS.forEach((p, i) => {
    const y = M.heightAt(p.x, p.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 7, 6), mat(0x999999));
    pole.position.set(p.x, y + 3.5, p.z); scene.add(pole);
    const fm = new THREE.MeshBasicMaterial({ color: 0xcccccc, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), fm);
    flag.position.set(p.x + 1.2, y + 6.2, p.z); scene.add(flag);
    const rm = new THREE.MeshBasicMaterial({ color: 0xcccccc, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(p.r - 0.5, p.r, 48), rm);
    ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, y + 0.15, p.z); scene.add(ring);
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
  g.add(legL, legR);
  g.add(boxMesh(0.52, 0.62, 0.3, uni, 0, 1.17, 0));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), mat(0xd9a77a)); head.position.y = 1.62; g.add(head);
  if (team === 0) {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x3b4a22)); h.position.y = 1.65; g.add(h);
  } else {
    const h = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.16, 8), mat(0xc8b980)); h.position.y = 1.76; g.add(h);
    g.add(boxMesh(0.06, 0.06, 0.02, 0xdd2222, 0, 1.7, -0.19));
  }
  const gun = new THREE.Group();
  gun.add(boxMesh(0.07, 0.1, 0.7, 0x1c1c1c, 0, 0, 0));
  gun.add(boxMesh(0.06, 0.2, 0.08, 0x2a2a2a, 0, -0.12, -0.05));
  gun.position.set(0.12, 1.22, -0.4); g.add(gun);
  const armL = boxMesh(0.14, 0.55, 0.16, uni, -0.34, 1.2, -0.2); armL.rotation.x = -1.2; g.add(armL);
  const armR = boxMesh(0.14, 0.55, 0.16, uni, 0.34, 1.2, -0.2); armR.rotation.x = -1.2; g.add(armR);
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  flash.position.set(0.12, 1.22, -0.95); flash.visible = false; g.add(flash);
  return { g, legL, legR, flash };
}
function nameSprite(text, color) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const x = cv.getContext('2d'); x.font = 'bold 34px sans-serif'; x.textAlign = 'center';
  x.lineWidth = 6; x.strokeStyle = '#000'; x.strokeText(text, 128, 44); x.fillStyle = color; x.fillText(text, 128, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, fog: false }));
  s.scale.set(2.4, 0.6, 1); s.position.y = 2.15; return s;
}

// ============ Stav ============
const input = { mx: 0, my: 0, fire: false, jump: false, reload: false, sprint: false, lookDX: 0, lookDY: 0 };
const me = { id: 0, team: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, hp: 100, alive: false, ammo: 30, cool: 0, reloadT: 0, onGround: true, bob: 0, kick: 0, flashT: 0, spawnedOnce: false };
const roster = new Map();          // id -> {name, team, kills, deaths, bot}
const remotes = new Map();         // id -> {obj..}
let ws = null, mode = 'menu', W = WEAPONS[0], over = null, tickets = [150, 150], pts = [[-1, 0], [-1, 0], [-1, 0]];
let sens = 0.009 * 0.5, deathT = 0, lastSend = 0, hitT = 0, dmgA = 0, scoreOn = false;

// ============ Viewmodel (zbraň) ============
const gunRoot = new THREE.Group();
let gunFlash = null;
camera.add(gunRoot);
function buildViewGun(team) {
  gunRoot.clear();
  const metal = team === 0 ? 0x1b1b1b : 0x2b2b2b, wood = 0x6b3f1d;
  const add = (w, h, d, c, x, y, z) => { const m = boxMesh(w, h, d, c, x, y, z); m.material.fog = false; gunRoot.add(m); return m; };
  add(0.06, 0.09, 0.55, metal, 0, 0, 0);
  add(0.035, 0.035, 0.45, metal, 0, 0.01, -0.45);
  add(0.07, 0.15, 0.07, metal, 0, -0.11, -0.05).rotation.x = 0.25;
  add(0.07, 0.1, 0.3, team === 0 ? 0x222222 : wood, 0, -0.01, 0.38);
  if (team === 1) add(0.065, 0.06, 0.3, wood, 0, 0.0, -0.22);
  add(0.05, 0.05, 0.1, metal, 0, 0.07, -0.05);
  gunFlash = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.28), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  gunFlash.position.set(0, 0.01, -0.72); gunFlash.visible = false; gunRoot.add(gunFlash);
  gunRoot.position.set(0.14, -0.16, -0.4); gunRoot.scale.setScalar(0.6);
}

// ============ Zvuk ============
let actx = null, noiseBuf = null;
function initAudio() {
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.4, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  } catch { actx = null; }
}
function playShot(vol, low) {
  if (!actx || vol < 0.02) return;
  const s = actx.createBufferSource(); s.buffer = noiseBuf;
  const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low ? 1200 : 2200;
  const g = actx.createGain(); g.gain.value = Math.min(1, vol) * 0.7;
  s.connect(f); f.connect(g); g.connect(actx.destination); s.start();
}
function beep(freq, dur, vol = 0.15) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain();
  o.frequency.value = freq; g.gain.value = vol; g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + dur);
}

// ============ Efekty: stopy striel ============
const tracers = [];
const tracerGeo = new THREE.BoxGeometry(0.03, 0.03, 1);
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.8, fog: false });
function addTracer(a, b) {
  const len = a.distanceTo(b); if (len < 1) return;
  const m = new THREE.Mesh(tracerGeo, tracerMat);
  m.position.copy(a).lerp(b, 0.5); m.scale.z = len; m.lookAt(b);
  m.userData.life = 0.06; scene.add(m); tracers.push(m);
}

// ============ Sieť ============
function connect() {
  const name = $('name').value.trim();
  localStorage.setItem('vs_name', name); localStorage.setItem('vs_sens', $('sens').value);
  sens = 0.0011 * Number($('sens').value) * (isTouch ? 1 : 0.5);
  $('status').textContent = 'Pripájam sa…'; $('play').disabled = true;
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name }));
  ws.onmessage = (e) => onMsg(JSON.parse(e.data));
  ws.onclose = () => {
    if (mode === 'play') { mode = 'menu'; showMenu('Spojenie so serverom sa prerušilo.'); }
    else { $('status').textContent = 'Nepodarilo sa pripojiť k serveru.'; $('play').disabled = false; }
  };
}
function showMenu(msg) {
  $('menu').style.display = 'flex'; $('play').disabled = false; $('status').textContent = msg || '';
  document.body.classList.remove('playing');
  if (document.pointerLockElement) document.exitPointerLock();
}
function onMsg(m) {
  switch (m.t) {
    case 'welcome':
      me.id = m.id; me.team = m.team; W = WEAPONS[m.team]; me.ammo = W.mag;
      buildViewGun(m.team); mode = 'play';
      $('menu').style.display = 'none'; document.body.classList.add('playing');
      $('teamlbl').innerHTML = `<b style="color:${TEAM_COL[m.team]}">${TEAM_NAME[m.team]}</b> · ${W.name}`;
      if (isTouch && document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
      }
      break;
    case 'roster':
      roster.clear();
      for (const [id, name, team, kills, deaths, bot] of m.list) roster.set(id, { name, team, kills, deaths, bot });
      for (const [id, r] of remotes) if (!roster.has(id)) { scene.remove(r.g); remotes.delete(id); }
      break;
    case 'spawn':
      me.x = m.x; me.y = m.y; me.z = m.z; me.yaw = m.yaw; me.pitch = 0; me.vx = me.vz = me.vy = 0;
      me.hp = 100; me.alive = true; me.ammo = W.mag; me.reloadT = 0; me.spawnedOnce = true;
      $('msg').innerHTML = ''; $('killmsg').style.opacity = 0;
      break;
    case 'fix': me.x = m.x; me.z = m.z; break;
    case 's': onState(m); break;
    case 'shot': onShot(m); break;
    case 'hit': {
      const h = $('hitm'); h.className = 'hud' + (m.head ? ' head' : ''); h.style.opacity = 1; hitT = 0.18;
      beep(m.head ? 1400 : 900, 0.07);
      if (m.kill) { const k = $('killmsg'); k.textContent = m.head ? 'HEADSHOT!' : 'ZABITÝ'; k.style.opacity = 1; setTimeout(() => (k.style.opacity = 0), 1100); }
      break;
    }
    case 'dmg': me.hp = m.hp; dmgA = 1; break;
    case 'kill': {
      const k = roster.get(m.k), v = roster.get(m.v);
      if (k && v) {
        const f = document.createElement('div');
        f.innerHTML = `<span style="color:${TEAM_COL[k.team]}">${k.name}</span> ${m.head ? '🎯' : '›'} <span style="color:${TEAM_COL[v.team]}">${v.name}</span>`;
        $('feed').appendChild(f); $('feed').appendChild(document.createElement('br'));
        setTimeout(() => { f.nextSibling?.remove(); f.remove(); }, 5000);
        while ($('feed').children.length > 10) $('feed').firstChild.remove();
      }
      if (m.v === me.id) { me.alive = false; deathT = 0; $('msg').innerHTML = `Padol si<small>${k ? 'Zabil ťa ' + k.name : ''} · respawn o chvíľu…</small>`; input.fire = false; }
      break;
    }
    case 'over':
      over = m.w; $('msg').innerHTML = `${TEAM_NAME[m.w]} vyhráva!<small>Nové kolo začne o 12 s</small>`; scoreOn = true; renderScore();
      break;
    case 'reset': over = null; $('msg').innerHTML = ''; scoreOn = false; $('score').style.display = 'none'; break;
  }
}
function onState(m) {
  tickets = m.tk; pts = m.pts;
  for (const e of m.p) {
    const [id, x, y, z, yaw, pitch, hp, alive] = e;
    if (id === me.id) { if (!alive && me.alive) me.alive = false; if (alive) me.hp = hp; continue; }
    const ro = roster.get(id); if (!ro) continue;
    let r = remotes.get(id);
    if (!r) {
      const s = buildSoldier(ro.team);
      r = { ...s, team: ro.team, p: new THREE.Vector3(x, y, z), yaw, pitch, alive, speed: 0, phase: 0, flashT: 0, label: null };
      if (ro.team === me.team) { r.label = nameSprite(ro.name, TEAM_COL[ro.team]); s.g.add(r.label); }
      s.g.position.set(x, y, z); scene.add(s.g); remotes.set(id, r);
    }
    r.tx = x; r.ty = y; r.tz = z; r.tyaw = yaw; r.alive = !!alive;
    if (!r.init) { r.p.set(x, y, z); r.yaw = yaw; r.init = true; }
  }
}
function onShot(m) {
  const a = new THREE.Vector3(...m.o), b = new THREE.Vector3(...m.e);
  if (m.id === me.id) return;
  addTracer(a, b);
  const d = a.distanceTo(camera.position);
  const ro = roster.get(m.id);
  playShot(1 / (1 + d / 12), true);
  const r = remotes.get(m.id); if (r) { r.flashT = 0.05; }
}

// ============ Ovládanie ============
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'KeyR') input.reload = true;
  if (e.code === 'Space') { input.jump = true; e.preventDefault(); }
  if (e.code === 'Tab') { e.preventDefault(); scoreOn = true; renderScore(); }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'Tab' && !over) { scoreOn = false; $('score').style.display = 'none'; } });
const canvas = $('c');
canvas.addEventListener('click', () => { if (!isTouch && mode === 'play') canvas.requestPointerLock?.(); });
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement) { input.lookDX += e.movementX; input.lookDY += e.movementY; }
});
document.addEventListener('mousedown', (e) => { if (!isTouch && e.button === 0 && document.pointerLockElement) input.fire = true; });
document.addEventListener('mouseup', (e) => { if (e.button === 0) input.fire = false; });

// dotyk: ľavá strana = pohyb, pravá = obzeranie, tlačidlá
const touches = new Map();
const joyBase = $('joyBase'), joyKnob = $('joyKnob');
document.addEventListener('touchstart', (e) => {
  if (mode !== 'play') return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    const btn = t.target.closest?.('[data-btn]')?.dataset.btn;
    if (btn === 'fire') { touches.set(t.identifier, { role: 'fire', x: t.clientX, y: t.clientY }); input.fire = true; t.target.closest('.tb').classList.add('on'); }
    else if (btn === 'jump') input.jump = true;
    else if (btn === 'reload') input.reload = true;
    else if (btn === 'score') { scoreOn = !scoreOn; if (scoreOn) renderScore(); else $('score').style.display = 'none'; }
    else if (t.clientX < window.innerWidth * 0.42) {
      if ([...touches.values()].some((v) => v.role === 'move')) continue;
      touches.set(t.identifier, { role: 'move', ox: t.clientX, oy: t.clientY });
      joyBase.style.display = 'block'; joyBase.style.left = t.clientX + 'px'; joyBase.style.top = t.clientY + 'px';
    } else touches.set(t.identifier, { role: 'look', x: t.clientX, y: t.clientY });
  }
}, { passive: false });
document.addEventListener('touchmove', (e) => {
  if (mode !== 'play') return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    const s = touches.get(t.identifier); if (!s) continue;
    if (s.role === 'move') {
      let dx = t.clientX - s.ox, dy = t.clientY - s.oy; const R = 55, len = Math.hypot(dx, dy);
      if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
      input.mx = dx / R; input.my = -dy / R; input.sprint = len > R * 0.95;
      joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
    } else {
      input.lookDX += t.clientX - s.x; input.lookDY += t.clientY - s.y; s.x = t.clientX; s.y = t.clientY;
    }
  }
}, { passive: false });
const endTouch = (e) => {
  for (const t of e.changedTouches) {
    const s = touches.get(t.identifier); if (!s) continue;
    if (s.role === 'move') { input.mx = input.my = 0; input.sprint = false; joyBase.style.display = 'none'; joyKnob.style.transform = ''; }
    if (s.role === 'fire') { input.fire = [...touches.entries()].some(([id, v]) => id !== t.identifier && v.role === 'fire'); document.querySelectorAll('.tb.on').forEach((n) => n.classList.remove('on')); }
    touches.delete(t.identifier);
  }
};
document.addEventListener('touchend', endTouch); document.addEventListener('touchcancel', endTouch);
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ============ Hráč ============
const eye = new THREE.Vector3();
function updateMe(dt) {
  // obzeranie
  me.yaw -= input.lookDX * sens; me.pitch -= input.lookDY * sens;
  input.lookDX = input.lookDY = 0;
  me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch));

  if (!me.alive) { deathT += dt; return; }
  let mx = input.mx, my = input.my, sprint = input.sprint;
  if (!isTouch) {
    mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); my = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    sprint = !!keys.ShiftLeft;
  }
  const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; }
  const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  let speed = sprint && my > 0.3 ? 8 : 5.2;
  const ground = M.heightAt(me.x, me.z);
  const inWater = ground < M.WATER_Y + 0.35;
  if (inWater) speed *= 0.55;
  if (me.reloadT > 0) speed *= 0.9;
  const k = Math.min(1, dt * (me.onGround ? 14 : 3));
  me.vx += ((fx * my + rx * mx) * speed - me.vx) * k;
  me.vz += ((fz * my + rz * mx) * speed - me.vz) * k;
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

  // zbraň
  me.cool -= dt; me.kick *= Math.pow(0.0005, dt);
  if (me.reloadT > 0) { me.reloadT -= dt; if (me.reloadT <= 0) me.ammo = W.mag; }
  if (input.reload && me.reloadT <= 0 && me.ammo < W.mag) startReload();
  input.reload = false;
  if (input.fire && me.cool <= 0 && me.reloadT <= 0) {
    if (me.ammo > 0) shoot(moving); else startReload();
  }
}
function startReload() { me.reloadT = W.reload; beep(300, 0.08, 0.1); setTimeout(() => beep(450, 0.06, 0.1), W.reload * 800); }
function shoot(moving) {
  me.cool = W.rof; me.ammo--;
  const sp = W.spread + (moving > 1 ? 0.008 : 0) + (me.onGround ? 0 : 0.03);
  const ya = me.yaw + (Math.random() - 0.5) * sp * 2, pa = me.pitch + (Math.random() - 0.5) * sp * 2;
  const d = [-Math.sin(ya) * Math.cos(pa), Math.sin(pa), -Math.cos(ya) * Math.cos(pa)];
  if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'shoot', d: d.map((v) => Math.round(v * 10000) / 10000) }));
  me.pitch += W.recoil * (0.8 + Math.random() * 0.5); me.yaw += (Math.random() - 0.5) * W.recoil * 0.7;
  me.kick = 1;
  // lokálny trasér
  const o = { x: me.x, y: me.y + M.EYE, z: me.z };
  const t = Math.min(M.rayBlocked(o.x, o.y, o.z, d[0], d[1], d[2], 120), 120);
  const start = new THREE.Vector3(o.x, o.y - 0.15, o.z).add(new THREE.Vector3(Math.cos(me.yaw) * 0.2, 0, -Math.sin(me.yaw) * 0.2));
  addTracer(start, new THREE.Vector3(o.x + d[0] * t, o.y + d[1] * t, o.z + d[2] * t));
  if (gunFlash) { gunFlash.visible = true; gunFlash.rotation.z = Math.random() * 6; gunFlash.scale.setScalar(0.8 + Math.random() * 0.6); me.flashT = 0.04; }
  playShot(0.9, false);
  if (me.ammo === 0) startReload();
}

function sendInput(now) {
  if (!me.alive || !ws || ws.readyState !== 1 || now - lastSend < 50) return;
  lastSend = now;
  const r = (v) => Math.round(v * 100) / 100;
  ws.send(JSON.stringify({ t: 'in', x: r(me.x), y: r(me.y), z: r(me.z), yaw: r(me.yaw), pitch: r(me.pitch) }));
}

// ============ Aktualizácia sveta ============
function angLerp(a, b, k) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; }
function updateRemotes(dt) {
  const k = 1 - Math.exp(-dt * 14);
  for (const r of remotes.values()) {
    if (r.tx === undefined) continue;
    const px = r.p.x, pz = r.p.z;
    r.p.x += (r.tx - r.p.x) * k; r.p.y += (r.ty - r.p.y) * k; r.p.z += (r.tz - r.p.z) * k;
    r.yaw = angLerp(r.yaw, r.tyaw, k);
    r.speed += (Math.hypot(r.p.x - px, r.p.z - pz) / Math.max(dt, 0.001) - r.speed) * Math.min(1, dt * 8);
    r.phase += r.speed * dt * 2.1;
    const sw = Math.sin(r.phase) * 0.8 * Math.min(1, r.speed / 4);
    r.legL.rotation.x = sw; r.legR.rotation.x = -sw;
    r.g.position.copy(r.p); r.g.rotation.y = r.yaw;
    r.g.rotation.x = r.alive ? 0 : -Math.PI / 2;
    if (!r.alive) r.g.position.y = r.p.y + 0.15;
    if (r.label) r.label.visible = r.alive;
    r.flash.visible = r.flashT > 0; r.flashT -= dt;
    r.flash.rotation.z = Math.random() * 6;
  }
}
function updateEffects(dt) {
  for (let i = tracers.length - 1; i >= 0; i--) {
    const t = tracers[i]; t.userData.life -= dt;
    if (t.userData.life <= 0) { scene.remove(t); tracers.splice(i, 1); }
  }
  if (gunFlash && me.flashT > 0) { me.flashT -= dt; if (me.flashT <= 0) gunFlash.visible = false; }
  // vlajky
  M.POINTS.forEach((p, i) => {
    const [owner, prog] = pts[i] || [-1, 0];
    const col = owner >= 0 ? TEAM_HEX[owner] : prog > 0.02 ? TEAM_HEX[0] : prog < -0.02 ? TEAM_HEX[1] : 0xcccccc;
    flagMats[i][0].color.setHex(col); flagMats[i][1].color.setHex(col);
    flagMats[i][1].opacity = owner >= 0 ? 0.55 : 0.3 + Math.abs(prog) * 0.2;
  });
}

let cameraT = 0;
function updateCamera(dt) {
  if (mode !== 'play') { // pozadie menu: orbita
    cameraT += dt * 0.05;
    camera.position.set(Math.cos(cameraT) * 130, 45, Math.sin(cameraT) * 130 + 20);
    camera.rotation.set(-0.3, -cameraT + Math.PI / 2 + 0.2, 0);
    gunRoot.visible = false;
    return;
  }
  gunRoot.visible = me.alive;
  const bobY = me.alive ? Math.sin(me.bob * 2) * 0.035 * Math.min(1, Math.hypot(me.vx, me.vz) / 4) : 0;
  if (me.alive) {
    camera.position.set(me.x, me.y + M.EYE + bobY, me.z);
    camera.rotation.set(me.pitch, me.yaw, 0);
  } else {
    // mŕtvy: kamera klesne k zemi
    const h = Math.max(0.35, M.EYE - deathT * 1.6);
    camera.position.set(me.x, me.y + h, me.z);
    camera.rotation.set(Math.max(-0.5, me.pitch - deathT * 0.3), me.yaw, Math.min(0.9, deathT * 0.8));
  }
  // houpanie / spätný ráz zbrane
  const rel = me.reloadT > 0 ? Math.sin((1 - me.reloadT / W.reload) * Math.PI) : 0;
  gunRoot.position.set(0.14 + Math.sin(me.bob) * 0.006, -0.16 + Math.abs(Math.sin(me.bob)) * -0.005 - rel * 0.2, -0.4 + me.kick * 0.05);
  gunRoot.rotation.set(me.kick * 0.05 + rel * 0.6, 0, 0);
}

// ============ HUD ============
const mini = $('mini').getContext('2d');
function updateHud(dt) {
  $('hpfill').style.width = Math.max(0, me.hp) + '%';
  $('hpfill').style.background = me.hp > 50 ? '#5bd35b' : me.hp > 25 ? '#e0b030' : '#e04030';
  $('ammo').innerHTML = me.reloadT > 0 ? `<small>NABÍJAM…</small>` : `${me.ammo}<small> / ${W.mag}</small>`;
  $('tkUS').textContent = tickets[0]; $('tkNVA').textContent = tickets[1];
  const pe = $('pts').children;
  for (let i = 0; i < 3; i++) {
    const [owner, prog] = pts[i];
    const c = owner >= 0 ? TEAM_COL[owner] : prog > 0.02 ? TEAM_COL[0] : prog < -0.02 ? TEAM_COL[1] : '#888';
    pe[i].style.borderColor = c; pe[i].style.background = owner >= 0 ? c : 'rgba(0,0,0,.5)';
    pe[i].style.opacity = owner >= 0 ? 1 : 0.75;
  }
  if (hitT > 0) { hitT -= dt; if (hitT <= 0) $('hitm').style.opacity = 0; }
  dmgA = Math.max(0, dmgA - dt * 1.2);
  $('dmg').style.opacity = Math.max(dmgA, me.alive && me.hp < 30 ? 0.35 + 0.15 * Math.sin(performance.now() / 150) : 0);
  if (scoreOn) renderScore();
  drawMini();
}
function drawMini() {
  const c = mini, S = 120, R = 0.55; // 0.55 px / m
  c.clearRect(0, 0, S, S);
  c.save(); c.beginPath(); c.arc(60, 60, 58, 0, 7); c.clip();
  const cs = Math.cos(me.yaw), sn = Math.sin(me.yaw);
  const toScr = (x, z) => { const dx = x - me.x, dz = z - me.z; return [60 + (dx * cs - dz * sn) * R, 60 + (dx * sn + dz * cs) * R]; };
  // rieka
  c.strokeStyle = 'rgba(90,150,200,.55)'; c.lineWidth = 9 * R * 2; c.beginPath();
  for (let x = me.x - 120; x <= me.x + 120; x += 10) { const [sx, sy] = toScr(x, M.riverZ(x)); x === me.x - 120 ? c.moveTo(sx, sy) : c.lineTo(sx, sy); }
  c.stroke();
  M.POINTS.forEach((p, i) => {
    const [sx, sy] = toScr(p.x, p.z); const [owner, prog] = pts[i];
    c.fillStyle = owner >= 0 ? TEAM_COL[owner] : '#aaa'; c.beginPath(); c.arc(sx, sy, 7, 0, 7); c.fill();
    c.fillStyle = '#000'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.fillText('ABC'[i], sx, sy + 3);
  });
  for (const [id, r] of remotes) {
    if (!r.alive || r.team !== me.team) continue;
    const [sx, sy] = toScr(r.p.x, r.p.z); c.fillStyle = TEAM_COL[r.team]; c.beginPath(); c.arc(sx, sy, 2.5, 0, 7); c.fill();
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
  if (mode === 'play') {
    updateMe(dt); sendInput(now); updateRemotes(dt); updateHud(dt);
  }
  updateEffects(dt); updateCamera(dt);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

$('play').addEventListener('click', () => { initAudio(); connect(); });
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('play').click(); });
window.__vs = { me, remotes, M }; // ladenie
