import * as THREE from 'three';
import { createMapById } from '/shared/map.js';
import { WEAPONS, CLASSES, VEHICLES, BOMB, ROCKET, seatWorld } from '/shared/defs.js';
import * as Mo from '/models.js';
import { settings, onSettings, setSetting } from '/settings.js';
import { pad, pollPad, rumble } from '/pad.js';
import { store, enterFullscreen, fsSupported } from '/storage.js';
import { ui, showMenu, hideMenu, setStatus, setBusy, setReady, setPauseInfo, buildCls, navUpdate } from '/ui.js';

let M = createMapById('jungle');
const $ = (id) => document.getElementById(id);
// ladenie bezpečných zón: ?safe=47,0,34,0 (hore,vpravo,dole,vľavo v px)
try { const q = new URLSearchParams(location.search).get('safe'); if (q) { const [t, r, b, l] = q.split(',').map(Number); const R = document.documentElement.style; R.setProperty('--sa-t', (t || 0) + 'px'); R.setProperty('--sa-r', (r || 0) + 'px'); R.setProperty('--sa-b', (b || 0) + 'px'); R.setProperty('--sa-l', (l || 0) + 'px'); } } catch { /* nič */ }
const mq = (q) => { try { return window.matchMedia(q).matches; } catch { return false; } };
const isTouch = mq('(pointer: coarse)') || (('ontouchstart' in window || navigator.maxTouchPoints > 0) && !mq('(hover: hover)')) || new URLSearchParams(location.search).get('touch') === '1';
function showFatal(msg, reload) { const f = document.getElementById('fatal'); f.style.display = 'flex'; f.innerHTML = `<div>${msg}${reload ? '<br><br><button class="mbtn" onclick="location.reload()">Načítať znova</button>' : ''}</div>`; }
document.body.classList.toggle('touch', isTouch);
let TEAM_NAME = ['USA', 'NVA'];
const TEAM_COL = ['#4da3ff', '#ff5a4d'];
const TEAM_HEX = [0x4da3ff, 0xff5a4d];
const VIEW_SCALE = { m16: 0.8, ak47: 0.8, sniper: 0.75, shotgun: 0.8, smg: 1.2, pistol: 1.7 };
let ws = null;
buildCls($('deathClsBtns'), (i) => ws?.readyState === 1 && ws.send(JSON.stringify({ t: 'cls', cls: i })));

// ============ Renderer / scéna ============
let renderer;
try {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || window.WebGL2RenderingContext && probe.getContext('webgl2'))) throw new Error('webgl2');
  renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
} catch (err) {
  showFatal('Tento prehliadač nepodporuje WebGL 2, ktoré hra potrebuje.<br>Použi aktuálny Safari (iOS 15+), Chrome alebo Firefox.', true);
  throw err;
}
$('c').addEventListener('webglcontextlost', (e) => { e.preventDefault(); showFatal('Grafika bola dočasne prerušená (pamäť alebo batéria). Obnovujem…', false); });
$('c').addEventListener('webglcontextrestored', () => { document.getElementById('fatal').style.display = 'none'; resize(); });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9b8a0);
scene.fog = new THREE.FogExp2(0xa9b8a0, 0.0085);
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 420);
camera.rotation.order = 'YXZ';
scene.add(camera);
let renderScale = 1;
const vpSize = () => { const vv = window.visualViewport; return [Math.max(2, Math.round(vv?.width || window.innerWidth)), Math.max(2, Math.round(vv?.height || window.innerHeight))]; };
function resize() {
  const [w, h] = vpSize();
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
function applyQuality() {
  const cap = { low: 0.75, medium: isTouch ? 1.1 : 1.5, high: isTouch ? 1.6 : 2 }[settings.quality] || 1;
  renderer.setPixelRatio(Math.max(0.4, Math.min(window.devicePixelRatio || 1, cap) * renderScale));
  resize();
}
const resizeSoon = () => { resize(); setTimeout(resize, 150); setTimeout(resize, 600); };   // iOS mení rozmery s oneskorením
window.addEventListener('resize', resizeSoon);
window.addEventListener('orientationchange', resizeSoon);
window.visualViewport?.addEventListener('resize', resize);
try { screen.orientation?.addEventListener?.('change', resizeSoon); } catch { /* staršie prehliadače */ }
document.addEventListener('fullscreenchange', resizeSoon); document.addEventListener('webkitfullscreenchange', resizeSoon);
const hemi = new THREE.HemisphereLight(0xdfeaff, 0x44552a, 0.85);
const sun = new THREE.DirectionalLight(0xfff0cc, 1.0);
sun.position.set(80, 120, 40);
scene.add(hemi, sun);

const mat = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const boxMesh = Mo.box;

// ---- svet (terén, vegetácia, budovy) – prestaví sa pri zmene mapy ----
const world = new THREE.Group(); scene.add(world);
let flagMats = [], bushMesh = null, worldMapId = null;
const matCache = new Map();
const lamC = (c) => { let m = matCache.get(c); if (!m) { m = mat(c); matCache.set(c, m); } return m; };
const FAR = { jungle: 0x2f4a22, desert: 0xcfb480, normandy: 0x5d7488, paris: 0x77746a, topolcany: 0x6f7a62 };
function disposeWorld() {
  world.traverse((o) => { o.geometry?.dispose?.(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); });
  world.clear(); flagMats = []; bushMesh = null; matCache.clear();
}
function terrainRGB(id, h, x, z, n) {
  let r, g, b;
  if (id === 'normandy') {
    const nz = Math.sin(x * 0.31 + z * 0.17) * 0.02;
    if (h < -0.4) return [0.42, 0.45, 0.4];
    if (z > 94 && h < 2.2) return [0.78 + nz, 0.7 + nz, 0.5 + nz];
    if (h > 3 && z > 20) { const t = Math.min(1, (h - 3) / 9); return [0.3 + t * 0.12 + nz, 0.4 - t * 0.04 + nz, 0.2 + t * 0.03]; }
    return [0.3 + nz, 0.42 + nz, 0.2];
  }
  if (id === 'paris' || id === 'topolcany') {
    const nz = Math.sin(x * 0.7) * Math.cos(z * 0.7) * 0.02, park = Math.sin(x * 0.045 + 1) * Math.sin(z * 0.05) > 0.55;
    if (h < -0.4) return [0.3, 0.3, 0.27];
    return park ? [0.33 + nz, 0.42 + nz, 0.26] : [0.46 + nz, 0.45 + nz, 0.42 + nz];
  }
  if (id === 'desert') {
    if (h < -0.6) { r = 0.42; g = 0.38; b = 0.29; }
    else if (h < 0.5) { r = 0.62; g = 0.56; b = 0.38; }
    else { const t = Math.min(1, Math.max(0, (h - 2) / 14)); const st = Math.sin(x * 0.21 + z * 0.37) * 0.025; r = 0.81 - t * 0.2 + st; g = 0.69 - t * 0.26 + st; b = 0.45 - t * 0.16 + st; }
    return [r, g, b];
  }
  if (h < -0.4) { r = 0.3; g = 0.27; b = 0.17; }
  else if (h < 0.7) { r = 0.33; g = 0.45; b = 0.17; }
  else { const t = Math.min(1, (h - 0.7) / 6); r = 0.17 + t * 0.14; g = 0.33 + t * 0.1; b = 0.11 + t * 0.04; }
  return [r, g, b];
}
function inst(geo, material, items, place, color) {
  if (!items.length) return null;
  const im = new THREE.InstancedMesh(geo, material, items.length);
  const o = new THREE.Object3D(); const c = new THREE.Color();
  items.forEach((t, i) => {
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
    place(o, t); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    if (color) { color(c, t); im.setColorAt(i, c); }
  });
  world.add(im); return im;
}
function loadMap(id, force) {
  if (worldMapId === id && !force) return;
  if (typeof clearWaypoint === 'function' && worldMapId !== id) { try { clearWaypoint(); } catch { /* ešte neinicializované */ } }
  disposeWorld(); M = createMapById(id); worldMapId = id; const st = M.style; TEAM_NAME = st.teams || ['USA', 'NVA'];
  scene.background.setHex(st.fog); scene.fog.color.setHex(st.fog); scene.fog.density = st.fogDensity;
  hemi.color.setHex(st.hemi[0]); hemi.groundColor.setHex(st.hemi[1]); hemi.intensity = st.hemi[2]; sun.color.setHex(st.sun); sun.intensity = st.sunI;

  // terén
  const geo = new THREE.PlaneGeometry(400, 400, 160, 160);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const dirt = [...M.POINTS.map((p) => [p.x, p.z, 17]), ...M.SPAWNS.map((sp) => [sp.x, sp.z, 22]), ...M.BUILDINGS.map((b) => [b.x, b.z, Math.hypot(b.w, b.d) / 2 + 3])];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = M.heightAt(x, z);
    pos.setY(i, h);
    let [r, g, b] = terrainRGB(id, h, x, z);
    const sfc = M.surfaceAt(x, z);
    if (sfc.id === 2) { const k = Math.min(0.92, sfc.depth); const mc = id === 'desert' ? [0.5, 0.4, 0.26] : [0.27, 0.19, 0.12]; r += (mc[0] - r) * k; g += (mc[1] - g) * k; b += (mc[2] - b) * k; }
    for (const [zx, zz, zr] of dirt) {
      const d = Math.hypot(x - zx, z - zz);
      if (d < zr) { const k = (1 - d / zr) * (id === 'desert' ? 0.5 : 1); r += (0.45 - r) * k; g += (0.36 - g) * k; b += (0.22 - b) * k; }
    }
    const j = ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1) * 0.04;
    col[i * 3] = r + j; col[i * 3 + 1] = g + j; col[i * 3 + 2] = b + j * 0.5;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  world.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })));
  const water = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: st.water, transparent: true, opacity: 0.72 }));
  water.rotation.x = -Math.PI / 2; water.position.y = M.WATER_Y; world.add(water);
  const far = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), mat(FAR[id] || 0x2f4a22));
  far.rotation.x = -Math.PI / 2; far.position.y = -3.5; world.add(far);

  // stromy, palmy, kaktusy, skaly
  const kind = (k) => M.TREES.filter((t) => t.kind === k);
  const ico = new THREE.IcosahedronGeometry(1, 0);
  const trees = kind('tree');
  inst(new THREE.CylinderGeometry(0.18, 0.3, 1, 5).translate(0, 0.5, 0), mat(0x5b4426), trees, (o, t) => { o.position.set(t.x, t.y - 0.2, t.z); o.rotation.y = t.v * 6; o.scale.set(1, t.h * 0.7, 1); });
  inst(ico, mat(0xffffff), trees, (o, t) => { const s = 2.2 + t.v * 1.6; o.position.set(t.x, t.y + t.h * 0.62, t.z); o.scale.set(s, s * 0.7, s); }, (c, t) => c.setRGB(0.1 + t.v * 0.1, 0.28 + t.v * 0.18, 0.08 + t.v * 0.05));
  inst(ico, mat(0xffffff), trees, (o, t) => { const s = (2.2 + t.v * 1.6) * 0.65; o.position.set(t.x + 0.4, t.y + t.h * 0.88, t.z - 0.3); o.scale.set(s, s * 0.75, s); }, (c, t) => c.setRGB(0.14 + t.v * 0.08, 0.34 + t.v * 0.15, 0.1));
  const palms = kind('palm');
  inst(new THREE.CylinderGeometry(0.14, 0.26, 1, 6).translate(0, 0.5, 0), mat(0x7a6444), palms, (o, t) => { o.position.set(t.x, t.y - 0.2, t.z); o.rotation.set(Math.sin(t.v * 9) * 0.1, 0, Math.cos(t.v * 7) * 0.1); o.scale.set(1, t.h, 1); });
  inst(new THREE.ConeGeometry(3, 1.1, 8).translate(0, 0.4, 0), mat(0xffffff), palms, (o, t) => { o.position.set(t.x, t.y + t.h - 0.3, t.z); o.rotation.y = t.v * 6; }, (c, t) => c.setRGB(0.18 + t.v * 0.08, 0.42 + t.v * 0.12, 0.14));
  const dead = kind('dead');
  inst(new THREE.CylinderGeometry(0.1, 0.28, 1, 5).translate(0, 0.5, 0), mat(0x6b5f4c), dead, (o, t) => { o.position.set(t.x, t.y - 0.1, t.z); o.scale.set(1, t.h, 1); });
  inst(new THREE.CylinderGeometry(0.04, 0.09, 1.8, 4).translate(0, 0.9, 0), mat(0x6b5f4c), dead, (o, t) => { o.position.set(t.x, t.y + t.h * 0.6, t.z); o.rotation.set(0, t.v * 6, 0.9); });
  const cact = kind('cactus');
  inst(new THREE.CylinderGeometry(0.3, 0.34, 1, 7).translate(0, 0.5, 0), mat(0x4b7a3c), cact, (o, t) => { o.position.set(t.x, t.y - 0.1, t.z); o.scale.set(1, t.h, 1); });
  inst(new THREE.CylinderGeometry(0.16, 0.18, 1.2, 6).translate(0.45, 0.6, 0), mat(0x4b7a3c), cact, (o, t) => { o.position.set(t.x, t.y + t.h * 0.35, t.z); o.rotation.y = t.v * 6; });
  inst(new THREE.BoxGeometry(0.12, 1.7, 0.12), mat(0x4d4a44), kind('hedgehog'), (o, t) => { o.position.set(t.x, t.y + 0.8, t.z); o.rotation.set(0.7, t.v * 6, 0.5); });
  inst(new THREE.BoxGeometry(0.12, 1.7, 0.12), mat(0x4d4a44), kind('hedgehog'), (o, t) => { o.position.set(t.x, t.y + 0.8, t.z); o.rotation.set(-0.7, t.v * 6, 0.5); });
  inst(new THREE.BoxGeometry(0.12, 1.7, 0.12), mat(0x4d4a44), kind('hedgehog'), (o, t) => { o.position.set(t.x, t.y + 0.8, t.z); o.rotation.set(0.2, t.v * 6, -0.9); });
  inst(ico, mat(0xffffff), kind('rubble'), (o, t) => { o.position.set(t.x, t.y + t.r * 0.25, t.z); o.rotation.set(t.v * 3, t.v * 6, 0); o.scale.set(t.r * 1.2, t.r * (0.5 + t.v * 0.4), t.r); }, (c, t) => c.setRGB(0.42 + t.v * 0.1, 0.4 + t.v * 0.1, 0.37 + t.v * 0.08));
  inst(ico, mat(0xffffff), kind('rock'), (o, t) => { o.position.set(t.x, t.y + t.r * 0.25, t.z); o.rotation.y = t.v * 6; o.scale.set(t.r * 1.15, t.r * (0.65 + t.v * 0.5), t.r); }, (c, t) => c.setRGB(0.5 + t.v * 0.12, 0.44 + t.v * 0.1, 0.36 + t.v * 0.08));
  // kroviny
  const bc = new THREE.Color(st.bush);
  bushMesh = inst(ico, mat(0xffffff), M.BUSHES, (o, t) => { o.position.set(t.x, t.y + t.s * 0.15, t.z); o.rotation.y = t.v * 6; o.scale.set(t.s, t.s * 0.6, t.s); }, (c, t) => c.copy(bc).multiplyScalar(0.8 + t.v * 0.5));
  applyVegVisibility();
  initHoles(); initBricks();

  // steny, chatrče, vrecia, živé ploty – inštancované podľa farby (steny sa dajú zničiť)
  const unitBox = new THREE.BoxGeometry(1, 1, 1), groups = new Map(), oo = new THREE.Object3D();
  const boxCol = (b) => (b.kind === 'bwall' ? b.col : b.kind === 'hut' ? st.hut[0] : b.kind === 'hedge' ? 0x2f5a26 : 0x9b8f6a);
  for (const b of M.BOXES) { if (b.kind === 'roof') continue; const c = boxCol(b); if (!groups.has(c)) groups.set(c, []); groups.get(c).push(b); }
  for (const [c, list] of groups) {
    const im = new THREE.InstancedMesh(unitBox, lamC(c), list.length);
    list.forEach((b, i) => { oo.position.set(b.x, b.y0 + b.h / 2, b.z); oo.rotation.set(0, 0, 0); oo.scale.set(b.hx * 2, b.h, b.hz * 2); oo.updateMatrix(); im.setMatrixAt(i, oo.matrix); b.inst = { im, i }; });
    world.add(im);
  }
  for (const b of M.BOXES) if (b.kind === 'hut') {
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(b.hx, b.hz) * 1.55, 2, 4), mat(st.hut[1]));
    roof.rotation.y = Math.PI / 4; roof.position.set(b.x, b.y0 + b.h + 1, b.z); world.add(roof); b.roofMesh = roof;
  }
  for (const bd of M.BUILDINGS) {
    world.add(boxMesh(bd.w, 0.12, bd.d, 0x6b6558, bd.x, bd.floor + 0.02, bd.z));
    bd.roofMeshes = [];
    if (bd.roofKind === 'none') continue;
    if (bd.roofKind === 'pitched') {
      const rh = Math.min(2.6, 1.6 + bd.h * 0.08), hw = bd.d / 2 + 0.5, sh = new THREE.Shape();
      sh.moveTo(-hw, 0); sh.lineTo(hw, 0); sh.lineTo(0, rh); sh.closePath();
      const g2 = new THREE.ExtrudeGeometry(sh, { depth: bd.w + 1, bevelEnabled: false }); g2.translate(0, 0, -(bd.w + 1) / 2);
      const roof = new THREE.Mesh(g2, lamC(bd.roofCol)); roof.rotation.y = Math.PI / 2; roof.position.set(bd.x, bd.floor + bd.h, bd.z); world.add(roof); bd.roofMeshes.push(roof);
    } else {
      const m1 = boxMesh(bd.w + 0.5, 0.35, bd.d + 0.5, lamC(bd.roofCol), bd.x, bd.floor + bd.h + 0.17, bd.z);
      const m2 = boxMesh(bd.w + 0.7, 0.5, 0.2, lamC(bd.col), bd.x, bd.floor + bd.h + 0.55, bd.z - bd.d / 2 - 0.2);
      const m3 = boxMesh(bd.w + 0.7, 0.5, 0.2, lamC(bd.col), bd.x, bd.floor + bd.h + 0.55, bd.z + bd.d / 2 + 0.2);
      world.add(m1, m2, m3); bd.roofMeshes.push(m1, m2, m3);
    }
  }
  // mosty, dráha, Eiffelova veža
  for (const stp of M.STRIPS) {
    if (stp.bridge) {
      const along = stp.axis === 'z';
      world.add(boxMesh(along ? stp.hw * 2 : stp.hl * 2, 0.5, along ? stp.hl * 2 : stp.hw * 2, 0x7d7a72, stp.cx, stp.h - 0.22, stp.cz));
      for (const sd of [-1, 1]) world.add(boxMesh(along ? 0.3 : stp.hl * 2, 0.9, along ? stp.hl * 2 : 0.3, 0x5d5a54, along ? stp.cx + sd * stp.hw : stp.cx, stp.h + 0.4, along ? stp.cz : stp.cz + sd * stp.hw));
      for (let u = -stp.hl + 4; u <= stp.hl - 4; u += 8) for (const sd of [-1, 1]) world.add(boxMesh(1.2, 4, 1.2, 0x6a675f, along ? stp.cx + sd * (stp.hw - 0.8) : stp.cx + u, stp.h - 2.2, along ? stp.cz + u : stp.cz + sd * (stp.hw - 0.8)));
    } else {
      const along = stp.axis === 'z';
      const rw = new THREE.Mesh(new THREE.PlaneGeometry(along ? stp.hw * 2 : stp.hl * 2, along ? stp.hl * 2 : stp.hw * 2), mat(0x6c685e));
      rw.rotation.x = -Math.PI / 2; rw.position.set(stp.cx, stp.h + 0.06, stp.cz); world.add(rw);
      for (let u = -stp.hl + 3; u < stp.hl - 3; u += 10) world.add(boxMesh(along ? 0.4 : 4, 0.04, along ? 4 : 0.4, 0xdddddd, along ? stp.cx : stp.cx + u, stp.h + 0.09, along ? stp.cz + u : stp.cz));
    }
  }
  if (M.TOWER) buildTower(M.TOWER);
  buildNpcs();
  // vlajky bodov
  M.POINTS.forEach((p) => {
    const y = M.heightAt(p.x, p.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 7, 6), mat(0x999999)); pole.position.set(p.x, y + 3.5, p.z); world.add(pole);
    const fm = new THREE.MeshBasicMaterial({ color: 0xcccccc, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), fm); flag.position.set(p.x + 1.2, y + 6.2, p.z); world.add(flag);
    const rm = new THREE.MeshBasicMaterial({ color: 0xcccccc, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(p.r - 0.5, p.r, 48), rm); ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, y + 0.15, p.z); world.add(ring);
    flagMats.push([fm, rm]);
  });
}
function applyVegVisibility() { if (bushMesh) bushMesh.visible = settings.bushes && settings.quality !== 'low'; }
let sens = 0.005;
function applySettings(k) {
  sens = 0.0011 * settings.sens * (isTouch ? 1 : 0.5);
  if (!k || k === 'quality' || k === 'autoQuality') { if (!settings.autoQuality) renderScale = 1; applyQuality(); }
  if (!k || k === 'bushes' || k === 'quality') applyVegVisibility();
  if (master) master.gain.value = settings.master / 100;
}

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
// ============ Postavy (NPC) ============
let npcObjs = [];
function buildNpcs() {
  npcObjs = [];
  for (const n of M.NPCS) {
    const g = new THREE.Group(), pants = 0x3a3a40;
    const legL = new THREE.Group(), legR = new THREE.Group();
    legL.position.set(-0.13, 0.85, 0); legR.position.set(0.13, 0.85, 0);
    legL.add(boxMesh(0.2, 0.85, 0.24, pants, 0, -0.42, 0)); legR.add(boxMesh(0.2, 0.85, 0.24, pants, 0, -0.42, 0));
    g.add(legL, legR, boxMesh(0.54, 0.7, 0.32, n.coat, 0, 1.2, 0));
    const armL = boxMesh(0.14, 0.6, 0.16, n.coat, -0.35, 1.2, 0), armR = boxMesh(0.14, 0.6, 0.16, n.coat, 0.35, 1.2, 0); g.add(armL, armR);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), mat(0xdcb08a)); head.position.y = 1.72; g.add(head);
    g.add(boxMesh(0.36, 0.1, 0.36, n.hat, 0, 1.87, 0), boxMesh(0.26, 0.12, 0.26, n.hat, 0, 1.95, 0));
    if (n.role === 'medic') g.add(boxMesh(0.16, 0.05, 0.02, 0xcc2222, 0, 1.3, -0.17), boxMesh(0.05, 0.16, 0.02, 0xcc2222, 0, 1.3, -0.17));
    if (n.role === 'ammo') g.add(boxMesh(0.5, 0.35, 0.35, 0x4a5236, 0.6, 0.18, 0));
    const lbl = nameSprite(n.name, '#ffd24d'); lbl.position.y = 2.35; g.add(lbl);
    g.position.set(n.x, n.y, n.z); world.add(g);
    npcObjs.push({ n, g, armR, yaw: 0, wave: 0, line: 0 });
  }
}
function nearestNpc() {
  if (me.seat || !me.alive) return null;
  let best = null, bd = 3.8;
  for (const o of npcObjs) { const d = Math.hypot(o.n.x - me.x, o.n.z - me.z); if (d < bd) { bd = d; best = o; } }
  return best;
}
let dlgT = 0;
function talkNpc() {
  const o = nearestNpc(); if (!o) return;
  const n = o.n; let text = n.lines[o.line % n.lines.length]; o.line++; o.wave = 1.2;
  if (n.role === 'guide') {
    let best = null, bd = 1e9;
    M.POINTS.forEach((p, i) => { if ((pts[i] || [])[0] === me.team) return; const d = Math.hypot(p.x - me.x, p.z - me.z); if (d > 20 && d < bd) { bd = d; best = p; } });
    if (best) { setWaypoint(best.x, best.z, best.name); text += ` (Navigácia: ${best.name})`; } else text += ' Všetky body sú naše!';
  } else if (n.role === 'medic' || n.role === 'ammo') { if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'npc', i: n.id })); }
  showDlg(n.name, text); beep(660, 0.06, 0.08);
}
function showDlg(name, text) { $('npcName').textContent = name; $('npcText').textContent = text; $('npcDlg').style.display = 'block'; dlgT = 5.5; }
function updateNpcs(dt) {
  for (const o of npcObjs) {
    const dx = me.x - o.n.x, dz = me.z - o.n.z, d = Math.hypot(dx, dz);
    if (d < 14 && mode === 'play') o.yaw = angLerp(o.yaw, Math.atan2(-dx, -dz), Math.min(1, dt * 4));
    o.g.rotation.y = o.yaw;
    if (o.wave > 0) { o.wave -= dt; o.armR.rotation.x = -2.4 + Math.sin(o.wave * 14) * 0.4; } else o.armR.rotation.x = 0;
  }
  if (dlgT > 0) { dlgT -= dt; if (dlgT <= 0) $('npcDlg').style.display = 'none'; }
}

