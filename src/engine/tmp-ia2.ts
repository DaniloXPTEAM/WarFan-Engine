import { Engine } from './engine.ts';
import { AIPlayer } from './ai.ts';
import { AIOriginal } from './ai-original.ts';
import { DECKS, checkDeck } from './cards.ts';
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const KEYS = DECKS.filter((d) => checkDeck(d.warlord, d.cards as [string, number][]).errors.length === 0).map((d) => d.key);
let nan = 0, tot = 0, low = 0; const sample: string[] = [];
for (let g = 0; g < 20; g++) {
  const rng = mulberry32(900 + g); const decks = [KEYS[g % KEYS.length], KEYS[(g * 5 + 2) % KEYS.length]]; const bots: any[] = [];
  const io = { ask: async (req: any) => { if (req.player === 0 && req.kind === 'order') { for (const o of req.orders) if (o.kind === 'attack') { const u = e.units(0).find((x: any) => x.uid === o.unitUid); let v: any; try { v = bots[0].bestStrike(u, {}).v; } catch (er) { v = 'ERR'; } tot++; if (typeof v !== 'number' || Number.isNaN(v)) { nan++; if (sample.length < 4) sample.push(String(v) + ' ' + u.id); } else if (v <= 0.4) low++; } } return bots[req.player].answer(req); }, fx: async () => {} };
  const e: any = new Engine(io as any, decks, { rng, maxTurns: 60 }); bots.push(new AIPlayer(e, 0, 'normal'), new AIOriginal(e, 1, 1));
  try { await e.run(); } catch {}
}
console.log({ tot, nan, low, sample });
