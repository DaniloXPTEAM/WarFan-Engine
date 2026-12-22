// Vídeo "A carta" (15/12/2026): ampliação de uma carta com setas/mão em cada parte e cor do dado nas Opções.
// Com voz (audio-carta/C01..C12, gerados por tests/tts_gemini.py e cortados) e legendas grandes. Precisa de vite preview em 127.0.0.1:5190.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { iniciarGravacao, lerMarcas, finalizar, SCRIPT_MARCA } from './gravador.mjs';
const OUT = 'artifacts/tut';
const URL = process.env.TUT_URL ?? 'http://127.0.0.1:5190/';
fs.mkdirSync(`${OUT}/raw-carta`, { recursive: true });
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
const rec = await iniciarGravacao(ctx, page, `${OUT}/quadros-carta`, 1280, 724);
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
          'position:fixed;left:640px;bottom:18px;width:600px;z-index:99999;pointer-events:none;text-align:center;font:700 19px/1.3 Georgia,serif;color:#fff3cf;' +
          'background:rgba(8,5,3,.88);border:1px solid rgba(233,196,106,.75);border-radius:10px;padding:8px 14px;box-shadow:0 4px 18px rgba(0,0,0,.6);transition:opacity .25s;';
        document.body.appendChild(c);
      }
      c.textContent = t || '';
      c.style.opacity = t ? '1' : '0';
    },
    hand(x, y, ms = 800) {
      let h = document.getElementById('tut-hand');
      if (!h) {
        h = document.createElement('div');
        h.id = 'tut-hand';
        h.textContent = '👆';
        h.style.cssText =
          'position:fixed;left:0;top:0;z-index:100000;pointer-events:none;font-size:74px;line-height:1;opacity:0;filter:drop-shadow(0 0 10px #fff) drop-shadow(0 0 20px #4de1ff);transform:translate(-30px,-8px);';
        document.body.appendChild(h);
      }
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
    arrow(x, y, txt) {
      let a = document.getElementById('tut-arrow');
      if (a) a.remove();
      a = document.createElement('div');
      a.id = 'tut-arrow';
      const abaixo = y < 150;
      a.style.cssText = `position:fixed;left:${Math.max(70, Math.min(1210, x)) - 70}px;top:${abaixo ? y + 128 : y - 120}px;width:140px;z-index:99997;pointer-events:none;text-align:center;animation:tutb .8s ease-in-out infinite alternate;`;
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


const AUDF = `${OUT}/audio-carta-final`;
const DUR = JSON.parse(fs.readFileSync(`${AUDF}/dur.json`, 'utf8'));
const FALAS = []; let nfala = 0;
const dizer = async (t, ms = 4200) => {
  const id = `C${String(++nfala).padStart(2, '0')}`;
  FALAS.push({ id, n: nfala });
  await page.evaluate(([x, n]) => { window.__ui.cap(x); window.__marca(n); }, [t, nfala]);
  await w(Math.max(ms, (DUR[id] ?? 0) * 1000 + 500));
};
const mao = async (x, y, ms = 900) => { await page.evaluate(([a, b, c]) => window.__ui.hand(a, b + 52, c), [x, y, ms]); await w(ms + 150); };
const EXCL = ['C05', 'C07', 'C08'];
const marca = async (x, y, txt) => { await page.evaluate(([a, b, c]) => { window.__ui.ring(a, b); window.__ui.arrow(a, b, c); }, [x, y, txt]); };

await page.goto(URL);
await w(1200);
await page.evaluate(() => window.__ui.card('Como ler uma carta', ['Warlord · vídeo 1', 'Ataque · Armadura · Ferimentos · Nível']));
await w(3800);
await page.evaluate(() => window.__wl.start({ kind: 'ai', deck: 'lobisomem', oppDeck: 'anoes', level: 'facil' }));
await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 30000 });
await page.evaluate(() => window.__ui.card('', []));
await w(2500);
await dizer('Para ver uma carta grande: segure o clique nela (ou clique e escolha "Ver carta").', 4500);
const uid = await page.evaluate(() => { const m = window.__wl.match; const u = m.e.units(0).find((x) => m.e.pos(x).r === 0) ?? m.e.units(0)[0]; return u.uid; });
const p = await page.evaluate((u) => { const t = window.__wl.match.table; const o = t.cards?.get(u) ?? t.units?.get(u); return o ? t.toScreen(o.pos) : null; }, uid).catch(() => null);
if (p) { await mao(p.x, p.y, 1100); await page.evaluate(([x, y]) => window.__ui.ring(x, y), [p.x, p.y]); }
await page.evaluate((u) => window.__wl.match.zoomUnit(window.__wl.match.e.unit(u)), uid);
await w(900);
const img = page.locator('.zoom img, .zcard img').first();
await img.waitFor({ timeout: 8000 });
const bb = await img.boundingBox();
await page.evaluate(() => window.__ui.hideHand());
const at = (fx, fy) => [bb.x + bb.width * fx, bb.y + bb.height * fy];
await dizer('Esta é a carta ampliada. Vamos olhar cada parte.', 3200);
let [x, y] = at(0.10, 0.07); await mao(x, y); await marca(x, y, 'Ataque');
await dizer('Canto de cima, à esquerda: o ATAQUE. Esse número soma no seu dado de 20 lados.', 5200);
[x, y] = at(0.89, 0.07); await mao(x, y); await marca(x, y, 'Armadura');
await dizer('À direita: a ARMADURA (CA). Para acertar, o dado mais o ataque precisa igualar ou passar a CA do alvo.', 6000);
[x, y] = at(0.09, 0.585); await mao(x, y); await marca(x, y, 'Classe e nível');
await dizer('Na lateral esquerda, no meio, fica um símbolo. O desenho dentro dele é a CLASSE: aqui, uma mão aberta é um ladino. E o número na frente é o NÍVEL, que neste exemplo é um.', 6800);
[x, y] = at(0.09, 0.915); await mao(x, y); await marca(x, y, 'Perícia');
await dizer('Embaixo, à esquerda, no diamante azul: a PERÍCIA. Ela soma nos testes, como o de Furtividade.', 5200);
[x, y] = at(0.91, 0.92); await mao(x, y); await marca(x, y, 'Vida');
await dizer('Embaixo, à direita: a vida. Cada gota é um ferimento que ele aguenta. Zerou, ele cai.', 5200);
[x, y] = at(0.58, 0.585); await mao(x, y); await marca(x, y, 'Título e traços');
await Promise.all([dizer('Nesta faixa do meio ficam o título e os traços da carta. Aqui, Batedor é um título: é uma característica dele, não é a classe. Nas cartas novas, os traços também podem vir escritos no texto.', 9500), (async () => { await w(6800); [x, y] = at(0.50, 0.675); await mao(x, y, 800); await marca(x, y, 'ou aqui, no texto'); })()]);
[x, y] = at(0.50, 0.80); await mao(x, y); await marca(x, y, 'Texto');
await dizer('E aqui, o texto: as habilidades e as reações da carta.', 4500);
await page.evaluate(() => window.__ui.hideHand());
await dizer('Clique fora da carta para fechar.', 2800);
await page.mouse.click(40, 360);
await w(900);
// ---- cor do dado
await page.evaluate(() => window.__ui.card('Cor do dado', ['Opções → Cor dos seus dados']));
await w(2600);
await page.evaluate(() => window.__ui.card('', []));
const gear = page.locator('.iconbtn.gear, [data-k="gear"], .gear').first();
const gb = await gear.boundingBox();
await dizer('Para mudar a cor dos seus dados, abra as Opções, na engrenagem.', 3200);
await mao(gb.x + gb.width / 2, gb.y + gb.height / 2, 1000);
await page.evaluate(([x, y]) => window.__ui.ring(x, y), [gb.x + gb.width / 2, gb.y + gb.height / 2]);
await w(300); await gear.click(); await w(1200);
await page.evaluate(() => window.__ui.hideHand());
const dice = page.locator('[data-dice]');
const n = await dice.count();
console.log('botões de dado:', n);
if (n) {
  const d0 = await dice.nth(Math.min(2, n - 1)).boundingBox();
  await dizer('Em "Cor dos seus dados", escolha a cor que preferir.', 3200);
  await mao(d0.x + d0.width / 2, d0.y + d0.height / 2, 1000);
  await page.evaluate(([x, y]) => window.__ui.ring(x, y), [d0.x + d0.width / 2, d0.y + d0.height / 2]);
  await w(300); await dice.nth(Math.min(2, n - 1)).click(); await w(900);
}
await page.screenshot({ path: `${OUT}/carta-opcoes.png` });
await dizer('Pronto! Agora você sabe ler uma carta e mudar o seu dado.', 3800);
await page.evaluate(() => window.__ui.card('Fim', ['Próximo vídeo: a batalha, passo a passo']));
await w(2800);
await rec.parar();
await ctx.close(); await browser.close();
const bruto = `${OUT}/carta-sem-som.mp4`;
rec.montar(bruto);
const marcas = lerMarcas(bruto);
const falas = FALAS.map((f) => {
  const m = marcas.find((x) => x.id === f.n);
  if (!m) throw new Error(`marca da fala ${f.id} (n=${f.n}) não encontrada no vídeo`);
  return { t: m.t, arq: `${AUDF}/${f.id}.mp3`, id: f.id };
});
fs.writeFileSync(`${OUT}/carta-marcas.json`, JSON.stringify(falas));
const mp4 = `${OUT}/tutorial-warlord-site-carta.mp4`;
finalizar(bruto, mp4, falas);
console.log('pronto:', mp4);
