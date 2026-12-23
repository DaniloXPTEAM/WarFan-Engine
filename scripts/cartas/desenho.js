// Desenho das cartas de Ártia num <canvas> (roda no Chromium, chamado por gerar.mjs).
// Camadas: recorte da pintura → vinheta → moldura, selos e textos.
// ATK (alto à esquerda), CA (alto à direita) e PV (embaixo à direita) ficam onde a mesa desenha
// os valores modificados (src/view/assets.ts, drawTile): se mudar aqui, mude lá.

const L = 744;
const A = 1039;
/** Janela da ilustração dentro da carta. */
const JA = { x: 12, y: 12, w: 720, h: 716 };

export const CORES = {
  nothrog: ['#ff7a3d', '#7e2a14'],
  forges: ['#ffb547', '#6e410f'],
  deverenian: ['#f2606a', '#6e1a33'],
  mercenary: ['#86c6ff', '#23425e'],
  freekingdoms: ['#83e28c', '#1d5436'],
  elves: ['#b794ff', '#3a2474'],
  chosen: ['#ff62c3', '#581446'],
  none: ['#59f0d8', '#3b2463'],
  item: ['#e8b96a', '#5a3c14'],
  dungeon: ['#b9b2cc', '#2f2a40'],
  fighter: ['#ff8a5c', '#6a2412'],
  rogue: ['#5ee6b4', '#14493a'],
  cleric: ['#ffd66b', '#6a4a0c'],
  wizard: ['#8fa2ff', '#232a6b'],
};

const imagens = new Map();
export function carregar(src) {
  if (!imagens.has(src))
    imagens.set(src, new Promise((ok, ko) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => ko(new Error('não carregou: ' + src));
      im.src = src;
    }));
  return imagens.get(src);
}

function tela(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

function gradiente(g, x0, y0, x1, y1, paradas) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of paradas) gr.addColorStop(p, c);
  return gr;
}
function radial(g, x, y, r0, r1, paradas) {
  const gr = g.createRadialGradient(x, y, r0, x, y, r1);
  for (const [p, c] of paradas) gr.addColorStop(p, c);
  return gr;
}

// ---------------------------------------------------------------- ilustração

/**
 * Pinta em W×H o recorte [cx, cy, h] da pintura: centro e altura em fração da imagem.
 * A largura sai da proporção de destino; o recorte nunca passa das bordas.
 */
/** Recorte da pintura. `folga` é quanto do recorte (em fração) pode passar do topo: o vão é preenchido
 *  com o céu da própria pintura, desfocado, para a cabeça não ficar atrás da faixa do nome. */
async function ilustrar(W, H, src, [cx, cy, h], folga = 0) {
  const im = await carregar(src);
  let sh = Math.min(h * im.height, im.height);
  let sw = (sh * W) / H;
  if (sw > im.width) {
    sw = im.width;
    sh = (sw * H) / W;
  }
  const sx = Math.min(Math.max(cx * im.width - sw / 2, 0), im.width - sw);
  const sy = Math.min(Math.max(cy * im.height - sh / 2, -folga * sh), im.height - sh);
  const c = tela(W, H);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  if (sy >= 0) g.drawImage(im, sx, sy, sw, sh, 0, 0, W, H);
  else {
    const vao = (-sy / sh) * H;
    g.drawImage(im, sx, 0, sw, sh + sy, 0, vao, W, H - vao);
    const f = tela(W, Math.ceil(vao) + 48);
    const fg = f.getContext('2d');
    fg.filter = 'blur(12px)';
    fg.drawImage(im, sx, 0, sw, Math.max(4, sh * 0.012), -24, -24, W + 48, vao + 96);
    fg.filter = 'none';
    fg.globalCompositeOperation = 'destination-in';
    fg.fillStyle = gradiente(fg, 0, vao - 2, 0, vao + 40, [[0, '#000'], [1, 'rgba(0,0,0,0)']]);
    fg.fillRect(0, 0, W, f.height);
    g.drawImage(f, 0, 0);
  }
  g.fillStyle = radial(g, W / 2, H * 0.45, Math.min(W, H) * 0.42, Math.max(W, H) * 0.82, [[0, 'rgba(8,6,16,0)'], [1, 'rgba(8,6,16,.5)']]);
  g.fillRect(0, 0, W, H);
  return c;
}

