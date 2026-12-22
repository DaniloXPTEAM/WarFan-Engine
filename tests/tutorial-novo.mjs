// Tutorial novo (15/12/2026): grava o SITE (build local) numa partida simulada de decks básicos, com
// narração em português, legendas, mão fantasma e setas. Dois passos:
//   node tests/tutorial-novo.mjs audio     -> gera a narração (edge-tts) e as durações
//   node tests/tutorial-novo.mjs gravar    -> grava o vídeo e monta o MP4 final com ffmpeg
// Precisa de: vite preview em http://127.0.0.1:5190/, python com edge-tts, ffmpeg, Edge instalado.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { iniciarGravacao, lerMarcas, finalizar, SCRIPT_MARCA } from './gravador.mjs';

const OUT = 'artifacts/tut';
const AUD = `${OUT}/audio`;
const AUDF = `${OUT}/audio-final`;
const URL = process.env.TUT_URL ?? 'http://127.0.0.1:5190/';
const VOZ = 'pt-BR-FranciscaNeural';

// id -> texto falado (e mostrado na legenda)
const T = {
  A01: 'Olá! Neste vídeo você vai aprender o básico do Warlord: como atacar, o que é um personagem gasto, e o que é um personagem atordoado. Vamos jogar uma partida de exemplo, com decks simples.',
  A02: 'Você joga com o exército de baixo. O computador joga com o de cima. Cada exército se organiza em fileiras, e o seu objetivo é derrotar o Warlord do adversário, que fica na última fileira.',
  A03: 'Esta gotinha vermelha mostra quantos ferimentos o personagem aguenta antes de cair. Um Warlord aguenta três.',
  A04a: 'Os botões aqui do lado direito mexem a câmera. Este mostra o exército do oponente.',
  A04b: 'Este mostra as linhas de frente, onde os exércitos se encontram.',
  A04c: 'Este mostra o seu exército.',
  A04d: 'E este volta para a mesa inteira.',
  A04e: 'Atenção: esses botões de câmera existem só na versão do site, não no aplicativo.',
  A05: 'Os seus personagens de nível um ficam na fileira da frente. Os golpes corpo a corpo só alcançam a fileira da frente do inimigo.',
  A06: 'Para ver os detalhes de uma carta, clique nela e escolha Ver carta. Também dá para segurar o clique, e a carta abre ampliada.',
  A07: 'No canto de cima, à esquerda, fica o ataque. À direita, a classe de armadura. E a gotinha vermelha é quantos ferimentos a carta aguenta.',
  A08: 'Algumas criaturas têm traços, que são habilidades especiais. Este batedor tem Stealth: ele se esconde, e pode tentar cancelar um golpe contra ele. Existem muitos outros traços, mas hoje vamos ver só este.',
  A09: 'Os dois jogadores se alternam dando ordens. Uma ordem pode ser jogar um personagem, equipar um item, usar uma carta de ação, atacar ou manobrar. Quando você não quiser mais fazer nada, clique em Passar.',
  A10a: 'Para jogar um personagem, arraste a carta da sua mão até a mesa.',
  A10b: 'E clique em Baixar aqui.',
  A11: 'Agora vamos atacar. Clique no seu personagem.',
  A12: 'Aparece um menu. Escolha Atacar.',
  A13: 'Agora escolha o seu alvo. Repare na classe de armadura dele: para acertar, o dado de vinte lados, mais o seu ataque, precisa alcançar esse número.',
  A14A: 'Acertou! O dado mais o ataque alcançou a armadura, e isso causa um ferimento. Esse personagem aguentava só um, então ele foi derrotado.',
  A14B: 'Errou! O dado mais o ataque não alcançou a armadura do alvo. Sem ferimento desta vez. Acontece!',
  A14C: 'Acertou! Um ferimento. Quando os ferimentos chegam ao máximo, o personagem cai.',
  A15: 'Repare que quem atacou ficou deitado. Ele está gasto: não pode agir de novo até o próximo turno, quando ele é preparado outra vez.',
  A16: 'Sem mais nada a fazer, clique em Passar. Agora o computador joga a vez dele.',
  A17: 'Atordoado é pior que gasto: o personagem fica de cabeça para baixo e não pode fazer nenhuma ação. Isso vem de efeitos de cartas. Aqui, é só uma simulação.',
  A18: 'Resumindo: derrote o Warlord inimigo. Use as suas ordens para jogar, equipar e atacar. Acertar é o dado mais o ataque contra a armadura. E gasto ou atordoado impedem de agir. Bom jogo!',
};