// ============ Navigácia: waypoint, šípka, veľká mapa ============
let wp = null, wpBeam = null, mapOpen = false, mapT = 0;
function setWaypoint(x, z, label) {
  wp = { x, z, label: label || 'Bod' };
  if (!wpBeam) { wpBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 60, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, fog: false })); scene.add(wpBeam); }
  wpBeam.visible = true; wpBeam.position.set(x, M.heightAt(x, z) + 30, z);
}
function clearWaypoint() { wp = null; if (wpBeam) wpBeam.visible = false; $('nav').style.display = 'none'; }
function updateNav() {
  if (!wp || mode !== 'play') { $('nav').style.display = 'none'; return; }
  const dx = wp.x - me.x, dz = wp.z - me.z, d = Math.hypot(dx, dz);
  if (d < 6) { caption(`Cieľ dosiahnutý: ${wp.label}`, 'wp', null, 100, 2500); clearWaypoint(); return; }
  const fx2 = -Math.sin(me.yaw), fz2 = -Math.cos(me.yaw), rx = Math.cos(me.yaw), rz = -Math.sin(me.yaw);
  const a = Math.atan2(dx * rx + dz * rz, dx * fx2 + dz * fz2);
  $('nav').style.display = 'flex'; $('navArrow').style.transform = `rotate(${a}rad)`; $('navDist').textContent = `${wp.label} · ${Math.round(d)} m`;
}
const bigCv = $('bigCv'), bigCtx = bigCv.getContext('2d');
function toggleMap(force) {
  if (mode !== 'play') return;
  mapOpen = force ?? !mapOpen; $('bigmap').style.display = mapOpen ? 'flex' : 'none';
  if (mapOpen) { releaseAllInputs(); if (document.pointerLockElement) document.exitPointerLock(); const S = Math.floor(Math.min(window.innerWidth * 0.7, window.innerHeight * 0.9)); bigCv.style.width = bigCv.style.height = S + 'px'; drawBigMap(); }
}
function drawBigMap() {
  const c = bigCtx, S = 600, k = S / 400, X = (x) => (x + 200) * k, Z = (z) => (z + 200) * k;
  c.clearRect(0, 0, S, S); c.fillStyle = M.style.city ? '#55584e' : M.id === 'desert' ? '#b79a62' : '#35502b'; c.fillRect(0, 0, S, S);
  c.strokeStyle = c.fillStyle = 'rgba(90,150,200,.85)'; c.lineJoin = 'round';
  if (M.style.sea) c.fillRect(0, Z(130), S, S - Z(130));
  for (const rv of M.RIVER_PATHS) { c.lineWidth = (rv.w * 2 + 4) * k; c.beginPath(); rv.pts.forEach(([x, z], i) => (i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z)))); c.stroke(); }
  for (const l of M.LAKES) { c.beginPath(); c.arc(X(l.x), Z(l.z), (l.r + 3) * k, 0, 7); c.fill(); }
  c.fillStyle = '#8a8478'; for (const st of M.STRIPS) { const al = st.axis === 'z'; c.fillRect(X(st.cx - (al ? st.hw : st.hl)), Z(st.cz - (al ? st.hl : st.hw)), (al ? st.hw : st.hl) * 2 * k, (al ? st.hl : st.hw) * 2 * k); }
  for (const b of M.BUILDINGS) { c.fillStyle = b.roofDead ? '#4a4038' : '#b9a98c'; c.fillRect(X(b.x - b.w / 2), Z(b.z - b.d / 2), b.w * k, b.d * k); }
  c.font = 'bold 16px sans-serif'; c.textAlign = 'center';
  for (const l of M.LANDMARKS) { c.fillStyle = 'rgba(255,255,255,.85)'; c.fillText(l.name, X(l.x), Z(l.z) - 4); }
  M.SPAWNS.forEach((sp, i) => { c.fillStyle = TEAM_COL[i]; c.globalAlpha = 0.35; c.fillRect(X(sp.x - 22), Z(sp.z - 12), 44 * k, 24 * k); c.globalAlpha = 1; c.fillText(TEAM_NAME[i], X(sp.x), Z(sp.z) + 4); });
  M.POINTS.forEach((p, i) => { const [owner] = pts[i] || [-1]; c.fillStyle = owner >= 0 ? TEAM_COL[owner] : '#ddd'; c.beginPath(); c.arc(X(p.x), Z(p.z), 11, 0, 7); c.fill(); c.fillStyle = '#000'; c.fillText('ABC'[i], X(p.x), Z(p.z) + 4); c.fillStyle = '#fff'; c.fillText(p.name, X(p.x), Z(p.z) + 24); });
  for (const o of npcObjs) { c.fillStyle = '#ffd24d'; c.beginPath(); c.arc(X(o.n.x), Z(o.n.z), 4, 0, 7); c.fill(); c.fillText((o.n.role === 'medic' ? '✚ ' : o.n.role === 'ammo' ? '▣ ' : '') + o.n.name, X(o.n.x), Z(o.n.z) - 7); }
  for (const v of vehs.values()) { if (v.dead || v.team !== me.team) continue; c.fillStyle = '#ffd24d'; c.fillRect(X(v.p.x) - 4, Z(v.p.z) - 4, 8, 8); }
  for (const r of remotes.values()) { if (!r.alive || r.team !== me.team) continue; c.fillStyle = TEAM_COL[r.team]; c.beginPath(); c.arc(X(r.p.x), Z(r.p.z), 3.5, 0, 7); c.fill(); }
  if (wp) { c.strokeStyle = '#ffd24d'; c.lineWidth = 3; c.beginPath(); c.arc(X(wp.x), Z(wp.z), 9, 0, 7); c.moveTo(X(wp.x) - 14, Z(wp.z)); c.lineTo(X(wp.x) + 14, Z(wp.z)); c.moveTo(X(wp.x), Z(wp.z) - 14); c.lineTo(X(wp.x), Z(wp.z) + 14); c.stroke(); c.setLineDash([6, 6]); c.beginPath(); c.moveTo(X(me.x), Z(me.z)); c.lineTo(X(wp.x), Z(wp.z)); c.stroke(); c.setLineDash([]); }
  c.save(); c.translate(X(me.x), Z(me.z)); c.rotate(-me.yaw); c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -11); c.lineTo(-7, 8); c.lineTo(7, 8); c.closePath(); c.fill(); c.stroke(); c.restore();
}
bigCv.addEventListener('pointerdown', (e) => {
  e.preventDefault(); const r = bigCv.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * 400 - 200, z = ((e.clientY - r.top) / r.height) * 400 - 200;
  if (wp && Math.hypot(wp.x - x, wp.z - z) < 10) clearWaypoint();
  else { const near = M.POINTS.find((p) => Math.hypot(p.x - x, p.z - z) < 14) || M.LANDMARKS.find((p) => Math.hypot(p.x - x, p.z - z) < 12); setWaypoint(near ? near.x : x, near ? near.z : z, near ? near.name : 'Bod'); }
  drawBigMap();
});
$('bmClose').addEventListener('click', () => toggleMap(false));
$('bmClear').addEventListener('click', () => { clearWaypoint(); drawBigMap(); });

