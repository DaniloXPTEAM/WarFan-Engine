// Joga sozinho e fotografa: a primeira reação, a primeira escolha e a tela de fim.
// node tests/reacao.mjs [meu] [oponente]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const mine = process.argv[2] ?? 'retsov';
const opp = process.argv[3] ?? 'lobisomem';
const out = 'artifacts/reacao';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 904, height: 407 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(([d]) => {
  const p = JSON.parse(localStorage.getItem('wl-profile') || '{}');
  p.deck = d;
  p.claimed = ['boas-vindas'];
  localStorage.setItem('wl-profile', JSON.stringify(p));
}, [mine]);
await page.goto('http://127.0.0.1:5188/');
await page.waitForTimeout(1000);
await page.tap('.playbtn');
await page.waitForTimeout(400);
await page.tap('[data-ptab="find"]');
await page.waitForTimeout(300);
await page.tap(`[data-opp="${opp}"]`);
await page.tap('.playbtn');
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 20000 });
const seen = new Set();
const t0 = Date.now();
for (let n = 0; n < 900 && Date.now() - t0 < 240000; n++) {
  const st = await page.evaluate(() => {
    const m = window.__wl.match;
    if (m.over) return { over: true };
    const r = m.pending?.req;
    return r ? { kind: r.kind, orders: r.kind === 'order' ? r.orders.map((o) => o.kind) : [] } : null;
  });
  if (!st) { await page.waitForTimeout(150); continue; }
  if (st.over) break;
  if ((st.kind === 'react' || st.kind === 'option') && !seen.has(st.kind)) {
    seen.add(st.kind);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${st.kind}.png` });
  }
  await page.evaluate(() => {
    const m = window.__wl.match;
    const r = m.pending.req;
    if (r.kind === 'order') {
      const k = ['play', 'equip', 'attack', 'action', 'ability', 'item'].find((k) => r.orders.some((o) => o.kind === k));
      m.answer(k && Math.random() < 0.85 ? r.orders.findIndex((o) => o.kind === k) : -1);
    } else if (r.kind === 'unit') m.answer(r.uids[0]);
    else if (r.kind === 'discard') m.answer([]);
    else m.answer(0);
  });
  await page.waitForTimeout(60);
}
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/fim.png` });
console.log('vistos:', [...seen].join(','), 'fim:', await page.evaluate(() => window.__wl.match.over));
console.log('erros:', errors.length ? errors : 'nenhum');
await b.close();
