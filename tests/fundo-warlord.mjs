// Opção "Fundo do Warlord": celular deitado e site no computador. node tests/fundo-warlord.mjs [pasta]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const out = process.argv[2] ?? 'artifacts/fundo';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const errors = [];
for (const [nome, opts] of [
  ['celular', { viewport: { width: 904, height: 407 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ['site', { viewport: { width: 1915, height: 1078 } }],
]) {
  const ctx = await b.newContext(opts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const p = JSON.parse(localStorage.getItem('wl-profile') || '{}');
    p.deck = 'barrow';
    p.claimed = ['boas-vindas'];
    localStorage.setItem('wl-profile', JSON.stringify(p));
    localStorage.setItem('wl-fundo', 'warlord');
  });
  await page.goto('http://127.0.0.1:5188/');
  await page.waitForTimeout(1000);
  const tap = (s) => (opts.hasTouch ? page.tap(s) : page.click(s));
  await tap('.playbtn');
  await page.waitForTimeout(400);
  await tap('[data-ptab="find"]');
  await page.waitForTimeout(300);
  await tap('[data-opp="terak"]');
  await tap('.playbtn');
  await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 20000 });
  await page.waitForTimeout(7000);
  if (nome === 'site') await page.keyboard.press('0');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${out}/${nome}.png` });
  await ctx.close();
}
console.log('erros:', errors.length ? errors : 'nenhum');
await b.close();
