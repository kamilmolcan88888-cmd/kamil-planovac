// Modely: zbrane (Quaternius, CC0 – OBJ), tank (32kda, CC0 – GLB), jeep M151 a vrtuľník UH-1 (procedurálne).
import * as THREE from 'three';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WEAPONS } from '/shared/defs.js';

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
export function box(w, h, d, c, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === 'object' ? c : lam(c));
  m.position.set(x, y, z); return m;
}
function cyl(rt, rb, h, c, x = 0, y = 0, z = 0, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof c === 'object' ? c : lam(c));
  m.position.set(x, y, z); return m;
}

// ---------- zbrane ----------
const gunCache = new Map();
export async function loadGuns() {
  const names = [...new Set(Object.values(WEAPONS).map((w) => w.model).filter(Boolean))];
  await Promise.all(names.map(async (n) => {
    try {
      const mtl = await new MTLLoader().loadAsync(`/assets/guns/${n}.mtl`);
      mtl.preload();
      for (const k in mtl.materials) {
        const c = mtl.materials[k].color;
        c.setRGB(Math.pow(c.r, 1 / 2.2) * 1.15, Math.pow(c.g, 1 / 2.2) * 1.15, Math.pow(c.b, 1 / 2.2) * 1.15);
        mtl.materials[k].specular?.setScalar(0.12); mtl.materials[k].shininess = 25;
      }
      const loader = new OBJLoader(); loader.setMaterials(mtl);
      const obj = await loader.loadAsync(`/assets/guns/${n}.obj`);
      gunCache.set(n, obj);
    } catch (e) { console.warn('model zbrane zlyhal', n, e); }
  }));
}
// Vráti Group so zbraňou: hlaveň smeruje do -z, dĺžka podľa definície, stred hlavne ~ pri rukoväti (origin = zadná tretina).
export function makeGun(wid, fogOff = false) {
  const W = WEAPONS[wid]; const g = new THREE.Group();
  const src = W && gunCache.get(W.model);
  if (!src) { g.add(box(0.06, 0.1, W?.len || 0.6, 0x222222)); return g; }
  const o = src.clone(true);
  const bb = new THREE.Box3().setFromObject(o); const sz = bb.getSize(new THREE.Vector3()), ctr = bb.getCenter(new THREE.Vector3());
  o.position.sub(ctr);
  const holder = new THREE.Group(); holder.add(o); holder.rotation.y = Math.PI / 2; holder.scale.setScalar(W.len / sz.x);
  if (fogOff) o.traverse((m) => { if (m.material) m.material.fog = false; });
  g.add(holder);
  holder.position.z = -W.len * 0.15; // chvost zbrane za pôvodom
  return g;
}

// ---------- pomocné: guľomet na lafete ----------
function buildMG(color = 0x2a2a2a) {
  const g = new THREE.Group(); const pivot = new THREE.Group(); g.add(pivot);
  pivot.add(box(0.1, 0.14, 0.9, color, 0, 0, -0.2));
  const barrel = cyl(0.03, 0.03, 0.7, 0x1a1a1a, 0, 0.02, -0.9); barrel.rotation.x = Math.PI / 2; pivot.add(barrel);
  pivot.add(box(0.06, 0.22, 0.1, color, 0, -0.16, -0.05));
  pivot.add(box(0.2, 0.08, 0.3, 0x3b3224, 0, -0.03, 0.4));
  g.add(cyl(0.025, 0.025, 0.7, 0x333333, 0, -0.35, 0));
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  fl.position.set(0, 0.02, -1.35); fl.visible = false; pivot.add(fl);
  g.userData.pivot = pivot; g.userData.flash = fl;
  return g;
}