function caminhos(corpo) {
  return [...corpo.matchAll(/\sd="([^"]+)"/g)].map((m) => new Path2D(m[1]));
}

function glifoEm(g, corpo, cx, cy, lado, pintar) {
  const k = lado / 512;
  g.save();
  g.translate(cx - lado / 2, cy - lado / 2);
  g.scale(k, k);
  for (const p of caminhos(corpo)) pintar(p, k);
  g.restore();
}

// ---------------------------------------------------------------- textos

const TIT = 'Oxanium';
const TXT = 'Alegreya';

/** Maior tamanho (entre max e min) em que o texto cabe numa linha de `larg` pixels. */
function ajustar(g, texto, larg, max, min, peso, fam) {
  let s = max;
  for (; s > min; s--) {
    g.font = `${peso} ${s}px ${fam}`;
    if (g.measureText(texto).width <= larg) break;
  }
  g.font = `${peso} ${s}px ${fam}`;
  return s;
}

function duasLinhas(g, texto, larg) {
  const p = texto.split(' ');
  let melhor = [texto, ''];
  let custo = Infinity;
  for (let i = 1; i < p.length; i++) {
    const a = p.slice(0, i).join(' ');
    const b = p.slice(i).join(' ');
    const m = Math.max(g.measureText(a).width, g.measureText(b).width);
    if (m < custo) [custo, melhor] = [m, [a, b]];
  }
  return { linhas: melhor.filter(Boolean), larg: custo };
}

// Algumas vêm com o momento na frente ("Daybreak - Reação:").
const MOMENTO = '(?:(?:Daybreak|Nightfall|Amanhecer|Anoitecer) - )?';
const CHAVE = new RegExp(`^${MOMENTO}(Reação Limitada|Reação de Gastar|Reação|Ordem Limitada|Ordem de Gastar|Ordem Épica|Ordem)\\b`);

/** Divide o texto de regras em parágrafos (um por Ordem/Reação) e marca a palavra-chave em negrito. */
function paragrafos(texto) {
  const partes = texto.split(new RegExp(`(?<=[.!?]["”']?)\\s+(?=${MOMENTO}(?:Reação|Ordem)\\b[^.]{0,40}?:)`));
  return partes.map((p) => {
    const palavras = p.split(/\s+/).filter(Boolean).map((t) => ({ t, b: false }));
    if (CHAVE.test(p)) {
      const fim = palavras.findIndex((x) => x.t.includes(':'));
      if (fim >= 0 && fim < 5) for (let i = 0; i <= fim; i++) palavras[i].b = true;
    }
    return palavras;
  });
}

function blocoRegras(g, texto, x, y, larg, alt, corChave) {
  const ps = paragrafos(texto);
  let tam = 31;
  let linhas = [];
  let total = 0;
  for (; tam >= 15; tam--) {
    linhas = [];
    total = 0;
    const lh = Math.round(tam * 1.2);
    const espaco = (() => {
      g.font = `500 ${tam}px ${TXT}`;
      return g.measureText(' ').width;
    })();
    ps.forEach((p, ip) => {
      let atual = [];
      let w = 0;
      for (const pal of p) {
        g.font = `${pal.b ? 700 : 500} ${tam}px ${TXT}`;
        const pw = g.measureText(pal.t).width;
        if (atual.length && w + espaco + pw > larg) {
          linhas.push({ palavras: atual, w, gap: 0 });
          total += lh;
          atual = [];
          w = 0;
        }
        atual.push({ ...pal, pw });
        w += (atual.length > 1 ? espaco : 0) + pw;
      }
      if (atual.length) {
        const gap = ip < ps.length - 1 ? Math.round(tam * 0.34) : 0;
        linhas.push({ palavras: atual, w, gap });
        total += lh + gap;
      }
    });
    if (total <= alt) break;
  }
  const lh = Math.round(tam * 1.2);
  g.font = `500 ${tam}px ${TXT}`;
  const espaco = g.measureText(' ').width;
  let cy = y + Math.max(0, (alt - total) / 2) + tam * 0.86;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  for (const ln of linhas) {
    let cx = x + (larg - ln.w) / 2;
    for (const pal of ln.palavras) {
      g.font = `${pal.b ? 700 : 500} ${tam}px ${TXT}`;
      g.fillStyle = pal.b ? corChave : '#f1ecfb';
      g.fillText(pal.t, cx, cy);
      cx += pal.pw + espaco;
    }
    cy += lh + ln.gap;
  }
  return tam;
}

