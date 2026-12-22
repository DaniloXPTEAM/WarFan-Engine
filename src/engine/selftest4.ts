// Partidas de 4 jogadores sem tela: metade cada um por si, metade 2x2 (assentos 0+2 contra 1+3).
// Rodar: node src/engine/selftest4.ts [partidas]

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

const N = Number(process.argv[2] ?? 200);
const KEYS = DECKS.map((d) => d.key);
const seatWins: Record<string, number[]> = { cadaUm: [0, 0, 0, 0], duplas: [0, 0] };
let draws = 0;
let errors = 0;
let bad = 0;
let turns = 0;
const problems: string[] = [];

for (let g = 0; g < N; g++) {
  const rng = mulberry32(5000 + g);
  const duo = g % 2 === 1;
  const decks = [0, 1, 2, 3].map((k) => KEYS[(g + k * 7 + Math.floor(g / KEYS.length)) % KEYS.length]);
  const ais: AIPlayer[] = [];
  const io: IO = {
    ask: async (req) => {
      if (e.s.players[req.player].out) {
        bad++;
        problems.push(`partida ${g}: pergunta (${req.kind}) a quem está fora`);
      }
      return ais[req.player].answer(req);
    },
    fx: async () => {},
  };
  const e = new Engine(io, decks, { rng, maxTurns: 80, teams: duo ? [0, 1, 0, 1] : undefined });
  for (let p = 0; p < 4; p++) ais.push(new AIPlayer(e, p));
  try {
    const w = await e.run();
    turns += e.s.turn;
    if (w < 0) draws++;
    else {
      const alive = e.seats();
      if (alive.some((p) => e.team(p) !== e.team(w))) {
        bad++;
        problems.push(`partida ${g}: acabou com duas duplas de pé`);
      }
      if (duo) seatWins.duplas[e.team(w)]++;
      else seatWins.cadaUm[w]++;
    }
  } catch (err) {
    errors++;
    if (errors < 4) console.error('ERRO na partida', g, decks, err);
  }
}
console.log(`partidas ${N}: cada um por si ${seatWins.cadaUm.join('/')}, duplas ${seatWins.duplas.join('/')}, sem vencedor ${draws}, erros ${errors}, problemas ${bad}`);
console.log(`turnos médios ${(turns / N).toFixed(1)}`);
for (const p of [...new Set(problems)].slice(0, 5)) console.log(p);
