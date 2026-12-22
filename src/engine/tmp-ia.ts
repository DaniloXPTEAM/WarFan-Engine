import { Engine } from './engine.ts';
import { AIPlayer } from './ai.ts';
import { AIOriginal } from './ai-original.ts';
import { AIAprendida } from './ai-aprendida.ts';
import { DECKS, checkDeck } from './cards.ts';
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const make = (k: string, e: Engine, s: number): any => k === 'orig' ? new AIOriginal(e, s, 1) : k === 'avancado' ? new AIAprendida(e, s) : new AIPlayer(e, s, k as any);
const [A, B, N] = [process.argv[2], process.argv[3], Number(process.argv[4])];
const KEYS = DECKS.filter((d) => checkDeck(d.warlord, d.cards as [string, number][]).errors.length === 0).map((d) => d.key);
let wins = 0, n = 0; const ab: Record<string, number> = {}; let passes = 0;
for (let g = 0; g < N; g++) {
  const rng = mulberry32(900 + g); const decks = [KEYS[g % KEYS.length], KEYS[(g * 5 + 2) % KEYS.length]]; const bots: any[] = [];
  const io = { ask: async (req: any) => { const a = await bots[req.player].answer(req); if (req.player === 0 && req.kind === 'order') { if (a < 0) passes++; else { const o = req.orders[a]; if (o.kind === 'ability' || o.kind === 'maneuver') { const k = o.kind + ':' + (o.key ?? o.label ?? ''); ab[k] = (ab[k] ?? 0) + 1; } } } return a; }, fx: async () => {} };
  const e = new Engine(io as any, decks, { rng, maxTurns: 60 }); bots.push(make(A, e, 0), make(B, e, 1));
  let w = -1; try { w = await e.run(); } catch { continue; } if (w < 0) continue; n++; if (w === 0) wins++;
}
console.log(`A=${A} vs B=${B}: ${wins}/${n} = ${(100 * wins / n).toFixed(0)}% | passes A=${passes}`);
console.log(Object.entries(ab).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${v} ${k}`).join('\n'));
