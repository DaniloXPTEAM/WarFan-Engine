// Teste sem tela: o computador joga contra si mesmo muitas vezes.
// Rodar: node src/engine/selftest.ts [partidas]

import { Engine } from './engine.ts';
import { AIPlayer } from './ai.ts';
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

const N = Number(process.argv[2] ?? 300);
const KEYS = DECKS.map((d) => d.key);
const PAIRS: string[][] = [];
for (const a of KEYS) for (const b of KEYS) if (a !== b) PAIRS.push([a, b]);
const won: Record<string, number> = {};
const played: Record<string, number> = {};
let draws = 0;
const used: Record<string, number> = {};
let turns = 0;
let asks = 0;
const kinds: Record<string, number> = {};
let errors = 0;

for (let g = 0; g < N; g++) {
  const rng = mulberry32(1000 + g);
  const ais: AIPlayer[] = [];
  const io: IO = {
    ask: async (req) => {
      asks++;
      kinds[req.kind] = (kinds[req.kind] ?? 0) + 1;
      return ais[req.player].answer(req);
    },
    fx: async (ev) => {
      if (ev.t === 'action') used[ev.id] = (used[ev.id] ?? 0) + 1;
      if (ev.t === 'ability') used['hab:' + ev.text] = (used['hab:' + ev.text] ?? 0) + 1;
    },
  };
  const decks = PAIRS[g % PAIRS.length];
  const e = new Engine(io, decks, { rng, maxTurns: 60 });
  ais.push(new AIPlayer(e, 0), new AIPlayer(e, 1));
  try {
    const w = await e.run();
    for (const d of decks) played[d] = (played[d] ?? 0) + 1;
    if (w < 0) draws++;
    else won[decks[w]] = (won[decks[w]] ?? 0) + 1;
    turns += e.s.turn;
  } catch (err) {
    errors++;
    if (errors < 4) console.error('ERRO na partida', g, err);
  }
}
console.log(`partidas ${N}: ${KEYS.map((k) => `${k} ${won[k] ?? 0}/${played[k] ?? 0}`).join(', ')}, empates ${draws}, erros ${errors}`);
if (process.argv[3] === 'v') console.log(Object.entries(used).sort().map(([k, v]) => `${k}:${v}`).join('  '));
console.log(`turnos médios ${(turns / N).toFixed(1)}, perguntas ${asks}`, kinds);
