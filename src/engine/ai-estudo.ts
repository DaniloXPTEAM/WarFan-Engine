// Estudo das partidas simuladas: o que os vencedores fazem de diferente dos perdedores.
// Rodar: node src/engine/ai-estudo.ts <botA> <botB> [partidas]   (botA/botB: orig | normal | avancado)
import { Engine } from './engine.ts';
import { AIPlayer } from './ai.ts';
import { AIOriginal } from './ai-original.ts';
import { AIAprendida } from './ai-aprendida.ts';
import { DECKS, checkDeck } from './cards.ts';

function mulberry32(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function make(k: string, e: Engine, seat: number): any {
  if (k === 'orig') return new AIOriginal(e, seat, 1);
  if (k === 'avancado') return new AIAprendida(e, seat);
  return new AIPlayer(e, seat, k as any);
}
const [A, B, N] = [process.argv[2] ?? 'orig', process.argv[3] ?? 'orig', Number(process.argv[4] ?? 300)];
const KEYS = DECKS.filter((d) => checkDeck(d.warlord, d.cards as [string, number][]).errors.length === 0).map((d) => d.key);
const rows: { win: boolean; first: boolean; f: Record<string, number> }[] = [];
for (let g = 0; g < N; g++) {
  if (g % 25 === 0) console.error("g", g, Math.round(process.memoryUsage().heapUsed / 1e6), "MB");
  const rng = mulberry32(900 + g);
  const decks = [KEYS[g % KEYS.length], KEYS[(g * 5 + 2) % KEYS.length]];
  const bots: any[] = [];
  const stats = [{} as Record<string, number>, {} as Record<string, number>];
  const io = {
    ask: async (req: any) => {
      const a = await bots[req.player].answer(req);
      if (req.kind === 'order') { const k = a >= 0 ? req.orders[a].kind : 'pass'; stats[req.player][k] = (stats[req.player][k] ?? 0) + 1; }
      return a;
    },
    fx: async () => {},
  };
  const e = new Engine(io as any, decks, { rng, maxTurns: 60 });
  bots.push(make(A, e, 0), make(B, e, 1));
  let w = -1;
  try { w = await e.run(); } catch { continue; }
  if (w < 0) continue;
  for (const p of [0, 1]) {
    const f = stats[p];
    f.unitsLeft = e.units(p).length; f.wounds = e.units(p).reduce((a, u) => a + u.wounds, 0);
    f.turns = e.s.turn; f.handEnd = e.s.players[p].hand.length;
    rows.push({ win: w === p, first: e.s.initiative === p, f });
  }
}
const keys = ['play', 'equip', 'attack', 'maneuver', 'ability', 'action', 'item', 'pass', 'unitsLeft', 'wounds', 'handEnd', 'turns'];
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const W = rows.filter((r) => r.win), L = rows.filter((r) => !r.win);
console.log(`${rows.length / 2} partidas | iniciativa vence ${(100 * rows.filter((r) => r.win && r.first).length / (rows.length / 2)).toFixed(0)}%`);
for (const k of keys) console.log(k.padEnd(10), 'vencedor', mean(W.map((r) => r.f[k] ?? 0)).toFixed(1).padStart(6), ' perdedor', mean(L.map((r) => r.f[k] ?? 0)).toFixed(1).padStart(6));