const dur = {};
if (process.argv[2] === 'audio') {
  fs.mkdirSync(AUD, { recursive: true });
  const gemini = !!process.env.GK && !process.argv.includes('--edge');
  if (gemini) {
    fs.writeFileSync(`${AUD}/roteiro.json`, JSON.stringify(T));
    execFileSync('python', ['tests/tts_gemini.py', `${AUD}/roteiro.json`, AUD], { stdio: 'inherit' });
  }
  for (const [id, txt] of Object.entries(T)) {
    const f = `${AUD}/${id}.mp3`;
    if (!gemini) execFileSync('python', ['-m', 'edge_tts', '--voice', VOZ, '--rate=-4%', '--text', txt, '--write-media', f], { stdio: 'ignore' });
    const d = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
    dur[id] = d;
    console.log(id, d.toFixed(1) + 's');
  }
  fs.writeFileSync(`${AUD}/dur.json`, JSON.stringify(dur));
  console.log('total falado:', Object.values(dur).reduce((a, b) => a + b, 0).toFixed(0) + 's');
  process.exit(0);
}
Object.assign(dur, JSON.parse(fs.readFileSync(`${AUDF}/dur.json`, 'utf8')));

// ---------------------------------------------------------------- gravação
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
// perfil já criado antes de gravar (senão aparece o "Bem-vindo! Qual é o seu nome?" no vídeo)
const pre = await browser.newContext({ viewport: { width: 1280, height: 724 } });
const pp = await pre.newPage();
await pp.goto(URL);
await pp.waitForTimeout(1500);
if (await pp.locator('input').count()) { await pp.fill('input', 'Jogador'); await pp.click('text=Começar'); await pp.waitForTimeout(800); }
const estado = await pre.storageState();
await pre.close();
const ctx = await browser.newContext({ storageState: estado, viewport: { width: 1280, height: 724 } });
const page = await ctx.newPage();
const rec = await iniciarGravacao(ctx, page, `${OUT}/quadros`, 1280, 724);
const linhas = []; // { id, n }
let nf = 0;
page.on('pageerror', (e) => console.log('pageerror', e.message));
const w = (ms) => page.waitForTimeout(ms);

