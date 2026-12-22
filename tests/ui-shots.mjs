// Fotos das telas de menu em 3 tamanhos. node tests/ui-shots.mjs <prefixo> [porta]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const pre = process.argv[2] ?? 'antes';
const port = process.argv[3] ?? '5195';
const out = 'artifacts/ui';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const sizes = { desk: [1280, 720], tablet: [1024, 768], cel: [844, 390] };
for (const [nome, [w, h]] of Object.entries(sizes)) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(() => { const p = JSON.parse(localStorage.getItem('wl-profile') || '{}'); p.claimed = ['boas-vindas']; localStorage.setItem('wl-profile', JSON.stringify(p)); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForTimeout(1500);
  const shot = async (n) => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${pre}-${nome}-${n}.png` }); };
  await shot('1-inicio');
  for (const [tab, n] of [['decks', '2-decks'], ['packs', '3-boosters'], ['store', '4-loja'], ['profile', '5-perfil']]) {
    await page.click(`[data-tab="${tab}"]`).catch(() => {});
    await shot(n);
  }
  await page.click('[data-tab="home"]');
  await page.waitForTimeout(300);
  await page.click('.playbtn').catch(() => {});
  await shot('6-jogar');
  await page.click('[data-ptab="events"]').catch(() => {});
  await shot('7-eventos');
  await page.click('[data-ptab="find"]').catch(() => {});
  await shot('8-achar');
  console.log(nome, 'erros:', errs.length ? errs.slice(0, 2) : 'nenhum');
  await ctx.close();
}
await b.close();