// ---------- JEEP M151 ----------
export function buildJeep(team) {
  const g = new THREE.Group();
  const paint = lam(team === 0 ? 0x4e5b34 : 0x5f5a3a), dark = lam(0x1c1c1c), seat = lam(0x2f3a24), metal = lam(0x6b6f68);
  const wheels = [], front = [];
  for (const [x, z, fr] of [[-0.82, -1.12, 1], [0.82, -1.12, 1], [-0.82, 1.0, 0], [0.82, 1.0, 0]]) {
    const hold = new THREE.Group(); hold.position.set(x, 0.38, z);
    const spin = new THREE.Group();
    const tire = cyl(0.38, 0.38, 0.26, dark, 0, 0, 0, 14); tire.rotation.z = Math.PI / 2;
    const hub = cyl(0.2, 0.2, 0.28, metal, 0, 0, 0, 8); hub.rotation.z = Math.PI / 2;
    const lug = box(0.3, 0.06, 0.06, 0x333333); lug.position.set(0, 0.28, 0); // pre viditeľné otáčanie
    spin.add(tire, hub, lug); hold.add(spin); g.add(hold);
    wheels.push(spin); if (fr) front.push(hold);
  }
  g.add(box(1.5, 0.12, 3.0, 0x2a2a2a, 0, 0.42, -0.05));                 // podvozok
  g.add(box(1.52, 0.5, 1.35, paint, 0, 0.72, 0.8));                       // korba
  g.add(box(1.5, 0.12, 0.9, paint, 0, 0.98, -0.55));                     // palubná doska
  g.add(box(1.38, 0.34, 1.1, paint, 0, 0.78, -1.3));                     // kapota
  g.add(box(1.6, 0.1, 0.5, paint, 0, 0.58, -1.55));                      // predný nárazník/blatník
  for (const sx of [-1, 1]) { g.add(box(0.2, 0.08, 0.7, paint, sx * 0.8, 0.8, -1.2)); g.add(box(0.2, 0.08, 0.6, paint, sx * 0.8, 0.8, 1.0)); }
  g.add(box(1.2, 0.3, 0.06, 0x1a1a1a, 0, 0.78, -1.86));                   // mriežka chladiča
  for (const sx of [-0.55, 0.55]) { const h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffeeaa })); h.position.set(sx, 0.9, -1.84); g.add(h); }
  // predné sklo
  const frameM = lam(0x222a1c);
  for (const sx of [-0.62, 0.62]) { const p = box(0.05, 0.5, 0.05, frameM, sx, 1.28, -0.35); p.rotation.x = -0.25; g.add(p); }
  g.add(box(1.3, 0.04, 0.04, frameM, 0, 1.52, -0.43));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.46), new THREE.MeshLambertMaterial({ color: 0x9fc4d8, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  glass.position.set(0, 1.28, -0.39); glass.rotation.x = -0.25; g.add(glass);
  // sedadlá a volant
  for (const [x, z] of [[-0.4, -0.1], [0.4, -0.1], [-0.4, 0.95], [0.4, 0.95]]) { g.add(box(0.42, 0.12, 0.42, seat, x, 0.62, z)); g.add(box(0.42, 0.45, 0.1, seat, x, 0.88, z + 0.22)); }
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 6, 14), dark); wheel.position.set(-0.4, 1.08, -0.55); wheel.rotation.x = 1.0; g.add(wheel);
  const col = cyl(0.02, 0.02, 0.5, 0x333333, -0.4, 0.95, -0.6); col.rotation.x = 1.0; g.add(col);
  // rezervné koleso, kanister, anténa
  const spare = cyl(0.33, 0.33, 0.22, dark, 0, 0.95, 1.5, 12); spare.rotation.x = Math.PI / 2; g.add(spare);
  g.add(box(0.36, 0.42, 0.16, 0x44502f, 0.55, 0.95, 1.52));
  g.add(cyl(0.008, 0.008, 1.6, 0x111111, 0.7, 1.6, 1.4, 4));
  // hviezda na kapote
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
  x.fillStyle = team === 0 ? '#e8e8e0' : '#cc2222'; x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 11 : 26; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  x.fill();
  const star = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true }));
  star.rotation.x = -Math.PI / 2; star.position.set(0, 0.965, -1.3); g.add(star);
  // guľomet pre zadného ľavého
  const mg = buildMG(); mg.position.set(-0.38, 1.35, 0.7); g.add(mg);
  g.userData = { wheels, front, mgs: { 2: mg }, wheelR: 0.38, hullBottom: 0 };
  return g;
}

