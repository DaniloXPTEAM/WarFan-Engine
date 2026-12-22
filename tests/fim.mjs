// Foto da mesa no início da partida (celular deitado). node tests/mesa-foto.mjs [meu] [oponente] [pasta] [esperaMs]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const mine = process.argv[2] ?? 'anoes';
const opp = process.argv[3] ?? 'deveren';
const out = process.argv[4] ?? 'artifacts/fim';
const waitMs = Number(process.argv[5] ?? 6000);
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
await page.waitForTimeout(waitMs);
for (const w of [0, 1]) { await page.evaluate((w) => { const m = window.__wl.match; m.el.end.classList.remove("on"); m.endScreen(w); }, w); await page.waitForTimeout(1600); await page.screenshot({ path: `${out}/fim-${w}.png` }); }
console.log('erros:', errors.length ? errors : 'nenhum');
await b.close();
