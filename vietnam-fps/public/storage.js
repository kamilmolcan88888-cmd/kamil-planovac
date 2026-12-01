// Bezpečné úložisko: localStorage môže hádzať chybu (Safari súkromný režim, zablokované cookies) → záloha v pamäti.
const mem = new Map();
let ok = true;
try { const k = '__vs_test'; localStorage.setItem(k, '1'); localStorage.removeItem(k); } catch { ok = false; }
export const storageOk = ok;
export const store = {
  get(k, def = null) { try { if (ok) { const v = localStorage.getItem(k); return v === null ? (mem.has(k) ? mem.get(k) : def) : v; } } catch { ok = false; } return mem.has(k) ? mem.get(k) : def; },
  set(k, v) { mem.set(k, String(v)); try { if (ok) localStorage.setItem(k, String(v)); } catch { ok = false; } },
};
// kopírovanie do schránky s alternatívou pre nezabezpečený kontext (http) a staršie prehliadače
export async function copyText(t) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(t); return true; } } catch { /* skús záložný spôsob */ }
  try {
    const ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:-100px;opacity:0';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length); const r = document.execCommand('copy'); ta.remove(); return r;
  } catch { return false; }
}
// celá obrazovka s predponami (Safari na iPade: webkit; iPhone Safari celú obrazovku pre stránky nepodporuje)
export const fsSupported = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
export async function enterFullscreen(el = document.documentElement) {
  try {
    const f = el.requestFullscreen || el.webkitRequestFullscreen; if (!f) return false;
    await f.call(el);
    try { await screen.orientation?.lock?.('landscape'); } catch { /* nie všade podporované */ }
    return true;
  } catch { return false; }
}
export function exitFullscreen() { const f = document.exitFullscreen || document.webkitExitFullscreen; try { f?.call(document); } catch { /* nič */ } }
export const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
