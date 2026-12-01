// Podpora ovládačov (PS4 DualShock / DualSense, Xbox cez Bluetooth alebo USB) – Gamepad API, "standard" mapovanie.
// Tlačidlá: 0 A/✕, 1 B/○, 2 X/□, 3 Y/△, 4 LB/L1, 5 RB/R1, 6 LT/L2, 7 RT/R2, 8 Back/Share, 9 Start/Options, 10 L3, 11 R3, 12-15 D-pad
export const pad = { connected: false, name: '', type: '', standard: true, lx: 0, ly: 0, rx: 0, ry: 0, btn: new Array(17).fill(false), edge: new Array(17).fill(false), _prev: new Array(17).fill(false), _gp: null };

function radial(x, y, dead) {
  const m = Math.hypot(x, y);
  if (m < dead) return [0, 0];
  const k = (m - dead) / (1 - dead) / m;
  return [x * k, y * k];
}
function typeOf(id) {
  const s = id.toLowerCase();
  if (/xbox|xinput|045e/.test(s)) return 'Xbox';
  if (/dualsense|0ce6/.test(s)) return 'PS5';
  if (/dualshock|054c|wireless controller|ps4|09cc|05c4/.test(s)) return 'PS4';
  return 'Ovládač';
}
export function pollPad(deadPct = 12) {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  let g = null;
  for (const p of list) if (p && p.connected) { g = p; break; }
  if (!g) { pad.connected = false; pad._gp = null; pad.edge.fill(false); pad.btn.fill(false); pad.lx = pad.ly = pad.rx = pad.ry = 0; return pad; }
  pad.connected = true; pad._gp = g; pad.name = g.id; pad.type = typeOf(g.id); pad.standard = g.mapping === 'standard';
  const dead = Math.max(0, Math.min(0.5, deadPct / 100));
  [pad.lx, pad.ly] = radial(g.axes[0] || 0, g.axes[1] || 0, dead);
  [pad.rx, pad.ry] = radial(g.axes[2] || 0, g.axes[3] || 0, dead);
  for (let i = 0; i < 17; i++) {
    const b = g.buttons[i]; const on = !!b && (b.pressed || b.value > 0.5);
    pad.edge[i] = on && !pad._prev[i]; pad._prev[i] = on; pad.btn[i] = on;
  }
  return pad;
}
export function rumble(strong, weak, ms) {
  const a = pad._gp?.vibrationActuator;
  if (!a || !a.playEffect) return;
  a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
}
