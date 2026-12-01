// Nastavenia hry (ukladajú sa bezpečne do localStorage)
import { store } from '/storage.js';
const KEY = 'vs_settings_v1';
export const DEFAULTS = {
  master: 80, sfx: 100, engine: 70, subtitles: true, subSize: 'm', subDir: true,
  quality: 'medium', fov: 72, showFps: false, bushes: true,
  sens: 9, invertY: false, layout: {}, autoQuality: true, fpsCap: 60, flightAssist: true, jetSens: 5, gpSens: 6, gpDead: 12, vibration: true, btnScale: 100,
};
function load() { try { return JSON.parse(store.get(KEY, '{}') || '{}'); } catch { return {}; } }
export const settings = { ...DEFAULTS, ...load() };
const listeners = new Set();
export const onSettings = (fn) => listeners.add(fn);
export function setSetting(k, v) {
  settings[k] = v;
  store.set(KEY, JSON.stringify(settings));
  listeners.forEach((f) => f(k, v));
}
