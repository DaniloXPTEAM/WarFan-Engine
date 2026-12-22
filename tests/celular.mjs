// Teste no celular de verdade: liga no app aberto (WebView do APK de teste) pela porta de depuração
// encaminhada pelo adb (adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>).
// Tudo acontece na tela do aparelho. node tests/celular.mjs [pasta]
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const out = process.argv[2] ?? 'artifacts/celular';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const page = browser.contexts()[0].pages()[0];
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const click = async (sel) => {
  await page.click(sel, { timeout: 8000 });
  await wait(450);
};
const log = (...a) => console.log(...a);

await page.reload();
await wait(2500);
await shot('01-inicio');
const vp = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio }));
log('tela do app', JSON.stringify(vp));

// abas
for (const tab of ['profile', 'decks', 'packs', 'store', 'mastery', 'achievements', 'home']) {
  await click(`[data-tab="${tab}"]`);
  await shot('02-aba-' + tab);
}
// coleção
await click('[data-tab="decks"]');
await click('[data-go="collection"]');
await wait(800);
await shot('03-colecao');
// cada deck aberto
await click('[data-tab="decks"]');
for (const k of ['anoes', 'nothrog', 'deveren', 'mercenarios']) {
  await click(`[data-deckview="${k}"]`);
  await shot('04-deck-' + k);
  await click('.deckview .mclose');
}
// montador (sem salvar)
await click('[data-build]');
await shot('05-montador-warlord');
await click('[data-wl="098"]');
await wait(800);
await shot('06-montador');
await click('[data-sub="104"]');
const blocked = await page.$eval('[data-save]', (b) => b.disabled);
await click('[data-add="104"]');
const freed = await page.$eval('[data-save]', (b) => !b.disabled);
log('montador: 49 cartas bloqueia salvar =', blocked, '| 50 libera =', freed);
await click('.bld .mclose');
// opções (volume)
await click('[data-top="gear"]');
await shot('07-opcoes');
await page.keyboard.press('Escape').catch(() => {});
await page.evaluate(() => document.querySelectorAll('.modal.on').forEach((m) => m.classList.remove('on')));
await click('[data-tab="home"]');

// partidas contra o computador com os decks novos e os antigos
async function partida(mine, opp, nome, limiteMs) {
  await page.evaluate(([d]) => {
    const p = JSON.parse(localStorage.getItem('wl-profile') || '{}');
    p.deck = d;
    localStorage.setItem('wl-profile', JSON.stringify(p));
  }, [mine]);
  await page.reload();
  await wait(2000);
  await click('.playbtn');
  await click('[data-ptab="find"]');
  await click(`[data-opp="${opp}"]`);
  await shot(`08-${nome}-buscar`);
  await click('.playbtn');
  await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 30000 });
  await wait(6500);
  await shot(`09-${nome}-mesa`);
  // quadros por segundo na mesa
  const fps = await page.evaluate(
    () =>
      new Promise((r) => {
        let n = 0;
        const t0 = performance.now();
        const f = () => {
          n++;
          if (performance.now() - t0 < 3000) requestAnimationFrame(f);
          else r(Math.round((n * 1000) / (performance.now() - t0)));
        };
        requestAnimationFrame(f);
      }),
  );
  let n = 0;
  let zoomed = false;
  const t0 = Date.now();
  while (Date.now() - t0 < limiteMs) {
    const st = await page.evaluate(() => {
      const m = window.__wl.match;
      const r = m.pending?.req;
      return { over: m.over, kind: r?.kind ?? null, turn: m.e.s.turn, orders: r?.kind === 'order' ? r.orders.map((o) => o.kind) : null };
    });
    if (st.over) break;
    if (!st.kind) {
      await wait(200);
      continue;
    }
    n++;
    if (!zoomed && st.turn >= 2 && st.kind === 'order') {
      zoomed = true;
      await shot(`10-${nome}-turno2`);
      await page.evaluate(() => {
        const m = window.__wl.match;
        const us = m.e.units(m.me);
        m.zoomUnit(us.find((x) => m.e.modifiers(x).length) ?? us[0]);
      });
      await wait(900);
      await shot(`11-${nome}-ampliada`);
      await page.evaluate(() => window.__wl.match.el.zoom.classList.remove('on'));
    }
    if (st.kind === 'order') {
      const k = ['ability', 'play', 'equip', 'attack', 'action', 'item'].find((x) => st.orders.includes(x));
      if (k && n % 6 !== 0) await page.evaluate((k) => window.__wl.match.answer(window.__wl.match.pending.req.orders.findIndex((o) => o.kind === k)), k);
      else await page.click('.bigbtn').catch(() => page.evaluate(() => window.__wl.match.answer(-1)));
    } else
      await page.evaluate(() => {
        const m = window.__wl.match;
        const r = m.pending.req;
        if (r.kind === 'unit') m.answer(r.uids[0]);
        else if (r.kind === 'slot' || r.kind === 'option' || r.kind === 'react') m.answer(0);
        else if (r.kind === 'discard') m.answer([]);
        else m.answer(-1);
      });
    await wait(150);
    if (n === 30) await shot(`12-${nome}-meio`);
  }
  await wait(2000);
  await shot(`13-${nome}-fim`);
  const res = await page.evaluate(() => ({ over: window.__wl.match.over, winner: window.__wl.match.e.s.winner, turn: window.__wl.match.e.s.turn }));
  log(nome, mine, 'x', opp, JSON.stringify(res), 'respostas', n, 'quadros/s', fps);
  if (res.over) await page.click('.endscreen button').catch(() => {});
}
await partida('deveren', 'mercenarios', 'A', 4 * 60 * 1000);
await partida('mercenarios', 'nothrog', 'B', 3 * 60 * 1000);
// volta o deck do usuário para o primeiro oficial
await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem('wl-profile') || '{}');
  p.deck = 'anoes';
  localStorage.setItem('wl-profile', JSON.stringify(p));
});
await page.reload();
await wait(1500);
log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'sem erros no console do celular');
await browser.close();
