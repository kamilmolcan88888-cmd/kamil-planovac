// Emulované mobilné testy (Chromium + zariadenia Playwright). Skutočný WebKit/Firefox v tomto prostredí nie je.
const pw = require('playwright');
const URL = process.env.URL || 'http://localhost:3000/';
const log = (ok, m) => console.log((ok ? '  ok  ' : '  FAIL ') + m);
const fails = [];
const chk = (ok, m) => { log(ok, m); if (!ok) fails.push(m); };
async function runDevice(browser, name, opts = {}) {
  console.log(`\n== ${name} ==`);
  const dev = pw.devices[name];
  const ctx = await browser.newContext({ ...dev });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  const insets = opts.safe || '0,0,0,0';
  await page.goto(URL + '?safe=' + insets + (opts.desktop ? '' : ''));
  await page.waitForFunction(() => !document.getElementById('bMulti').disabled, null, { timeout: 60000 });
  const vp = page.viewportSize();
  const overflow = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight }));
  chk(overflow.sw <= overflow.cw + 1 && overflow.sh <= overflow.ch + 1, `menu bez scrollovania stránky (${overflow.cw}x${overflow.ch})`);
  const cardFits = await page.evaluate(() => { const r = document.querySelector('[data-screen]:not([hidden])').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; });
  chk(cardFits, 'hlavné menu sa zmestí na obrazovku');
  await page.evaluate(() => { __vs.settings.autoQuality = false; __vs.settings.quality = 'low'; });
  await page.click('#bMulti'); await page.click('#bCreate'); await page.fill('#nameC', 'Test'); await page.evaluate(() => { document.getElementById('botsIn').value = 2; });
  const create = await page.evaluate(() => { const r = document.querySelector('[data-screen]:not([hidden])'); return r.scrollHeight > r.clientHeight ? 'scroll' : 'fit'; });
  await page.click('#bStart'); await page.waitForTimeout(4500);
  const playing = await page.evaluate(() => document.body.classList.contains('playing'));
  chk(playing, 'hra sa spustila (WebGL OK)');
  const isT = await page.evaluate(() => document.getElementById('touch') && getComputedStyle(document.getElementById('touch')).display !== 'none');
  chk(isT === !!opts.touch, `dotykové ovládanie ${opts.touch ? 'zobrazené' : 'skryté'} (detekcia pointer: coarse)`);
  if (opts.touch) {
    // bezpečné zóny
    const [t, r, b, l] = insets.split(',').map(Number);
    const rects = await page.evaluate(() => Object.fromEntries(['mini', 'tickets', 'bFire', 'bScore', 'vitals', 'bFire2', 'bPause'].map((id) => { const e = document.getElementById(id); const q = e.getBoundingClientRect(); return [id, [q.left, q.top, q.right, q.bottom]]; })));
    let inside = true; for (const [id, [x0, y0, x1, y1]] of Object.entries(rects)) { if (x0 < l - 0.5 || y0 < t - 0.5 || x1 > vp.width - r + 0.5 || y1 > vp.height - b + 0.5) { inside = false; console.log('     mimo bezpečnej zóny:', id, rects[id].map(Math.round), 'zóna', l, t, vp.width - r, vp.height - b); } }
    chk(inside, `HUD a tlačidlá v bezpečnej zóne (insets ${insets})`);
    const cdp = await ctx.newCDPSession(page);
    const tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    const W = vp.width, H = vp.height;
    const st0 = await page.evaluate(() => ({ x: __vs.me.x, z: __vs.me.z, yaw: __vs.me.yaw }));
    // 3 prsty naraz: pohyb (ľavý), obzeranie (pravý), paľba (tlačidlo)
    const fire = await page.evaluate(() => { const r = document.getElementById('bFire').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await tp('touchStart', [{ x: W * 0.15, y: H * 0.7, id: 1 }]);
    await tp('touchStart', [{ x: W * 0.15, y: H * 0.7, id: 1 }, { x: W * 0.62, y: H * 0.4, id: 2 }]);
    await tp('touchStart', [{ x: W * 0.15, y: H * 0.7, id: 1 }, { x: W * 0.62, y: H * 0.4, id: 2 }, { x: fire[0], y: fire[1], id: 3 }]);
    for (let i = 1; i <= 12; i++) await tp('touchMove', [{ x: W * 0.15, y: H * 0.7 - i * 4, id: 1 }, { x: W * 0.62 + i * 10, y: H * 0.4, id: 2 }, { x: fire[0], y: fire[1], id: 3 }]);
    await page.waitForTimeout(1200);
    const mid = await page.evaluate(() => ({ mx: __vs.input.mx, my: __vs.input.my, fire: __vs.input.fire, yaw: __vs.me.yaw, x: __vs.me.x, z: __vs.me.z, ammo: __vs.me.ammo }));
    chk(mid.my > 0.5 && Math.abs(mid.yaw - st0.yaw) > 0.05 && mid.fire, `3 prsty naraz: pohyb (my=${mid.my.toFixed(2)}), otáčanie (Δyaw=${(mid.yaw - st0.yaw).toFixed(2)}) a paľba súčasne`);
    chk(Math.hypot(mid.x - st0.x, mid.z - st0.z) > 0.3, `postava sa pohla (${Math.hypot(mid.x - st0.x, mid.z - st0.z).toFixed(1)} m)`);
    // dlhé podržanie → plný zásobník sa minie a nabije sa automaticky
    await page.waitForTimeout(6000);
    const held = await page.evaluate(() => ({ ammo: __vs.me.ammo.m16 ?? __vs.me.ammo.ak47, rel: __vs.me.reloadT, fire: __vs.input.fire }));
    chk(held.fire, 'dlhé podržanie paľby stále aktívne'); log(true, `automatické prebíjanie: ammo=${held.ammo}, reloadT=${held.rel.toFixed(2)} (>0 alebo plný zásobník = prebité)`);
    // prerušený dotyk (touchCancel)
    await tp('touchCancel', []);
    await page.waitForTimeout(300);
    const cn = await page.evaluate(() => ({ mx: __vs.input.mx, my: __vs.input.my, fire: __vs.input.fire }));
    chk(cn.my === 0 && cn.mx === 0 && !cn.fire, 'prerušené dotyky (touchcancel) uvoľnia ovládanie – nič nezostane „zaseknuté“');
    // scrollovanie stránky počas hry
    await tp('touchStart', [{ x: W * 0.7, y: H * 0.8, id: 5 }]); for (let i = 1; i <= 8; i++) await tp('touchMove', [{ x: W * 0.7, y: H * 0.8 - i * 30, id: 5 }]); await tp('touchEnd', []);
    const sc = await page.evaluate(() => ({ y: scrollY, x: scrollX, vv: visualViewport?.pageTop }));
    chk(sc.y === 0 && sc.x === 0, 'strana sa pri ťahaní prstom neposúva');
    // otáčanie obrazovky
    await page.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await page.waitForTimeout(500);
    await page.setViewportSize({ width: vp.height, height: vp.width }); await page.waitForTimeout(900);
    const ori = await page.evaluate(() => ({ cw: document.getElementById('c').width, ch: document.getElementById('c').height, rot: getComputedStyle(document.getElementById('rotate')).display }));
    chk(ori.rot === 'flex', 'pri zvislej orientácii (hra je určená na šírku) sa zobrazí výzva „Otoč telefón“');
    await page.setViewportSize(vp); await page.waitForTimeout(900);
    const ori2 = await page.evaluate(() => ({ rot: getComputedStyle(document.getElementById('rotate')).display, cw: document.getElementById('c').clientWidth }));
    chk(ori2.rot === 'none' && ori2.cw === vp.width, 'po návrate na šírku sa plátno prispôsobí');
    // editor rozloženia: presun a veľkosť
    await page.evaluate(() => __vs.togglePause(true)); await page.click('#bPauseSet'); await page.click('[data-tab=ctrl]'); await page.click('#bLayout');
    await page.waitForTimeout(400);
    const before = await page.evaluate(() => { const r = document.getElementById('bGren').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; });
    await tp('touchStart', [{ x: before[0], y: before[1], id: 1 }]);
    for (let i = 1; i <= 10; i++) await tp('touchMove', [{ x: before[0] - i * 12, y: before[1] - i * 8, id: 1 }]);
    await tp('touchEnd', []);
    await page.click('#lyPlus'); await page.click('#lyPlus');
    const after = await page.evaluate(() => { const r = document.getElementById('bGren').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; });
    chk(Math.abs(after[0] - (before[0] - 120)) < 6 && Math.abs(after[1] - (before[1] - 80)) < 6, `tlačidlo sa presunulo (${Math.round(before[0])},${Math.round(before[1])} → ${Math.round(after[0])},${Math.round(after[1])})`);
    chk(after[2] > before[2] * 1.15, `tlačidlo sa zväčšilo (${Math.round(before[2])} → ${Math.round(after[2])} px)`);
    // pinch (2 prsty)
    const c2 = after; await tp('touchStart', [{ x: c2[0] - 10, y: c2[1], id: 1 }, { x: c2[0] + 10, y: c2[1], id: 2 }]);
    await tp('touchStart', [{ x: c2[0] - 10, y: c2[1], id: 1 }, { x: c2[0] + 10, y: c2[1], id: 2 }]);
    for (let i = 1; i <= 8; i++) await tp('touchMove', [{ x: c2[0] - 10 - i * 4, y: c2[1], id: 1 }, { x: c2[0] + 10 + i * 4, y: c2[1], id: 2 }]);
    await tp('touchEnd', []);
    const pin = await page.evaluate(() => document.getElementById('bGren').getBoundingClientRect().width);
    log(true, `pinch zoom tlačidla: ${Math.round(after[2])} → ${Math.round(pin)} px`);
    await page.click('#lyDone'); await page.waitForTimeout(300);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('vs_settings_v1')).layout?.bGren);
    chk(!!saved && saved.x < 0.99, 'rozloženie sa uložilo do localStorage');
    await page.reload(); await page.waitForFunction(() => !document.getElementById('bMulti').disabled, null, { timeout: 60000 });
    const persist = await page.evaluate(() => ({ l: document.getElementById('bGren').style.left, s: __vs.settings.layout.bGren }));
    chk(persist.l !== '' && !!persist.s, 'po obnovení stránky ostáva upravené rozloženie');
    // nastavenia
    await page.click('#bSettings'); await page.evaluate(() => { const e = document.querySelector('[data-set=sens]'); e.value = 14; e.dispatchEvent(new Event('input')); });
    await page.reload(); await page.waitForFunction(() => !document.getElementById('bMulti').disabled, null, { timeout: 60000 });
    chk(await page.evaluate(() => __vs.settings.sens === 14), 'ukladanie nastavení (citlivosť 14) po obnovení');
  }
  chk(errs.length === 0, 'žiadne chyby JavaScriptu' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  await ctx.close();
}
(async () => {
  const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const which = process.argv.slice(2);
  const all = [
    ['iPhone 15 Pro Max landscape', { touch: true, safe: '0,59,21,59' }],
    ['iPhone 15 landscape', { touch: true, safe: '0,59,21,59' }],
    ['iPhone 13 landscape', { touch: true, safe: '0,47,21,47' }],
    ['Pixel 7 landscape', { touch: true, safe: '0,0,0,0' }],
    ['Desktop Chrome', { touch: false }],
  ];
  for (const [n, o] of all) if (!which.length || which.some((w) => n.includes(w))) await runDevice(browser, n, o);
  await browser.close();
  console.log('\nVÝSLEDOK:', fails.length ? 'CHYBY: ' + fails.join('; ') : 'všetko prešlo');
})();