await page.addInitScript(SCRIPT_MARCA);
await page.addInitScript(() => {
  window.__ui = {
    cap(t) {
      let c = document.getElementById('tut-cap');
      if (!c) {
        c = document.createElement('div');
        c.id = 'tut-cap';
        c.style.cssText =
          'position:fixed;left:150px;bottom:12px;width:520px;z-index:99999;pointer-events:none;text-align:center;font:700 19px/1.3 Georgia,serif;color:#fff3cf;' +
          'background:rgba(8,5,3,.88);border:1px solid rgba(233,196,106,.75);border-radius:10px;padding:8px 14px;box-shadow:0 4px 18px rgba(0,0,0,.6);transition:opacity .25s;';
        document.body.appendChild(c);
      }
      c.textContent = t || '';
      c.style.opacity = t ? '1' : '0';
    },
    hand(x, y, ms = 800, lado = false) {
      let h = document.getElementById('tut-hand');
      if (!h) {
        h = document.createElement('div');
        h.id = 'tut-hand';
        h.textContent = '👆';
        h.style.cssText =
          'position:fixed;left:0;top:0;z-index:100000;pointer-events:none;font-size:74px;line-height:1;opacity:0;filter:drop-shadow(0 0 12px #fff) drop-shadow(0 0 22px #ffd45e);transform:translate(-30px,-8px);';
        document.body.appendChild(h);
      }
      h.textContent = lado ? '👈' : '👆';
      h.style.transform = lado ? 'translate(8px,-37px)' : 'translate(-30px,-8px)';
      h.style.transition = `left ${ms}ms ease-in-out, top ${ms}ms ease-in-out, opacity .3s`;
      h.style.left = x + 'px';
      h.style.top = y + 'px';
      h.style.opacity = '.82';
    },
    hideHand() {
      const h = document.getElementById('tut-hand');
      if (h) h.style.opacity = '0';
      const a = document.getElementById('tut-arrow');
      if (a) a.remove();
    },
    ring(x, y) {
      const r = document.createElement('div');
      r.style.cssText = `position:fixed;left:${x - 36}px;top:${y - 36}px;width:72px;height:72px;border-radius:50%;border:5px solid #4de1ff;box-shadow:0 0 14px #4de1ff;z-index:99998;pointer-events:none;opacity:.95;transition:transform .7s ease-out,opacity .7s ease-out;`;
      document.body.appendChild(r);
      requestAnimationFrame(() => requestAnimationFrame(() => { r.style.transform = 'scale(2.3)'; r.style.opacity = '0'; }));
      setTimeout(() => r.remove(), 900);
    },
    bal(x, y, txt) {
      let a = document.getElementById('tut-arrow');
      if (a) a.remove();
      a = document.createElement('div');
      a.id = 'tut-arrow';
      a.style.cssText = `position:fixed;left:${x}px;top:${y - 17}px;z-index:99997;pointer-events:none;`;
      a.innerHTML = `<div style="font:800 16px Georgia,serif;color:#fff;background:#0a2c4d;border:2px solid #4de1ff;border-radius:8px;padding:4px 12px;white-space:nowrap;display:inline-block">${txt}</div>`;
      document.body.appendChild(a);
    },
    arrow(x, y, txt) {
      let a = document.getElementById('tut-arrow');
      if (a) a.remove();
      a = document.createElement('div');
      a.id = 'tut-arrow';
      const abaixo = y < 150;
      a.style.cssText = `position:fixed;left:${Math.max(70, Math.min(1210, x)) - 70}px;top:${abaixo ? y + 40 : y - 120}px;width:140px;z-index:99997;pointer-events:none;text-align:center;animation:tutb .8s ease-in-out infinite alternate;`;
      const seta = `<div style="font-size:54px;line-height:.9;color:#4de1ff;text-shadow:0 0 10px #000,0 0 6px #000">${abaixo ? '⬆' : '⬇'}</div>`;
      const bal = `<div style="font:800 15px Georgia,serif;color:#ffffff;background:#0a2c4d;border:2px solid #4de1ff;border-radius:8px;padding:3px 10px;white-space:nowrap;display:inline-block">${txt || ''}</div>`;
      a.innerHTML = abaixo ? seta + bal : bal + seta;
      if (!document.getElementById('tut-kf')) {
        const s = document.createElement('style');
        s.id = 'tut-kf';
        s.textContent = '@keyframes tutb{from{transform:translateY(0)}to{transform:translateY(16px)}}';
        document.head.appendChild(s);
      }
      document.body.appendChild(a);
    },
    card(titulo, linhas) {
      let c = document.getElementById('tut-card');
      if (!c) {
        c = document.createElement('div');
        c.id = 'tut-card';
        c.style.cssText =
          'position:fixed;inset:0;z-index:100001;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(40,22,10,.96),rgba(6,3,2,.98));color:#fff3cf;font-family:Georgia,serif;text-align:center;transition:opacity .6s;pointer-events:none;';
        document.body.appendChild(c);
      }
      c.innerHTML = titulo ? `<div style="font:800 54px Georgia,serif;letter-spacing:1px;color:#ffd45e;text-shadow:0 0 24px rgba(255,180,60,.5)">${titulo}</div>${(linhas || []).map((l) => `<div style="font:600 24px Georgia,serif;margin-top:14px;max-width:900px">${l}</div>`).join('')}` : '';
      c.style.opacity = titulo ? '1' : '0';
    },
  };
});

