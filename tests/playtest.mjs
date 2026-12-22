// Teste de jogo no navegador: celular deitado (915 x 412, toque), menus, partida inteira
// contra o computador e fotos de cada momento. Rodar com o servidor ligado:
//   node tests/playtest.mjs [url] [pasta-das-fotos]
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:5188/';
const out = process.argv[3] ?? 'artifacts/playtest';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('console: ' + m.text());
});
const shot = async (name) => page.screenshot({ path: `${out}/${name}.png` });
const wait = (ms) => page.waitForTimeout(ms);

await page.goto(url);
await wait(1200);
await shot('01-inicio');

for (const tab of ['profile', 'decks', 'packs', 'store', 'mastery', 'achievements']) {
  await page.tap(`[data-tab="${tab}"]`);
  await wait(400);
  await shot('02-aba-' + tab);
}
await page.tap('[data-tab="decks"]');
await page.tap('.corner-r');
await wait(500);
await shot('03-deck-aberto');
await page.tap('.deckview .mclose');
await page.tap('.corner-l');
await wait(600);
await shot('04-colecao');
await page.tap('[data-tab="packs"]');
await page.tap('.packstage .btn-orange');
await wait(600);
await page.tap('[data-r="all"]');
await wait(1500);
await shot('05-booster-aberto');
await page.tap('[data-r="done"]');
await page.tap('[data-top="book"]');
await wait(300);
await shot('06-livro-regras');
await page.tap('.book .mclose');

await page.tap('[data-tab="home"]');
await page.tap('.playbtn');
await wait(500);
await shot('07-painel-jogar');
await page.tap('[data-ptab="find"]');
await wait(300);
await shot('08-buscar-partida');
await page.tap('.playbtn');
await wait(900);
await shot('09-vs');
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 20000 });
await wait(2500);
await shot('10-mesa-inicio');

// Joga a partida inteira: usa toques de verdade quando dá (passar, menu da carta, alvo),
// e responde direto pelo controlador nos pedidos raros.
let n = 0;
let shots = 0;
const seen = new Set();
const t0 = Date.now();
while (Date.now() - t0 < 8 * 60 * 1000) {
  const st = await page.evaluate(() => {
    const m = window.__wl.match;
    const r = m.pending?.req;
    return { over: m.over, kind: r?.kind ?? null, turn: m.e.s.turn, phase: m.e.s.phase, orders: r?.kind === 'order' ? r.orders.map((o) => o.kind) : null };
  });
  if (st.over) break;
  if (!st.kind) {
    await wait(150);
    continue;
  }
  n++;
  if (!seen.has(st.kind) && shots < 12) {
    seen.add(st.kind);
    shots++;
    await shot(`11-pedido-${st.kind}`);
  }
  if (st.kind === 'order') {
    // Prioridade: jogar personagem, equipar, atacar, senão passar.
    const pickKind = ['play', 'equip', 'attack', 'action', 'ability', 'item'].find((k) => st.orders.includes(k));
    if (pickKind && n % 7 !== 0) {
      await page.evaluate((k) => {
        const m = window.__wl.match;
        const i = m.pending.req.orders.findIndex((o) => o.kind === k);
        m.answer(i);
      }, pickKind);
    } else {
      await page.tap('.bigbtn');
    }
  } else if (st.kind === 'discard') {
    await page.tap('.bigbtn');
  } else {
    await page.evaluate(() => {
      const m = window.__wl.match;
      const r = m.pending.req;
      if (r.kind === 'unit') m.answer(r.uids[0]);
      else if (r.kind === 'slot') m.answer(0);
      else if (r.kind === 'option') m.answer(0);
      else if (r.kind === 'react') m.answer(0);
      else m.answer(-1);
    });
  }
  await wait(120);
  if (n === 6) await shot('12-meio-da-partida');
  if (n === 25) await shot('13-mais-adiante');
}
await wait(1500);
await shot('14-fim');
const result = await page.evaluate(() => ({ over: window.__wl.match.over, winner: window.__wl.match.e.s.winner, turn: window.__wl.match.e.s.turn }));
console.log('resultado', JSON.stringify(result), 'respostas', n);
if (result.over) {
  await page.tap('.endscreen button');
  await wait(800);
  await shot('15-volta-inicio');
}
console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'sem erros no console');
await browser.close();
