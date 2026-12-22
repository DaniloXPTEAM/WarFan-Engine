import { Engine } from './engine.ts';
import { criarIA } from './ai-fabrica.ts';
import { AIOriginal } from './ai-original.ts';
import { DECKS, checkDeck, CARDS } from './cards.ts';
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const KEYS = DECKS.filter((d) => checkDeck(d.warlord, d.cards as [string, number][]).errors.length === 0).map((d) => d.key);
const nivel = process.argv[2] as any; const cnt: Record<string, number> = {}; const ex: Record<string, string> = {};
for (let g = 0; g < 3; g++) {
  const rng = mulberry32(900 + g); const decks = [KEYS[g % KEYS.length], KEYS[(g * 5 + 2) % KEYS.length]]; const bots: any[] = [];
  const io = { ask: async (req: any) => { const r = await bots[req.player].answer(req);
    if (req.player === 0 && req.kind === 'order') { const ch = req.orders[r]; const atk = req.orders.filter((o: any) => o.kind === 'attack' && e.unit(o.unitUid).orient === 'ready');
      const k = ch ? ch.kind : 'PASS';
      if (atk.length && k !== 'attack') { const key = (k === 'PASS' ? 'PASS' : k + ':' + (ch.key || '')) + ' c/ ataque disponivel'; cnt[key] = (cnt[key] || 0) + 1; if (!ex[key]) ex[key] = JSON.stringify(atk.map((o: any) => e.unit(o.unitUid).id)); }
      if (ch && ch.kind === 'maneuver') { const u = e.unit(ch.unitUid); const cl = (CARDS[u.id] as any)?.classes || []; if (cl.includes('wizard') || cl.includes('cleric')) { const kk = 'caster r=' + e.pos(u).r + ' melee=' + e.meleeTargets(u).length + ' warlord=' + !!u.warlord; cnt[kk] = (cnt[kk] || 0) + 1; } }
    } return r; }, fx: async () => {} };
  const e: any = new Engine(io as any, decks, { rng, maxTurns: 60 }); bots.push(criarIA(e, 0, nivel, nivel === 'avancado' ? { amostras: 2, tempo: 150 } : undefined), new AIOriginal(e, 1, 1));
  try { await e.run(); } catch {}
}
console.log(nivel, cnt, ex);
