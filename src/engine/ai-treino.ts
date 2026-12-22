// Treino por evolução: a IA aprendida joga milhares de partidas simuladas contra a original e os pesos
// dos melhores candidatos viram a média da geração seguinte.
// Rodar: node src/engine/ai-treino.ts [gerações] [candidatos] [partidas por candidato] [oponente: orig | arquivo de pesos]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { N_PESOS, PESOS_INICIAIS } from './ai-aprendida.ts';

const GER = Number(process.argv[2] ?? 30), LAMBDA = Number(process.argv[3] ?? 16), G = Number(process.argv[4] ?? 96);
const OPP = process.argv[5] && process.argv[5] !== 'orig' ? JSON.stringify(JSON.parse(fs.readFileSync(process.argv[5], 'utf8')).pesos) : 'orig';
const PARALELO = 8;
const SAIDA = fileURLToPath(new URL('./ai-pesos-treino.json', import.meta.url));
const INICIO = fs.existsSync(SAIDA) && process.env.RETOMAR ? JSON.parse(fs.readFileSync(SAIDA, 'utf8')).pesos : PESOS_INICIAIS;

const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += Math.random(); return (s - 3) * 1.4142; };
function avaliar(w: number[], from: number): Promise<number> {
  return new Promise((res) => {
    const p = spawn(process.execPath, [fileURLToPath(new URL('./ai-treino-worker.ts', import.meta.url)), JSON.stringify(w), String(from), String(G), OPP]);
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.on('close', () => { try { const r = JSON.parse(out.trim().split('\n').pop()!); res(r.wins / Math.max(1, r.wins + r.losses)); } catch { res(0); } });
  });
}
async function lote(ws: number[][], from: number): Promise<number[]> {
  const out: number[] = new Array(ws.length);
  let next = 0;
  await Promise.all(Array.from({ length: PARALELO }, async () => { while (next < ws.length) { const i = next++; out[i] = await avaliar(ws[i], from); } }));
  return out;
}

let m = [...INICIO];
const sigma = m.map((_, i) => (i < 7 ? 0.35 : i < 14 ? 0.6 : i === 14 ? 0.4 : 0.6));
for (let gen = 0; gen < GER; gen++) {
  const from = 1000 + gen * 400; // dados novos a cada geração
  const cand: number[][] = [m, ...Array.from({ length: LAMBDA - 1 }, () => m.map((x, i) => x + sigma[i] * gauss()))];
  const fit = await lote(cand, from);
  const ord = fit.map((f, i) => [f, i]).sort((a, b) => b[0] - a[0]);
  const mu = Math.max(2, Math.floor(LAMBDA / 4));
  const top = ord.slice(0, mu).map(([, i]) => cand[i]);
  m = m.map((_, k) => top.reduce((a, c) => a + c[k], 0) / mu);
  for (let k = 0; k < sigma.length; k++) sigma[k] *= 0.96;
  fs.writeFileSync(SAIDA, JSON.stringify({ pesos: m.map((x) => Math.round(x * 1000) / 1000), geracao: gen }));
  console.log(`gen ${gen + 1}/${GER}: atual(média) ${(100 * fit[0]).toFixed(0)}% | melhor ${(100 * ord[0][0]).toFixed(0)}% | média top ${(100 * ord.slice(0, mu).reduce((a, [f]) => a + f, 0) / mu).toFixed(0)}%`);
}
