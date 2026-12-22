// Mesa em pé: tocar na carta da mão, "Jogar", e escolher a vaga da ESQUERDA tocando nela.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const out = 'artifacts/baixar-em-pe';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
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
// espera a minha vez com um personagem jogável
let card = null;
for (let n = 0; n < 300 && !card; n++) {
  card = await page.evaluate(() => {
    const m = window.__wl.match;
    const r = m.pending?.req;
    if (!r) return null;
    if (r.kind !== 'order') { m.answer(r.kind === 'unit' ? r.uids[0] : r.kind === 'discard' ? [] : 0); return null; }
    const o = r.orders.find((o) => o.kind === 'play');
    if (!o) { m.answer(-1); return null; }
    return o.cardUid;
  });
  if (!card) await page.waitForTimeout(200);
}
console.log('carta para jogar:', card);
await page.waitForTimeout(800);
await page.evaluate((uid) => { const m = window.__wl.match; m.table.handOpen = true; m.table.sync(); m.selectCard(uid); }, card);
await page.waitForTimeout(700);
await page.screenshot({ path: `${out}/1-menu.png` });
await page.locator('.umenu button.btn-orange').first().tap();
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/2-vagas.png` });
const info = await page.evaluate(() => {
  const m = window.__wl.match;
  const r = m.pending?.req;
  const t = m.table;
  const pts = t.slots.map((s) => { const v = s.position.clone().project(t.camera); return { x: (v.x + 1) / 2 * t.w, y: (1 - v.y) / 2 * t.h, slot: s.userData.slot }; });
  return { kind: r?.kind, rank: r?.rank, pts, before: r ? m.e.s.players[m.me].ranks[r.rank]?.map((u) => u.uid) : null };
});
console.log('pedido:', info.kind, 'vagas:', JSON.stringify(info.pts.map((p) => [Math.round(p.x), Math.round(p.y), p.slot])));
const left = info.pts.sort((a, b) => a.x - b.x)[0];
await page.tap('#mesa', { position: { x: left.x, y: left.y } });
await page.waitForTimeout(700);
await page.screenshot({ path: `${out}/2b-previa.png` });
console.log('debug:', await page.evaluate(() => { const t = window.__wl.match.table; return { aside: t.aside, sel: t.slotSel, ghost: !!t.slotGhost, inScene: t.slotGhost ? !!t.slotGhost.o.group.parent : null, pos: t.slotGhost ? t.slotGhost.o.pos.toArray().map((v) => v.toFixed(2)) : null, sc: t.slotGhost?.o.sc, op: t.slotGhost?.o.op }; }));
console.log('ainda esperando confirmação:', await page.evaluate(() => window.__wl.match.pending?.req?.kind));
await page.tap('#mesa', { position: { x: left.x, y: left.y } });
await page.waitForTimeout(3500);
const res = await page.evaluate(([uid, rank]) => { const m = window.__wl.match; return m.e.s.players[m.me].ranks[rank].map((u) => u.uid).indexOf(uid); }, [card, info.rank]);
console.log('posição em que entrou (0 = esquerda):', res);
await page.screenshot({ path: `${out}/3-depois.png` });
console.log('erros:', errors.length ? errors : 'nenhum');
await b.close();