function nameSprite(text, color) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
  const x = cv.getContext('2d'); x.font = 'bold 34px sans-serif'; x.textAlign = 'center';
  x.lineWidth = 6; x.strokeStyle = '#000'; x.strokeText(text, 128, 44); x.fillStyle = color; x.fillText(text, 128, 44);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, fog: false }));
  s.scale.set(2.4, 0.6, 1); s.position.y = 2.15; return s;
}

// ============ Stav ============
const input = { boost: false, brake: false, mx: 0, my: 0, fire: false, fireEdge: false, jump: false, reload: false, sprint: false, up: false, down: false, lookDX: 0, lookDY: 0 };
const me = {
  id: 0, team: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, hp: 100, alive: false,
  weapon: 'm16', primary: 'm16', ammo: {}, cool: 0, reloadT: 0, onGround: true, bob: 0, kick: 0, flashT: 0, nades: 2, zoom: false,
  seat: null, bombs: BOMB.count, rockets: ROCKET.count,
};
const roster = new Map();
const remotes = new Map();
const vehs = new Map();
const seatOf = new Map();
const nadeObjs = new Map();
let mode = 'menu', over = null, tickets = [150, 150], pts = [[-1, 0], [-1, 0], [-1, 0]];
let deathT = 0, lastSend = 0, lastVSend = 0, hitT = 0, dmgA = 0, scoreOn = false, shake = 0;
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
for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) document.addEventListener(ev, () => initAudio(), { passive: true });
let actx = null, noiseBuf = null, engine = null, master = null;
function initAudio() {
  if (actx) { if (actx.state !== 'running') actx.resume?.(); return; }
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    master = actx.createGain(); master.gain.value = settings.master / 100; master.connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.7, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  } catch { actx = null; }
}
const sfxV = () => settings.sfx / 100;
function playNoise(vol, freq, rate = 1) {
  if (!actx || vol * sfxV() < 0.02) return;
  const s = actx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = rate;
  const f = actx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = actx.createGain(); g.gain.value = Math.min(1, vol) * 0.7 * sfxV();
  s.connect(f); f.connect(g); g.connect(master); s.start();
}
function playShot(vol, wid) { playNoise(vol, wid === 'mg' ? 1500 : wid === 'sniper' ? 900 : wid === 'pistol' ? 3000 : 2000, wid === 'sniper' ? 0.6 : 1); }
function beep(freq, dur, vol = 0.15) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain();
  o.frequency.value = freq; g.gain.value = vol * sfxV(); g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
  o.connect(g); g.connect(master); o.start(); o.stop(actx.currentTime + dur);
}
function engineSound(type, speed01) {
  if (!actx) return;
  if (!engine) {
    const o = actx.createOscillator(), g = actx.createGain(), f = actx.createBiquadFilter();
    o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 400; g.gain.value = 0;
    o.connect(f); f.connect(g); g.connect(master); o.start(); engine = { o, g, f };
  }
  if (type < 0) { engine.g.gain.value = 0; return; }
  const base = type === 1 ? 38 : type === 2 ? 30 : 48;
  engine.o.frequency.value = base + speed01 * (type === 1 ? 24 : 60);
  engine.g.gain.value = (0.07 + speed01 * 0.05) * (settings.engine / 100) * 1.4;
}
const vib = (a, b, ms) => { if (settings.vibration) rumble(a, b, ms); };

// ============ Titulky (popis zvukov) ============
const capLast = new Map();
function dirInfo(x, z) {
  const dx = x - camera.position.x, dz = z - camera.position.z, dist = Math.hypot(dx, dz);
  const yaw = me.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const a = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz); // 0 = vpredu, + = vpravo
  const sec = Math.round(a / (Math.PI / 4)); // -4..4
  const arrows = { 0: '▲', 1: '◥', 2: '▶', 3: '◢', 4: '▼', '-1': '◤', '-2': '◀', '-3': '◣', '-4': '▼' };
  return { arrow: arrows[sec], dist: Math.round(dist) };
}
function caption(text, key, pos, gapMs = 1200, ttl = 3200) {
  if (!settings.subtitles || mode !== 'play') return;
  const now = performance.now();
  if ((capLast.get(key) || 0) > now - gapMs) return;
  capLast.set(key, now);
  let t = `[${text}]`;
  if (pos && settings.subDir) { const d = dirInfo(pos[0], pos[1]); t += ` ${d.arrow} ${d.dist} m`; }
  const el = document.createElement('div'); el.textContent = t; $('caps').appendChild(el);
  while ($('caps').children.length > 4) $('caps').firstChild.remove();
  setTimeout(() => { el.style.opacity = 0; setTimeout(() => el.remove(), 500); }, ttl);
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
    if (e.kind === 'spray') { e.vy -= 12 * dt; e.m.position.x += e.vx * dt; e.m.position.y += e.vy * dt; e.m.position.z += e.vz * dt; e.m.scale.setScalar(e.r * (1 - k * 0.4)); e.m.material.opacity = 0.85 * (1 - k); }
    else if (e.kind === 'fire') { e.m.scale.setScalar(0.5 + e.r * Math.min(1, k * 2.2)); e.m.material.opacity = Math.max(0, 0.95 * (1 - k)); }
    else if (e.kind === 'smoke') { e.m.scale.setScalar(0.5 + e.r * k * 1.5); e.m.position.y += e.vy * dt; e.m.material.opacity = Math.max(0, 0.65 * (1 - k)); }
    if (e.life <= 0) { scene.remove(e.m); e.m.material.dispose(); fx.splice(i, 1); }
  }
}

// ============ Strely (vizuál letu), dopady, diery, trosky ============
const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
const bulletVis = new Map();
function spawnBulletVis(id, wid, o, v, own) {
  const cannon = wid === 'cannon' || wid === 'rocket';
  const m = new THREE.Mesh(tracerGeo, cannon ? new THREE.MeshBasicMaterial({ color: 0xffb040, fog: false }) : tracerMat);
  const pos = new THREE.Vector3(o[0], o[1], o[2]), vel = new THREE.Vector3(v[0], v[1], v[2]);
  if (own) { const fw = vel.clone().normalize(); pos.addScaledVector(fw, 0.9); pos.y -= 0.12; pos.x += Math.cos(me.yaw) * 0.16; pos.z -= Math.sin(me.yaw) * 0.16; }
  m.position.copy(pos); scene.add(m);
  bulletVis.set(id, { m, pos, vel, life: 2.5, trail: wid === 'rocket', tr: 0, thick: cannon || wid === 'rocket' ? 7 : wid === 'jetgun' || wid === 'mg' ? 2.4 : wid === 'shotgun' ? 1.2 : 1.8 });
}
function stepBulletVis(dt) {
  for (const [id, b] of bulletVis) {
    b.vel.y -= 9.81 * dt; b.pos.addScaledVector(b.vel, dt); b.life -= dt;
    const sp = b.vel.length();
    b.m.position.copy(b.pos).addScaledVector(b.vel, -0.5 * Math.min(0.035, 10 / sp));
    b.m.scale.set(b.thick, b.thick, Math.max(1.2, Math.min(9, sp * 0.03))); b.m.lookAt(b.pos.x + b.vel.x, b.pos.y + b.vel.y, b.pos.z + b.vel.z);
    if (b.trail) { b.tr -= dt; if (b.tr <= 0) { b.tr = 0.04; smokePuff(b.pos.x, b.pos.y, b.pos.z, false); } }
    if (b.life <= 0) { scene.remove(b.m); bulletVis.delete(id); }
  }
}
function dropBulletVis(id) { const b = bulletVis.get(id); if (b) { scene.remove(b.m); bulletVis.delete(id); } }

// diery po strelách
const HOLE_MAX = 700;
let holeMesh = null, holeN = 0; const holesByWall = new Map();
function initHoles() {
  holeMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 8), new THREE.MeshBasicMaterial({ color: 0x15100c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), HOLE_MAX);
  for (let i = 0; i < HOLE_MAX; i++) holeMesh.setMatrixAt(i, ZERO_M);
  holeMesh.frustumCulled = false; holeN = 0; holesByWall.clear(); world.add(holeMesh);
}
const _q = new THREE.Quaternion(), _z = new THREE.Vector3(0, 0, 1), _o = new THREE.Object3D();
function addHole(wall, x, y, z, nx, ny, nz) {
  if (!holeMesh) return;
  const i = holeN++ % HOLE_MAX;
  _q.setFromUnitVectors(_z, new THREE.Vector3(nx, ny, nz).normalize());
  _o.position.set(x + nx * 0.02, y + ny * 0.02, z + nz * 0.02); _o.quaternion.copy(_q); _o.rotateZ(Math.random() * 6); _o.scale.setScalar(0.6 + Math.random() * 0.9); _o.updateMatrix();
  holeMesh.setMatrixAt(i, _o.matrix); holeMesh.instanceMatrix.needsUpdate = true;
  if (wall >= 0) { if (!holesByWall.has(wall)) holesByWall.set(wall, []); holesByWall.get(wall).push(i); }
}

