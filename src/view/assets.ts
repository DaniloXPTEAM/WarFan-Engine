import * as THREE from 'three';
import { cardArt, cardImage, cardImageSmall } from '../engine/cards.ts';
import { def } from '../engine/engine.ts';
import type { Engine } from '../engine/engine.ts';
import type { Unit } from '../engine/types.ts';

const imgCache = new Map<string, HTMLImageElement>();
const texCache = new Map<string, THREE.Texture>();

export function loadImage(src: string): Promise<HTMLImageElement> {
  const hit = imgCache.get(src);
  if (hit && hit.complete) return Promise.resolve(hit);
  return new Promise((res) => {
    const im = hit ?? new Image();
    imgCache.set(src, im);
    // vários podem esperar a mesma imagem: cada um se inscreve (atribuir a onload apagaria o anterior)
    const pronta = () => res(im);
    im.addEventListener('load', pronta, { once: true });
    im.addEventListener('error', pronta, { once: true });
    if (!hit) im.src = src;
  });
}

export async function preloadCards(ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => loadImage(cardImageSmall(id))));
}

export function cardImg(id: string): HTMLImageElement | undefined {
  return imgCache.get(cardImageSmall(id));
}

let renderer: THREE.WebGLRenderer | null = null;
export function setRenderer(r: THREE.WebGLRenderer): void {
  renderer = r;
}

