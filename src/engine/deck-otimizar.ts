// Otimizador de deck: parte de um deck válido de 50 cartas e troca uma carta por vez, mantendo a troca
// quando o deck vence mais em partidas simuladas contra todos os decks prontos.
// Rodar: node src/engine/deck-otimizar.ts <warlord> <arquivo-do-pool.json> [iteracoes] [partidas]
// O pool: { "characters": [ids], "items": [ids], "actions": [ids] }, só cartas permitidas para o tema do deck.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CARDS, checkDeck } from './cards.ts';

const WL = process.argv[2];
const POOL = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) as Record<'characters' | 'items' | 'actions', string[]>;
const ITER = Number(process.argv[4] ?? 20), G = Number(process.argv[5] ?? 160);
const PESOS = JSON.stringify(JSON.parse(fs.readFileSync(new URL('./ai-pesos-treino.json', import.meta.url), 'utf8')).pesos);
const WORKER = fileURLToPath(new URL('./deck-worker.ts', import.meta.url));
const tipo = (id: string) => (CARDS[id].type === 'character' ? 'characters' : CARDS[id].type === 'item' ? 'items' : 'actions');
const todas = [...POOL.characters, ...POOL.items, ...POOL.actions];

type Deck = [string, number][];
const contar = (d: Deck) => new Map(d);
const max = (id: string) => (CARDS[id].unique || CARDS[id].epic ? 1 : 3);
function valido(d: Deck): boolean {
  const r = checkDeck(WL, d);
  return r.errors.length === 0 && !!r.army;
}
function paraLista(m: Map<string, number>): Deck { return [...m].filter(([, n]) => n > 0); }
function avaliar(d: Deck, from: number): Promise<number> {
  const army = checkDeck(WL, d).army!;
  return new Promise((res) => {
    const p = spawn(process.execPath, [WORKER, JSON.stringify({ warlord: WL, cards: d, army }), String(from), String(G), PESOS]);
    let out = '';
    p.stdout.on('data', (x) => (out += x));
    p.on('close', () => { try { const r = JSON.parse(out.trim().split('\n').pop()!); res(r.wins / Math.max(1, r.wins + r.losses)); } catch { res(0); } });
  });
}
async function lote(ds: Deck[], from: number): Promise<number[]> {
  const out = new Array(ds.length).fill(0); let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (next < ds.length) { const i = next++; out[i] = await avaliar(ds[i], from); } }));
  return out;
}

// Deck inicial: o warlord + as cartas do pool em ordem, até 50, respeitando as regras.
let atual: Map<string, number> = new Map([[WL, 1]]);
const alvo = { characters: 19, items: 16, actions: 14 };
for (const t of ['characters', 'items', 'actions'] as const) {
  let n = 0;
  for (let volta = 0; volta < 3 && n < alvo[t]; volta++)
    for (const id of POOL[t]) {
      if (n >= alvo[t]) break;
      if ((atual.get(id) ?? 0) < Math.min(max(id), volta + 1)) { atual.set(id, (atual.get(id) ?? 0) + 1); n++; }
    }
}
let melhor = paraLista(atual);
console.log('deck inicial válido:', valido(melhor), 'total', melhor.reduce((s, [, n]) => s + n, 0), checkDeck(WL, melhor).errors.join(' | '));

let nota = await avaliar(melhor, 100);
console.log(`inicial: ${(100 * nota).toFixed(0)}%`);
for (let it = 0; it < ITER; it++) {
  const cand: Deck[] = [];
  for (let k = 0; k < 24 && cand.length < 16; k++) {
    const m = new Map(atual);
    const saem = [...m].filter(([id, n]) => id !== WL && n > 0);
    const [sai] = saem[Math.floor(Math.random() * saem.length)];
    const ent = todas[Math.floor(Math.random() * todas.length)];
    if (ent === sai || (m.get(ent) ?? 0) >= max(ent)) continue;
    m.set(sai, m.get(sai)! - 1); m.set(ent, (m.get(ent) ?? 0) + 1);
    const d = paraLista(m);
    if (valido(d)) cand.push(d);
  }
  const from = 1000 + it * 500;
  const [base, ...notas] = await lote([paraLista(atual), ...cand], from);
  const i = notas.indexOf(Math.max(...notas));
  if (i >= 0 && notas[i] > base + 0.01) { atual = contar(cand[i]); melhor = cand[i]; nota = notas[i]; }
  console.log(`iter ${it + 1}/${ITER}: base ${(100 * base).toFixed(0)}% | melhor troca ${(100 * (notas[i] ?? 0)).toFixed(0)}% | atual ${(100 * nota).toFixed(0)}%`);
}
fs.writeFileSync(process.argv[3].replace(/\.json$/, '') + '-resultado.json', JSON.stringify({ warlord: WL, cards: melhor }, null, 1));
console.log('FINAL', JSON.stringify(melhor));
