// Partidas computador x computador com um deck (padrão: barrow): conta ações e vitórias. npx tsx tests/barrow-ia.ts [deck]
import { Engine } from '../src/engine/engine.ts';
import { AIPlayer } from '../src/engine/ai.ts';
import type { IO } from '../src/engine/types.ts';
let a = 1;
const rng = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const opps = ['anoes', 'nothrog', 'deveren', 'mercenarios', 'lobisomem', 'retsov'];
const equips = new Map<string, number>();
let wins = 0, games = 0, errors = 0;
const casts = new Map<string, number>();
for (let g = 0; g < 60; g++) {
  const ais: AIPlayer[] = [];
  const io: IO = { ask: async (r) => ais[r.player].answer(r), fx: async (ev) => { if (ev.t === 'action' && ev.player === 0) casts.set(ev.id, (casts.get(ev.id) ?? 0) + 1); if (ev.t === 'equip' && ev.player === 0) equips.set(ev.id, (equips.get(ev.id) ?? 0) + 1); } };
  const e = new Engine(io, [process.argv[2] ?? 'barrow', opps[g % 6]], { rng, maxTurns: 60 });
  ais.push(new AIPlayer(e, 0), new AIPlayer(e, 1));
  try { await e.run(); } catch (err) { errors++; console.log('erro', g, String(err).slice(0, 200)); }
  games++;
  if (e.s.winner === 0) wins++;
}
console.log(`partidas ${games}, vitórias do deck ${wins}, erros ${errors}`);
console.log('ações usadas:', [...casts].map(([k, v]) => `${k}:${v}`).join(' '));
console.log('itens equipados:', [...equips].map(([k, v]) => `${k}:${v}`).join(' '));