function tune(t: THREE.Texture): THREE.Texture {
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export function cardTexture(id: string): THREE.Texture {
  let t = texCache.get(id);
  if (!t) {
    const im = cardImg(id);
    t = tune(new THREE.Texture(im));
    if (im && im.complete) t.needsUpdate = true;
    else loadImage(cardImageSmall(id)).then((i) => {
      t!.image = i;
      t!.needsUpdate = true;
    });
    texCache.set(id, t);
  }
  return t;
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

let alphaTex: THREE.Texture | null = null;
/** Máscara de cantos arredondados para as cartas inteiras. */
export function cardAlpha(): THREE.Texture {
  if (alphaTex) return alphaTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 358;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#fff';
  roundRect(g, 3, 3, c.width - 6, c.height - 6, 16);
  g.fill();
  alphaTex = new THREE.CanvasTexture(c);
  return alphaTex;
}

/** Verso da carta: desenho próprio (public/ui/verso.webp), não é o verso oficial. */
type Verso = { c: HTMLCanvasElement; tex: THREE.Texture };
let meuVerso: Verso | null = null; // o seu, com a capa escolhida
let outroVerso: Verso | null = null; // o dos outros jogadores, sempre o padrão
let sleeveId: string | null = null;
/** Muda a cada vez que o verso é redesenhado: quem guarda uma cópia sabe que precisa refazer. */
export let backVersion = 0;
/** Protetores com desenho próprio (public/ui/protetor-*.webp), além dos rostos de Warlord. */
export const PROTETORES: { id: string; nome: string }[] = [
  { id: 'protetor-tempestade', nome: 'Tempestade' },
  { id: 'protetor-forja', nome: 'Forja' },
];
/** Imagem de um verso com desenho pronto (o padrão ou um protetor); null se a capa é um rosto. */
export const versoProprio = (id: string | null): string | null => (!id ? 'ui/verso.webp' : PROTETORES.some((p) => p.id === id) ? `ui/${id}.webp` : null);
/** Capa de carta: um protetor, ou o rosto de um Warlord (retrato de public/arte). null volta ao verso padrão. */
export function setSleeve(id: string | null): void {
  sleeveId = id;
  void loadImage(versoProprio(id) ?? cardArt(id!)); // já vai baixando, para a mesa não abrir com o desenho provisório
  if (meuVerso) {
    paintBack(meuVerso, sleeveId);
    meuVerso.tex.needsUpdate = true;
  }
}
/** Verso das cartas de um jogador: a capa escolhida vale só para as suas. */
export function cardBack(meu: boolean): THREE.Texture {
  const pronta = meu ? meuVerso : outroVerso;
  if (pronta) return pronta.tex;
  const c = document.createElement('canvas');
  c.width = 400;
  c.height = 558;
  const v: Verso = { c, tex: tune(new THREE.CanvasTexture(c)) };
  if (meu) meuVerso = v;
  else outroVerso = v;
  paintBack(v, meu ? sleeveId : null);
  return v.tex;
}
function paintBack(v: Verso, id: string | null): void {
  const c = v.c;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, c.width, c.height);
  const W = c.width;
  const H = c.height;
  const bg = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, H * 0.7);
  bg.addColorStop(0, '#5a1d16');
  bg.addColorStop(0.6, '#2c0d0b');
  bg.addColorStop(1, '#120605');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(214,170,90,0.18)';
  g.lineWidth = 1;
  for (let k = -H; k < W + H; k += 22) {
    g.beginPath();
    g.moveTo(k, 0);
    g.lineTo(k + H, H);
    g.stroke();
    g.beginPath();
    g.moveTo(k, H);
    g.lineTo(k + H, 0);
    g.stroke();
  }
  const gold = g.createLinearGradient(0, 0, W, H);
  gold.addColorStop(0, '#f3d58a');
  gold.addColorStop(0.5, '#a8782d');
  gold.addColorStop(1, '#f0cf7c');
  g.strokeStyle = gold;
  g.lineWidth = 10;
  roundRect(g, 14, 14, W - 28, H - 28, 18);
  g.stroke();
  g.lineWidth = 2;
  roundRect(g, 30, 30, W - 60, H - 60, 12);
  g.stroke();
  g.save();
  g.translate(W / 2, H / 2);
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.beginPath();
  g.arc(0, 0, 112, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = gold;
  g.lineWidth = 6;
  g.beginPath();
  g.arc(0, 0, 112, 0, Math.PI * 2);
  g.stroke();
  for (let k = 0; k < 8; k++) {
    g.rotate(Math.PI / 4);
    g.beginPath();
    g.moveTo(0, -128);
    g.lineTo(10, -150);
    g.lineTo(0, -172);
    g.lineTo(-10, -150);
    g.closePath();
    g.fillStyle = gold;
    g.fill();
  }
  g.fillStyle = gold;
  g.font = 'bold 120px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('W', 0, 8);
  g.restore();
  g.fillStyle = '#e9c97a';
  g.font = 'bold 34px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('WARLORD', W / 2, H - 70);
  // o desenho acima é só o provisório, até a imagem chegar
  backVersion++;
  const pronto = versoProprio(id);
  void loadImage(pronto ?? cardArt(id!)).then((im) => {
    // a capa pode ter sido trocada enquanto a imagem chegava
    if ((v === meuVerso && sleeveId !== id) || !im.width) return;
    if (pronto) g.drawImage(im, 0, 0, W, H);
    else {
      const k = Math.max(W / im.width, H / im.height);
      const sw = W / k, sh = H / k;
      g.save();
      roundRect(g, 14, 14, W - 28, H - 28, 18);
      g.clip();
      g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, 0, 0, W, H);
      const v = g.createLinearGradient(0, H * 0.55, 0, H);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(0,0,0,0.75)');
      g.fillStyle = v;
      g.fillRect(0, 0, W, H);
      g.restore();
      g.strokeStyle = gold;
      g.lineWidth = 10;
      roundRect(g, 14, 14, W - 28, H - 28, 18);
      g.stroke();
      g.lineWidth = 2;
      roundRect(g, 30, 30, W - 60, H - 60, 12);
      g.stroke();
    }
    g.fillStyle = '#e9c97a';
    g.font = 'bold 34px Georgia, serif';
    g.textAlign = 'center';
    g.fillText('WARLORD', W / 2, pronto ? H - 62 : H - 52);
    backVersion++;
    v.tex.needsUpdate = true;
  });
}

/**
 * Fundo da mesa: a imagem escolhida pelo usuário (public/mesa/fundo.webp, madeira com batalha
 * gravada, como o tapete do vídeo de guia rápido). Cobre a mesa sem deformar; levemente
 * escurecida no meio para as cartas se destacarem. Enquanto carrega, fica um marrom escuro.
 */
