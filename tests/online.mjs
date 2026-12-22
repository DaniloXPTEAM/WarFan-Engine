// Dois "celulares" no mesmo computador: um cria a sala, o outro entra pelo código,
// e os dois jogam a partida inteira (respostas automáticas simples).
//   node tests/online.mjs [url] [pasta]
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const url = process.argv[2] ?? 'http://127.0.0.1:5188/';
const out = process.argv[3] ?? 'artifacts/online';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const mk = async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(name + ' pageerror: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(name + ' console: ' + m.text()));
  await page.goto(url);
  await page.evaluate((n) => {
    window.__wl.menus.p.name = n;
  }, name);
  return page;
};
const host = await mk('Dannilo');
const guest = await mk('Primo');
await host.evaluate(() => window.__wl.start({ kind: 'host', deck: 'anoes' }));
await host.waitForSelector('.bigcode');
await host.waitForTimeout(2500);
const code = (await host.textContent('.bigcode')).trim();
await host.screenshot({ path: `${out}/01-sala-criada.png` });
console.log('código da sala', code, '|', await host.textContent('.lstatus'));
await guest.evaluate((c) => window.__wl.start({ kind: 'join', deck: 'nothrog', code: c }), code);
try {
  await Promise.all([
    host.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 40000 }),
    guest.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 40000 }),
  ]);
} catch (e) {
  console.log('NÃO CONECTOU:', await guest.textContent('.lstatus').catch(() => '?'), '|', await host.textContent('.lstatus').catch(() => '?'));
  console.log([...host.errors, ...guest.errors].join('\n'));
  await browser.close();
  process.exit(1);
}
await host.waitForTimeout(2500);
await host.screenshot({ path: `${out}/02-mesa-anfitriao.png` });
await guest.screenshot({ path: `${out}/03-mesa-convidado.png` });

const step = (page) =>
  page.evaluate(() => {
    const m = window.__wl.match;
    if (m.over) return 'over';
    const r = m.pending?.req;
    if (!r) return null;
    if (r.kind === 'order') {
      const i = r.orders.findIndex((o) => o.kind === 'attack' || o.kind === 'play');
      m.answer(Math.random() < 0.8 ? i : -1);
    } else if (r.kind === 'discard') m.answer([]);
    else if (r.kind === 'unit') m.answer(r.uids[0]);
    else m.answer(0);
    return r.kind;
  });
const t0 = Date.now();
let n = 0;
let leak = null;
while (Date.now() - t0 < 6 * 60 * 1000) {
  const [a, b] = await Promise.all([step(host), step(guest)]);
  if (a === 'over' && b === 'over') break;
  if (a || b) n++;
  if (n === 20) {
    await host.screenshot({ path: `${out}/04-meio-anfitriao.png` });
    await guest.screenshot({ path: `${out}/05-meio-convidado.png` });
    // o convidado não pode ver a mão do anfitrião nem os baralhos
    leak = await guest.evaluate(() => {
      const s = window.__wl.match.e.s;
      return { maoDoAnfitriao: s.players[0].hand.length, baralho0: s.players[0].deck.length, baralho1: s.players[1].deck.length, contagemMao: s.players[0].handCount };
    });
  }
  await host.waitForTimeout(100);
}
await host.waitForTimeout(2000);
await host.screenshot({ path: `${out}/06-fim-anfitriao.png` });
await guest.screenshot({ path: `${out}/07-fim-convidado.png` });
const res = await Promise.all([host, guest].map((p) => p.evaluate(() => ({ over: window.__wl.match.over, winner: window.__wl.match.e.s.winner, turn: window.__wl.match.e.s.turn }))));
console.log('anfitrião', JSON.stringify(res[0]), 'convidado', JSON.stringify(res[1]), 'respostas', n);
console.log('o que o convidado vê do outro lado', JSON.stringify(leak));
const errs = [...host.errors, ...guest.errors];
console.log(errs.length ? 'ERROS:\n' + errs.join('\n') : 'sem erros no console');
await browser.close();