// trosky (tehly) – jednoduchá fyzika, zostávajú ležať
const BRICK_MAX = 1600;
let brickMesh = null, brickN = 0; const bricks = [];
function initBricks() {
  brickMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), BRICK_MAX);
  const c = new THREE.Color(0xffffff);
  for (let i = 0; i < BRICK_MAX; i++) { brickMesh.setMatrixAt(i, ZERO_M); brickMesh.setColorAt(i, c); }
  brickMesh.frustumCulled = false; brickN = 0; bricks.length = 0; world.add(brickMesh);
}
const _c = new THREE.Color();
function spawnBrick(x, y, z, vx, vy, vz, sx, sy, sz, color, rest) {
  if (!brickMesh) return;
  const i = brickN++ % BRICK_MAX;
  for (let k = bricks.length - 1; k >= 0; k--) if (bricks[k].i === i) bricks.splice(k, 1);
  _c.setHex(color).multiplyScalar(0.75 + Math.random() * 0.4); brickMesh.setColorAt(i, _c); brickMesh.instanceColor.needsUpdate = true;
  const b = { i, x, y, z, vx, vy, vz, rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, wx: (Math.random() - 0.5) * 8, wy: (Math.random() - 0.5) * 8, wz: (Math.random() - 0.5) * 8, sx, sy, sz, t: 0 };
  if (rest) { b.y = M.heightAt(x, z) + sy * 0.5; b.rx = b.rz = 0; b.vx = b.vy = b.vz = 0; placeBrick(b); }
  else { bricks.push(b); placeBrick(b); }
}
function placeBrick(b) { _o.position.set(b.x, b.y, b.z); _o.rotation.set(b.rx, b.ry, b.rz); _o.scale.set(b.sx, b.sy, b.sz); _o.updateMatrix(); brickMesh.setMatrixAt(b.i, _o.matrix); brickMesh.instanceMatrix.needsUpdate = true; }
function stepBricks(dt) {
  for (let k = bricks.length - 1; k >= 0; k--) {
    const b = bricks[k]; b.t += dt;
    b.vy -= 17 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.wx * dt; b.ry += b.wy * dt; b.rz += b.wz * dt;
    const g = M.heightAt(b.x, b.z) + b.sy * 0.5;
    if (b.y < g) { b.y = g; if (b.vy < -1.2) b.vy = -b.vy * 0.28; else b.vy = 0; b.vx *= 0.7; b.vz *= 0.7; b.wx *= 0.5; b.wy *= 0.5; b.wz *= 0.5; }
    placeBrick(b);
    if ((b.vy === 0 && Math.hypot(b.vx, b.vz) < 0.25) || b.t > 6) { b.rx = Math.round(b.rx / 1.5708) * 1.5708 * 0 + b.rx * 0; b.rz = 0; placeBrick(b); bricks.splice(k, 1); }
  }
}
function debrisFromBox(b, instant, cx, cz) {
  const vol = b.hx * 2 * b.hz * 2 * b.h, n = Math.max(6, Math.min(70, Math.round(vol / 0.06)));
  const sz = Math.max(0.16, Math.min(0.55, Math.cbrt(vol / n) * 0.9)), col = b.col ?? 0x9b8f6a;
  for (let k = 0; k < n; k++) {
    const x = b.x + (Math.random() - 0.5) * 2 * b.hx, y = b.y0 + Math.random() * b.h, z = b.z + (Math.random() - 0.5) * 2 * b.hz;
    const ox = x - cx, oz = z - cz, ol = Math.hypot(ox, oz) || 1;
    if (instant) { const sc = 1.4 + Math.random() * 1.6; spawnBrick(b.x + (ox / ol) * Math.random() * sc + (Math.random() - 0.5) * b.hx, 0, b.z + (oz / ol) * Math.random() * sc + (Math.random() - 0.5) * b.hz, 0, 0, 0, sz * 1.6, sz * 0.8, sz * 0.8, col, true); }
    else spawnBrick(x, y, z, (ox / ol) * (1 + Math.random() * 2.5) + (Math.random() - 0.5) * 2, 0.5 + Math.random() * 2.5, (oz / ol) * (1 + Math.random() * 2.5) + (Math.random() - 0.5) * 2, sz * 1.6, sz * 0.8, sz * 0.8, col, false);
  }
}
function killRoof(idx, instant) {
  const bd = M.BUILDINGS[idx]; if (!bd || bd.roofGone) return;
  bd.roofGone = true; bd.roofDead = true; if (bd.roofBox) bd.roofBox.dead = true;
  (bd.roofMeshes || []).forEach((m) => { m.visible = false; });
  const n = instant ? 40 : 90;
  for (let k = 0; k < n; k++) {
    const x = bd.x + (Math.random() - 0.5) * bd.w, z = bd.z + (Math.random() - 0.5) * bd.d;
    if (instant) spawnBrick(x, 0, z, 0, 0, 0, 0.7, 0.12, 0.45, bd.roofCol, true);
    else spawnBrick(x, bd.floor + bd.h + Math.random(), z, (x - bd.x) * 0.5 + (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (z - bd.z) * 0.5 + (Math.random() - 0.5) * 2, 0.7, 0.12, 0.45, bd.roofCol, false);
  }
  if (!instant) { addBoom(bd.x, bd.floor + bd.h, bd.z, 4, 0); }
}
function killWall(i, roofIdx, instant) {
  const w = M.WALLS[i]; if (!w) return;
  if (!w.dead) M.destroyWall(i);
  if (w.visualDead) return; w.visualDead = true;
  const bd = w.bld !== undefined ? M.BUILDINGS[w.bld] : null;
  const cx = bd ? bd.x : w.boxes[0]?.x || 0, cz = bd ? bd.z : w.boxes[0]?.z || 0;
  for (const b of w.boxes) {
    if (b.inst) { b.inst.im.setMatrixAt(b.inst.i, ZERO_M); b.inst.im.instanceMatrix.needsUpdate = true; }
    if (b.roofMesh) b.roofMesh.visible = false;
    debrisFromBox(b, instant, cx, cz);
  }
  const hs = holesByWall.get(i); if (hs && holeMesh) { hs.forEach((h) => holeMesh.setMatrixAt(h, ZERO_M)); holeMesh.instanceMatrix.needsUpdate = true; }
  if (!instant) {
    const b0 = w.boxes[0];
    if (b0) { for (let k = 0; k < 6; k++) smokePuff(b0.x + (Math.random() - 0.5) * 4, b0.y0 + 1 + Math.random() * 2, b0.z + (Math.random() - 0.5) * 4, false); const d = Math.hypot(b0.x - camera.position.x, b0.z - camera.position.z); playNoise(0.9 / (1 + d / 30), 380, 0.45); if (d < 40) shake = Math.max(shake, 0.25 * (1 - d / 40)); caption('Zrútila sa stena', 'wall', [b0.x, b0.z], 800); }
  }
  if (roofIdx >= 0) killRoof(roofIdx, instant); else if (bd && bd.roofDead) killRoof(bd.index, instant);
}
function handleImps(list) {
  for (const [kind, x, y, z, nx, ny, nz, wall, bid] of list) {
    dropBulletVis(bid);
    if (kind === 9 || fx.length > 450) continue;
    const d = Math.hypot(x - camera.position.x, z - camera.position.z);
    if (d > 150) { if (kind === 1 && wall >= 0 && !M.WALLS[wall]?.visualDead) addHole(wall, x, y, z, nx, ny, nz); continue; }
    const col = kind === 3 ? 0xa01818 : kind === 4 ? 0xffd060 : kind === 5 ? 0xdde8ee : kind === 2 ? 0x9a7a4a : kind === 1 ? (wall >= 0 && M.WALLS[wall]?.boxes[0]?.col) || 0x9b8f6a : SURF_COL[M.surfaceAt(x, z).id] || 0x8a7a55;
    const n = kind === 3 ? 4 : kind === 5 ? 6 : 3;
    for (let k = 0; k < n; k++) spray(x, y, z, nx * (1 + Math.random() * 2.5) + (Math.random() - 0.5) * 2, (kind === 5 ? 3 : 1) + Math.random() * 2.5, nz * (1 + Math.random() * 2.5) + (Math.random() - 0.5) * 2, col);
    if (kind === 1 && wall >= 0 && !M.WALLS[wall]?.visualDead) addHole(wall, x, y, z, nx, ny, nz);
    else if (kind === 1) addHole(-1, x, y, z, nx, ny, nz);
  }
}

// Eiffelova veža (mriežkové nosníky)
function buildTower(T) {
  const hb = T.base / 2, beams = [];
  const wAt = (y) => 1.0 + (hb - 1.0) * Math.pow(1 - y / T.h, 1.9);
  const levels = [0, 7, 15, 25, 37, 51, 67, T.h], cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const P = (cx, cz, y) => new THREE.Vector3(T.x + cx * wAt(y), M.heightAt(T.x, T.z) + y, T.z + cz * wAt(y));
  for (let l = 0; l < levels.length - 1; l++) {
    const y0 = levels[l], y1 = levels[l + 1], th = Math.max(0.28, 1.1 * (1 - y0 / T.h));
    for (let c = 0; c < 4; c++) {
      const [ax, az] = cs[c], [bx, bz] = cs[(c + 1) % 4];
      beams.push([P(ax, az, y0), P(ax, az, y1), th]);
      beams.push([P(ax, az, y1), P(bx, bz, y1), th * 0.7]);
      beams.push([P(ax, az, y0), P(bx, bz, y1), th * 0.45]); beams.push([P(bx, bz, y0), P(ax, az, y1), th * 0.45]);
    }
  }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat(0x4f4538), beams.length), o = new THREE.Object3D();
  beams.forEach(([a, b, th], i) => { o.position.copy(a).add(b).multiplyScalar(0.5); o.lookAt(b); o.scale.set(th, th, a.distanceTo(b)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  world.add(im);
  const gy = M.heightAt(T.x, T.z);
  for (const [y, sz, th] of [[25, 2 * wAt(25) + 3, 1.2], [51, 2 * wAt(51) + 2.4, 1.0], [T.h * 0.93, 5.5, 3.5]]) world.add(boxMesh(sz, th, sz, 0x5a4e40, T.x, gy + y, T.z));
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.7, 14, 6), mat(0x4f4538)); spire.position.set(T.x, gy + T.h + 6, T.z); world.add(spire);
}

// ============ Granáty a bomby (vizuál) ============
const nadeGeo = new THREE.SphereGeometry(0.07, 6, 5), bombGeo = new THREE.CylinderGeometry(0.22, 0.22, 1.3, 8).rotateX(Math.PI / 2);
function spawnNade(m) {
  const mesh = new THREE.Mesh(m.bomb ? bombGeo : nadeGeo, mat(m.bomb ? 0x3a3d33 : 0x2e3a1e)); mesh.position.set(m.x, m.y, m.z); scene.add(mesh);
  nadeObjs.set(m.id, { mesh, v: new THREE.Vector3(m.vx, m.vy, m.vz), bomb: !!m.bomb });
}
function stepNades(dt) {
  for (const n of nadeObjs.values()) {
    n.v.y -= (n.bomb ? 14 : 18) * dt; n.mesh.position.addScaledVector(n.v, dt);
    if (n.bomb) n.mesh.lookAt(n.mesh.position.x + n.v.x, n.mesh.position.y + n.v.y, n.mesh.position.z + n.v.z);
    const g = M.heightAt(n.mesh.position.x, n.mesh.position.z);
    if (!n.bomb && n.mesh.position.y < g + 0.1) { n.mesh.position.y = g + 0.1; n.v.y = -n.v.y * 0.35; n.v.x *= 0.6; n.v.z *= 0.6; if (Math.abs(n.v.y) < 1) n.v.y = 0; }
  }
}

// ============ Vozidlá ============
const makeVehModel = (type, team) => [Mo.buildJeep, Mo.buildHuey, Mo.buildTank, Mo.buildJet][type](team);
function ensureVeh(e) {
  const [id, type, team, x, y, z, yaw, pitch, roll, hp, tyaw, tpitch, seats] = e;
  let v = vehs.get(id);
  if (v && (v.team !== team || v.rebuild)) { scene.remove(v.g); vehs.delete(id); v = null; }
  if (!v) {
    const g = makeVehModel(type, team); scene.add(g);
    g.rotation.order = 'YXZ';
    v = { id, type, team, g, p: new THREE.Vector3(x, y, z), yaw, pitch, roll, tyaw, tpitch, hp, seats, dead: false, speed: 0, steer: 0, last: new THREE.Vector3(x, y, z), rotor: 0, smokeT: 0, def: VEHICLES[type], vx: 0, vz: 0, vy: 0, sim: false, wrecked: false, dist: 0, flashT: 0, w: 0, wsp: 0, wspT: 0, sink: 0, sinkT: 0, steerA: 0, steerT: 0, fwd: 0, pv: 0, rv: 0, air: false, gv: 0, lastG: y, lastDir: 0, rockT: 0, spinPh: 0, trackPh: 0, sprayT: 0, low: false, spool: 0, thr: 0.5, fs: 0, stick: { x: 0, y: 0 }, crashed: false, boost: 0, boostCd: 0, idleT: 0, abrake: false, turnR: 0, gforce: 1 };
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
    const [, , , x, y, z, yaw, pitch, roll, hp, tyaw, tpitch, seats, dead, sk, wsp, st] = e;
    v.hp = hp; v.seats = seats; v.dead = !!dead;
    seats.forEach((pid, s) => { if (pid) { seatOf.set(pid, { v: v.id, s }); if (pid === me.id) mine = { v: v.id, s }; } });
    if (!v.sim) { v.tx = x; v.ty = y; v.tz = z; v.yawT = yaw; v.pitchT = pitch; v.rollT = roll; v.tyawT = tyaw; v.tpitchT = tpitch; v.sinkT = sk || 0; v.wspT = wsp || 0; v.steerT = st || 0; }
  }
  const was = me.seat;
  me.seat = mine;
  if (mine && (!was || was.v !== mine.v)) onEnterVehicle(vehs.get(mine.v));
  if (!mine && was) onLeaveVehicle(vehs.get(was.v));
  if (mine && was && was.v === mine.v && was.s !== mine.s) { const v = vehs.get(mine.v); if (v) { v.sim = mine.s === 0; if (v.sim) simInit(v); } }
}
function simInit(v) {
  v.spool = v.type === 1 ? 0 : 1; v.thr = v.type === 3 ? 0 : 0.5; v.fs = 0; v.stick.x = v.stick.y = 0; v.crashed = false; v.low = false; v.speed = 0; v.vx = v.vz = v.vy = 0; v.w = 0; v.sink = v.sinkT || 0; v.steerA = 0; v.pv = v.rv = 0; v.air = false; v.lastG = v.p.y; v.sim = true; }
function onEnterVehicle(v) {
  if (!v) return;
  if (v.type === 3) { me.bombs = BOMB.count; me.rockets = ROCKET.count; }
  v.crashed = false;
  me.zoom = false; input.fire = false;
  if (me.seat.s === 0) simInit(v);
  me.yaw = v.yaw; me.pitch = -0.15;
}
function onLeaveVehicle(v) {
  jetCam.init = false; $('fhud').style.display = 'none';
  if (v) v.sim = false;
  engineSound(-1, 0);
}

// povrchy: 0 pevná zem, 1 tráva, 2 blato / mäkká zem, 3 piesok, 4 voda
const SURF = [
  { grip: 1.0, roll: 0.6, lat: 6, sink: 0, drag: 0.004 },
  { grip: 0.85, roll: 1.1, lat: 5, sink: 0, drag: 0.006 },
  { grip: 0.38, roll: 4.5, lat: 2.2, sink: 1, drag: 0.03 },
  { grip: 0.7, roll: 2.0, lat: 4, sink: 0.12, drag: 0.01 },
  { grip: 0.2, roll: 7, lat: 1.5, sink: 1.6, drag: 0.05 },
];
const SURF_COL = [0x8a7a55, 0x6f7f45, 0x4a3320, 0xd9c08a, 0x7a9a9a];
const PHYS = {
  0: { maxF: 21, maxR: 7, engine: 3.2, stiff: 5.5, load: 0.35, power: 11, resMul: 1, wheelbase: 2.3, track: 0.8, half: 1.4, steer: 0.55, latMul: 1, sinkSens: 1, rad: 1.5 },
  2: { maxF: 8.5, maxR: 4, engine: 2.0, stiff: 5, load: 0.2, power: 6, resMul: 0.7, wheelbase: 4, track: 1.5, half: 2.6, steer: 0, latMul: 2.5, sinkSens: 0.35, turn: 0.9, rad: 2.4 },
};
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

// Pozemné vozidlá: motor → rotácia kolies → trakcia podľa povrchu → rýchlosť, drift, zapadanie do blata, odpruženie.
function driveGround(v, dt, mx, my, brake) {
  const low = !!v.low, P0 = PHYS[v.type];
  const P = low ? { ...P0, maxF: P0.maxF * 0.5, power: P0.power * 1.9 } : P0;
  const sf = M.surfaceAt(v.p.x, v.p.z), sid = sf.id, depth = sf.depth, S0 = SURF[sid];
  const S = low ? { ...S0, grip: sid === 2 ? 0.95 : Math.min(1.1, S0.grip * 1.15), roll: sid === 2 ? S0.roll * 0.35 : S0.roll, sink: sid === 2 ? 0 : S0.sink } : S0;
  if (low) v.sink = Math.max(0, v.sink - dt * 0.6);
  let fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw);
  let vf = v.vx * fx + v.vz * fz, vl = v.vx * rx + v.vz * rz;

  // --- motor a kolesá
  const thr = my;
  let target = thr > 0.05 ? thr * P.maxF : thr < -0.05 ? thr * P.maxR : vf * 0.97;
  if (brake) target = 0;
  v.w += (target - v.w) * Math.min(1, dt * P.engine * (Math.abs(thr) > 0.05 ? 1 : 3));
  const slip = v.w - vf;
  const maxTr = S.grip * 9.5 * (1 - 0.7 * Math.min(1, v.sink)) * (v.air ? 0 : 1);
  let F = clampN(slip * P.stiff, -maxTr * (brake ? 0.65 : 1.1), maxTr);
  F = clampN(F, -P.power * 1.3, P.power);
  vf += F * dt; v.w -= F * dt * P.load;

  // --- odpor (valivý, vzdušný, svah)
  const res = S.roll * 0.6 * P.resMul * (1 + v.sink * 2.2) + S.drag * P.resMul * vf * Math.abs(vf);
  const drop = Math.min(Math.abs(vf), res * dt); vf -= Math.sign(vf) * drop;
  vf -= 9.8 * Math.sin(v.pitch) * dt * 0.85;
  vl -= 9.8 * Math.sin(v.roll) * dt * 0.6;
  vl *= Math.exp(-S.lat * P.latMul * (brake ? 0.3 : 1) * (v.air ? 0.05 : 1) * dt);

  // --- zapadanie do blata
  const slipAbs = Math.abs(slip);
  if (S.sink > 0 && !v.air) {
    v.sink += dt * S.sink * depth * P.sinkSens * (0.04 + 0.16 * Math.min(1, slipAbs / 6) + (Math.abs(vf) < 1.2 ? 0.05 : 0)) * (Math.abs(vf) > 0.8 ? 0.6 : 1);
    if (Math.abs(vf) > 7) v.sink -= dt * 0.12;
  } else v.sink -= dt * (Math.abs(vf) > 1 ? 0.3 : 0.1);
  // vyhojdávanie: striedavo dopredu / dozadu
  const dir = my > 0.3 ? 1 : my < -0.3 ? -1 : 0;
  v.rockT -= dt;
  if (dir && v.lastDir && dir !== v.lastDir && Math.abs(vf) < 2.5 && v.rockT <= 0) {
    if (v.sink > 0.05) { v.sink -= 0.3 * (1 - 0.25 * Math.min(1, v.sink)); v.rockT = 0.3; }
    vf += dir * 1.6;
  }
  if (dir) v.lastDir = dir;
  v.sink = clampN(v.sink, 0, 1.4);

  // --- riadenie
  let yr;
  if (v.type === 0) {
    const lim = P.steer / (1 + Math.abs(vf) / 10);
    v.steerA += (mx * lim - v.steerA) * Math.min(1, dt * 8);
    yr = (vf * Math.tan(v.steerA)) / P.wheelbase;
    const maxYr = (S.grip * 9.5 * (1 - 0.5 * Math.min(1, v.sink))) / Math.max(4, Math.abs(vf)) * (brake ? 2.2 : 1);
    yr = clampN(yr, -maxYr, maxYr);
    v.steer = v.steerA / P.steer;
  } else {
    yr = mx * P.turn / (1 + v.sink * 1.2) * (v.air ? 0 : 1);
    v.steer = mx; v.steerA = mx;
  }
  v.yaw -= yr * dt;
  const lateralG = vf * yr;

  // --- pohyb a kolízie
  v.vx = fx * vf + rx * vl; v.vz = fz * vf + rz * vl;
  const nx = v.p.x + v.vx * dt, nz = v.p.z + v.vz * dt;
  const c = M.collide(nx, nz, P.rad, !v.def.tree);
  const px = c.x - nx, pz = c.z - nz, pen = Math.hypot(px, pz);
  if (pen > 0.02) {
    const nxn = px / pen, nzn = pz / pen, vn = v.vx * nxn + v.vz * nzn;
    if (vn < 0) { v.vx -= vn * nxn * 1.25; v.vz -= vn * nzn * 1.25; if (-vn > 6) shake = Math.max(shake, Math.min(0.5, -vn * 0.03)); v.w *= 0.7; }
  }
  v.p.x = clampN(c.x, -M.HALF + 4, M.HALF - 4); v.p.z = clampN(c.z, -M.HALF + 4, M.HALF - 4);
  fx = -Math.sin(v.yaw); fz = -Math.cos(v.yaw); rx = Math.cos(v.yaw); rz = -Math.sin(v.yaw);
  v.speed = v.vx * fx + v.vz * fz;

  // --- odpruženie: výška terénu pod kolesami, náklon, preskoky
  const L = P.half, Wd = P.track;
  const hFL = M.heightAt(v.p.x + fx * L - rx * Wd, v.p.z + fz * L - rz * Wd), hFR = M.heightAt(v.p.x + fx * L + rx * Wd, v.p.z + fz * L + rz * Wd);
  const hBL = M.heightAt(v.p.x - fx * L - rx * Wd, v.p.z - fz * L - rz * Wd), hBR = M.heightAt(v.p.x - fx * L + rx * Wd, v.p.z - fz * L + rz * Wd);
  const gAvg = Math.max((hFL + hFR + hBL + hBR) / 4, M.WATER_Y - 0.5);
  let pitchT = Math.atan2((hFL + hFR) / 2 - (hBL + hBR) / 2, 2 * L), rollT = Math.atan2((hFR + hBR) / 2 - (hFL + hBL) / 2, 2 * Wd);
  pitchT += F * 0.004 * (v.type === 0 ? 1 : 0.4); rollT += lateralG * 0.012 * (v.type === 0 ? 1 : 0.3);
  v.pv += ((pitchT - v.pitch) * 60 - v.pv * 9) * dt; v.pitch += v.pv * dt;
  v.rv += ((rollT - v.roll) * 60 - v.rv * 9) * dt; v.roll += v.rv * dt;
  v.gv = (gAvg - v.lastG) / Math.max(dt, 0.001); v.lastG = gAvg;
  if (v.air) {
    v.vy -= 22 * dt; v.p.y += v.vy * dt;
    if (v.p.y <= gAvg) { const imp = -v.vy; v.air = false; v.p.y = gAvg; v.vy = 0; if (imp > 4) { v.pv -= imp * 0.05; shake = Math.max(shake, Math.min(0.6, imp * 0.04)); v.vx *= 0.93; v.vz *= 0.93; } }
  } else {
    if (v.gv < -6 && Math.abs(vf) > 6) { v.air = true; v.vy = Math.max(v.gv * 0.5, -2); }
    else v.p.y += (gAvg - v.p.y) * Math.min(1, dt * 20);
  }
  return { slip, sid, F };
}

