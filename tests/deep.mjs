// Formações profundas: monta 4, 6, 9, 12, 15, 18, 20, 25 e 30 fileiras de cada lado e fotografa a mesa.
//   node tests/deep.mjs [url] [pasta]
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:5188/';
const out = process.argv[3] ?? 'artifacts/deep';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(url);
await page.waitForTimeout(800);
if (process.env.DEEP_SEM_ITENS) await page.evaluate(() => (window.__semItens = true));
await page.evaluate(() => window.__wl.start({ kind: 'ai', deck: 'anoes', oppDeck: 'nothrog', level: 'normal' }));
await page.waitForFunction(() => window.__wl.match.pending?.req.kind === 'order', null, { timeout: 60000 });
await page.waitForTimeout(800);

for (const shape of [
  [3, 2, 1, 1],
  [3, 3, 2, 2, 1, 1],
  [3, 2, 2, 1, 1, 1, 1, 1, 1],
  [2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  ...[15, 18, 20, 25, 30].map((n) => [3, 2, 2, ...Array(n - 3).fill(1)]),
]) {
  const info = await page.evaluate((shape) => {
    const m = window.__wl.match;
    const e = m.e;
    const ids = [['047', '030', '045', '036', '035', '042', '031', '046'], ['141', '133', '149', '144', '135', '136', '143', '153']];
    let uid = 90000;
    for (const p of [0, 1]) {
      const pl = e.s.players[p];
      const warlord = e.units(p).find((u) => u.warlord);
      const ranks = shape.map((n, r) =>
        Array.from({ length: n }, (_, i) => {
          const last = r === shape.length - 1 && i === n - 1;
          if (last) return warlord;
          const u = e.mkUnit({ uid: uid++, id: ids[p][(r * 3 + i) % ids[p].length] }, p);
          if ((r + i) % 3 === 1) u.orient = 'spent';
          if ((r + i) % 7 === 3) u.orient = 'stunned';
          if ((r + i) % 5 === 2) u.wounds = 1;
          if (!window.__semItens && (r + i) % 2 === 0) u.items.push({ uid: uid++, id: p ? '290' : '299', orient: (r + i) % 4 === 0 ? 'ready' : 'spent' });
          if (!window.__semItens && (r + i) % 4 === 0) u.items.push({ uid: uid++, id: p ? '279' : '282', orient: 'ready' });
          return u;
        }),
      );
      pl.ranks = ranks;
    }
    m.table.sync();
    return shape.length;
  }, shape);
  await page.waitForTimeout(2500);
  const pickInfo = await page.evaluate(() => {
    // toca na parte visível de cada carta (a faixa de cima) e confere se pega a carta certa
    const m = window.__wl.match;
    const t = m.table;
    let ok = 0;
    const bad = [];
    for (const p of [0, 1])
      for (const row of t.rowLayout(p))
        row.units.forEach((u, i) => {
          const x = row.xs[i] * t.w;
          // a fileira de trás pode cobrir a parte de baixo: toca perto do topo da carta (lado do centro)
          const dir = p === m.me ? -1 : 1;
          const off = 0;
          const y = (row.ys[i] + dir * off * row.th) * t.h;
          const pk = t.pick(x, y);
          if (pk.type === 'unit' && pk.uid === u.uid) ok++;
          else bad.push(`${p}:${row.k}:${i}->${pk.type}`);
        });
    return { ok, total: m.e.units().length, cartaPx: Math.round(t.rowLayout(0)[0].th * t.h), bad: bad.slice(0, 6) };
  });
  await page.screenshot({ path: `${out}/fileiras-${shape.length}.png` });
  console.log(info, 'fileiras', JSON.stringify(pickInfo));
}
console.log(errors.length ? errors.join('\n') : 'sem erros');
await browser.close();
