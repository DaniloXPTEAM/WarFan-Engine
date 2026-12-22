// Fluxo real de itens (armas/montarias) na mesa: monta um cenário no motor da página,
// confere que a ordem do item aparece, toca no personagem, escolhe a ordem do item e o alvo,
// e confere o item gasto (deitado) na mesa 3D.
//   node tests/itens-e2e.mjs [url] [pasta]
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:5321/';
const out = process.argv[3] ?? 'artifacts/itens-e2e';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const wait = (ms) => page.waitForTimeout(ms);
const log = (...a) => console.log(...a);
const shot = (path) => page.screenshot({ path, timeout: 180000 }).catch((e) => log('screenshot falhou', e.message.split('\n')[0]));

await page.goto(url, { waitUntil: 'commit', timeout: 240000 });
await wait(800);
await page.waitForFunction(() => !!window.__wl?.menus?.onStart, null, { timeout: 240000 });
await page.evaluate(() => window.__wl.start({ kind: 'ai', deck: 'anoes', oppDeck: 'nothrog', level: 'normal' }));
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 240000 });

async function untilOrder() {
  for (let k = 0; k < 300; k++) {
    const kind = await page.evaluate(() => {
      const m = window.__wl.match;
      const r = m.pending?.req;
      if (m.over) return 'over';
      if (!r) return null;
      if (r.kind === 'order') return 'order';
      if (r.kind === 'discard') m.answer([]);
      else if (r.kind === 'unit') m.answer(r.uids[0]);
      else m.answer(0);
      return r.kind;
    });
    if (kind === 'order' || kind === 'over') return kind;
    await wait(120);
  }
}
await untilOrder();
await wait(500);

// cenário: um personagem na fileira 2+ com vizinho recebe o item (id passado)
const ITEM = process.env.ITEM ?? '346';
const setup = await page.evaluate((ITEM) => {
  const m = window.__wl.match;
  const e = m.e;
  const ranks = e.s.players[m.me].ranks;
  let r = ranks.findIndex((row, i) => i > 0 && row.length >= 2);
  if (r < 0) {
    // junta duas fileiras
    return { err: 'sem fileira com 2+ na fileira 2+', shape: ranks.map((x) => x.length) };
  }
  const u = ranks[r][1] ?? ranks[r][0];
  const it = { uid: 90001, id: ITEM, orient: 'ready' };
  u.items.push(it);
  u.orient = 'ready';
  for (const x of ranks[r]) x.orient = 'ready';
  // recalcula as ordens no mesmo array que o motor está usando
  const req = m.pending.req;
  const fresh = e.legalOrders(m.me);
  req.orders.length = 0;
  req.orders.push(...fresh);
  m.table.sync();
  return { r, unit: u.uid, item: it.uid, neighbors: e.adjacent(u).map((x) => x.uid), orders: fresh.filter((o) => o.itemUid === 90001).map((o) => o.key + ' | ' + o.label) };
}, ITEM);
log('setup', JSON.stringify(setup));
if (setup.err) { await browser.close(); process.exit(1); }
await wait(800);
await shot(`${out}/01-antes.png`);

const posOf = (map, uid) => page.evaluate(([map, uid]) => { const t = window.__wl.match.table; const o = t[map].get(uid); return o ? t.toScreen(o.pos) : null; }, [map, uid]);
const p = await posOf('units', setup.unit);
log('pos unidade', JSON.stringify(p));
await page.mouse.click(p.x, Math.min(p.y, Number(process.env.CY ?? 650)));
await wait(600);
await shot(`${out}/02-menu.png`);
const menu = await page.evaluate(() => [...document.querySelectorAll('.umenu button')].map((b) => b.textContent));
log('menu', JSON.stringify(menu));

// escolhe a ordem do item no menu
const clicked = await page.evaluate(() => {
  const b = [...document.querySelectorAll('.umenu button')].find((x) => x.querySelector('small'));
  if (!b) return false;
  b.click();
  return true;
});
log('clicou ordem do item?', clicked);
await wait(600);
const req = await page.evaluate(() => { const r = window.__wl.match.pending?.req; return r ? { kind: r.kind, prompt: r.prompt, uids: r.uids } : null; });
log('pedido seguinte', JSON.stringify(req));
await shot(`${out}/03-escolher-alvo.png`);
if (req?.kind === 'unit') {
  const q = await posOf('units', req.uids[0]);
  log('pos alvo', JSON.stringify(q));
  await page.mouse.click(q.x, Math.min(q.y, Number(process.env.CY ?? 650)));
  await wait(900);
  const r2 = await page.evaluate(() => { const r = window.__wl.match.pending?.req; return r ? { kind: r.kind, prompt: r.prompt } : null; });
  log('depois de tocar no alvo', JSON.stringify(r2));
  await shot(`${out}/04-depois-alvo.png`);
  if (r2?.kind === 'slot') {
    // escolhe o primeiro lugar da fileira de destino
    await page.evaluate(() => window.__wl.match.answer(0));
    await wait(1500);
  }
}
const st = await page.evaluate((s) => {
  const m = window.__wl.match;
  const u = m.e.unit(s.unit);
  const o = m.table.items.get(s.item);
  return { itemOrient: u?.items.find((i) => i.uid === s.item)?.orient, rankOfUnit: m.e.pos(u).r, neighborRank: s.neighbors.map((n) => m.e.pos(m.e.unit(n)).r), itemRz: o ? Number(o.group.rotation.z.toFixed(2)) : null, itemTrz: o ? o.trz : null };
}, setup);
await shot(`${out}/05-final.png`);
log('estado final', JSON.stringify(st));
await browser.close();
log(errors.length ? 'ERROS: ' + errors.join('\n') : 'sem erros');
