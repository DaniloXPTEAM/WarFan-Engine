// Partida com os decks novos (Deveren x Mercenários) no navegador, celular deitado:
// fotos da mesa, do painel da carta ampliada e checagem de erros. node tests/decks4.mjs [url] [pasta] [meu] [oponente]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const url = process.argv[2] ?? 'http://127.0.0.1:5188/';
const out = process.argv[3] ?? 'artifacts/decks4';
const mine = process.argv[4] ?? 'deveren';
const opp = process.argv[5] ?? 'mercenarios';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
await page.addInitScript(([d]) => {
  const p = JSON.parse(localStorage.getItem('wl-profile') || '{}');
  p.deck = d;
  p.claimed = ['boas-vindas'];
  localStorage.setItem('wl-profile', JSON.stringify(p));
}, [mine]);
await page.goto(url);
await wait(1000);
await page.tap('.playbtn');
await wait(400);
await page.tap('[data-ptab="find"]');
await wait(300);
await page.tap(`[data-opp="${opp}"]`);
await wait(200);
await shot('1-buscar');
await page.tap('.playbtn');
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 20000 });
await wait(5000);
await shot('2-mesa');
let n = 0;
const t0 = Date.now();
let zoomed = false;
while (Date.now() - t0 < 6 * 60 * 1000) {
  const st = await page.evaluate(() => {
    const m = window.__wl.match;
    const r = m.pending?.req;
    return { over: m.over, kind: r?.kind ?? null, turn: m.e.s.turn, orders: r?.kind === 'order' ? r.orders.map((o) => o.kind + ':' + o.key) : null };
  });
  if (st.over) break;
  if (!st.kind) {
    await wait(150);
    continue;
  }
  n++;
  if (!zoomed && st.turn >= 2 && st.kind === 'order') {
    zoomed = true;
    await shot('3-turno2');
    await page.evaluate(() => {
      const m = window.__wl.match;
      const us = m.e.units(m.me);
      const u = us.find((x) => m.e.modifiers(x).length) ?? us[0];
      m.zoomUnit(u);
    });
    await wait(400);
    await shot('4-carta-ampliada');
    await page.evaluate(() => window.__wl.match.el.zoom.classList.remove('on'));
  }
  if (st.kind === 'order') {
    const pref = ['ability', 'play', 'equip', 'attack', 'action', 'item'];
    const k = pref.find((p) => st.orders.some((o) => o.startsWith(p + ':')));
    await page.evaluate(([k, skip]) => {
      const m = window.__wl.match;
      const i = k && !skip ? m.pending.req.orders.findIndex((o) => o.kind === k) : -1;
      m.answer(i);
    }, [k, n % 6 === 0]);
  } else
    await page.evaluate(() => {
      const m = window.__wl.match;
      const r = m.pending.req;
      if (r.kind === 'unit') m.answer(r.uids[0]);
      else if (r.kind === 'slot' || r.kind === 'option' || r.kind === 'react') m.answer(0);
      else if (r.kind === 'discard') m.answer([]);
      else m.answer(-1);
    });
  await wait(100);
  if (n === 40) await shot('5-meio');
}
await wait(1500);
await shot('6-fim');
const res = await page.evaluate(() => ({ over: window.__wl.match.over, winner: window.__wl.match.e.s.winner, turn: window.__wl.match.e.s.turn }));
console.log(mine, 'x', opp, JSON.stringify(res), 'respostas', n);
console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'sem erros no console');
await browser.close();