/** Frase de sabor: até duas linhas centradas em torno de `cy`. */
function fraseDeSabor(g, texto, cy, larg) {
  const t = `“${texto}”`;
  let linhas = [t];
  let s = 24;
  for (; s >= 16; s--) {
    g.font = `italic 500 ${s}px ${TXT}`;
    if (g.measureText(t).width <= larg) break;
    const dl = duasLinhas(g, t, larg);
    linhas = dl.linhas;
    if (dl.larg <= larg) break;
    linhas = [t];
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#a99fc6';
  linhas.forEach((ln, i) => g.fillText(ln, L / 2, cy + (i - (linhas.length - 1) / 2) * (s + 3)));
}

// ---------------------------------------------------------------- moldura

function placa(g, x, y, w, h) {
  g.beginPath();
  g.moveTo(x + 18, y);
  g.lineTo(x + w - 18, y);
  g.quadraticCurveTo(x + w, y, x + w, y + 18);
  g.lineTo(x + w, y + h - 30);
  g.lineTo(x + w / 2, y + h);
  g.lineTo(x, y + h - 30);
  g.lineTo(x, y + 18);
  g.quadraticCurveTo(x, y, x + 18, y);
  g.closePath();
}

function hexagono(g, cx, cy, R) {
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * R, cy + Math.sin(a) * R);
  }
  g.closePath();
}

function losango(g, cx, cy, R) {
  g.beginPath();
  g.moveTo(cx, cy - R);
  g.lineTo(cx + R, cy);
  g.lineTo(cx, cy + R);
  g.lineTo(cx - R, cy);
  g.closePath();
}

function gota(g, cx, cy, R) {
  g.beginPath();
  g.moveTo(cx, cy - R * 1.42);
  g.bezierCurveTo(cx + R * 0.45, cy - R * 0.8, cx + R, cy - R * 0.3, cx + R, cy + R * 0.12);
  g.arc(cx, cy + R * 0.12, R, 0, Math.PI);
  g.bezierCurveTo(cx - R, cy - R * 0.3, cx - R * 0.45, cy - R * 0.8, cx, cy - R * 1.42);
  g.closePath();
}

/** Pinta um selo (forma já traçada) com sombra, fundo escuro e borda em gradiente. */
function selo(g, x0, y0, x1, y1, cores, fundo = '#140f22') {
  g.save();
  g.shadowColor = 'rgba(0,0,0,.7)';
  g.shadowBlur = 16;
  g.shadowOffsetY = 6;
  g.fillStyle = fundo;
  g.fill();
  g.restore();
  g.lineWidth = 6;
  g.strokeStyle = gradiente(g, x0, y0, x1, y1, [[0, '#f2d9a6'], [0.35, cores[0]], [0.7, cores[1]], [1, '#59f0d8']]);
  g.stroke();
}