const fly = { lx: 0, ly: 0, px: 0, py: 0 };
// Vrtuľník: rozbeh rotora, kolektív (stúpať/klesať), náklon = pohyb, otáčanie myšou/pravou páčkou/Q-E, visenie na mieste
function flyHeli(v, dt, mx, my) {
  v.spool = Math.min(1, v.spool + dt / 4);
  const auth = v.spool * v.spool;
  v.yaw -= (fly.lx + fly.px * 1.7 * dt + ((keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0)) * 1.3 * dt) * (0.4 + 0.6 * auth);
  const up = (input.up || keys.Space || pad.btn[0] ? 1 : 0) - (input.down || keys.KeyC || pad.btn[4] ? 1 : 0);
  const tvy = up * 8 * auth - (1 - auth) * 4;
  v.vy += (tvy - v.vy) * Math.min(1, dt * (up ? 1.8 : 3.2));
  v.pitch += (-my * 0.3 - v.pitch) * Math.min(1, dt * 2.2); v.roll += (-mx * 0.35 - v.roll) * Math.min(1, dt * 2.2);
  const fx2 = -Math.sin(v.yaw), fz2 = -Math.cos(v.yaw), rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw);
  const tf = (-v.pitch / 0.3) * 36 * auth, tr = (-v.roll / 0.35) * 24 * auth;
  const k = Math.min(1, dt * 0.95);
  v.vx += (fx2 * tf + rx * tr - v.vx) * k; v.vz += (fz2 * tf + rz * tr - v.vz) * k;
  v.p.x = clampN(v.p.x + v.vx * dt, -M.HALF + 4, M.HALF - 4); v.p.z = clampN(v.p.z + v.vz * dt, -M.HALF + 4, M.HALF - 4);
  const g = M.heightAt(v.p.x, v.p.z);
  v.p.y = Math.max(g + 0.15, Math.min(140, v.p.y + v.vy * dt));
  if (v.p.y < g + 1.2 && v.vy < 0) v.vy *= 0.92;
  if (v.p.y <= g + 0.2) { v.vx *= 0.9; v.vz *= 0.9; v.pitch *= 0.9; v.roll *= 0.9; }
  v.speed = Math.hypot(v.vx, v.vz); v.w = v.speed * 0 + v.spool * 40;
  me.yaw = v.yaw; me.pitch = clampN(me.pitch - fly.ly - fly.py * 1.2 * dt, -0.7, 0.3);
}
// Stíhačka: plyn, boost, vzduchová brzda, ťah/odpor, vztlak, stall, asistent letu, rotácia pri štarte, pristátie / zrútenie
function flyJet(v, dt, mx, my) {
  if (v.crashed) return;
  const assist = settings.flightAssist, js = settings.jetSens / 5;
  const st = v.stick;
  st.x += fly.lx * 6 * js; st.y += fly.ly * 6 * js; st.x *= Math.exp(-3.2 * dt); st.y *= Math.exp(-3.2 * dt);
  const dz = (a) => Math.sign(a) * Math.pow(Math.abs(a), 1.35);
  const rollIn = clampN(-dz(st.x + fly.px * js) - ((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0)), -1, 1);
  const pitchIn = clampN(dz(st.y + fly.py * js) + ((keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0)), -1, 1);
  v.thr = clampN(v.thr + my * 0.6 * dt, 0, 1);
  const g = M.heightAt(v.p.x, v.p.z), ground = Math.max(g, M.WATER_Y - 0.5), alt = v.p.y - ground, onGround = alt <= 1.6;
  // boost (po-spaľovanie) 6 s, potom 8 s zotavenie; vzduchová brzda
  const wantBoost = (keys.ShiftLeft || input.boost || pad.btn[6]) && v.boostCd <= 0 && v.thr > 0.6;
  if (wantBoost) { v.boost += dt; if (v.boost >= 6) { v.boostCd = 8; v.boost = 0; } } else v.boost = Math.max(0, v.boost - dt * 1.2);
  if (v.boostCd > 0) v.boostCd -= dt;
  const boosting = wantBoost && v.boost > 0, abrake = !!(keys.Space || input.brake || pad.btn[0]);
  v.abrake = abrake;
  let s = v.fs;
  const thrust = 40 * v.thr + (boosting ? 26 : 0);
  s += (thrust - 0.0042 * s * s * (abrake ? 3.2 : 1)) * dt - 9.81 * Math.sin(v.pitch) * dt * 0.9;
  if (onGround && (v.thr < 0.05 || abrake)) s -= (abrake ? 16 : 9) * dt;
  s = Math.max(0, s); v.fs = s;
  const L = clampN((s - 16) / 26, 0, 1);
  // zvislé preťaženie: rýchlosť zmeny sklonu klesá pri veľkom sklone (G-limit) a rastie s rýchlosťou
  const gl = 1 - 0.35 * Math.abs(v.pitch) / 1.25;
  const canRotate = !onGround || s > 38;
  v.pitch += pitchIn * 1.05 * (canRotate ? 1 : 0) * (0.25 + 0.75 * L) * (assist ? gl : 1) * dt;
  if (!onGround && s < 30) v.pitch -= (1 - clampN((s - 18) / 12, 0, 1)) * (assist ? 0.5 : 0.9) * dt;   // stall
  if (assist) { // udržanie sklonu, stabilizácia sklonu k horizontu pri malom sklone a pri nízkej rýchlosti
    if (Math.abs(pitchIn) < 0.06 && !onGround) v.pitch -= v.pitch * (Math.abs(v.pitch) < 0.35 ? 0.35 : 0.1) * dt;
    if (onGround && s > 38 && pitchIn > 0.1) v.pitch = Math.max(v.pitch, 0.1);
  }
  v.roll += rollIn * 2.5 * (0.3 + 0.7 * L) * dt;
  if (Math.abs(rollIn) < 0.06) v.roll -= v.roll * (assist ? 1.1 : 0.4) * dt;
  v.roll = clampN(v.roll, assist ? -1.25 : -1.6, assist ? 1.25 : 1.6); v.pitch = clampN(v.pitch, -1.25, 1.25);
  const rud = clampN(mx, -1, 1);
  const yr = (v.roll * 0.9 * L * (assist ? 1 : 0.8) - rud * 0.5 * (onGround ? Math.min(1, s / 12) : L));
  v.yaw += yr * dt; v.turnR = yr;
  v.gforce = clampN(1 + Math.abs(yr) * s / 9.81 * 0.35 + pitchIn * L * 0.8, 0.4, 7);
  const cp = Math.cos(v.pitch), fxv = -Math.sin(v.yaw) * cp, fyv = Math.sin(v.pitch), fzv = -Math.cos(v.yaw) * cp;
  v.vx = fxv * s; v.vy = fyv * s; v.vz = fzv * s;
  v.p.x = clampN(v.p.x + v.vx * dt, -M.HALF + 4, M.HALF - 4); v.p.z = clampN(v.p.z + v.vz * dt, -M.HALF + 4, M.HALF - 4); v.p.y += v.vy * dt;
  const g2 = Math.max(M.heightAt(v.p.x, v.p.z), M.WATER_Y - 0.5), cl = 1.45;
  if (v.p.y <= g2 + cl) {
    const hard = v.vy < -10 || v.pitch < -0.4 || Math.abs(v.roll) > 0.55 || (s > 62 && v.vy < -5) || g2 < M.WATER_Y;
    if ((!onGround && hard) || (onGround && (Math.abs(v.roll) > 0.7 || (v.pitch < -0.5 && s > 20)))) {
      v.crashed = true; if (ws?.readyState === 1) ws.send(JSON.stringify({ t: 'crash' })); shake = 0.7; return;
    }
    v.p.y = g2 + cl; if (v.vy < 0) v.vy = 0;
    if (!(s > 38 && pitchIn > 0.12)) v.pitch += (0 - v.pitch) * Math.min(1, dt * 3);
    v.roll += (0 - v.roll) * Math.min(1, dt * 4);
  }
  v.p.y = Math.min(v.p.y, 420);
  v.speed = s; v.w = s;
  // dopĺňanie: stáť 3 s na zemi pri základni
  if (onGround && s < 3) { v.idleT += dt; if (v.idleT > 3 && ws?.readyState === 1) { v.idleT = -9; ws.send(JSON.stringify({ t: 'rearm' })); } } else if (v.idleT > 0) v.idleT = 0;
}