// ---------- VRTUĽNÍK UH-1 ----------
export function buildHuey(team) {
  const g = new THREE.Group();
  const paint = lam(team === 0 ? 0x4a5236 : 0x555a3c), dark = lam(0x202020), inner = lam(0x2b2f25), metal = lam(0x555a55);
  const glassM = new THREE.MeshLambertMaterial({ color: 0x9fc4d8, transparent: true, opacity: 0.3, side: THREE.DoubleSide });
  // kabína
  g.add(box(2.0, 0.12, 3.2, 0x2a2a2a, 0, 0.45, 0.45));                    // podlaha
  g.add(box(2.0, 0.12, 2.9, paint, 0, 2.2, 0.35));                        // strop
  g.add(box(2.0, 1.7, 0.12, paint, 0, 1.3, 2.0));                         // zadná stena
  for (const sx of [-1, 1]) { g.add(box(0.1, 1.7, 0.9, paint, sx * 1.0, 1.3, 1.6)); g.add(box(0.1, 0.5, 1.8, paint, sx * 1.0, 0.7, 0.2)); } // boky (dvere otvorené)
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.0, 14, 10), glassM); nose.scale.set(1, 0.95, 1.5); nose.position.set(0, 1.35, -1.55); g.add(nose);
  g.add(box(2.0, 0.55, 1.7, paint, 0, 0.75, -1.6));                       // dolná časť nosa
  for (const sx of [-0.72, 0, 0.72]) g.add(box(0.05, 1.5, 0.05, lam(0x222a1c), sx, 1.4, -2.5));
  const hump = box(1.5, 0.7, 2.2, paint, 0, 2.6, 0.6); g.add(hump);        // motor
  g.add(cyl(0.12, 0.14, 1.0, metal, 0, 3.15, 0.6, 8));                     // hriadeľ rotora
  // chvostový nosník
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.5, 5.4, 10), paint); tail.rotation.x = Math.PI / 2; tail.position.set(0, 2.0, 4.6); g.add(tail);
  const fin = box(0.1, 1.7, 1.1, paint, 0, 2.7, 7.0); fin.rotation.x = 0.3; g.add(fin);
  g.add(box(1.5, 0.06, 0.55, paint, 0, 2.05, 6.7));
  // kufre a svetlá
  g.add(box(0.1, 0.35, 0.6, 0x111111, 0, 0.38, -2.3));
  // sedadlá
  for (const [x, z] of [[0.45, -1.35], [-0.45, -1.35]]) { g.add(box(0.5, 0.1, 0.5, inner, x, 0.55, z)); g.add(box(0.5, 0.6, 0.1, inner, x, 0.9, z + 0.28)); }
  g.add(box(1.6, 0.1, 0.5, inner, 0, 0.55, 1.5)); g.add(box(1.6, 0.6, 0.1, inner, 0, 0.9, 1.85));
  // pristávacie lyže
  for (const sx of [-1.05, 1.05]) {
    const sk = cyl(0.06, 0.06, 3.9, dark, sx, 0.12, 0.3, 8); sk.rotation.x = Math.PI / 2; g.add(sk);
    const up = box(0.08, 0.06, 0.5, dark, sx, 0.18, -1.75); up.rotation.x = 0.5; g.add(up);
    for (const z of [-0.6, 1.3]) { const st = cyl(0.04, 0.04, 0.6, dark, sx * 0.95, 0.4, z, 6); st.rotation.z = sx * 0.12; g.add(st); }
  }
  // hlavný rotor
  const rotor = new THREE.Group(); rotor.position.set(0, 3.7, 0.6);
  rotor.add(box(12.6, 0.05, 0.42, 0x1a1a1a));
  rotor.add(box(0.5, 0.18, 0.5, metal));
  const sb = box(2.4, 0.03, 0.12, 0x333333, 0, 0.12, 0); sb.rotation.y = Math.PI / 2; rotor.add(sb);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(6.3, 28), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02; rotor.add(disc);
  g.add(rotor);
  // chvostový rotor
  const trot = new THREE.Group(); trot.position.set(0.25, 2.7, 7.1);
  trot.add(box(0.04, 1.6, 0.14, 0x1a1a1a));
  g.add(trot);
  // dverové guľomety
  const mgs = {};
  const mgL = buildMG(); mgL.position.set(-1.1, 1.15, 0.5); g.add(mgL); mgs[2] = mgL;
  const mgR = buildMG(); mgR.position.set(1.1, 1.15, 0.5); g.add(mgR); mgs[3] = mgR;
  const mgC = buildMG(); mgC.position.set(-0.45, 1.05, -2.0); mgC.scale.setScalar(0.9); g.add(mgC); mgs[1] = mgC;
  // hviezda na boku
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
  x.fillStyle = team === 0 ? '#e8e8e0' : '#cc2222'; x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 11 : 26; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  x.fill();
  const tex = new THREE.CanvasTexture(cv);
  for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })); st.position.set(sx * 0.9 * 1.12, 1.6, 4.3); st.rotation.y = Math.PI / 2; g.add(st); }
  g.userData = { rotor, trot, disc, mgs };
  return g;
}

