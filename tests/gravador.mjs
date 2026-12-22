// Gravador por quadros com horário exato (16/12/2026). O recordVideo do Playwright atrasa cada vez mais (24 s em 2 min);
// aqui cada quadro do CDP traz o próprio horário e o vídeo é montado com essas durações, então marcas de fala ficam sincronizadas.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

export async function iniciarGravacao(ctx, page, dir, w = 1280, h = 720) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await ctx.newCDPSession(page);
  const quadros = []; // { t, arq }
  let n = 0;
  cdp.on('Page.screencastFrame', (ev) => {
    const arq = path.join(dir, `f${String(++n).padStart(6, '0')}.jpg`);
    fs.writeFileSync(arq, Buffer.from(ev.data, 'base64'));
    quadros.push({ t: ev.metadata.timestamp, arq });
    cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: w, maxHeight: h, everyNthFrame: 1 });
  return {
    /** horário (s, época) agora, no mesmo relógio dos quadros */
    agora: () => Date.now() / 1000,
    quadros,
    async parar() {
      await cdp.send('Page.stopScreencast').catch(() => {});
      await new Promise((r) => setTimeout(r, 400));
    },
    /** monta o mp4 sem som; devolve o horário do primeiro quadro (t=0 do vídeo) */
    montar(saida, fps = 30) {
      if (!quadros.length) throw new Error('nenhum quadro');
      const t0 = quadros[0].t;
      const linhas = [];
      quadros.forEach((q, i) => {
        const prox = quadros[i + 1]?.t ?? q.t + 0.5;
        linhas.push(`file '${path.resolve(q.arq).replace(/\\/g, '/')}'`, `duration ${Math.max(0.001, prox - q.t).toFixed(4)}`);
      });
      linhas.push(`file '${path.resolve(quadros.at(-1).arq).replace(/\\/g, '/')}'`);
      const lista = path.join(dir, 'lista.txt');
      fs.writeFileSync(lista, linhas.join('\n'));
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lista, '-vf', `fps=${fps},scale=${w}:${h}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '19', '-preset', 'fast', saida]);
      return t0;
    },
  };
}

/** Marca de sincronia (faixa de 4 px no rodapé da página de 724 px, cortada no vídeo final): 16 células, a 1ª alterna a cada marca, as outras 15 levam o número. */
export const SCRIPT_MARCA = `
window.__bc = { flip: 0 };
window.__marca = function (id) {
  let b = document.getElementById('tut-bc');
  if (!b) {
    b = document.createElement('div');
    b.id = 'tut-bc';
    b.style.cssText = 'position:fixed;left:0;bottom:0;width:100%;height:4px;z-index:2147483647;display:flex;pointer-events:none;';
    for (let i = 0; i < 16; i++) b.appendChild(document.createElement('i')).style.cssText = 'flex:1;display:block;';
    (document.body || document.documentElement).appendChild(b);
  }
  window.__bc.flip ^= 1;
  const c = b.children;
  c[0].style.background = window.__bc.flip ? '#fff' : '#000';
  for (let k = 1; k < 16; k++) c[k].style.background = (id >> (k - 1)) & 1 ? '#fff' : '#000';
};
`;

/** Lê as marcas do mp4 montado (30 fps, 724 px): devolve [{ id, t }] com o 1º quadro de cada marca. */
export function lerMarcas(mp4, fps = 30, largura = 1280, altura = 724) {
  const buf = execFileSync('ffmpeg', ['-v', 'error', '-i', mp4, '-vf', `crop=${largura}:4:0:${altura - 4},scale=16:1:flags=area,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 });
  const n = Math.floor(buf.length / 16);
  const out = [];
  let ultimo = -1;
  let cand = null;
  for (let i = 0; i < n; i++) {
    let id = 0;
    for (let k = 1; k < 16; k++) if (buf[i * 16 + k] > 128) id |= 1 << (k - 1);
    const flip = buf[i * 16] > 128 ? 1 : 0;
    const chave = `${flip}:${id}`;
    if (cand && cand.chave === chave) {
      cand.n++;
      if (cand.n === 2 && chave !== ultimo) { out.push({ id, t: cand.i / fps }); ultimo = chave; }
    } else cand = { chave, i, n: 1 };
  }
  return out;
}

/**
 * Faz o vídeo final: corta a faixa de marcas (724 -> 720), acelera trechos mortos e mistura as falas nos instantes medidos.
 * falas: [{ t, arq }]; acelerar: [[inicio, fim, fator]] (sem fala dentro do trecho).
 */
export function finalizar(mp4Sem, saida, falas, acelerar = []) {
  const mapa = (t) => t - acelerar.reduce((s, [a, b, f]) => (b <= t ? s + (b - a) * (1 - 1 / f) : s), 0);
  const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4Sem]).toString().trim());
  // segmentos normais e rápidos alternam: cortes = [0,a1,b1,a2,b2,dur] => normal(0,a1) rapido(a1,b1) normal(b1,a2) ...
  const filtros = [];
  const segs = [];
  const pts = [0];
  acelerar.forEach(([a, b]) => pts.push(a, b));
  pts.push(dur);
  for (let i = 0; i < pts.length - 1; i++) {
    const rapido = i % 2 === 1;
    const f = rapido ? acelerar[(i - 1) / 2][2] : 1;
    filtros.push(`[0:v]trim=${pts[i]}:${pts[i + 1]},setpts=(PTS-STARTPTS)/${f},crop=1280:720:0:0[v${i}]`);
    segs.push(`[v${i}]`);
  }
  filtros.push(`${segs.join('')}concat=n=${segs.length}:v=1:a=0[vout]`);
  const ent = ['-y', '-loglevel', 'error', '-i', mp4Sem];
  falas.forEach((f, i) => {
    ent.push('-i', f.arq);
    const ms = Math.max(0, Math.round((mapa(f.t) + 0.12) * 1000));
    filtros.push(`[${i + 1}:a]adelay=${ms}|${ms}[a${i}]`);
  });
  filtros.push(`${falas.map((_, i) => `[a${i}]`).join('')}amix=inputs=${falas.length}:normalize=0:dropout_transition=0,alimiter=limit=0.95[aud]`);
  execFileSync('ffmpeg', [...ent, '-filter_complex', filtros.join(';'), '-map', '[vout]', '-map', '[aud]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', '-c:a', 'aac', '-b:a', '160k', saida]);
}