function valor(g, texto, rotulo, cx, cy, larg, tam, cor) {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  ajustar(g, texto, larg, tam, 18, 800, TIT);
  g.fillStyle = '#fbf8ff';
  g.fillText(texto, cx, cy);
  if (rotulo) {
    g.font = `700 14px ${TIT}`;
    g.letterSpacing = '2px';
    g.fillStyle = cor;
    g.fillText(rotulo, cx + 1, cy + tam * 0.6 + 6);
    g.letterSpacing = '0px';
  }
}

const sinal = (n) => (n >= 0 ? '+' : '') + n;

async function moldura(spec, arte, simbolos) {
  const cores = CORES[spec.cor] ?? CORES.none;
  const [c1, c2] = cores;
  const c = tela(L, A);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';

  // borda
  g.beginPath();
  g.roundRect(0, 0, L, A, 36);
  g.fillStyle = gradiente(g, 0, 0, L, A, [[0, c1], [0.24, c2], [0.5, '#1a1230'], [0.74, c2], [1, spec.cor === 'none' ? '#9b5cf0' : c1]]);
  g.fill();
  g.save();
  g.beginPath();
  g.roundRect(12, 12, L - 24, A - 24, 26);
  g.clip();
  g.fillStyle = '#0e0a18';
  g.fillRect(0, 0, L, A);
  g.drawImage(arte, JA.x, JA.y);
  // passagem da arte para o painel de texto
  g.fillStyle = gradiente(g, 0, 560, 0, 730, [[0, 'rgba(14,10,24,0)'], [0.6, 'rgba(14,10,24,.84)'], [1, '#0e0a18']]);
  g.fillRect(0, 560, L, A - 560);
  g.fillStyle = gradiente(g, 0, 730, 0, A, [[0, '#0e0a18'], [1, '#171026']]);
  g.fillRect(0, 730, L, A - 730);
  // trilhas discretas no painel
  g.strokeStyle = rgba(c1, 0.16);
  g.lineWidth = 2;
  for (const [x, y, dx] of [[12, 905, 1], [732, 790, -1]]) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 34 * dx, y);
    g.lineTo(x + 50 * dx, y + 18);
    g.lineTo(x + 92 * dx, y + 18);
    g.stroke();
    g.beginPath();
    g.arc(x + 96 * dx, y + 18, 4, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();

  // faixa do nome
  const comSelos = spec.tipo === 'character' || (spec.tipo === 'item' && (spec.atk?.[0] || spec.ac));
  g.save();
  g.beginPath();
  g.roundRect(24, 24, L - 48, 94, 18);
  g.shadowColor = 'rgba(0,0,0,.6)';
  g.shadowBlur = 18;
  g.fillStyle = 'rgba(17,12,30,.86)';
  g.fill();
  g.restore();
  g.lineWidth = 2;
  g.strokeStyle = rgba(c1, 0.75);
  g.beginPath();
  g.roundRect(24, 24, L - 48, 94, 18);
  g.stroke();
  const nx = 372;
  const nw = comSelos ? 372 : 628;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fbf7ff';
  let s = ajustar(g, spec.nome, nw, 46, 33, 800, TIT);
  if (g.measureText(spec.nome).width <= nw) g.fillText(spec.nome, nx, 73);
  else {
    let dl;
    for (s = 34; s >= 20; s--) {
      g.font = `800 ${s}px ${TIT}`;
      dl = duasLinhas(g, spec.nome, nw);
      if (dl.larg <= nw) break;
    }
    dl.linhas.forEach((t, i) => g.fillText(t, nx, 71 - ((dl.linhas.length - 1) * (s + 3)) / 2 + i * (s + 3)));
  }

  // selos de ATK e CA
  // (a mesa cobre de y≈61 a 169 quando o valor muda: número e rótulo ficam dentro dessa faixa)
  if (comSelos) {
    const atks = spec.tipo === 'item' ? (spec.atk?.[0] ? sinal(spec.atk[0]) : null) : (spec.atk.length ? spec.atk : [0]).map(sinal).join('/');
    const ac = spec.tipo === 'item' ? (spec.ac ? sinal(spec.ac) : null) : String(spec.ac);
    if (atks !== null) {
      placa(g, 22, 22, 158, 148);
      selo(g, 22, 22, 180, 170, cores);
      valor(g, atks, 'ATK', 101, 100, 136, 46, '#ffb08a');
    }
    if (ac !== null) {
      placa(g, L - 180, 22, 158, 148);
      selo(g, L - 180, 22, L - 22, 170, cores);
      valor(g, ac, 'CA', L - 101, 100, 136, 46, '#9fcbff');
    }
  }

  // símbolo da facção e classes, na lateral da arte
  let sy = comSelos ? 214 : 170;
  const medalha = (corpo, cor, raio) => {
    g.save();
    g.beginPath();
    g.arc(L - 62, sy, raio, 0, Math.PI * 2);
    g.shadowColor = 'rgba(0,0,0,.6)';
    g.shadowBlur = 12;
    g.fillStyle = 'rgba(17,12,30,.82)';
    g.fill();
    g.restore();
    g.lineWidth = 3;
    g.strokeStyle = cor;
    g.beginPath();
    g.arc(L - 62, sy, raio, 0, Math.PI * 2);
    g.stroke();
    glifoEm(g, corpo, L - 62, sy, raio * 1.36, (p) => {
      g.fillStyle = '#f4efff';
      g.fill(p);
    });
    sy += raio * 2 + 12;
  };
  for (const f of simbolos.faccoes) medalha(f.corpo, CORES[f.k][0], 31);
  for (const k of simbolos.classes) medalha(k.corpo, CORES[k.k][0], 24);

  // medalhão de nível (ou Nível de Desafio)
  const nivelTxt = spec.tipo === 'dungeon' ? String(spec.cr ?? '') : String(spec.nivel);
  hexagono(g, 82, 690, 60);
  selo(g, 22, 630, 142, 750, cores);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 13px ${TIT}`;
  g.letterSpacing = '2px';
  g.fillStyle = c1;
  g.fillText(spec.tipo === 'dungeon' ? 'ND' : 'NÍVEL', 83, 662);
  g.letterSpacing = '0px';
  g.font = `800 50px ${TIT}`;
  g.fillStyle = '#fbf7ff';
  g.fillText(nivelTxt, 82, 702);

  // etiquetas
  const etiquetas = [];
  if (spec.warlord) etiquetas.push('WARLORD');
  if (spec.epic) etiquetas.push('ÉPICA');
  else if (spec.unique) etiquetas.push('ÚNICA');
  if (spec.token) etiquetas.push('FICHA');
  let ex = 158;
  for (const e of etiquetas) {
    g.font = `800 15px ${TIT}`;
    g.letterSpacing = '2px';
    const w = g.measureText(e).width + 26;
    g.beginPath();
    g.roundRect(ex, 632, w, 28, 14);
    g.fillStyle = e === 'WARLORD' ? 'rgba(90,62,12,.92)' : 'rgba(17,12,30,.85)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = e === 'WARLORD' ? '#f3c969' : rgba(c1, 0.9);
    g.stroke();
    g.fillStyle = e === 'WARLORD' ? '#ffe4a3' : '#f1ecfb';
    g.textAlign = 'left';
    g.fillText(e, ex + 13, 647);
    g.letterSpacing = '0px';
    ex += w + 8;
  }

  // faixa do tipo
  g.beginPath();
  g.roundRect(150, 668, L - 174, 52, 12);
  g.fillStyle = gradiente(g, 150, 0, L - 24, 0, [[0, rgba(c2, 0.96)], [1, 'rgba(24,16,40,.92)']]);
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = rgba(c1, 0.55);
  g.stroke();
  const tipo = spec.typeline.replace(/\s*—\s*/g, ' · ').toUpperCase();
  g.fillStyle = '#f4f0ff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.letterSpacing = '1.5px';
  const tw = L - 200;
  const cx = 150 + (L - 174) / 2;
  let ts = ajustar(g, tipo, tw, 21, 17, 600, TIT);
  if (g.measureText(tipo).width <= tw) g.fillText(tipo, cx, 695);
  else {
    let dl;
    for (ts = 17; ts >= 12; ts--) {
      g.font = `600 ${ts}px ${TIT}`;
      dl = duasLinhas(g, tipo, tw);
      if (dl.larg <= tw) break;
    }
    dl.linhas.forEach((t, i) => g.fillText(t, cx, 694 - (ts + 3) / 2 + i * (ts + 3)));
  }
  g.letterSpacing = '0px';

  // regras e, se houver, a frase em itálico logo abaixo
  const temStats = spec.tipo === 'character' || (spec.tipo === 'item' && spec.hpBonus);
  blocoRegras(g, spec.texto, 46, 738, L - 92, (temStats ? 182 : 236) - (spec.frase ? 22 : 0), c1);
  if (spec.frase) fraseDeSabor(g, spec.frase, temStats ? 942 : 948, temStats ? 420 : L - 140);

  // Perícia e PV
  if (spec.tipo === 'character') {
    losango(g, 84, 966, 56);
    selo(g, 28, 910, 140, 1022, cores, '#10253a');
    valor(g, sinal(spec.skill), '', 84, 960, 76, 34, '#9ff');
    g.font = `700 11px ${TIT}`;
    g.letterSpacing = '1px';
    g.fillStyle = '#8fe9ff';
    g.fillText('PERÍCIA', 84, 989);
    g.letterSpacing = '0px';
  }
  if (spec.tipo === 'character' || (spec.tipo === 'item' && spec.hpBonus)) {
    gota(g, L - 84, 968, 40);
    selo(g, L - 128, 910, L - 40, 1022, cores, '#3b0d1e');
    valor(g, spec.tipo === 'item' ? sinal(spec.hpBonus) : String(spec.hp), '', L - 84, 966, 58, 40, '#ff8fab');
    g.font = `700 11px ${TIT}`;
    g.letterSpacing = '2px';
    g.fillStyle = '#ffb3c6';
    g.fillText('PV', L - 83, 991);
    g.letterSpacing = '0px';
  }

  // rodapé
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 14px ${TIT}`;
  g.letterSpacing = '2px';
  g.fillStyle = '#8b7fb0';
  g.fillText(`ÁRTIA · ${spec.numero ?? spec.id}`, L / 2, 985);
  if (spec.credito) {
    g.font = `600 11px ${TIT}`;
    g.letterSpacing = '1px';
    g.fillStyle = '#6c628d';
    g.fillText(spec.credito, L / 2, 1005);
  }
  g.letterSpacing = '0px';
  return c;
}