export function tableTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const g = c.getContext('2d')!;
  const W = c.width;
  const H = c.height;
  g.fillStyle = '#2a1a10';
  g.fillRect(0, 0, W, H);
  const tex = tune(new THREE.CanvasTexture(c));
  void loadImage('mesa/fundo.webp').then((im) => {
    if (!im.naturalWidth) return;
    const sc = Math.max(W / im.naturalWidth, H / im.naturalHeight);
    const dw = im.naturalWidth * sc;
    const dh = im.naturalHeight * sc;
    g.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
    // contraste como no vídeo: fundo apagado, cartas saltando por cima
    g.fillStyle = 'rgba(8,4,2,0.32)';
    g.fillRect(0, 0, W, H);
    const mid = g.createRadialGradient(W * 0.46, H * 0.5, H * 0.05, W * 0.46, H * 0.5, H * 0.75);
    mid.addColorStop(0, 'rgba(8,4,2,0.4)');
    mid.addColorStop(1, 'rgba(8,4,2,0)');
    g.fillStyle = mid;
    g.fillRect(0, 0, W, H);
    tex.needsUpdate = true;
  });
  return tex;
}

export function softShadow(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 10, 64, 64, 62);
  r.addColorStop(0, 'rgba(0,0,0,0.75)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  for (let k = 0; k < 18; k++) {
    g.strokeStyle = `rgba(255,255,255,${0.06 + k * 0.012})`;
    g.lineWidth = 2;
    roundRect(g, 4 + k * 1.6, 4 + k * 1.6, 248 - k * 3.2, 248 - k * 3.2, 30 - k);
    g.stroke();
  }
  return new THREE.CanvasTexture(c);
}

// ----------------------------------------------------------------- peça do personagem na mesa

export const TILE_W = 400;
export const TILE_H = 559; // mesma proporção da carta (744 x 1039)

function sword(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(-Math.PI / 4);
  g.fillStyle = '#e8e2d0';
  g.fillRect(-s * 0.09, -s * 0.62, s * 0.18, s * 0.82);
  g.fillStyle = '#c9a24a';
  g.fillRect(-s * 0.32, s * 0.18, s * 0.64, s * 0.12);
  g.fillRect(-s * 0.07, s * 0.28, s * 0.14, s * 0.3);
  g.restore();
}

function shield(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.moveTo(0, -s * 0.55);
  g.lineTo(s * 0.48, -s * 0.38);
  g.quadraticCurveTo(s * 0.45, s * 0.3, 0, s * 0.6);
  g.quadraticCurveTo(-s * 0.45, s * 0.3, -s * 0.48, -s * 0.38);
  g.closePath();
  g.fillStyle = '#b8c1cc';
  g.fill();
  g.strokeStyle = '#5b6470';
  g.lineWidth = 2;
  g.stroke();
  g.restore();
}

export function drop(g: CanvasRenderingContext2D, x: number, y: number, s: number, full: boolean): void {
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.moveTo(0, -s * 0.6);
  g.quadraticCurveTo(s * 0.5, 0, s * 0.42, s * 0.22);
  g.arc(0, s * 0.22, s * 0.42, 0, Math.PI);
  g.quadraticCurveTo(-s * 0.5, 0, 0, -s * 0.6);
  g.closePath();
  g.fillStyle = full ? '#d02a24' : 'rgba(40,10,10,0.85)';
  g.fill();
  g.strokeStyle = full ? '#ffb0a0' : '#7a3a34';
  g.lineWidth = 2;
  g.stroke();
  g.restore();
}

function fitText(g: CanvasRenderingContext2D, text: string, maxW: number, size: number, font = 'Georgia, serif', weight = 'bold'): void {
  let s = size;
  do {
    g.font = `${weight} ${s}px ${font}`;
    s -= 1;
  } while (g.measureText(text).width > maxW && s > 9);
}

function badge(g: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number, txt: string, fill: string): void {
  g.save();
  roundRect(g, cx - w / 2, cy - h / 2, w, h, h * 0.3);
  g.fillStyle = fill;
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = '#fff4d6';
  g.stroke();
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  fitText(g, txt, w - 10, Math.round(h * 0.72), 'Georgia, serif');
  g.fillText(txt, cx, cy + 2);
  g.restore();
}

const GOOD = '#1f7a34';
const BAD = '#9a2420';

/** Gota de PV perdida: escura e cortada. */
function cutDrop(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  drop(g, x, y, s, false);
  g.save();
  g.strokeStyle = '#ff6a5a';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(x - s * 0.5, y + s * 0.45);
  g.lineTo(x + s * 0.5, y - s * 0.45);
  g.stroke();
  g.restore();
}

