// Fotografa a abertura da partida (baralhos se formando e formação se montando).
//   node tests/abertura.mjs [url] [pasta]
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:5188/';
const out = process.argv[3] ?? 'artifacts/abertura';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(url);
await page.waitForTimeout(800);
await page.evaluate(() => window.__wl.start({ kind: 'ai', deck: 'anoes', oppDeck: 'nothrog', level: 'normal' }));
const t0 = Date.now();
for (const ms of [2600, 3200, 3800, 4400, 5000, 5600, 6400, 8000]) {
  await page.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
  await page.screenshot({ path: `${out}/t${String(ms).padStart(4, '0')}.png` });
}
await page.waitForFunction(() => window.__wl.match.pending?.req.kind === 'order', null, { timeout: 60000 });
console.log('chegou à primeira ordem em', Date.now() - t0, 'ms');
console.log(errors.length ? errors.join('\n') : 'sem erros');
await browser.close();
