// Arena: níveis de IA um contra o outro, em todos os pares de decks, trocando de lado.
// Rodar: node src/engine/arena.ts <nivelA> <nivelB> [partidas] [deck]
import { Engine } from './engine.ts';
import { AIPlayer } from './ai.ts';
import { AIOriginal } from './ai-original.ts';
import { AIAprendida } from './ai-aprendida.ts';
import { criarIA } from './ai-fabrica.ts';
import { DECKS } from './cards.ts';
import type { IO } from './types.ts';

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Bot = { answer(r: any): Promise<any> };
const A = process.argv[2] ?? 'normal';
const B = process.argv[3] ?? 'orig';
function make(k: string, e: Engine, seat: number): Bot {
  // bots como o jogo os cria (com as regras básicas); na busca, poucas amostras para medir rápido
  if (k === 'facil' || k === 'novo-normal') return criarIA(e, seat, k === 'facil' ? 'facil' : 'normal') as Bot;
  if (k === 'busca') return criarIA(e, seat, 'avancado', { amostras: Number(process.env.AMOSTRAS ?? 4), tempo: 1e9 }) as Bot;
  if (k === 'orig') return new AIOriginal(e, seat, 1);
  if (k === 'avancado') return new AIAprendida(e, seat);
  if (k === 'aprendida') return new AIAprendida(e, seat);
  return new AIPlayer(e, seat, k as any);
}
const N = Number(process.argv[4] ?? 200);
const only = process.argv[5];
const KEYS = DECKS.map((d) => d.key);
const PAIRS: string[][] = [];
for (const a of KEYS) for (const b of KEYS) if (a !== b && (!only || a === only)) PAIRS.push([a, b]);
let winA = 0, winB = 0, draws = 0, errors = 0;
const byDeck: Record<string, [number, number]> = {};
for (let g = 0; g < N; g++) {
  const rng = mulberry32(5000 + g);
  const seatA = g % 2; // quem joga primeiro no banco 0
  const ais: Bot[] = [];
  const io: IO = { ask: async (req) => ais[req.player].answer(req), fx: async () => {} };
  const decks = PAIRS[Math.floor(g / 2) % PAIRS.length];
  const e = new Engine(io, decks, { rng, maxTurns: 60 });
  ais.push(make(seatA === 0 ? A : B, e, 0), make(seatA === 0 ? B : A, e, 1));
  try {
    const w = await e.run();
    const dk = decks[seatA === 0 ? 0 : 1];
    byDeck[dk] ??= [0, 0];
    byDeck[dk][1]++;
    if (w < 0) draws++;
    else if (w === seatA) { winA++; byDeck[dk][0]++; }
    else winB++;
  } catch (err) {
    errors++;
    if (errors < 3) console.error(err);
  }
}
console.log(`${A} x ${B}: ${A} ${winA} | ${B} ${winB} | empates ${draws} | erros ${errors} -> ${((100 * winA) / Math.max(1, winA + winB)).toFixed(0)}%`);
console.log(Object.entries(byDeck).map(([k, [w, n]]) => `${k} ${w}/${n}`).join('  '));