function driveVehicle(v, dt) {
  const type = v.type;
  const mx = clampN(input.mx + (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + pad.lx, -1, 1);
  const my = clampN(input.my + (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - pad.ly, -1, 1);
  const px = v.p.x, pz = v.p.z;
  if (type === 0 || type === 2) {
    const brake = input.brake || !!keys.Space || pad.btn[0];
    driveGround(v, dt, mx, my, brake);
    if (type === 2) { v.tyaw = turnTo(v.tyaw, me.yaw, 1.3 * dt); v.tpitch = clampN(me.pitch + 0.1, -0.12, 0.5); }
  } else if (type === 1) {
    flyHeli(v, dt, mx, my);
  } else {
    flyJet(v, dt, mx, my);
  }
  v.dist = (v.p.x - px) * -Math.sin(v.yaw) + (v.p.z - pz) * -Math.cos(v.yaw);
  v.fwd = v.dist / Math.max(dt, 0.001);
  v.wsp = v.w;
}
function sendVeh(now, v) {
  if (now - lastVSend < 50) return; lastVSend = now;
  const r = (n) => Math.round(n * 100) / 100;
  ws.send(JSON.stringify({ t: 'veh', x: r(v.p.x), y: r(v.p.y), z: r(v.p.z), yaw: r(v.yaw), pitch: r(v.pitch), roll: r(v.roll), ty: r(v.tyaw), tp: r(v.tpitch), sk: r(v.sink), ws: r(v.w), st: r(v.steer) }));
}

const tmpV = new THREE.Vector3();
function spray(x, y, z, vx, vy, vz, color) {
  const m = new THREE.Mesh(boomGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
  m.position.set(x, y, z); scene.add(m);
  fx.push({ m, life: 0.8, max: 0.8, kind: 'spray', vx, vy, vz, r: 0.18 + Math.random() * 0.22 });
}
function updateVehicles(dt) {
  const k = 1 - Math.exp(-dt * 12);
  for (const v of vehs.values()) {
    if (!v.sim) {
      v.p.x += (v.tx - v.p.x) * k; v.p.y += (v.ty - v.p.y) * k; v.p.z += (v.tz - v.p.z) * k;
      v.yaw = angLerp(v.yaw, v.yawT, k); v.pitch += (v.pitchT - v.pitch) * k; v.roll += (v.rollT - v.roll) * k;
      v.tyaw = angLerp(v.tyaw, v.tyawT, k); v.tpitch += (v.tpitchT - v.tpitch) * k;
      v.dist = (v.p.x - v.last.x) * -Math.sin(v.yaw) + (v.p.z - v.last.z) * -Math.cos(v.yaw);
      v.fwd = v.dist / Math.max(dt, 0.001);
      v.speed = Math.hypot(v.p.x - v.last.x, v.p.z - v.last.z) / Math.max(dt, 0.001);
      v.sink += (v.sinkT - v.sink) * k; v.wsp += (v.wspT - v.wsp) * k; v.steer += (v.steerT - v.steer) * k;
    }
    v.last.copy(v.p);
    const g = v.g;
    const sinkY = v.type === 0 ? v.sink * 0.42 : v.type === 2 ? v.sink * 0.55 : 0;
    const wob = v.sink > 0.5 && Math.abs(v.wsp) > 3 ? Math.sin(performance.now() / 55) * 0.02 * v.sink : 0;
    g.position.set(v.p.x, v.p.y - sinkY + wob, v.p.z); g.rotation.set(v.pitch + v.sink * 0.05, v.yaw, v.roll);
    const ud = g.userData;
    if (v.dead) {
      if (!v.wrecked) { Mo.wreck(g); v.wrecked = true; }
      v.smokeT -= dt; if (v.smokeT <= 0) { v.smokeT = 0.18; smokePuff(v.p.x, v.p.y + 1.5, v.p.z, false); if (Math.random() < 0.5) smokePuff(v.p.x, v.p.y + 1.2, v.p.z, true); }
      continue;
    }
    if (v.type === 0) {
      v.spinPh += (v.wsp / ud.wheelR) * dt;
      for (const w of ud.wheels) w.rotation.x = -v.spinPh;
      for (const f of ud.front) f.rotation.y = -clampN(v.steer, -1, 1) * 0.5;
    } else if (v.type === 1) {
      const target = v.seats[0] > 0 ? 1 : 0; v.rotor += (target - v.rotor) * Math.min(1, dt * 0.6);
      ud.rotor.rotation.y += v.rotor * 38 * dt; ud.trot.rotation.x += v.rotor * 50 * dt;
      ud.disc.material.opacity = Math.max(0, v.rotor - 0.25) * 0.2;
      if (v.seats[0] && mode === 'play') { const dd = Math.hypot(v.p.x - camera.position.x, v.p.z - camera.position.z); if (dd < 90 && !(me.seat && me.seat.v === v.id)) caption('Vrtuľník', 'heli' + v.id, [v.p.x, v.p.z], 6000, 2500); }
    } else if (v.type === 3) {
      const fl = clampN(v.wsp / 90, 0, 1.1); ud.flame.scale.set(0.5 + fl * 0.9, 0.5 + fl * 0.9, 0.3 + fl * 1.1); ud.flame.visible = v.seats[0] > 0 && v.wsp > 5;
      ud.gear.visible = v.p.y - M.heightAt(v.p.x, v.p.z) < 6 || v.wsp < 42;
      if (v.seats[0] === me.id) ud.bombs.forEach((b, i) => { b.visible = i < me.bombs; });
      v.spinPh = 0;
    } else if (v.type === 2) {
      if (ud.turret) ud.turret.rotation.y = ud.turretBase + (v.tyaw - v.yaw);
      v.trackPh += v.wsp * dt;
      if (ud.trackTex) for (const t of ud.trackTex) t.offset.x = (v.trackPh * 0.18) % 1;
      if (v.seats[0] && mode === 'play' && Math.abs(v.speed) > 1) { const dd = Math.hypot(v.p.x - camera.position.x, v.p.z - camera.position.z); if (dd < 70 && !(me.seat && me.seat.v === v.id)) caption('Tank', 'tank' + v.id, [v.p.x, v.p.z], 6000, 2500); }
    }
    // blato / prach od točiacich sa kolies
    if (v.type !== 1 && !v.air) {
      const slip = Math.abs(v.wsp - v.fwd);
      v.sprayT -= dt;
      if (slip > 2.5 && v.sprayT <= 0) {
        v.sprayT = 0.035;
        const sf = M.surfaceAt(v.p.x, v.p.z), col = SURF_COL[sf.id], fxv = -Math.sin(v.yaw), fzv = -Math.cos(v.yaw), rxv = Math.cos(v.yaw), rzv = -Math.sin(v.yaw);
        const sg = Math.sign(v.wsp) || 1, n = sf.id === 2 ? 3 : 1;
        for (let i = 0; i < n; i++) {
          const side = Math.random() < 0.5 ? -1 : 1, bx = v.p.x - fxv * 1.1 * sg + rxv * side * 0.85, bz = v.p.z - fzv * 1.1 * sg + rzv * side * 0.85;
          spray(bx, v.p.y + 0.2, bz, -fxv * sg * (2 + Math.random() * 4) + rxv * side * Math.random() * 2, 2 + Math.random() * 3, -fzv * sg * (2 + Math.random() * 4) + rzv * side * Math.random() * 2, col);
        }
      }
    }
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
let leaving = false, paused = false, roomCode = '';
function startNet(first) {
  setBusy(true); setStatus('Pripájam sa…'); leaving = false;
  initAudio();
  try { ws?.close(); } catch { /* nič */ }
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => ws.send(JSON.stringify(first));
  ws.onmessage = (e) => onMsg(JSON.parse(e.data));
  ws.onclose = () => {
    setBusy(false);
    if (leaving) return;
    if (mode === 'play') { endSession(); showMenu('main', 'Spojenie so serverom sa prerušilo.'); }
    else setStatus('Nepodarilo sa pripojiť k serveru.');
  };
}
ui.onCreate = (o) => startNet({ t: 'create', ...o });
ui.onJoin = (o) => startNet({ t: 'join', ...o });
ui.onResume = () => togglePause(false);
ui.onLeave = () => leaveGame();
function leaveGame() { leaving = true; try { ws?.close(); } catch { /* nič */ } endSession(); showMenu('main'); }
function endSession() {
  mode = 'menu'; paused = false; me.alive = false; me.seat = null; me.zoom = false;
  for (const r of remotes.values()) scene.remove(r.g); remotes.clear();
  for (const v of vehs.values()) scene.remove(v.g); vehs.clear();
  for (const n of nadeObjs.values()) scene.remove(n.mesh); nadeObjs.clear();
  for (const b of bulletVis.values()) scene.remove(b.m); bulletVis.clear();
  for (const e of fx) scene.remove(e.m); fx.length = 0;
  roster.clear(); seatOf.clear(); over = null; scoreOn = false;
  $('score').style.display = 'none'; $('msg').innerHTML = ''; $('caps').innerHTML = ''; clearWaypoint(); mapOpen = false; $('bigmap').style.display = 'none'; $('npcDlg').style.display = 'none'; $('deathCls').style.display = 'none'; $('scope').style.display = 'none';
  document.body.classList.remove('playing');
  engineSound(-1, 0); gunRoot.visible = false;
  if (selfBody) selfBody.g.visible = false;
  if (document.pointerLockElement) document.exitPointerLock();
}
function togglePause(force) {
  if (mode !== 'play') return;
  paused = force ?? !paused;
  if (paused) {
    input.fire = false; input.fireEdge = false; input.up = input.down = false; input.mx = input.my = 0; input.sprint = false;
    setPauseInfo(roomCode); showMenu('pause');
    if (document.pointerLockElement) document.exitPointerLock();
  } else hideMenu();
}
function setWeapon(id) {
  me.weapon = id; me.reloadT = 0; me.cool = 0.15; me.zoom = false;
  buildViewGun(); updateButtons();
}
function onMsg(m) {
  switch (m.t) {
    case 'err': leaving = true; setStatus(m.msg); setBusy(false); try { ws.close(); } catch { /* nič */ } break;
    case 'welcome':
      loadMap(m.map, true); roomCode = m.code; setBusy(false);
      $('roomCode').textContent = `Kód hry: ${m.code}${isTouch ? '' : ' · klikni do hry (myš)'}`;
      me.id = m.id; me.team = m.team; mode = 'play'; paused = false; leaving = false;
      hideMenu(); document.body.classList.add('playing');
      if (isTouch && fsSupported()) enterFullscreen();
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
    case 'nade': spawnNade(m); caption(m.bomb ? 'Bomba!' : 'Granát!', 'nade', [m.x, m.z], 800); break;
    case 'nades': me.nades = m.n; break;
    case 'bombs': me.bombs = m.n; break;
    case 'ammo': me.bombs = m.b; me.rockets = m.r; break;
    case 'npcok': if (m.wait) showDlg(M.NPCS[m.i]?.name || '', 'Chvíľu počkaj, práve som ti pomohol.'); else { if (m.hp) me.hp = m.hp; if (m.ammo) { me.ammo = {}; me.reloadT = 0; } beep(880, 0.12, 0.12); } break;
    case 'imps': handleImps(m.l); break;
    case 'wall': killWall(m.w, m.roof, false); break;
    case 'wallstate': (m.dead || []).forEach((i) => killWall(i, -1, true)); (m.roofs || []).forEach((i) => killRoof(i, true)); (m.holes || []).forEach(([w, x, y, z, nx, ny, nz]) => addHole(w, x, y, z, nx, ny, nz)); break;
    case 'wallreset': loadMap(worldMapId, true); break;
    case 'boom': {
      addBoom(m.x, m.y, m.z, m.r, m.big);
      if (m.g) { const n = nadeObjs.get(m.g); if (n) { scene.remove(n.mesh); nadeObjs.delete(m.g); } }
      const d = Math.hypot(m.x - camera.position.x, m.y - camera.position.y, m.z - camera.position.z);
      playNoise((m.big ? 1.2 : 0.9) / (1 + d / 25), 500, 0.5);
      if (d < 30) { shake = Math.max(shake, (m.big ? 0.5 : 0.3) * (1 - d / 30)); vib(0.7, 0.4, 220); }
      if (d < 120) caption(m.big ? 'Veľký výbuch' : 'Výbuch', 'boom', [m.x, m.z], 600);
      break;
    }
    case 'vreset': { const v = vehs.get(m.id); if (v) v.rebuild = true; break; }
    case 'hit': {
      const h = $('hitm'); h.className = 'hud' + (m.head ? ' head' : ''); h.style.opacity = 1; hitT = 0.18;
      beep(m.veh ? 500 : m.head ? 1400 : 900, 0.07);
      if (m.kill) { const k = $('killmsg'); k.textContent = m.head ? 'HEADSHOT!' : 'ZABITÝ'; k.style.opacity = 1; setTimeout(() => (k.style.opacity = 0), 1100); }
      break;
    }
    case 'dmg': me.hp = m.hp; dmgA = 1; vib(0.8, 0.5, 180); break;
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
  const a = new THREE.Vector3(...m.o);
  const d = a.distanceTo(camera.position), own = m.id === me.id;
  const seat = seatOf.get(m.id);
  spawnBulletVis(m.b, m.w, m.o, m.v, own);
  if (m.w === 'cannon') { addBoom(a.x, a.y, a.z, 2.2, 0); if (!own) playNoise(1 / (1 + d / 40), 700, 0.45); caption('Výstrel z kanóna', 'cannon' + m.id, [a.x, a.z], 1500); }
  else if (!own) { playShot(1 / (1 + d / 12), m.w); if (d < 100) caption(`Streľba – ${WEAPONS[m.w]?.name || ''}`, 'shot' + m.id, [a.x, a.z], 1600); }
  if ((m.w === 'mg') && seat) { const v = vehs.get(seat.v); if (v) { v.flashT = 0.05; v.flashSeat = seat.s; } }
  const r = remotes.get(m.id); if (r) r.flashT = 0.05;
}

// ============ Ovládanie ============
const keys = {};
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'KeyR') { if (drivingGround()) action('reduction'); else if (drivingJet()) action('rocket'); else input.reload = true; }
  if (e.code === 'KeyT') { settings.flightAssist = !settings.flightAssist; caption(settings.flightAssist ? 'Asistent letu zapnutý' : 'Asistent letu vypnutý', 'assist', null, 300, 1800); }
  if (e.code === 'Space') { input.jump = true; e.preventDefault(); }
  if (e.code === 'Tab') { e.preventDefault(); scoreOn = true; renderScore(); }
  if (mode !== 'play') return;
  if (e.code === 'KeyF') action('enter');
  if (e.code === 'KeyV') action('seat');
  if (e.code === 'KeyG') action('gren');
  if (e.code === 'Digit1' && !me.seat) setWeapon(me.primary);
  if (e.code === 'Digit2' && !me.seat) setWeapon('pistol');
  if (e.code === 'KeyP') togglePause();
  if (e.code === 'KeyM') toggleMap();
  if (e.code === 'KeyE') action('talk');
  if (e.code === 'Escape' && mapOpen) toggleMap(false);
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'Tab' && !over) { scoreOn = false; $('score').style.display = 'none'; } });
const canvas = $('c');
let wasLocked = false;
canvas.addEventListener('click', () => { if (!isTouch && mode === 'play' && !paused) canvas.requestPointerLock?.(); });
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) wasLocked = true; else if (wasLocked && mode === 'play' && !paused) { wasLocked = false; togglePause(true); } });
document.addEventListener('mousemove', (e) => { if (document.pointerLockElement) { input.lookDX += e.movementX; input.lookDY += e.movementY; } });
document.addEventListener('mousedown', (e) => {
  if (isTouch || !document.pointerLockElement) return;
  if (e.button === 0) { input.fire = true; input.fireEdge = true; }
  if (e.button === 2) action('zoom');
});
document.addEventListener('mouseup', (e) => { if (e.button === 0) input.fire = false; });

function action(a) {
  if (a === 'pause') { togglePause(); return; }
  if (a === 'map') { toggleMap(); return; }
  if (a === 'talk') { if (mode === 'play' && !paused && me.alive) talkNpc(); return; }
  if (mode !== 'play' || paused || !me.alive || ws?.readyState !== 1) return;
  if (a === 'enter') ws.send(JSON.stringify({ t: me.seat ? 'exit' : 'enter' }));
  else if (a === 'seat') { if (me.seat) ws.send(JSON.stringify({ t: 'seat' })); }
  else if (a === 'reduction') {
    const v = me.seat && vehs.get(me.seat.v);
    if (v && me.seat.s === 0 && (v.type === 0 || v.type === 2)) { v.low = !v.low; beep(v.low ? 220 : 440, 0.12, 0.2); caption(v.low ? 'Redukcia zapnutá' : 'Redukcia vypnutá', 'red', null, 300, 1800); }
  } else if (a === 'rocket') {
    const v = me.seat && vehs.get(me.seat.v);
    if (v && v.type === 3 && me.seat.s === 0 && me.rockets > 0) { ws.send(JSON.stringify({ t: 'rocket' })); playNoise(0.6, 800, 0.9); }
  } else if (a === 'gren') {
    if (me.seat) { const v = vehs.get(me.seat.v); if (v && v.type === 3 && me.seat.s === 0 && me.bombs > 0) { ws.send(JSON.stringify({ t: 'bomb' })); } return; }
    if (me.nades <= 0) return;
    const d = viewDir(me.yaw, me.pitch);
    ws.send(JSON.stringify({ t: 'nade', d: [d.x, d.y, d.z] }));
  } else if (a === 'swap') { if (!me.seat) setWeapon(me.weapon === 'pistol' ? me.primary : 'pistol'); }
  else if (a === 'zoom') { if (!me.seat && W().zoom) me.zoom = !me.zoom; }
}

