// Menu: hlavné menu, multiplayer (vytvoriť / pripojiť kódom), nastavenia, pauza + ovládanie menu ovládačom.
import { settings, setSetting, onSettings } from '/settings.js';
import { pad } from '/pad.js';
import { store, copyText, fsSupported, enterFullscreen, exitFullscreen, isFullscreen } from '/storage.js';
import { CLASSES } from '/shared/defs.js';

const $ = (id) => document.getElementById(id);
export const ui = {
  cls: Number(store.get('vs_cls', 0)) || 0, map: 'jungle',
  onCreate: null, onJoin: null, onLayoutEdit: null, onResume: null, onLeave: null, onFullscreen: null,
  visible: true,
};
let stack = [], base = 'scr-main';

// ---------- obrazovky ----------
function showScreen(id, push = true) {
  document.querySelectorAll('[data-screen]').forEach((s) => { s.hidden = s.id !== id; if (s.id === id) s.scrollTop = 0; });
  if (push) stack.push(id);
  focusFirst();
}
function back() {
  if (stack.length > 1) { stack.pop(); showScreen(stack[stack.length - 1], false); }
}
export function showMenu(which = 'main', msg = '') {
  base = which === 'pause' ? 'scr-pause' : 'scr-main';
  stack = [];
  $('menu').style.display = 'flex'; $('menu').classList.toggle('pause', which === 'pause');
  ui.visible = true;
  showScreen(base);
  setStatus(msg);
  document.body.classList.remove('hudup');
}
export function hideMenu() { $('menu').style.display = 'none'; ui.visible = false; }
export function setStatus(t) { $('stC').textContent = t || ''; $('stJ').textContent = t || ''; }
export function setBusy(b) { $('bStart').disabled = b; $('bDoJoin').disabled = b; }
export function setReady(ok) { const b = $('bMulti'); b.disabled = !ok; b.textContent = ok ? 'MULTIPLAYER' : 'Načítavam modely…'; }
export function setPauseInfo(code) { $('pauseCode').textContent = code ? `Kód hry: ${code}` : ''; $('bCopy').hidden = !code; }

// ---------- profil, triedy ----------
export function buildCls(el, onPick) {
  el.innerHTML = '';
  CLASSES.forEach((c, i) => {
    const b = document.createElement('button');
    b.innerHTML = `${c.name}<small>${c.desc}</small>`;
    b.className = i === ui.cls ? 'sel' : '';
    b.addEventListener('click', () => {
      ui.cls = i; store.set('vs_cls', i);
      document.querySelectorAll('.cls').forEach((box) => [...box.children].forEach((x, j) => x.classList.toggle('sel', j === i)));
      onPick?.(i);
    });
    el.appendChild(b);
  });
}
buildCls($('clsBtnsC')); buildCls($('clsBtnsJ'));
const savedName = store.get('vs_name', '') || '';
for (const id of ['nameC', 'nameJ']) { $(id).value = savedName; $(id).addEventListener('input', (e) => { $('nameC').value = $('nameJ').value = e.target.value; store.set('vs_name', e.target.value); }); }
const getName = () => $('nameC').value.trim();

// ---------- tlačidlá ----------
$('bMulti').addEventListener('click', () => showScreen('scr-mp'));
$('bSettings').addEventListener('click', () => showScreen('scr-settings'));
$('bPauseSet').addEventListener('click', () => showScreen('scr-settings'));
$('bCreate').addEventListener('click', () => showScreen('scr-create'));
$('bJoin').addEventListener('click', () => showScreen('scr-join'));
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', back));
$('bExit').addEventListener('click', () => { try { window.close(); } catch { /* ignoruj */ } showScreen('scr-exit'); });
$('bBackMain').addEventListener('click', () => showMenu('main'));
$('bResume').addEventListener('click', () => ui.onResume?.());
$('bLeave').addEventListener('click', () => ui.onLeave?.());
$('bCopy').addEventListener('click', async () => {
  const code = $('pauseCode').textContent.replace('Kód hry: ', '');
  const okc = await copyText(code);
  $('bCopy').textContent = okc ? 'SKOPÍROVANÉ ✓' : 'KÓD: ' + code; setTimeout(() => ($('bCopy').textContent = 'KOPÍROVAŤ KÓD HRY'), 2200);
});
// celá obrazovka: iPhone Safari ju pre webové stránky nepodporuje → návod „Pridať na plochu“
if (!fsSupported()) { $('bFull').textContent = 'CELÁ OBRAZOVKA: iPhone → Zdieľať → Pridať na plochu'; $('bFull').style.fontSize = '12px'; }
$('bFull').addEventListener('click', () => { if (!fsSupported()) return; if (isFullscreen()) exitFullscreen(); else enterFullscreen(); });
$('bLayout').addEventListener('click', () => ui.onLayoutEdit?.());

