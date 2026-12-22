// Trabalhador do treino: joga partidas da IA aprendida (com os pesos dados) contra a IA original.
// Rodar: node src/engine/ai-treino-worker.ts '<pesos em JSON>' <primeira partida> <quantas> [oponente: orig | JSON de pesos]
import { Engine } from './engine.ts';
import { AIOriginal } from './ai-original.ts';
import { AIAprendida } from './ai-aprendida.ts';
import { DECKS, checkDeck } from './cards.ts';

function mulberry32(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pesos: number[] = JSON.parse(process.argv[2]);
const from = Number(process.argv[3]), n = Number(process.argv[4]);
const opp = process.argv[5] ?? 'orig';
const oppW: number[] | null = opp === 'orig' ? null : JSON.parse(opp);
const KEYS = DECKS.filter((d) => checkDeck(d.warlord, d.cards as [string, number][]).errors.length === 0).map((d) => d.key);
const PAIRS: string[][] = [];
for (const a of KEYS) for (const b of KEYS) if (a !== b) PAIRS.push([a, b]);
let wins = 0, losses = 0, draws = 0;
for (let g = from; g < from + n; g++) {
  const decks = PAIRS[Math.floor(g / 2) % PAIRS.length];
  const seat = g % 2;
  const bots: any[] = [];
  const io = { ask: async (req: any) => bots[req.player].answer(req), fx: async () => {} };
  const e = new Engine(io as any, decks, { rng: mulberry32(31337 + g), maxTurns: 60 });
  const mk = (s: number, mine: boolean) => (mine ? new AIAprendida(e, s, pesos) : oppW ? new AIAprendida(e, s, oppW) : new AIOriginal(e, s, 1));
  bots[seat] = mk(seat, true);
  bots[1 - seat] = mk(1 - seat, false);
  try {
    const w = await e.run();
    if (w < 0) draws++; else if (w === seat) wins++; else losses++;
  } catch { draws++; }
}
console.log(JSON.stringify({ wins, losses, draws }));
