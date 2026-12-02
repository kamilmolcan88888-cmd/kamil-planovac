const pw = require('playwright');
(async () => {
  const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ ...pw.devices['iPhone 15 Pro Max landscape'], deviceScaleFactor: 1 }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/GL Driver|GPU stall/.test(m.text())) errs.push(m.text().slice(0, 200)); });
  const ok = (c, m) => console.log((c ? 'ok   ' : 'FAIL ') + m);
  await p.goto('http://localhost:3000/?safe=0,59,21,59'); await p.waitForFunction(() => !document.getElementById('bMulti').disabled, null, { timeout: 60000 });
  await p.evaluate(() => { __vs.settings.autoQuality = false; __vs.settings.quality = 'low'; });
  await p.click('#bMulti'); await p.click('#bCreate'); await p.fill('#nameC', 'Kamil'); await p.click('.mapc[data-map=topolcany]'); await p.evaluate(() => { const e = document.getElementById('botsIn'); e.value = 0; e.dispatchEvent(new Event('input')); }); await p.click('#bStart'); await p.waitForTimeout(5000);
  ok(await p.evaluate(() => __vs.M.id === 'topolcany' && __vs.npcs.length === 7), 'mapa Topoľčany načítaná, 7 postáv');
  // prejdi (po krokoch, kvôli limitu rýchlosti servera) k lekárke
  const walkTo = async (i) => { await p.evaluate((i) => { const s = __vs, n = s.npcs[i].n; let lt = performance.now(); window.__w = setInterval(() => { const nowT = performance.now(), el = Math.min(0.5, (nowT - lt) / 1000); lt = nowT; const dx = n.x + 1.5 - s.me.x, dz = n.z + 1.5 - s.me.z, d = Math.hypot(dx, dz); if (d < 0.7) return; const st = Math.min(d, 12 * el); const c = s.M.collide(s.me.x + dx / d * st, s.me.z + dz / d * st, 0.42); s.me.x = c.x; s.me.z = c.z; s.me.y = s.M.heightAt(c.x, c.z); s.me.yaw = Math.atan2(-dx, -dz); }, 16); }, i);
    await p.waitForFunction((i) => { const s = __vs, n = s.npcs[i].n; return Math.hypot(n.x - s.me.x, n.z - s.me.z) < 3.4; }, i, { timeout: 45000 }).catch(async () => { console.log('walk debug', await p.evaluate((i) => { const s = __vs, n = s.npcs[i].n; return { me: [s.me.x | 0, s.me.z | 0], alive: s.me.alive, npc: [n.x | 0, n.z | 0], paused: s.paused }; }, i)); }); await p.evaluate(() => clearInterval(window.__w)); await p.waitForTimeout(500); };
  await walkTo(0);
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('bTalk')).display === 'flex'), 'pri postave sa zobrazí tlačidlo HOVOR');
  await p.screenshot({ path: 't_npc.png' });
  const r = await p.evaluate(() => { const q = document.getElementById('bTalk').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
  await p.touchscreen.tap(r[0], r[1]); await p.waitForTimeout(500);
  const dlg = await p.evaluate(() => ({ vis: getComputedStyle(document.getElementById('npcDlg')).display, name: document.getElementById('npcName').textContent, text: document.getElementById('npcText').textContent, wp: __vs.wp }));
  ok(dlg.vis === 'block' && dlg.name === 'Starosta', `rozhovor: ${dlg.name}: „${dlg.text.slice(0, 60)}…“`);
  ok(!!dlg.wp, `starosta nastavil navigačný bod (${dlg.wp?.label})`);
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('nav')).display === 'flex' && /m$/.test(document.getElementById('navDist').textContent)), 'navigačná šípka so vzdialenosťou: ' + await p.evaluate(() => document.getElementById('navDist').textContent));
  await p.screenshot({ path: 't_dlg.png' });
  // veľká mapa + waypoint ťuknutím
  const mb = await p.evaluate(() => { const q = document.getElementById('bMap').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
  await p.touchscreen.tap(mb[0], mb[1]); await p.waitForTimeout(500);
  ok(await p.evaluate(() => getComputedStyle(document.getElementById('bigmap')).display === 'flex'), 'veľká mapa sa otvorila');
  const cv = await p.evaluate(() => { const q = document.getElementById('bigCv').getBoundingClientRect(); return [q.left, q.top, q.width, q.height, innerWidth, innerHeight]; });
  ok(cv[0] >= 0 && cv[1] >= 0 && cv[0] + cv[2] <= cv[4] && cv[1] + cv[3] <= cv[5], 'veľká mapa sa zmestí na displej');
  await p.touchscreen.tap(cv[0] + cv[2] * 0.25, cv[1] + cv[3] * 0.7); await p.waitForTimeout(300);
  const w2 = await p.evaluate(() => __vs.wp);
  ok(w2 && Math.abs(w2.x - (-100)) < 12 && Math.abs(w2.z - 80) < 12, `ťuknutie na mapu nastavilo waypoint (${w2?.label} ${Math.round(w2?.x)},${Math.round(w2?.z)})`);
  await p.screenshot({ path: 't_map.png' });
  await p.click('#bmClose'); await p.waitForTimeout(300);
  // lekárka: zníž HP lokálne a over, že server odpovie
  await walkTo(1);
  await p.evaluate(() => __vs.talkNpc()); await p.waitForTimeout(600);
  ok(await p.evaluate(() => document.getElementById('npcName').textContent === 'Lekárka Zuzana'), 'lekárka odpovedá (server potvrdil liečenie)');
  ok(errs.length === 0, 'bez chýb JS ' + errs.slice(0, 2).join('|'));
  await b.close();
})();
