// Na tela do celular: abre uma partida e amplia, com pausa, cartas do meu exército e do inimigo.
// node tests/ampliar.mjs [meuDeck] [oponente]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [mine = 'deveren', opp = 'mercenarios'] = process.argv.slice(2);
const out = 'artifacts/ampliar';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const page = browser.contexts()[0].pages()[0];
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => page.waitForTimeout(ms);
const click = async (s) => { await page.click(s, { timeout: 8000 }); await wait(450); };
await page.evaluate(([d]) => {
  const p = JSON.parse(localStorage.getItem('wl-profile') || '{}');
  p.deck = d;
  localStorage.setItem('wl-profile', JSON.stringify(p));
}, [mine]);
await page.reload();
await wait(2500);
await page.evaluate(() => document.querySelectorAll('.modal.on').forEach((m) => m.classList.remove('on')));
await click('.playbtn');
await click('[data-ptab="find"]');
await click(`[data-opp="${opp}"]`);
await click('.playbtn');
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 30000 });
await page.waitForFunction(() => window.__wl.match.pending?.req?.kind === 'order', null, { timeout: 60000 });
await wait(1500);
const list = await page.evaluate(() => {
  const m = window.__wl.match;
  return [m.me, 1 - m.me].flatMap((p) => m.e.units(p).map((u) => ({ uid: u.uid, p, name: m.e.name(u) })));
});
let i = 0;
for (const u of list) {
  await page.evaluate((uid) => { const m = window.__wl.match; m.zoomUnit(m.e.unit(uid)); }, u.uid);
  await wait(2500);
  const f = `${out}/${String(++i).padStart(2, '0')}-${u.p === list[0].p ? 'meu' : 'inimigo'}-${u.name.replace(/[^\w]+/g, '_')}.png`;
  await page.screenshot({ path: f });
  console.log(f);
  await page.evaluate(() => window.__wl.match.el.zoom.classList.remove('on'));
  await wait(500);
}
console.log('erros:', errors.length ? errors : 'nenhum');
await browser.close();
