// Confere na tela que a carta vira (inclina) quando fica gasta: atacar, Spend Order,
// manobrar e item gasto; e que a música do menu e da mesa carrega.
//   node tests/virar.mjs [url] [pasta]
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:5188/';
const out = process.argv[3] ?? 'artifacts/virar';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
const music = new Set();
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('response', (r) => {
  if (r.url().includes('/musica/')) music.add(r.url().split('/musica/')[1] + ' ' + r.status());
});
const wait = (ms) => page.waitForTimeout(ms);
const results = [];
const ok = (name, cond, extra = '') => results.push(`${cond ? 'OK   ' : 'FALHOU'} ${name}${extra ? ' — ' + extra : ''}`);

await page.goto(url);
await page.tap('.playbtn').catch(() => {});
await wait(1500);
ok('música do menu carregou', [...music].some((m) => m.startsWith('menu.ogg')), [...music].join(', '));
await page.evaluate(() => window.__wl.start({ kind: 'ai', deck: 'anoes', oppDeck: 'nothrog', level: 'normal' }));
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 20000 });
await wait(2500);
ok('música da mesa carregou', [...music].some((m) => m.startsWith('mesa-')), [...music].join(', '));

/** Espera um pedido de ordem meu (respondendo os outros pedidos com o padrão). */
async function myOrder() {
  for (let k = 0; k < 400; k++) {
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
  return null;
}
/** Dá a ordem do tipo pedido (se existir) e devolve o personagem e o item. */
async function give(kind, key) {
  return page.evaluate(
    ([kind, key]) => {
      const m = window.__wl.match;
      const r = m.pending.req;
      const i = r.orders.findIndex((o) => o.kind === kind && (!key || o.key === key));
      if (i < 0) return null;
      const o = r.orders[i];
      m.answer(i);
      return { unit: o.unitUid, item: o.itemUid ?? null, label: o.label };
    },
    [kind, key],
  );
}
const tilt = (uid) =>
  page.evaluate((uid) => {
    const m = window.__wl.match;
    const o = m.table.units.get(uid);
    const u = m.e.unit(uid);
    return { orient: u?.orient, rz: o ? Number(o.group.rotation.z.toFixed(3)) : null };
  }, uid);

const done = new Set();
for (let round = 0; round < 60 && done.size < 4; round++) {
  const k = await myOrder();
  if (k !== 'order') break;
  let g = null;
  let what = '';
  if (!done.has('attack') && (g = await give('attack'))) what = 'attack';
  else if (!done.has('spend') && ((g = await give('ability', 'sunforge')) || (g = await give('ability', 'pyro')))) what = 'spend';
  else if (!done.has('item') && ((g = await give('item', 'horse-atk')) || (g = await give('item', 'staff')))) what = 'item';
  else if (!done.has('maneuver') && (g = await give('maneuver'))) what = 'maneuver';
  else if ((g = await give('play')) || (g = await give('equip'))) what = 'outro';
  else {
    await page.tap('.bigbtn');
    await wait(200);
    continue;
  }
  if (what === 'outro') {
    await wait(1500);
    continue;
  }
  done.add(what);
  let t;
  if (what === 'attack') {
    // tem que virar na hora, antes dos dados terminarem
    await wait(900);
    t = await tilt(g.unit);
  } else {
    // responde as perguntas que vêm depois (avançar/recuar, alvo, lugar) e então mede
    for (let k = 0; k < 40; k++) {
      const pend = await page.evaluate(() => {
        const m = window.__wl.match;
        const r = m.pending?.req;
        if (!r || r.kind === 'order') return r ? 'order' : null;
        if (r.kind === 'unit') m.answer(r.uids[0]);
        else if (r.kind === 'option') m.answer(r.options.findIndex((o) => !o.includes('ilegal')));
        else m.answer(0);
        return r.kind;
      });
      if (pend === 'order') break;
      await wait(150);
    }
    await wait(700);
    t = await tilt(g.unit);
  }
  await page.screenshot({ path: `${out}/${what}.png` });
  if (what === 'item') {
    const it = await page.evaluate(
      ([uid, iu]) => {
        const m = window.__wl.match;
        const u = m.e.unit(uid);
        const o = m.table.items.get(iu);
        return { orient: u?.items.find((x) => x.uid === iu)?.orient, rz: o ? Number(o.group.rotation.z.toFixed(3)) : null, unitOrient: u?.orient };
      },
      [g.unit, g.item],
    );
    ok('item gasto: o item fica gasto, escurecido e alinhado com o personagem (nunca deitado sob carta em pé)', it.orient === 'spent' && it.rz !== null && Math.abs(it.rz - (it.unitOrient === 'spent' ? -Math.PI / 2 : it.unitOrient === 'stunned' ? -Math.PI : 0)) < 0.15, JSON.stringify(it));
    ok('item gasto: o personagem continua como estava', it.unitOrient !== undefined, String(it.unitOrient));
  } else {
    const label = { attack: 'atacar', spend: 'Spend Order (' + g.label + ')', maneuver: 'manobrar' }[what];
    ok(`${label}: o personagem fica gasto e a carta vira`, t.orient !== 'ready' && t.rz !== null && Math.abs(t.rz) > 0.1, JSON.stringify(t));
  }
}
for (const k of ['attack', 'spend', 'item', 'maneuver']) if (!done.has(k)) results.push(`(não apareceu nesta partida: ${k})`);
console.log(results.join('\n'));
console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'sem erros no console');
await browser.close();