/**
 * Personagem na mesa: a carta de verdade, inteira, sem deformar e sem moldura (só um filete
 * fino: verde = meu, vermelho = do oponente). Nada cobre o ATK, a CA nem o texto impressos:
 * - ATK ou CA alterados (itens, efeitos) aparecem num selo pequeno logo abaixo do escudo;
 * - os pontos de vida aparecem como gotas de sangue na borda direita, acima da gota impressa,
 *   quando o personagem tem ferimento ou PV alterado; cada ferimento "corta" uma gota.
 * Gasta/atordoada não muda o desenho: a carta é virada na mesa (90° / 180°, regra 107.4).
 */
export function drawTile(canvas: HTMLCanvasElement, e: Engine, u: Unit, opts: { mine: boolean }): void {
  const g = canvas.getContext('2d')!;
  const W = TILE_W;
  const H = TILE_H;
  const d = def(u.id);
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#1a1210';
  g.fillRect(0, 0, W, H);
  const im = cardImg(u.id);
  if (im && im.complete && im.naturalWidth) g.drawImage(im, 0, 0, W, H);
  else {
    g.fillStyle = '#f4e6c4';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, d.name, W - 40, 34);
    g.fillText(d.name, W / 2, 50);
  }
  const atkB = e.atkBonus(u);
  const atks = d.atk.length ? d.atk.map((a) => a + atkB) : [atkB];
  const atkTxt = atks.map((a) => (a >= 0 ? '+' : '') + a).join('/');
  const ac = e.ac(u);
  const acB = ac - d.ac;
  const hp = e.hp(u);
  const left = Math.max(0, hp - u.wounds);
  // Selos maiores (legíveis na mesa): ATK em cima à esquerda, CA em cima à direita e PV
  // sobre a gota impressa embaixo à direita, quando algo muda o valor da carta.
  if (atkB !== 0) badge(g, 60, 62, 104, 58, atkTxt, atkB > 0 ? GOOD : BAD);
  if (acB !== 0) badge(g, 352, 62, 76, 58, String(ac), acB > 0 ? GOOD : BAD);
  if (hp !== d.hp) badge(g, 362, 516, 76, 58, String(hp), hp > d.hp ? GOOD : BAD);
  if (left < hp || hp !== d.hp) {
    const s = hp > 6 ? 22 : 28;
    for (let i = 0; i < hp; i++) {
      const y = 440 - i * (s + 6);
      if (i < left) drop(g, 377, y, s, true);
      else cutDrop(g, 377, y, s);
    }
  }
  // Cargas (Altar de Yeg-Igryll, Firam, itens com Cargas): contador azul embaixo, no meio da carta.
  const cargas = (u.perm ?? []).filter((k) => k === 'charge').length + u.items.reduce((n, i) => n + (i.charges ?? 0), 0);
  if (cargas > 0) {
    g.save();
    g.fillStyle = 'rgba(20,40,90,0.92)';
    g.strokeStyle = '#9fd0ff';
    g.lineWidth = 4;
    roundRect(g, W / 2 - 62, 508, 124, 54, 26);
    g.fill();
    g.stroke();
    g.fillStyle = '#e6f3ff';
    g.font = 'bold 34px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('◆ ' + cargas, W / 2, 536);
    g.restore();
  }
  // filete de lado: verde = meu, vermelho = do oponente
  g.lineWidth = 6;
  g.strokeStyle = opts.mine ? 'rgba(70,200,95,0.95)' : 'rgba(220,60,55,0.95)';
  roundRect(g, 3, 3, W - 6, H - 6, 20);
  g.stroke();
}

/** Retrato grande do Warlord: a carta inteira (744x1039), mostrada pelo alto, sem esticar a arte pequena. */
export function portraitBig(id: string): string {
  return `background-image:url(${cardImage(id)});background-size:cover;background-position:50% 12%`;
}

/** Retrato do Warlord para os avatares (recorte da arte da carta). */
export function portraitStyle(id: string): string {
  // Só a ilustração da carta (recorte em public/arte, sem moldura nem texto).
  return `background-image:url(${cardArt(id)});background-size:cover;background-position:50% 30%`;
}