// fala + legenda; resolve quando a narração acaba
const falar = (id) => {
  const n = ++nf;
  linhas.push({ id, n });
  return page.evaluate(([t, n]) => { window.__ui.cap(t); window.__marca(n); }, [T[id], n]).then(() => w(dur[id] * 1000 + 500));
};
const marcar = (n) => page.evaluate((n) => window.__marca(n), n);
const calar = () => page.evaluate(() => window.__ui.cap(''));
const mao = async (x, y, { clicar = false, ms = 900, lado = false } = {}) => {
  await page.evaluate(([x, y, ms, lado]) => window.__ui.hand(x, lado ? y : y + 52, ms, lado), [x, y, ms, lado]);
  await w(ms + 150);
  if (clicar) {
    await page.evaluate(([x, y]) => window.__ui.ring(x, y), [x, y]);
    await w(250);
    await page.mouse.click(x, y);
  }
};
const posOf = (map, uid) => page.evaluate(([m, u]) => { const t = window.__wl.match.table; const o = t[m].get(u); return o ? t.toScreen(o.pos) : null; }, [map, uid]);
const st = () => page.evaluate(() => { const r = window.__wl.match.pending?.req; return { kind: r?.kind, over: window.__wl.match.over, orders: r?.kind === 'order' ? r.orders.map((o) => ({ k: o.kind, u: o.unitUid, c: o.cardUid, l: o.label })) : null, uids: r?.uids }; });
const minhaOrdem = async (ms = 90000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const s = await st();
    if (s.over) return null;
    if (s.kind === 'order') return s;
    if (s.kind && s.kind !== 'order') await page.evaluate(() => window.__wl.match.answer(-1));
    await w(150);
  }
  return null;
};
const nomeUnidade = (uid) => page.evaluate((u) => { const m = window.__wl.match; const x = m.e.unit(u); return x ? { n: m.e.name(x), ac: m.e.ac(x), hp: m.e.hp(x), w: x.wounds, o: x.orient } : null; }, uid);

// ---- abertura
await page.goto(URL);
await w(1200);
await page.evaluate(() => window.__ui.card('Warlord: o básico', ['Atacar · Gasto · Atordoado', 'Tutorial em batalha simulada']));
const f1 = falar('A01');
await w(3500);
await page.evaluate(() => window.__wl.start({ kind: 'ai', deck: 'lobisomem', oppDeck: 'anoes', level: 'facil' }));
await f1;
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 30000 });
await page.evaluate(() => window.__ui.card('', []));
await calar();
await w(2000);

// ---- a mesa
await Promise.all([falar('A02'), (async () => { await mao(640, 150); await w(2200); await mao(640, 560); })()]);
// o Warlord aparece na plaquinha do jogador (retrato + gota de vida): a mão aponta da direita, para a gota
const vida = async (nth) => { const b = await page.locator('.life').nth(nth).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width }; };
const vEle = await vida(0);
const vEu = await vida(1);
console.log('gotas', JSON.stringify(vEle), JSON.stringify(vEu));
await Promise.all([falar('A03'), (async () => {
  await mao(vEle.x + vEle.w / 2 + 6, vEle.y, { ms: 1000, lado: true });
  await page.evaluate(([x, y]) => { window.__ui.ring(x, y); window.__ui.bal(x + 110, y, 'Warlord inimigo'); }, [vEle.x, vEle.y]);
  await w(2800);
  await mao(vEu.x + vEu.w / 2 + 6, vEu.y, { ms: 1000, lado: true });
  await page.evaluate(([x, y]) => { window.__ui.ring(x, y); window.__ui.bal(x + 110, y, 'Seu Warlord'); }, [vEu.x, vEu.y]);
})()]);
await page.evaluate(() => window.__ui.hideHand());

// ---- câmeras (botões do lado direito)
const cam = async (nome, id) => {
  const bb = await page.locator(`[data-cam="${nome}"]`).first().boundingBox();
  await Promise.all([falar(id), mao(bb.x + bb.width / 2, bb.y + bb.height / 2, { clicar: true, ms: 800 })]);
  await w(1200);
};
await cam('ele', 'A04a');
await cam('centro', 'A04b');
await cam('eu', 'A04c');
await cam('tudo', 'A04d');
await Promise.all([falar('A04e'), (async () => { const b0 = await page.locator('[data-cam="ele"]').first().boundingBox(); await mao(b0.x + b0.width / 2, b0.y + b0.height / 2, { ms: 800 }); await page.evaluate(([x, y]) => window.__ui.arrow(x - 40, y, 'Só no site'), [b0.x + b0.width / 2, b0.y + b0.height / 2]); })()]);
await page.evaluate(() => window.__ui.hideHand());
await w(600);

let s = await minhaOrdem();
const sentry = s.orders.find((o) => o.k === 'attack');
const p1 = await posOf('units', sentry.u);
await Promise.all([falar('A05'), (async () => { await mao(p1.x, p1.y - 20); await page.evaluate(([x, y]) => window.__ui.arrow(x, y - 130, 'Fileira da frente'), [p1.x, p1.y]); })()]);
await page.evaluate(() => window.__ui.hideHand());

