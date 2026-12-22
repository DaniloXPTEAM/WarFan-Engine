// Trabalhador do otimizador de decks: joga o deck de teste contra os decks prontos (IA aprendida dos dois lados).
// Rodar: node src/engine/deck-worker.ts '<{warlord, cards, army}>' <primeira> <quantas> '<pesos>'
import { Engine } from './engine.ts';
import { AIAprendida } from './ai-aprendida.ts';
import { DECKS, registerDeck, checkDeck } from './cards.ts';

function mulberry32(a: number) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const d = JSON.parse(process.argv[2]);
const from = Number(process.argv[3]), n = Number(process.argv[4]);
const pesos: number[] = JSON.parse(process.argv[5]);
const OPPS = DECKS.filter((x) => checkDeck(x.warlord, x.cards as [string, number][]).errors.length === 0 && !x.key.startsWith('meu-')).map((x) => x.key);
registerDeck({ key: 'meu-teste', name: 'Teste', subtitle: '', faction: 'mercenary', warlord: d.warlord, cards: d.cards, army: d.army, color: '#000' });
let wins = 0, losses = 0;
for (let g = from; g < from + n; g++) {
  const opp = OPPS[g % OPPS.length];
  const seat = g % 2;
  const decks = seat === 0 ? ['meu-teste', opp] : [opp, 'meu-teste'];
  const bots: any[] = [];
  const io = { ask: async (req: any) => bots[req.player].answer(req), fx: async () => {} };
  const e = new Engine(io as any, decks, { rng: mulberry32(777 + g), maxTurns: 60 });
  bots.push(new AIAprendida(e, 0, pesos), new AIAprendida(e, 1, pesos));
  try {
    const w = await e.run();
    if (w === seat) wins++; else if (w >= 0) losses++;
  } catch { /* partida inválida: não conta */ }
}
console.log(JSON.stringify({ wins, losses }));
