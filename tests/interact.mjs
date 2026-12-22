// Toques de verdade na mesa: abrir a mão, menu da carta, segurar para ampliar,
// arrastar carta para a mesa, menu do personagem e alvo de ataque.
//   node tests/interact.mjs [url] [pasta]
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:5188/';
const out = process.argv[3] ?? 'artifacts/interact';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const state = () =>
  page.evaluate(() => {
    const m = window.__wl.match;
    const r = m.pending?.req;
    return { over: m.over, kind: r?.kind ?? null, orders: r?.kind === 'order' ? r.orders.map((o) => ({ kind: o.kind, card: o.cardUid, unit: o.unitUid })) : null };
  });
const waitKind = async (kinds, ms = 30000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const s = await state();
    if (s.over) return s;
    if (s.kind && kinds.includes(s.kind)) return s;
    if (s.kind === 'discard') await page.tap('.bigbtn');
    else if (s.kind && !kinds.includes(s.kind)) await page.evaluate(() => window.__wl.match.answer(-1));
    await wait(150);
  }
  return null;
};
// posição na tela de um objeto da mesa
const posOf = (map, uid) =>
  page.evaluate(
    ([map, uid]) => {
      const t = window.__wl.match.table;
      const o = t[map].get(uid);
      return o ? t.toScreen(o.pos) : null;
    },
    [map, uid],
  );

await page.goto(url);
await wait(800);
await page.evaluate(() => window.__wl.start({ kind: 'ai', deck: 'anoes', oppDeck: 'nothrog', level: 'normal' }));
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 20000 });

let s = await waitKind(['order']);
await wait(600);
// 1) abrir a mão
const anyHand = await page.evaluate(() => [...window.__wl.match.table.hand.keys()][0]);
let p = await posOf('hand', anyHand);
await page.tap('#mesa', { position: { x: p.x, y: Math.min(405, p.y) } });
await wait(700);
await shot('01-mao-aberta');
// 2) tocar numa carta jogável: aparece o menu Jogar/Equipar/Usar
const playable = s.orders.find((o) => o.card !== undefined);
if (playable) {
  p = await posOf('hand', playable.card);
  await page.tap('#mesa', { position: { x: p.x, y: p.y } });
  await wait(500);
  await shot('02-menu-da-carta');
  await page.tap('#mesa', { position: { x: 600, y: 200 } });
  await wait(300);
}
// 3) segurar para ampliar um personagem inimigo
const enemy = await page.evaluate(() => {
  const m = window.__wl.match;
  return m.e.units(1 - m.me)[0].uid;
});
p = await posOf('units', enemy);
await page.mouse.move(p.x, p.y);
await page.mouse.down();
await wait(700);
await page.mouse.up();
await wait(300);
await shot('03-segurar-ampliar');
await page.tap('.zoom');
await wait(300);
// 4) arrastar um personagem da mão para a mesa
s = await state();
const playOrder = s.orders?.find((o) => o.kind === 'play');
if (playOrder) {
  await page.evaluate(() => {
    const t = window.__wl.match.table;
    t.handOpen = false;
    t.sync();
  });
  await wait(500);
  p = await posOf('hand', playOrder.card);
  // mão fechada: só a borda de cima aparece e a carta da direita cobre a metade direita
  p = { x: p.x - 22, y: Math.min(400, p.y) };
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  for (let k = 1; k <= 12; k++) {
    await page.mouse.move(p.x + (450 - p.x) * (k / 12), p.y + (300 - p.y) * (k / 12));
    await wait(30);
  }
  await shot('04-arrastando');
  await page.mouse.up();
  await wait(900);
  await shot('04b-previa');
  await page.locator('.panel button', { hasText: 'Baixar aqui' }).click();
  await wait(1500);
  await shot('05-carta-jogada');
  console.log('arrastar: jogou?', await page.evaluate((uid) => !!window.__wl.match.e.unit(uid), playOrder.card));
}
// 5) menu do personagem (atacar)
for (let tries = 0; tries < 40; tries++) {
  s = await waitKind(['order']);
  if (!s || s.over) break;
  const atk = s.orders.find((o) => o.kind === 'attack');
  if (atk) {
    p = await posOf('units', atk.unit);
    await page.tap('#mesa', { position: { x: p.x, y: p.y } });
    await wait(500);
    await shot('06-menu-do-personagem');
    await page.tap('.umenu .btn-orange');
    await wait(400);
    const k = await state();
    if (k.kind === 'unit') {
      await shot('07-escolher-alvo');
      const target = await page.evaluate(() => window.__wl.match.pending.req.uids[0]);
      p = await posOf('units', target);
      await page.tap('#mesa', { position: { x: p.x, y: p.y } });
    }
    await wait(2500);
    await shot('08-depois-do-ataque');
    break;
  }
  await page.tap('.bigbtn');
  await wait(300);
}
// 6) desistir pela engrenagem
await page.tap('.iconbtn.gear');
await wait(300);
await shot('09-opcoes');
await page.tap('.sheet .quit');
await wait(2500);
await shot('10-desistiu');
console.log('fim', JSON.stringify(await page.evaluate(() => ({ over: window.__wl.match.over, winner: window.__wl.match.e.s.winner }))));
console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'sem erros no console');
await browser.close();