// ---- ver os detalhes de uma carta: clique -> menu -> Ver carta (a carta fica aberta enquanto se fala dela)
const verCarta = (async () => {
  await mao(p1.x, p1.y, { clicar: true, ms: 800 });
  await w(900);
  const bt = page.locator('.umenu button', { hasText: 'Ver carta' }).first();
  if (await bt.count()) {
    const bb = await bt.boundingBox();
    await mao(bb.x + bb.width / 2, bb.y + bb.height / 2, { clicar: true, ms: 800 });
  }
})();
await Promise.all([falar('A06'), verCarta]);
const img = page.locator('.zoom img, .zcard img').first();
await img.waitFor({ timeout: 8000 });
const bbz = await img.boundingBox();
await page.evaluate(() => window.__ui.hideHand());
const atz = (fx, fy) => [bbz.x + bbz.width * fx, bbz.y + bbz.height * fy];
const marcaz = async (fx, fy, txt) => { const [x, y] = atz(fx, fy); await mao(x, y, { ms: 800 }); await page.evaluate(([a, b, c]) => { window.__ui.ring(a, b); window.__ui.arrow(a, b, c); }, [x, y, txt]); };
await Promise.all([falar('A07'), (async () => {
  await w(dur.A07 * 1000 * 0.08); await marcaz(0.10, 0.07, 'Ataque');
  await w(dur.A07 * 1000 * 0.27); await marcaz(0.89, 0.07, 'Classe de armadura');
  await w(dur.A07 * 1000 * 0.22); await marcaz(0.91, 0.92, 'Ferimentos');
})()]);
await Promise.all([falar('A08'), (async () => {
  await w(dur.A08 * 1000 * 0.18); await marcaz(0.58, 0.585, 'Título e traços');
  await w(dur.A08 * 1000 * 0.30); await marcaz(0.50, 0.80, 'Stealth: texto da carta');
})()]);
await page.evaluate(() => window.__ui.hideHand());
await page.click('.zoom').catch(() => {});
await w(500);
await page.evaluate(() => { const m = window.__wl.match; m.el.zoom?.classList.remove('on'); });

// ---- ordens e passar (só mostra o botão)
s = await minhaOrdem();
await Promise.all([falar('A09'), (async () => { await mao(1170, 684); await page.evaluate(() => window.__ui.arrow(1170, 660, 'Passar')); await w(3500); })()]);
await page.evaluate(() => window.__ui.hideHand());

// ---- jogar um personagem (arrastar da mão)
s = await minhaOrdem();
const jogar = s.orders.find((o) => o.k === 'play');
if (jogar) {
  await page.evaluate(() => { const t = window.__wl.match.table; t.handOpen = false; t.sync(); });
  await w(500);
  const hp = await posOf('hand', jogar.c);
  const from = { x: hp.x - 22, y: Math.min(705, hp.y) };
  await Promise.all([falar('A10a'), (async () => {
    await mao(from.x, from.y, { ms: 900 });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let k = 1; k <= 20; k++) {
      const x = from.x + (450 - from.x) * (k / 20), y = from.y + (300 - from.y) * (k / 20);
      await page.evaluate(([x, y]) => window.__ui.hand(x, y, 60), [x, y]);
      await page.mouse.move(x, y);
      await w(60);
    }
    await page.mouse.up();
  })()]);
  await w(600);
  const bt = page.locator('.panel button', { hasText: 'Baixar aqui' });
  await Promise.all([falar('A10b'), (async () => {
    if (await bt.count()) {
      const bb = await bt.first().boundingBox();
      await mao(bb.x + bb.width / 2, bb.y + bb.height / 2, { clicar: true, ms: 800 });
    }
  })()]);
  await page.evaluate(() => window.__ui.hideHand());
  await w(1200);
}

