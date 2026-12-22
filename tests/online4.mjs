// Quatro jogadores no mesmo computador: um cria a sala, três entram pelo código e jogam com respostas automáticas.
//   node tests/online4.mjs <url> <pasta> <x4|duo>
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:4311/';
const out = process.argv[3] ?? 'artifacts/online4';
const mode = process.argv[4] ?? 'duo';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const errors = [];
const mk = async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(name + ' pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(name + ' console: ' + m.text()));
  await page.goto(url);
  await page.evaluate((n) => {
    window.__wl.menus.p.name = n;
  }, name);
  return page;
};
const names = ['Dannilo', 'Felipe', 'Amigo 3', 'Amigo 4'];
const decks = ['anoes', 'nothrog', 'deveren', 'mercenarios'];
const pages = [];
for (const n of names) pages.push(await mk(n));
const [host, ...guests] = pages;
await host.evaluate(([deck, m]) => window.__wl.start({ kind: 'host', deck, mode: m }), [decks[0], mode]);
await host.waitForSelector('.bigcode');
await host.waitForTimeout(2500);
const code = (await host.textContent('.bigcode')).trim();
console.log('sala', code);
for (let i = 0; i < guests.length; i++) {
  await guests[i].evaluate(([c, d]) => window.__wl.start({ kind: 'join', deck: d, code: c }), [code, decks[i + 1]]);
  if (i === 1) {
    await host.waitForFunction(() => document.querySelectorAll('.lplayers li.ok').length === 3, null, { timeout: 30000 });
    await host.screenshot({ path: `${out}/01-aguardando.png` });
  }
}
try {
  await Promise.all(pages.map((p) => p.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 45000 })));
} catch {
  for (const p of pages) console.log(await p.textContent('.lstatus').catch(() => '(na mesa)'));
  console.log(errors.join('\n'));
  await browser.close();
  process.exit(1);
}
await host.waitForTimeout(6000);
const step = (page) =>
  page.evaluate(() => {
    const m = window.__wl.match;
    if (m.over) return 'over';
    const r = m.pending?.req;
    if (!r) return null;
    if (r.kind === 'order') {
      const i = r.orders.findIndex((o) => o.kind === 'attack' || o.kind === 'play');
      m.answer(Math.random() < 0.85 ? i : -1);
    } else if (r.kind === 'discard') m.answer([]);
    else if (r.kind === 'unit') m.answer(r.uids[0]);
    else m.answer(0);
    return r.kind;
  });
const info = () => Promise.all(pages.map((p) => p.evaluate(() => {
  const m = window.__wl.match;
  return { eu: m.me, turno: m.e.s.turn, dupla: m.e.team(m.me), fim: m.over, venc: m.e.s.winner, fora: m.e.s.players.filter((x) => x.out).length, escondidas: m.e.s.players.filter((x, i) => i !== m.me && x.hand.some((c) => c.id)).length };
})));
console.log('lugares', JSON.stringify(await info()));
await Promise.all(pages.map((p) => p.evaluate(() => window.__wl.match.table.focus('tudo'))));
await host.waitForTimeout(9000);
for (let i = 0; i < 4; i++) await pages[i].screenshot({ path: `${out}/02-mesa-jogador${i + 1}.png` });
await host.evaluate(() => window.__wl.match.table.focus('esquerda'));
await host.waitForTimeout(2500);
await host.screenshot({ path: `${out}/02b-camera-esquerda.png` });
await host.evaluate(() => window.__wl.match.table.focus('tudo'));
const t0 = Date.now();
let n = 0;
while (Date.now() - t0 < 100 * 1000) {
  const r = await Promise.all(pages.map(step));
  if (r.every((x) => x === 'over')) break;
  if (r.some((x) => x && x !== 'over')) n++;
  if (n === 40) {
    n++;
    await host.screenshot({ path: `${out}/03-meio.png` });
  }
  await host.waitForTimeout(120);
}
await host.waitForTimeout(2500);
await host.screenshot({ path: `${out}/04-fim.png` });
console.log('final', JSON.stringify(await info()), 'respostas', n);
console.log(errors.length ? 'ERROS:\n' + [...new Set(errors)].slice(0, 12).join('\n') : 'sem erros no console');
await browser.close();