// mapa a boty pri vytváraní
document.querySelectorAll('#mapBtns .mapc').forEach((b) => b.addEventListener('click', () => {
  ui.map = b.dataset.map; document.querySelectorAll('#mapBtns .mapc').forEach((x) => x.classList.toggle('sel', x === b));
}));
$('botsIn').addEventListener('input', () => ($('botsVal').textContent = $('botsIn').value));
$('bStart').addEventListener('click', () => ui.onCreate?.({ name: getName(), cls: ui.cls, map: ui.map, bots: Number($('botsIn').value) }));
$('codeIn').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
$('codeIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('bDoJoin').click(); });
$('bDoJoin').addEventListener('click', () => {
  const code = $('codeIn').value.trim();
  if (code.length < 4) { setStatus('Zadaj 4-znakový kód hry.'); return; }
  ui.onJoin?.({ name: getName(), cls: ui.cls, code });
});

// ---------- nastavenia ----------
document.querySelectorAll('#setTabs button').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('#setTabs button').forEach((x) => x.classList.toggle('sel', x === b));
  document.querySelectorAll('[data-panel]').forEach((p) => (p.hidden = p.dataset.panel !== b.dataset.tab));
  focusFirst(true);
}));
function syncControls() {
  document.querySelectorAll('[data-set]').forEach((el) => {
    const k = el.dataset.set, v = settings[k];
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
    const val = el.parentElement.querySelector('.val');
    if (val) val.textContent = k === 'btnScale' ? v + ' %' : k === 'gpDead' ? v + ' %' : v;
  });
}
document.querySelectorAll('[data-set]').forEach((el) => {
  const k = el.dataset.set;
  el.addEventListener(el.type === 'range' || el.type === 'checkbox' || el.tagName === 'SELECT' ? 'input' : 'change', () => {
    let v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
    setSetting(k, v); syncControls();
  });
});
syncControls();
function applyCss() {
  document.documentElement.style.setProperty('--tbs', settings.btnScale / 100);
  document.documentElement.style.setProperty('--cap', { s: 0.85, m: 1, l: 1.35 }[settings.subSize] || 1);
  $('fps').style.display = settings.showFps ? 'block' : 'none';
}
onSettings(applyCss); applyCss();

// ---------- ovládač: info + navigácia po menu ----------
function padText() {
  if (!pad.connected) return 'Ovládač nie je pripojený. PS4/Xbox spáruj cez Bluetooth v nastaveniach zariadenia a stlač ľubovoľné tlačidlo.';
  return `Pripojený: <b class="ok">${pad.type}</b> – ${pad.name.slice(0, 60)}${pad.standard ? '' : '<br><b class="no">Nestandardné mapovanie – niektoré tlačidlá nemusia fungovať.</b>'}`;
}
let infoT = 0;
function updatePadInfo(dt) {
  infoT -= dt; if (infoT > 0) return; infoT = 0.5;
  $('padInfo').innerHTML = '🎮 ' + padText();
  $('padHint').innerHTML = pad.connected ? `🎮 <b class="ok">${pad.type}</b> pripojený – menu ovládaš D-padom, A potvrdí, B späť` : 'Tip: ovládač PS4/Xbox spáruj cez Bluetooth a stlač ľubovoľné tlačidlo';
}
function focusables() {
  const scr = document.querySelector('[data-screen]:not([hidden])'); if (!scr) return [];
  return [...scr.querySelectorAll('button, input, select')].filter((e) => !e.disabled && e.offsetParent !== null);
}
let focusIdx = 0;
function focusFirst(keepScreen) {
  const f = focusables(); if (!f.length) return;
  focusIdx = Math.max(0, f.findIndex((e) => e.classList.contains('main')));
  if (keepScreen) focusIdx = 0;
  applyFocus(f);
}
function applyFocus(f = focusables()) {
  document.querySelectorAll('.focus').forEach((e) => e.classList.remove('focus'));
  if (!pad.connected) return;
  const e = f[Math.min(focusIdx, f.length - 1)]; if (!e) return;
  e.classList.add('focus');
  e.focus({ preventScroll: true });
  e.scrollIntoView?.({ block: 'nearest' });
}
let navCool = 0;
export function navUpdate(dt) {
  updatePadInfo(dt);
  if (!ui.visible || !pad.connected) return;
  navCool -= dt;
  const f = focusables(); if (!f.length) return;
  const up = pad.edge[12] || (pad.ly < -0.6 && navCool <= 0), down = pad.edge[13] || (pad.ly > 0.6 && navCool <= 0);
  const left = pad.edge[14] || (pad.lx < -0.6 && navCool <= 0), right = pad.edge[15] || (pad.lx > 0.6 && navCool <= 0);
  const cur = f[Math.min(focusIdx, f.length - 1)];
  if (up || down) { focusIdx = (focusIdx + (down ? 1 : -1) + f.length) % f.length; navCool = 0.22; applyFocus(f); }
  else if ((left || right) && cur) {
    navCool = 0.12;
    if (cur.type === 'range') { const st = Number(cur.step) || 1; cur.value = Number(cur.value) + (right ? st : -st) * Math.max(1, (cur.max - cur.min) / 25 | 0); cur.dispatchEvent(new Event('input')); }
    else if (cur.tagName === 'SELECT') { cur.selectedIndex = Math.max(0, Math.min(cur.options.length - 1, cur.selectedIndex + (right ? 1 : -1))); cur.dispatchEvent(new Event('input')); }
    else if (cur.closest('.tabs') || cur.closest('.cls') || cur.closest('.maps')) { focusIdx = (focusIdx + (right ? 1 : -1) + f.length) % f.length; applyFocus(f); }
  }
  if (pad.edge[0] && cur) { if (cur.type === 'checkbox') { cur.checked = !cur.checked; cur.dispatchEvent(new Event('input')); } else if (cur.tagName !== 'INPUT' || cur.type === 'button') cur.click(); else cur.focus(); }
  if (pad.edge[1]) { if (!$('scr-main').hidden || !$('scr-pause').hidden) { if (!$('scr-pause').hidden) ui.onResume?.(); } else back(); }
  if (pad.edge[9] && !$('scr-pause').hidden) ui.onResume?.();
}

// ---------- adresa servera pre kamarátov na rovnakej WiFi ----------
fetch('/lan').then((r) => r.json()).then(({ urls }) => {
  if (!urls?.length) return;
  const here = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const t = `📶 Na rovnakej WiFi sa kamaráti pripoja na: ${urls.join(' alebo ')}${here ? '' : ''}`;
  $('lanC').textContent = t; $('lanP').textContent = t;
}).catch(() => {});
