// Partida de teste no celular de verdade (WebView do APK via adb forward tcp:9333).
// node tests/celular-partida.mjs [meu] [oponente]
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const mine = process.argv[2] ?? 'lobisomem';
const opp = process.argv[3] ?? 'retsov';
const maxTurn = Number(process.argv[4] ?? 99); // para quando começar este turno
const out = 'artifacts/celular-partida';
const ADB = process.env.LOCALAPPDATA + '/Android/Sdk/platform-tools/adb.exe';
const foto = (n) => fs.writeFileSync(`${out}/${n}.png`, execFileSync(ADB, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const page = b.contexts()[0].pages()[0];
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.evaluate(([d, o]) => {
  const p = JSON.parse(localStorage.getItem('wl-profile') || '{}');
  p.deck = d;
  localStorage.setItem('wl-profile', JSON.stringify(p));
  localStorage.setItem('wl-orient', o);
}, [mine, process.argv[5] ?? 'landscape']);
await page.reload();
await page.waitForTimeout(1500);
await page.evaluate((t) => (window.__maxTurn = t), maxTurn);
await page.waitForTimeout(2500);
await page.click('.playbtn');
await page.waitForTimeout(600);
await page.click('[data-ptab="find"]');
await page.waitForTimeout(400);
await page.click(`[data-opp="${opp}"]`);
await page.click('.playbtn');
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 30000 });
await page.waitForTimeout(5000);
await page.evaluate((t) => (window.__maxTurn = t), maxTurn);
foto('01-inicio');
const seen = {};
let n = 0;
const t0 = Date.now();
for (; n < 1500 && Date.now() - t0 < 900000; n++) {
  const st = await page.evaluate(() => {
    const m = window.__wl.match;
    if (m.over) return { over: true };
    if (m.e.s.turn >= window.__maxTurn) return { over: true };
    const r = m.pending?.req;
    return r ? { kind: r.kind, purpose: r.purpose } : null;
  });
  if (!st) { await page.waitForTimeout(250); continue; }
  if (st.over) break;
  const key = st.kind === 'unit' && st.purpose === 'fall' ? 'queda' : st.kind;
  seen[key] = (seen[key] ?? 0) + 1;
  if (seen[key] === 1 && ['react', 'option', 'queda'].includes(key)) { await page.waitForTimeout(700); foto(`02-${key}`); }
  if (n === 40) foto('03-meio');
  if (n === 90) {
    await page.evaluate(() => {
      const m = window.__wl.match;
      const u = m.e.units(m.me).find((x) => x.items.length) ?? m.e.units(m.me)[0];
      m.zoomUnit(u);
    });
    await page.waitForTimeout(800);
    foto('04-zoom');
    await page.evaluate(() => window.__wl.match.el.zoom.classList.remove('on'));
  }
  await page.evaluate(() => {
    const m = window.__wl.match;
    const r = m.pending.req;
    if (r.kind === 'order') {
      const k = ['play', 'equip', 'attack', 'ability', 'action', 'item'].find((k) => r.orders.some((o) => o.kind === k));
      m.answer(k && Math.random() < 0.85 ? r.orders.findIndex((o) => o.kind === k) : -1);
    } else if (r.kind === 'unit') m.answer(r.uids[0]);
    else if (r.kind === 'discard') m.answer([]);
    else m.answer(0);
  });
  await page.waitForTimeout(150);
}
await page.waitForTimeout(3500);
foto('05-fim');
const res = await page.evaluate(() => { const m = window.__wl.match; return { over: m.over, winner: m.e.s.winner, me: m.me, turno: m.e.s.turn }; });
console.log('respostas', n, 'pedidos', JSON.stringify(seen), 'resultado', JSON.stringify(res));
console.log('erros:', errors.length ? errors : 'nenhum');
await b.close();