// ---------- TANK (GLB) ----------
let tankSrc = null;
export async function loadTank() {
  try {
    const gltf = await new GLTFLoader().loadAsync('/assets/vehicles/heavy_tank00.glb');
    tankSrc = gltf.scene;
    tankImg = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = '/assets/vehicles/nod.png'; });
  } catch (e) { console.warn('tank sa nenačítal', e); }
}
let tankImg = null;
function tankTexture(team) {
  const cv = document.createElement('canvas');
  const im = tankImg;
  cv.width = im?.width || 64; cv.height = im?.height || 64;
  const x = cv.getContext('2d');
  if (im) x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, cv.width, cv.height), p = d.data;
  const main = team === 0 ? [74, 88, 52] : [88, 92, 56], accent = team === 0 ? [58, 68, 40] : [70, 74, 44];
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2];
    const lum = (r + g + b) / 3;
    if (r > 90 && g < 70) { p[i] = accent[0]; p[i + 1] = accent[1]; p[i + 2] = accent[2]; }       // červená → tmavšia olivová
    else if (lum < 70) { p[i] = main[0]; p[i + 1] = main[1]; p[i + 2] = main[2]; }                  // čierna → olivová
    else { p[i] = 70; p[i + 1] = 70; p[i + 2] = 66; }                                                 // sivá → pásy
  }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function buildTank(team) {
  const g = new THREE.Group();
  if (!tankSrc) { g.add(box(3.2, 1.2, 6, 0x4a5236, 0, 0.9, 0)); g.userData = { mgs: {} }; return g; }
  const m = tankSrc.clone(true);
  const tex = tankTexture(team);
  m.traverse((o) => { if (o.isMesh) { o.material = new THREE.MeshLambertMaterial({ map: tex, color: 0xffffff }); } });
  const bb = new THREE.Box3().setFromObject(m); const sz = bb.getSize(new THREE.Vector3());
  const L = Math.max(sz.x, sz.z);
  m.scale.setScalar(6.4 / L);
  const bb2 = new THREE.Box3().setFromObject(m); const c = bb2.getCenter(new THREE.Vector3());
  m.position.sub(new THREE.Vector3(c.x, bb2.min.y, c.z));
  const holder = new THREE.Group(); holder.add(m); g.add(holder);
  // zisti, na ktorú stranu smeruje hlaveň, a otoč model tak, aby smeroval do -z
  g.updateMatrixWorld(true);
  const mz = m.getObjectByName('Muzzle'); const tz = new THREE.Vector3(); mz?.getWorldPosition(tz);
  if (tz.z > 0.01) holder.rotation.y = Math.PI;
  g.userData = { holder, model: m, turret: m.getObjectByName('TurretPivot'), turretBase: m.getObjectByName('TurretPivot')?.rotation.y || 0, muzzle: m.getObjectByName('Muzzle'), size: sz, mgs: {} };
  const mg = buildMG(); mg.position.set(0, 2.55, 0.9); g.add(mg); g.userData.mgs[1] = mg;
  // pásy: pruhy s posúvanou textúrou (animácia jazdy)
  const stripe = document.createElement('canvas'); stripe.width = 64; stripe.height = 8;
  const sx = stripe.getContext('2d'); sx.fillStyle = '#2b2b27'; sx.fillRect(0, 0, 64, 8); sx.fillStyle = '#4a4a42';
  for (let i = 0; i < 8; i++) sx.fillRect(i * 8, 0, 4, 8);
  g.userData.trackTex = [];
  const tw = g.userData.size.x * (6.4 / Math.max(g.userData.size.x, g.userData.size.z));
  for (const side of [-1, 1]) {
    const tex = new THREE.CanvasTexture(stripe); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(8, 1); tex.colorSpace = THREE.SRGBColorSpace;
    const pl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 5.4), new THREE.MeshLambertMaterial({ map: tex }));
    pl.position.set(side * (tw / 2 + 0.02), 0.38, 0.1);
    const mm = pl.material.map; g.add(pl); g.userData.trackTex.push(mm);
  }
  // vlajka tímu
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), new THREE.MeshBasicMaterial({ color: team ? 0xff5a4d : 0x4da3ff, side: THREE.DoubleSide }));
  fl.position.set(0.4, 3.0, 1.4); g.add(fl);
  return g;
}