// ---- atacar: clique no personagem -> menu -> Atacar -> alvo
s = await minhaOrdem();
const atk = s.orders.find((o) => o.k === 'attack');
await w(1800);
let pa = await posOf('units', atk.u);
await Promise.all([falar('A11'), mao(pa.x, pa.y, { clicar: true, ms: 900 })]);
await w(500);
for (let k = 0; k < 4 && !(await page.locator('.umenu .btn-orange').first().isVisible().catch(() => false)); k++) {
  pa = await posOf('units', atk.u);
  await page.mouse.click(pa.x, pa.y);
  await w(900);
}
const btA = page.locator('.umenu .btn-orange').first();
await btA.waitFor({ timeout: 10000 });
const bbA = await btA.boundingBox();
await Promise.all([falar('A12'), mao(bbA.x + bbA.width / 2, bbA.y + bbA.height / 2, { clicar: true, ms: 900 })]);
await w(500);
const sel = await st();
let alvo = sel.uids?.[0];
let melhor = 99;
for (const u of sel.uids ?? []) { const i = await nomeUnidade(u); if (i && i.ac < melhor) { melhor = i.ac; alvo = u; } }
const antes = await nomeUnidade(alvo);
const pt = await posOf('units', alvo);
await Promise.all([falar('A13'), (async () => { await mao(pt.x, pt.y - 10, { ms: 900 }); await page.evaluate(([x, y, ac]) => window.__ui.arrow(x, y - 110, 'Armadura ' + ac), [pt.x, pt.y, antes.ac]); })()]);
await w(600);
await page.evaluate(([x, y]) => window.__ui.ring(x, y), [pt.x, pt.y]);
await page.mouse.click(pt.x, pt.y);
await page.evaluate(() => window.__ui.hideHand());
await w(2800);
const depois = await nomeUnidade(alvo);
const acertou = !depois || depois.w > antes.w;
await falar(acertou ? (antes.hp <= 1 ? 'A14A' : 'A14C') : 'A14B');
await Promise.all([falar('A15'), (async () => { await mao(pa.x, pa.y + 10, { ms: 800 }); await page.evaluate(([x, y]) => window.__ui.arrow(x, y - 130, 'Gasto'), [pa.x, pa.y]); await w(3500); })()]);
await page.evaluate(() => window.__ui.hideHand());

// ---- passar e vez do computador
s = await minhaOrdem();
const passar = await page.locator('.bigbtn').first().boundingBox();
await Promise.all([falar('A16'), (async () => { await mao(passar.x + passar.width / 2, passar.y + passar.height / 2, { clicar: true, ms: 900 }); await w(1500); await page.evaluate(() => window.__ui.hideHand()); })()]);
await marcar(32001);
await minhaOrdem(90000);
await marcar(32002);
await w(700);

// ---- atordoado (simulação)
const vivo = await page.evaluate(() => { const m = window.__wl.match; const u = m.e.units(m.me).find((x) => !x.warlord && x.orient === 'ready') ?? m.e.units(m.me).find((x) => !x.warlord); return u?.uid; });
await page.evaluate((uid) => { const m = window.__wl.match; const u = m.e.unit(uid); if (u) { u.orient = 'stunned'; m.table.sync(); } }, vivo);
const pv = await posOf('units', vivo);
await Promise.all([falar('A17'), (async () => { await mao(pv.x, pv.y, { ms: 900 }); await page.evaluate(([x, y]) => window.__ui.arrow(x, y - 130, 'Atordoado'), [pv.x, pv.y]); await w(3500); })()]);
await page.evaluate(() => window.__ui.hideHand());

// ---- fechamento
await page.evaluate(() => window.__ui.card('Resumo', ['1. Mate o Warlord inimigo', '2. Cada ordem: jogar, equipar, usar ação, atacar ou manobrar', '3. Acertar: d20 + ataque ≥ armadura do alvo', '4. Gasto e atordoado: não pode agir']));
await falar('A18');
await w(1500);

await rec.parar();
await ctx.close();
await browser.close();
const bruto = `${OUT}/partida-sem-som.mp4`;
rec.montar(bruto);
const marcas = lerMarcas(bruto);
const falas = linhas.map((l) => {
  const m = marcas.find((x) => x.id === l.n);
  if (!m) throw new Error(`marca da fala ${l.id} (n=${l.n}) não encontrada`);
  return { t: m.t, arq: `${AUDF}/${l.id}.mp3`, id: l.id };
});
fs.writeFileSync(`${OUT}/linhas.json`, JSON.stringify({ falas, marcas: marcas.length }));
const i1 = marcas.find((x) => x.id === 32001), i2 = marcas.find((x) => x.id === 32002);
const acel = i1 && i2 && i2.t - i1.t > 4 ? [[i1.t + 0.3, i2.t - 0.2, 8]] : [];
console.log('trecho do computador acelerado:', JSON.stringify(acel));
const final = `${OUT}/tutorial-warlord-site.mp4`;
finalizar(bruto, final, falas, acel);
console.log('pronto:', final);
console.log('acertou?', acertou);