const touches = new Map();
const joyBase = $('joyBase'), joyKnob = $('joyKnob');
const isTouchPtr = (e) => e.pointerType === 'touch' || e.pointerType === 'pen';
let layoutEdit = false;
function releaseAllInputs() {
  touches.clear(); input.mx = input.my = 0; input.sprint = false; input.fire = false; input.fireEdge = false; input.up = input.down = false; input.brake = false; input.boost = false;
  joyBase.style.display = 'none'; joyKnob.style.transform = ''; document.querySelectorAll('.tb.on').forEach((n) => n.classList.remove('on'));
}
document.addEventListener('pointerdown', (e) => {
  if (layoutEdit) { layoutDown(e); return; }
  if (!isTouchPtr(e) || mode !== 'play' || paused) return;
  if (e.target.closest?.('.ui')) return;
  e.preventDefault();
  try { e.target.setPointerCapture?.(e.pointerId); } catch { /* nič */ }
  const id = e.pointerId, x = e.clientX, y = e.clientY;
  const btn = e.target.closest?.('[data-btn]')?.dataset.btn;
  if (btn === 'fire') { touches.set(id, { role: 'fire', x, y }); input.fire = true; input.fireEdge = true; e.target.closest('.tb').classList.add('on'); }
  else if (btn === 'boost') { touches.set(id, { role: 'hold', k: 'boost' }); input.boost = true; }
  else if (btn === 'up' || btn === 'down') { touches.set(id, { role: 'hold', k: btn }); input[btn] = true; }
  else if (btn === 'jump') { if (me.seat) { touches.set(id, { role: 'hold', k: 'brake' }); input.brake = true; } else input.jump = true; }
  else if (btn === 'reload') input.reload = true;
  else if (btn === 'score') { scoreOn = !scoreOn; if (scoreOn) renderScore(); else $('score').style.display = 'none'; }
  else if (btn) action(btn);
  else if (x < window.innerWidth * 0.42) {
    if ([...touches.values()].some((v) => v.role === 'move')) return;
    touches.set(id, { role: 'move', ox: x, oy: y });
    joyBase.style.display = 'block'; joyBase.style.left = x + 'px'; joyBase.style.top = y + 'px';
  } else touches.set(id, { role: 'look', x, y });
}, { passive: false });
document.addEventListener('pointermove', (e) => {
  if (layoutEdit) { layoutMove(e); return; }
  const st = touches.get(e.pointerId); if (!st || mode !== 'play' || paused) return;
  e.preventDefault();
  if (st.role === 'move') {
    let dx = e.clientX - st.ox, dy = e.clientY - st.oy; const R = 55, len = Math.hypot(dx, dy);
    if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
    input.mx = dx / R; input.my = -dy / R; input.sprint = len > R * 0.95;
    joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
  } else if (st.role === 'look' || st.role === 'fire') {
    input.lookDX += e.clientX - st.x; input.lookDY += e.clientY - st.y; st.x = e.clientX; st.y = e.clientY;
  }
}, { passive: false });
function endPointer(e) {
  if (layoutEdit) { layoutUp(e); return; }
  const st = touches.get(e.pointerId); if (!st) return;
  if (st.role === 'move') { input.mx = input.my = 0; input.sprint = false; joyBase.style.display = 'none'; joyKnob.style.transform = ''; }
  if (st.role === 'fire') { touches.delete(e.pointerId); input.fire = [...touches.values()].some((v) => v.role === 'fire'); document.querySelectorAll('.tb.on').forEach((n) => n.classList.remove('on')); }
  if (st.role === 'hold') input[st.k] = false;
  touches.delete(e.pointerId);
}
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) document.addEventListener(ev, endPointer);
// prerušenie (hovor, prepnutie aplikácie, systémové gesto): uvoľni všetko a na mobile pauza
window.addEventListener('blur', releaseAllInputs);
document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAllInputs(); if (mode === 'play' && isTouch && !paused) togglePause(true); } else if (actx?.state === 'suspended') actx.resume?.(); });
// bez scrollovania, gumovania a zoomu stránky počas hry (iOS Safari)
document.addEventListener('touchmove', (e) => { if ((mode === 'play' || layoutEdit) && !e.target.closest?.('.card')) e.preventDefault(); }, { passive: false });
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault());

// ============ Úprava rozloženia ovládacích prvkov (presun, veľkosť) ============
const LAYOUT_IDS = ['bMap', 'bTalk', 'bFire', 'bFire2', 'bJump', 'bRel', 'bScore', 'bPause', 'bGren', 'bSwap', 'bEnter', 'bSeat', 'bZoom', 'bUp', 'bDown', 'bRed', 'bRocket', 'bBoost'];
function applyLayout() {
  const L = settings.layout || {};
  for (const id of LAYOUT_IDS) {
    const el = $(id); if (!el) continue; const o = L[id];
    if (o && Number.isFinite(o.x)) { el.style.left = o.x * 100 + '%'; el.style.top = o.y * 100 + '%'; el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = `translate(-50%,-50%) scale(${(o.s || 1) * (settings.btnScale / 100)})`; }
    else { el.style.left = el.style.top = el.style.right = el.style.bottom = ''; el.style.transform = ''; }
  }
}
let edSel = null, edLayout = {}, edDrag = null; const edPtrs = new Map();
function startLayoutEdit() {
  layoutEdit = true; releaseAllInputs(); hideMenu(); document.body.classList.add('layoutedit');
  edLayout = JSON.parse(JSON.stringify(settings.layout || {})); edSel = null;
  const sr = $('safe').getBoundingClientRect();
  for (const id of LAYOUT_IDS) { // zafixuj aktuálne polohy
    if (edLayout[id]) continue; const r = $(id).getBoundingClientRect();
    edLayout[id] = { x: (r.left + r.width / 2 - sr.left) / sr.width, y: (r.top + r.height / 2 - sr.top) / sr.height, s: 1 };
  }
  settings.layout = edLayout; applyLayout();
}
function layoutDown(e) {
  if (e.target.closest?.('#layoutBar')) return;
  const el = e.target.closest?.('.tb'); if (!el) return;
  e.preventDefault(); try { el.setPointerCapture?.(e.pointerId); } catch { /* nič */ }
  document.querySelectorAll('.tb.sel').forEach((n) => n.classList.remove('sel')); el.classList.add('sel'); edSel = el.id;
  edPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const sr = $('safe').getBoundingClientRect(), o = edLayout[el.id];
  if (edPtrs.size === 1) edDrag = { id: el.id, offX: e.clientX - (sr.left + o.x * sr.width), offY: e.clientY - (sr.top + o.y * sr.height) };
  else if (edPtrs.size === 2) { const [a, b] = [...edPtrs.values()]; edDrag = { id: el.id, pinch: Math.hypot(a.x - b.x, a.y - b.y), s0: o.s || 1 }; }
}
function layoutMove(e) {
  if (!edPtrs.has(e.pointerId) || !edDrag) return; e.preventDefault();
  edPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const o = edLayout[edDrag.id], sr = $('safe').getBoundingClientRect();
  if (edDrag.pinch) { const [a, b] = [...edPtrs.values()]; if (b) o.s = Math.max(0.5, Math.min(2.2, edDrag.s0 * Math.hypot(a.x - b.x, a.y - b.y) / edDrag.pinch)); }
  else { o.x = Math.max(0.03, Math.min(0.97, (e.clientX - edDrag.offX - sr.left) / sr.width)); o.y = Math.max(0.05, Math.min(0.95, (e.clientY - edDrag.offY - sr.top) / sr.height)); }
  applyLayout();
}
function layoutUp(e) { edPtrs.delete(e.pointerId); if (edPtrs.size === 0) edDrag = null; else if (edPtrs.size === 1) { const el = $(edSel), sr = $('safe').getBoundingClientRect(), o = edLayout[edSel], pt = [...edPtrs.values()][0]; if (o) edDrag = { id: edSel, offX: pt.x - (sr.left + o.x * sr.width), offY: pt.y - (sr.top + o.y * sr.height) }; } }
function endLayoutEdit(save) {
  layoutEdit = false; document.body.classList.remove('layoutedit'); document.querySelectorAll('.tb.sel').forEach((n) => n.classList.remove('sel')); edPtrs.clear(); edDrag = null;
  setSetting('layout', save ? edLayout : (settings.layout = {})); applyLayout();
  showMenu(mode === 'play' ? 'pause' : 'main');
}
$('lyPlus').addEventListener('click', () => { if (edSel) { edLayout[edSel].s = Math.min(2.2, (edLayout[edSel].s || 1) + 0.1); applyLayout(); } });
$('lyMinus').addEventListener('click', () => { if (edSel) { edLayout[edSel].s = Math.max(0.5, (edLayout[edSel].s || 1) - 0.1); applyLayout(); } });
$('lyReset').addEventListener('click', () => { settings.layout = {}; edLayout = {}; applyLayout(); startLayoutEdit(); });
$('lyDone').addEventListener('click', () => endLayoutEdit(true));
ui.onLayoutEdit = startLayoutEdit;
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
  const npcNear = nearestNpc(); show('bTalk', !!npcNear && !nearestEnterable());
  show('bEnter', seated || !!near);
  $('bEnter').textContent = seated ? 'VYSTÚP' : 'NASTÚP';
  show('bSeat', seated && !!v && v.def.seats.length > 1);
  show('bUp', seated && v?.type === 1 && me.seat.s === 0); show('bDown', seated && v?.type === 1 && me.seat.s === 0);
  show('bZoom', !seated && !!W().zoom);
  const drv = seated && v && me.seat.s === 0 && (v.type === 0 || v.type === 2), jetD = seated && v && v.type === 3 && me.seat.s === 0;
  show('bJump', !seated || drv || jetD); $('bJump').textContent = seated ? (jetD ? 'BRZDA' : 'BRZDA') : 'SKOK';
  show('bRocket', !!jetD); show('bBoost', !!jetD); $('bBoost').classList.toggle('on', !!(jetD && v.boost > 0));
  show('bRed', !!drv); $('bRed').classList.toggle('on', !!(drv && v.low));
  show('bRel', !seated); show('bGren', !seated || jetD); $('bGren').textContent = jetD ? 'BOMBA' : 'GRANÁT'; show('bSwap', !seated);
  const p = $('prompt');
  if (!seated && near && !isTouch) { p.style.display = 'block'; p.textContent = `F – nastúpiť (${near.def.name})`; }
  else if (npcNear && !isTouch) { p.style.display = 'block'; p.textContent = `E – rozprávať (${npcNear.n.name})`; } else p.style.display = 'none';
  const vb = $('vbox');
  if (seated && v) {
    vb.style.display = 'block';
    const kmh = Math.round(Math.abs(v.speed) * 3.6), stuck = (v.type === 0 || v.type === 2) && v.sink > 0.45;
    const alt = Math.round(v.p.y - M.heightAt(v.p.x, v.p.z)), air = me.seat.s === 0 && v.type === 3 ? ` · ${alt} m · plyn ${Math.round(v.thr * 100)}% · 💣 ${me.bombs}${v.fs < 32 && alt > 3 ? ' · ⚠ PÁD' : ''} · 🚀 ${me.rockets}${settings.flightAssist ? ' · ASIST' : ''}` : '';
    vb.innerHTML = `${v.def.name} · ${v.def.seats[me.seat.s].name}${v.type !== 1 ? ` · ${kmh} km/h` : ''}${air}${(v.type === 0 || v.type === 2) && me.seat.s === 0 && v.low ? ' · REDUKCIA' : ''}<div class="bar"><div style="width:${Math.max(0, (v.hp / v.def.hp) * 100)}%"></div></div>${stuck ? `<div style="color:#ffb86b;margin-top:3px">⚠ ZABORENÝ ${Math.round(Math.min(1, v.sink) * 100)} % – striedavo cúvaj a pridávaj plyn</div>` : ''}`;
  } else vb.style.display = 'none';
}