function reduzir(c, w, h) {
  const r = tela(w, h);
  const g = r.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, 0, w, h);
  return r;
}

export async function fontesProntas() {
  await Promise.all(['500 20px Alegreya', 'italic 500 20px Alegreya', '700 20px Alegreya', '600 20px Oxanium', '700 20px Oxanium', '800 20px Oxanium'].map((f) => document.fonts.load(f, 'Áçã')));
}

/** Devolve a carta (744×1039), a miniatura (400×558) e a ilustração (640×358) como data URLs WebP. */
export async function desenhar(spec, simbolos) {
  const { img, c: [cx, cy, h], a, folga } = spec.arte;
  const carta = await moldura(spec, await ilustrar(JA.w, JA.h, img, [cx, cy, h], folga), simbolos);
  // Sem `a` no manifesto: personagem sobe o enquadramento até o rosto; item e ação só aproximam.
  const largo = a ?? (spec.tipo === 'character' ? [cx, cy - h * 0.12, h * 0.62] : [cx, cy, h * 0.78]);
  return {
    carta: carta.toDataURL('image/webp', 0.86),
    mini: reduzir(carta, 400, 558).toDataURL('image/webp', 0.86),
    arte: (await ilustrar(640, 358, img, largo)).toDataURL('image/webp', 0.84),
  };
}