// vrak
export function wreck(g) {
  g.traverse((o) => {
    if (o.isMesh && o.material && o.material.color) { o.material = o.material.clone(); o.material.color.setHex(0x151515); if (o.material.opacity < 1) o.visible = false; if (o.material.map) o.material.map = null; }
  });
}

// ---------- STÍHAČKA (F-4 pre USA, MiG-21 pre NVA) ----------
export function buildJet(team) {
  const g = new THREE.Group();
  const top = lam(team === 0 ? 0x6a7459 : 0x9ca3a6), belly = lam(team === 0 ? 0xbfc4c6 : 0xc9cdd0), dark = lam(0x25282a);
  const glass = new THREE.MeshLambertMaterial({ color: 0x9fc4d8, transparent: true, opacity: 0.4 });
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.62, 9, 14), top); fus.rotation.x = Math.PI / 2; fus.position.z = 0.3; g.add(fus);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.8, 3.6, 14), team === 0 ? top : belly); nose.rotation.x = -Math.PI / 2; nose.position.z = -6.0; g.add(nose);
  const under = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.55, 8.6, 12), belly); under.rotation.x = Math.PI / 2; under.scale.set(1, 1, 0.55); under.position.set(0, -0.35, 0.4); g.add(under);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), glass); canopy.scale.set(0.9, 0.8, 2.6); canopy.position.set(0, 0.72, -2.2); g.add(canopy);
  g.add(box(1.8, 0.9, 2.8, top, 0, -0.1, -0.8));                                    // vstupy vzduchu
  for (const sx of [-1, 1]) {
    g.add(box(0.8, 0.8, 2.6, dark, sx * 1.05, -0.05, -1.7));
    const wing = box(team === 0 ? 5.0 : 4.2, 0.14, team === 0 ? 3.4 : 5.2, top, sx * (team === 0 ? 3.1 : 2.6), -0.15, team === 0 ? 1.4 : 1.6);
    wing.rotation.y = sx * (team === 0 ? 0.62 : 0.78); g.add(wing);
    const stab = box(2.4, 0.1, 1.5, top, sx * 1.9, 0.0, 4.4); stab.rotation.y = sx * 0.5; stab.rotation.z = -sx * 0.1; g.add(stab);
  }
  const fin = box(0.14, 2.4, 2.2, top, 0, 1.7, 4.0); fin.rotation.x = -0.35; g.add(fin);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 1.0, 12), dark); nozzle.rotation.x = Math.PI / 2; nozzle.position.z = 4.9; g.add(nozzle);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3.2, 10), new THREE.MeshBasicMaterial({ color: 0xff9a30, transparent: true, opacity: 0.85 }));
  flame.rotation.x = -Math.PI / 2; flame.position.z = 6.6; g.add(flame);
  const bombs = [];
  for (const sx of [-1, 1]) for (const dz of [0, 1.5]) { const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.6, 8), lam(0x4a4a3c)); bm.rotation.x = Math.PI / 2; bm.position.set(sx * (1.9 + dz * 0.4), -0.55, 0.9 + dz); g.add(bm); bombs.push(bm); }
  const gear = new THREE.Group();
  for (const [x, z] of [[0, -3], [-1.2, 1.3], [1.2, 1.3]]) { gear.add(cyl(0.05, 0.05, 0.9, 0x333333, x, -0.95, z, 6)); const w = cyl(0.28, 0.28, 0.2, dark, x, -1.4, z, 10); w.rotation.z = Math.PI / 2; gear.add(w); }
  g.add(gear);
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = team === 0 ? '#e8e8e0' : '#cc2222'; x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 11 : 26; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.fill();
  const tex = new THREE.CanvasTexture(cv);
  for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: tex, transparent: true })); st.rotation.x = -Math.PI / 2; st.position.set(sx * 3.2, -0.07, 1.4); g.add(st); }
  g.userData = { flame, gear, bombs, mgs: {} };
  return g;
}