function updateMe(dt) {
  const zf = me.zoom ? 0.35 : 1, iy = settings.invertY ? -1 : 1, ps = (0.6 + settings.gpSens * 0.4) * zf;
  const curve = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.5);
  const svA = me.seat && vehs.get(me.seat.v);
  const airDrv = !!svA && me.seat.s === 0 && (svA.type === 1 || svA.type === 3);
  if (airDrv) { fly.lx = input.lookDX * sens * zf; fly.ly = input.lookDY * sens * zf * iy; fly.px = curve(pad.rx); fly.py = curve(pad.ry) * iy; }
  else { me.yaw -= input.lookDX * sens * zf + curve(pad.rx) * ps * dt; me.pitch -= (input.lookDY * sens * zf + curve(pad.ry) * ps * dt) * iy; fly.lx = fly.ly = fly.px = fly.py = 0; }
  input.lookDX = input.lookDY = 0;
  me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch));
  if (!me.alive) { deathT += dt; return; }
  const sv = me.seat ? vehs.get(me.seat.v) : null;
  if (sv) { updateSeated(dt, sv); return; }

  let mx = input.mx + (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + pad.lx, my = input.my + (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - pad.ly;
  const sprint = input.sprint || !!keys.ShiftLeft || pad.btn[10] || pad.btn[4];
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
  input.jump = false;
  const ratio = v.type === 1 ? Math.min(1, v.speed / 25) : Math.min(1, Math.abs(v.w) / (v.type === 0 ? 21 : 8.5));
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
  const wid = seat.role === 'mg' ? 'mg' : seat.role === 'cannon' ? 'cannon' : seat.role === 'jet' ? 'jetgun' : me.primary;
  const Wp = WEAPONS[wid];
  const want = Wp.auto ? firing() : input.fireEdge;
  input.fireEdge = false;
  if (!want || me.cool > 0) return;
  me.cool = Wp.rof;
  const eye = new THREE.Vector3(me.x, me.y + M.EYE, me.z);
  const T = aimTarget(); const d = T.clone().sub(eye).normalize();
  ws.send(JSON.stringify({ t: 'shoot', w: wid, d: [d.x, d.y, d.z].map((n) => Math.round(n * 10000) / 10000) }));
  playShot(0.8, wid === 'cannon' ? 'sniper' : wid); vib(wid === 'cannon' ? 0.9 : 0.1, 0.3, wid === 'cannon' ? 200 : 40);
  shake = Math.max(shake, wid === 'cannon' ? 0.35 : 0.05);
  if (wid === 'mg') { v.flashT = 0.05; v.flashSeat = me.seat.s; }
}
const firing = () => input.fire || pad.btn[7];
function drivingJet() { const v = me.seat && vehs.get(me.seat.v); return !!v && me.seat.s === 0 && v.type === 3; }
function drivingGround() { const v = me.seat && vehs.get(me.seat.v); return !!v && me.seat.s === 0 && (v.type === 0 || v.type === 2); }
function weaponLogic(dt, moving) {
  const wp = W();
  me.cool -= dt; me.kick *= Math.pow(0.0005, dt);
  if (me.reloadT > 0) { me.reloadT -= dt; if (me.reloadT <= 0) me.ammo[me.weapon] = wp.mag; }
  if (input.reload && me.reloadT <= 0 && ammoOf(me.weapon) < wp.mag) startReload();
  input.reload = false;
  const want = wp.auto ? firing() : input.fireEdge;
  input.fireEdge = false;
  if (want && me.cool <= 0 && me.reloadT <= 0) { if (ammoOf(me.weapon) > 0) shoot(moving); else startReload(); }
}
function startReload() { const wp = W(); me.reloadT = wp.reload; me.zoom = false; beep(300, 0.08, 0.1); setTimeout(() => beep(450, 0.06, 0.1), wp.reload * 800); }
function shoot(moving) {
  const wp = W();
  me.cool = wp.rof; me.ammo[me.weapon] = ammoOf(me.weapon) - 1;
  const d = viewDir(me.yaw, me.pitch);
  ws.send(JSON.stringify({ t: 'shoot', w: me.weapon, d: [d.x, d.y, d.z].map((n) => Math.round(n * 10000) / 10000), z: me.zoom ? 1 : 0 }));
  me.pitch += wp.recoil * (0.8 + Math.random() * 0.5); me.yaw += (Math.random() - 0.5) * wp.recoil * 0.7;
  me.kick = 1;
  if (gunFlash) { gunFlash.visible = true; gunFlash.rotation.z = Math.random() * 6; gunFlash.scale.setScalar(0.8 + Math.random() * 0.6); me.flashT = 0.04; }
  playShot(0.9, me.weapon); vib(0.15, 0.3, 45);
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
const jetCam = { init: false, x: 0, y: 0, z: 0 };
let camOverride = null;
function updateCamera(dt) {
  if (camOverride) { camera.position.set(camOverride.x, camOverride.y, camOverride.z); camera.rotation.set(camOverride.pitch, camOverride.yaw, 0); gunRoot.visible = false; return; }
  if (mode !== 'play') {
    cameraT += dt * 0.05;
    camera.position.set(Math.cos(cameraT) * 130, 45, Math.sin(cameraT) * 130 + 20);
    camera.rotation.set(-0.3, -cameraT + Math.PI / 2 + 0.2, 0);
    gunRoot.visible = false;
    return;
  }
  const sv = me.seat && me.alive ? vehs.get(me.seat.v) : null;
  const wantFov = sv ? settings.fov + 3 + (sv.type === 3 && me.seat.s === 0 ? Math.min(14, (sv.fs || 0) / 8 + (sv.boost > 0 ? 6 : 0)) : 0) : me.zoom ? settings.fov / (W().zoom || 1) : settings.fov;
  if (Math.abs(camera.fov - wantFov) > 0.1) { camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 12); camera.updateProjectionMatrix(); }
  $('scope').style.display = me.zoom && !sv ? 'block' : 'none';
  gunRoot.visible = me.alive && !sv && !me.zoom;
  if (sv && sv.type === 3 && me.seat.s === 0) {
    const cp = Math.cos(sv.pitch), fxv = -Math.sin(sv.yaw) * cp, fyv = Math.sin(sv.pitch), fzv = -Math.cos(sv.yaw) * cp;
    const tx = sv.p.x - fxv * 30, ty = sv.p.y + 6 - fyv * 12, tz = sv.p.z - fzv * 30;
    if (!jetCam.init) { jetCam.x = tx; jetCam.y = ty; jetCam.z = tz; jetCam.init = true; }
    const k = 1 - Math.exp(-dt * 9);
    jetCam.x += (tx - jetCam.x) * k; jetCam.y += (ty - jetCam.y) * k; jetCam.z += (tz - jetCam.z) * k;
    camera.position.set(jetCam.x, Math.max(jetCam.y, M.heightAt(jetCam.x, jetCam.z) + 1), jetCam.z);
    camera.lookAt(sv.p.x + fxv * 40, sv.p.y + fyv * 40 + 1, sv.p.z + fzv * 40);
  } else if (sv) {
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
let hudT = 0, miniT = 0;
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
  miniT -= dt; if (miniT <= 0) { miniT = 0.05; drawMini(); }
  drawFlightHud();
}
// HUD stíhačky: umelý horizont, rebríček sklonu, stupnice, zameriavač dela, bod dopadu bomby
const fh = $('fhud').getContext('2d'), _pv = new THREE.Vector3();
function scr(x, y, z) { _pv.set(x, y, z).project(camera); return [(_pv.x * 0.5 + 0.5) * fh.canvas.width, (-_pv.y * 0.5 + 0.5) * fh.canvas.height, _pv.z < 1]; }
function drawFlightHud() {
  const v = me.seat && vehs.get(me.seat.v), cv = fh.canvas;
  if (!v || v.type !== 3 || me.seat.s !== 0 || !me.alive) { cv.style.display = 'none'; return; }
  cv.style.display = 'block';
  if (cv.width !== cv.clientWidth) { cv.width = cv.clientWidth; cv.height = cv.clientHeight; }
  const W2 = cv.width, H2 = cv.height, cx = W2 / 2, cy = H2 / 2;
  fh.clearRect(0, 0, W2, H2); fh.lineWidth = 2; fh.strokeStyle = 'rgba(120,255,140,.85)'; fh.fillStyle = 'rgba(120,255,140,.9)'; fh.font = 'bold 13px monospace';
  // horizont + rebríček sklonu
  fh.save(); fh.translate(cx, cy); fh.rotate(-v.roll);
  const pp = H2 * 0.9;
  for (let a = -40; a <= 40; a += 10) { const y = -(a * Math.PI / 180 - v.pitch) * pp / 1.2; if (Math.abs(y) > H2 * 0.4) continue; const w = a === 0 ? 150 : 50; fh.beginPath(); fh.moveTo(-w, y); fh.lineTo(-18, y); fh.moveTo(18, y); fh.lineTo(w, y); fh.stroke(); if (a) fh.fillText(String(a), w + 6, y + 4); }
  fh.restore();
  fh.beginPath(); fh.moveTo(cx - 24, cy); fh.lineTo(cx - 8, cy); fh.moveTo(cx + 8, cy); fh.lineTo(cx + 24, cy); fh.stroke();
  // rýchlosť / výška / plyn
  const kmh = Math.round(v.fs * 3.6), alt = Math.round(v.p.y - M.heightAt(v.p.x, v.p.z));
  fh.textAlign = 'right'; fh.fillText(`${kmh} km/h`, cx - 150, cy); fh.textAlign = 'left'; fh.fillText(`${alt} m`, cx + 150, cy);
  fh.fillText(`G ${v.gforce.toFixed(1)}`, cx + 150, cy + 18); fh.fillText(`HDG ${String(Math.round(((-v.yaw * 180) / Math.PI + 720) % 360)).padStart(3, '0')}`, cx - 28, cy - H2 * 0.36);
  fh.strokeRect(cx - 160, cy + H2 * 0.3, 14, 70); fh.fillRect(cx - 160, cy + H2 * 0.3 + 70 * (1 - v.thr), 14, 70 * v.thr);
  if (v.boost > 0 || v.boostCd > 0) { fh.fillStyle = v.boostCd > 0 ? 'rgba(255,170,60,.9)' : 'rgba(255,255,255,.95)'; fh.fillText(v.boostCd > 0 ? 'BOOST ' + Math.ceil(v.boostCd) : 'BOOST', cx - 190, cy + H2 * 0.3 + 90); fh.fillStyle = 'rgba(120,255,140,.9)'; }
  if (v.abrake) fh.fillText('BRZDA', cx - 190, cy + H2 * 0.3 + 108);
  if (v.fs < 32 && alt > 3) { fh.fillStyle = 'rgba(255,80,60,.95)'; fh.font = 'bold 20px monospace'; fh.textAlign = 'center'; fh.fillText('⚠ STALL – pridaj plyn, skloň nos', cx, cy + H2 * 0.2); fh.font = 'bold 13px monospace'; fh.fillStyle = 'rgba(120,255,140,.9)'; }
  // zameriavač dela (os lietadla) a odhad dopadu bomby
  const cp = Math.cos(v.pitch), fxv = -Math.sin(v.yaw) * cp, fyv = Math.sin(v.pitch), fzv = -Math.cos(v.yaw) * cp;
  const [gx, gy, gok] = scr(v.p.x + fxv * 400, v.p.y + fyv * 400 + 1, v.p.z + fzv * 400);
  if (gok) { fh.beginPath(); fh.arc(gx, gy, 14, 0, 7); fh.moveTo(gx - 22, gy); fh.lineTo(gx - 14, gy); fh.moveTo(gx + 14, gy); fh.lineTo(gx + 22, gy); fh.stroke(); }
  if (me.bombs > 0) {
    let bx = v.p.x, by = v.p.y - 1, bz = v.p.z, vx = v.vx, vy = Math.min(0, v.vy), vz = v.vz;
    for (let i = 0; i < 400; i++) { vy -= 14 * 0.1; bx += vx * 0.1; by += vy * 0.1; bz += vz * 0.1; if (by < M.heightAt(bx, bz)) break; }
    const [px, py, ok] = scr(bx, by, bz);
    if (ok) { fh.strokeStyle = 'rgba(255,200,60,.95)'; fh.beginPath(); fh.arc(px, py, 10, 0, 7); fh.moveTo(px - 16, py); fh.lineTo(px + 16, py); fh.moveTo(px, py - 16); fh.lineTo(px, py + 16); fh.stroke(); fh.strokeStyle = 'rgba(120,255,140,.85)'; }
  }
}
function drawMini() {
  const c = mini, R = 0.55;
  c.clearRect(0, 0, 120, 120);
  c.save(); c.beginPath(); c.arc(60, 60, 58, 0, 7); c.clip();
  const cs = Math.cos(me.yaw), sn = Math.sin(me.yaw);
  const toScr = (x, z) => { const dx = x - me.x, dz = z - me.z; return [60 + (dx * cs - dz * sn) * R, 60 + (dx * sn + dz * cs) * R]; };
  c.strokeStyle = 'rgba(90,150,200,.6)'; c.fillStyle = 'rgba(90,150,200,.6)'; c.lineJoin = 'round';
  for (const rv of M.RIVER_PATHS) { c.lineWidth = (rv.w * 2 + 5) * R; c.beginPath(); rv.pts.forEach(([x, z], i) => { const [sx, sy] = toScr(x, z); i ? c.lineTo(sx, sy) : c.moveTo(sx, sy); }); c.stroke(); }
  for (const l of M.LAKES) { const [sx, sy] = toScr(l.x, l.z); c.beginPath(); c.arc(sx, sy, (l.r + 3) * R, 0, 7); c.fill(); }
  c.fillStyle = 'rgba(120,110,90,.7)';
  for (const b of M.BUILDINGS) { const [sx, sy] = toScr(b.x, b.z); c.save(); c.translate(sx, sy); c.rotate(me.yaw); c.fillRect(-b.w * R / 2, -b.d * R / 2, b.w * R, b.d * R); c.restore(); }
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
  c.fillStyle = '#ffd24d'; for (const o of npcObjs) { const [sx, sy] = toScr(o.n.x, o.n.z); c.beginPath(); c.arc(sx, sy, 2.5, 0, 7); c.fill(); }
  if (wp) { let [sx, sy] = toScr(wp.x, wp.z); const dd = Math.hypot(sx - 60, sy - 60); if (dd > 52) { sx = 60 + ((sx - 60) / dd) * 52; sy = 60 + ((sy - 60) / dd) * 52; } c.strokeStyle = '#ffd24d'; c.lineWidth = 2; c.beginPath(); c.moveTo(sx, sy - 6); c.lineTo(sx + 6, sy); c.lineTo(sx, sy + 6); c.lineTo(sx - 6, sy); c.closePath(); c.stroke(); }
  c.restore();
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(60, 53); c.lineTo(55, 65); c.lineTo(65, 65); c.fill();
}
function renderScore() {
  const list = [...roster.entries()].map(([id, r]) => ({ id, ...r })).sort((a, b) => b.kills - a.kills);
  let html = '<table><tr><th>Hráč</th><th>Tím</th><th>Zabití</th><th>Smrti</th></tr>';
  for (const r of list) html += `<tr class="${r.team ? 'nva' : 'us'}${r.id === me.id ? ' me' : ''}"><td>${r.name}</td><td>${TEAM_NAME[r.team]}</td><td>${r.kills}</td><td>${r.deaths}</td></tr>`;
  $('scoreBox').innerHTML = html + '</table>'; $('score').style.display = 'flex';
}

// ============ Ovládač ============
let padScore = false, pausedAtFrameStart = false;
function handlePad() {
  if (!pad.connected) return;
  if (pad.edge[9]) { if (!pausedAtFrameStart) togglePause(); return; }
  if (paused) return;
  if (pad.edge[7]) input.fireEdge = true;
  if (pad.edge[0] && !me.seat) input.jump = true;
  if (pad.edge[2]) { if (drivingGround()) action('reduction'); else if (drivingJet()) action('rocket'); else input.reload = true; }
  if (pad.edge[4] && drivingJet()) action('rocket');
  if (pad.edge[3]) action('enter');
  if (pad.edge[1]) action('swap');
  if (pad.edge[5]) action('gren');
  if (pad.edge[6]) action('zoom');
  if (pad.edge[14] || pad.edge[15]) action('seat');
  if (pad.edge[12]) action('talk');
  if (pad.edge[13]) toggleMap();
  if (pad.btn[8]) { if (!scoreOn) { scoreOn = true; renderScore(); } padScore = true; }
  else if (padScore) { padScore = false; if (!over) { scoreOn = false; $('score').style.display = 'none'; } }
}

// ============ Hlavný cyklus ============
let last = performance.now(), fpsAcc = 0, fpsN = 0, qAcc = 0, qN = 0, qHigh = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const cap = mode === 'play' ? Number(settings.fpsCap) : 30;      // v menu stačí 30 FPS (batéria)
  if (cap && now - last < 1000 / cap - 2) return;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (settings.autoQuality && mode === 'play' && !paused) {       // dynamické rozlíšenie podľa FPS
    qAcc += dt; qN++;
    if (qAcc > 1.5) {
      const fps = qN / qAcc; qAcc = 0; qN = 0;
      if (fps < 38 && renderScale > 0.55) { renderScale = Math.max(0.55, renderScale - 0.12); qHigh = 0; applyQuality(); }
      else if (fps > (cap || 60) * 0.95 && renderScale < 1) { qHigh += 1.5; if (qHigh > 7) { renderScale = Math.min(1, renderScale + 0.08); qHigh = 0; applyQuality(); } } else qHigh = 0;
    }
  }
  pollPad(settings.gpDead);  pollPad(settings.gpDead);
  pausedAtFrameStart = paused;
  if (ui.visible) navUpdate(dt);
  if (mode === 'play') {
    handlePad();
    if (!paused) { updateMe(dt); sendInput(now); }
    updateHud(dt);
  }
  updateVehicles(dt); updateRemotes(dt); stepNades(dt); stepBulletVis(dt); stepBricks(dt); updateFx(dt); updateFlags(); updateNpcs(dt); updateNav(); if (mapOpen) { mapT -= dt; if (mapT <= 0) { mapT = 0.25; drawBigMap(); } } updateCamera(dt);
  renderer.render(scene, camera);
  if (settings.showFps) { fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { $('fps').textContent = `${Math.round(fpsN / fpsAcc)} FPS`; fpsAcc = 0; fpsN = 0; } }
}
loadMap('jungle');
onSettings((k, v) => { if (k === 'layout' || k === 'btnScale') applyLayout(); applySettings(k); });
applySettings(); applyLayout();
showMenu('main');
requestAnimationFrame(frame);
const ready = () => setReady(true);
Promise.all([Mo.loadGuns(), Mo.loadTank()]).then(ready).catch(ready);
window.__vs = { talkNpc, toggleMap, setWaypoint, get wp() { return wp; }, get npcs() { return npcObjs; }, input, settings, killWall, handleImps, addHole, killRoof, setCam: (c) => { camOverride = c; }, me, remotes, vehs, get M() { return M; }, action, loadMap, get paused() { return paused; }, togglePause };
