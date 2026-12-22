// Mesa em pé: tela vertical do celular, opção "Em pé" ligada.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const out = 'artifacts/em-pe';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
// começa deitado (menus) e vira na partida
const ctx = await b.newContext({ viewport: { width: 904, height: 407 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  const p = JSON.parse(localStorage.getItem('wl-profile') || '{}');
  p.deck = 'lobisomem';
  p.claimed = ['boas-vindas'];
  localStorage.setItem('wl-profile', JSON.stringify(p));
  localStorage.setItem('wl-orient', 'portrait');
});
await page.goto('http://127.0.0.1:5188/');
await page.waitForTimeout(1000);
await page.tap('.playbtn');
await page.waitForTimeout(400);
await page.tap('[data-ptab="find"]');
await page.waitForTimeout(300);
await page.tap('[data-opp="retsov"]');
await page.tap('.playbtn');
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 20000 });
await page.setViewportSize({ width: 407, height: 904 });
console.log('classe vertical:', await page.evaluate(() => document.body.classList.contains('vertical')));
await page.waitForTimeout(6000);
await page.screenshot({ path: `${out}/1-inicio.png` });
for (let n = 0; n < 200; n++) {
  const st = await page.evaluate(() => { const m = window.__wl.match; if (m.over || m.e.s.turn >= 2) return 'stop'; return m.pending?.req?.kind ?? null; });
  if (st === 'stop') break;
  if (!st) { await page.waitForTimeout(200); continue; }
  await page.evaluate(() => {
    const m = window.__wl.match; const r = m.pending.req;
    if (r.kind === 'order') { const k = ['play', 'equip', 'attack'].find((k) => r.orders.some((o) => o.kind === k)); m.answer(k ? r.orders.findIndex((o) => o.kind === k) : -1); }
    else if (r.kind === 'unit') m.answer(r.uids[0]); else if (r.kind === 'discard') m.answer([]); else m.answer(0);
  });
  await page.waitForTimeout(100);
}
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/2-turno2.png` });
await page.evaluate(() => { const m = window.__wl.match; m.table.handOpen = true; m.table.sync(); });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/3-mao.png` });
console.log('erros:', errors.length ? errors : 'nenhum');
await b.close();
