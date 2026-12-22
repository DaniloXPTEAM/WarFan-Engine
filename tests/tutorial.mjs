// Tutorial gravado no celular: legendas por cima do app (só nesta sessão), menus, partida contra o
// computador, cartas ampliadas e alguns turnos jogados devagar. node tests/tutorial.mjs
import { chromium } from '@playwright/test';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const page = b.contexts()[0].pages()[0];
const wait = (ms) => page.waitForTimeout(ms);
const say = (t, ms = 3200) =>
  page.evaluate((t) => {
    let c = document.getElementById('tut-cap');
    if (!c) {
      c = document.createElement('div');
      c.id = 'tut-cap';
      c.style.cssText =
        'position:fixed;left:50%;top:13%;transform:translateX(-50%);z-index:99999;pointer-events:none;max-width:70%;text-align:center;' +
        'font:700 15px Georgia,serif;color:#ffe7a8;background:rgba(10,6,4,.86);border:1px solid rgba(233,196,106,.7);border-radius:10px;padding:8px 16px;box-shadow:0 4px 18px #000;transition:opacity .3s';
      document.body.appendChild(c);
    }
    c.textContent = t;
    c.style.opacity = t ? '1' : '0';
  }, t).then(() => wait(ms));
const tap = async (sel, ms = 900) => {
  await page.tap(sel, { timeout: 4000 }).catch(() => page.click(sel, { timeout: 4000 }).catch(() => console.log('sem', sel)));
  await wait(ms);
};

await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem('wl-profile') || '{}');
  p.deck = 'anoes';
  localStorage.setItem('wl-profile', JSON.stringify(p));
});
await page.reload();
await wait(3000);
await page.evaluate(() => document.querySelectorAll('.modal.on').forEach((m) => m.classList.remove('on')));
await say('Warlord Fan: o card game Warlord no celular, com as regras oficiais', 4000);
await say('Na entrada, o carrossel mostra os quatro exércitos', 2200);
await tap('.arrow.r', 1600);
await tap('.arrow.r', 1600);
await tap('.arrow.r', 1600);
await say('Coleção: todas as cartas do jogo, em português', 1800);
await tap('[data-go="collection"]', 3000);
if (await page.$('[data-k="modal"].on .mback')) await tap('.mback', 1200);
else await tap('[data-tab="home"]', 1200);
await say('Decks: os prontos e o montador de deck', 1800);
await tap('[data-tab="decks"]', 2500);
await tap('[data-deckview="anoes"]', 3500);
await tap('.mback', 1200);
await tap('[data-tab="home"]', 1500);
await say('Vamos jogar contra o computador com as Forjas Anãs', 2500);
await tap('.playbtn', 1400);
await tap('[data-ptab="find"]', 1200);
await tap('[data-opp="nothrog"]', 1500);
await say('Oponente: Legiões Nothrog', 1800);
await tap('.playbtn', 500);
await say('', 0);
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 30000 });
await wait(7000);
await page.waitForFunction(() => window.__wl.match.pending?.req?.kind === 'order', null, { timeout: 60000 }).catch(() => {});
await say('A formação: fileira 1 na frente, o Warlord atrás. A gota mostra o PV do Warlord', 4500);

// amplia cartas dos dois lados
const units = await page.evaluate(() => {
  const m = window.__wl.match;
  const mine = m.e.units(m.me).map((u) => u.uid);
  const opp = m.e.units(1 - m.me).map((u) => u.uid);
  return { mine: [mine[0], mine[3], mine[mine.length - 1]], opp: [opp[0], opp[opp.length - 1]] };
});
await say('Toque numa carta para ampliar: valores atuais, o que está mudando e os itens', 2500);
for (const uid of [...units.mine, ...units.opp]) {
  await page.evaluate((uid) => {
    const m = window.__wl.match;
    m.zoomUnit(m.e.unit(uid));
  }, uid);
  await wait(3200);
  await page.evaluate(() => window.__wl.match.el.zoom.classList.remove('on'));
  await wait(600);
}
await say('Cada turno: preparar, comprar até 5 cartas, iniciativa e ordens alternadas', 3500);
await say('Ordens: jogar personagem, equipar item, usar ação, habilidade, atacar ou manobrar', 3500);
await say('', 0);

// joga alguns turnos com calma
const t0 = Date.now();
let n = 0;
let shownAttack = false;
while (Date.now() - t0 < 150000) {
  const st = await page.evaluate(() => {
    const m = window.__wl.match;
    const r = m.pending?.req;
    return { over: m.over, kind: r?.kind ?? null, turn: m.e.s.turn, orders: r?.kind === 'order' ? r.orders.map((o) => o.kind) : null };
  });
  if (st.over) break;
  if (!st.kind) {
    await wait(250);
    continue;
  }
  n++;
  if (st.kind === 'order') {
    const k = ['attack', 'play', 'equip', 'ability', 'action'].find((x) => st.orders.includes(x));
    if (k === 'attack' && !shownAttack) {
      shownAttack = true;
      await say('Ataque: rola d20 + ATK contra a CA do alvo. Acertou, ferimento (gota de sangue)', 3500);
      await say('', 0);
    }
    await wait(900);
    if (k && n % 5 !== 0) await page.evaluate((k) => window.__wl.match.answer(window.__wl.match.pending.req.orders.findIndex((o) => o.kind === k)), k);
    else await page.tap('.bigbtn').catch(() => page.evaluate(() => window.__wl.match.answer(-1)));
  } else {
    await wait(700);
    await page.evaluate(() => {
      const m = window.__wl.match;
      const r = m.pending.req;
      if (r.kind === 'unit') m.answer(r.uids[0]);
      else if (r.kind === 'slot' || r.kind === 'option' || r.kind === 'react') m.answer(0);
      else if (r.kind === 'discard') m.answer([]);
      else m.answer(-1);
    });
  }
  await wait(700);
}
const over = await page.evaluate(() => window.__wl.match.over);
await say(over ? 'Fim de partida!' : 'E a partida continua... Warlord Fan, feito para jogar com o primo', 4000);
await say('', 0);
await b.close();
