// Fluxos novos de menu: booster, loja/capas, ranking, treino guiado, modal do deck. node tests/ui-flow.mjs <pre> [porta] [LxA]
import { chromium } from '@playwright/test';
const pre = process.argv[2] ?? 'f';
const port = process.argv[3] ?? '5195';
const out = 'artifacts/ui';
const b = await chromium.launch({ channel: 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const [w, h] = (process.argv[4] ?? '1280x720').split('x').map(Number);
const ctx = await b.newContext({ viewport: { width: w, height: h } });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.addInitScript(() => { const p = JSON.parse(localStorage.getItem('wl-profile') || '{}'); p.claimed = ['boas-vindas']; localStorage.setItem('wl-profile', JSON.stringify(p)); });
await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForTimeout(1500);
const shot = async (n, ms = 500) => { await page.waitForTimeout(ms); await page.screenshot({ path: `${out}/${pre}-${n}.png` }); };
const fechar = () => page.evaluate(() => document.querySelector('.modal.on .mclose')?.click());
// modal do deck
await page.click('[data-tab="decks"]'); await page.waitForTimeout(400);
await page.click('.deckbox[data-deckview]'); await shot('a-deck-modal');
await fechar();
// boosters
await page.click('[data-tab="packs"]'); await shot('b-boosters');
await page.click('.pkitem button.btn-orange'); await shot('c-pacote-fechado', 700);
await page.click('.pk-pack', { force: true }); await shot('d-balancando', 250); await shot('e-rasgando', 500); await shot('f-cartas-saindo', 900); await shot('g-cartas-mesa', 1500);
for (const c of await page.$$('.pk-card')) { await c.click(); await page.waitForTimeout(160); }
await shot('h-reveladas', 900);
await page.click('[data-r="done"]');
// loja
await page.click('[data-tab="store"]'); await shot('i-loja');
await page.click('[data-buy^="sleeve:"]'); await shot('j-capa-comprada');
// eventos e ranking
await page.click('[data-tab="home"]'); await page.waitForTimeout(300);
await page.click('.playbtn'); await page.waitForTimeout(400);
await page.click('[data-ptab="events"]'); await shot('k-eventos');
await page.click('[data-ev="rank"]'); await shot('l-ranking');
await fechar();
// treino guiado
await page.click('[data-ev="train"]');
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 25000 });
await page.waitForTimeout(5000);
await shot('m-treino-1', 800);
await page.click('[data-c="ok"]'); await shot('n-treino-2', 600);
console.log(w, h, 'erros:', errs.length ? errs.slice(0, 3) : 'nenhum');
await b.close();
