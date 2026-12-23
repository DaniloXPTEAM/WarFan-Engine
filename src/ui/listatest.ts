// Lista de deck em texto: ida e volta de todos os decks e as formas que se aceita escrever.
// Rodar: node src/ui/listatest.ts

import { CARDS, DECKS } from '../engine/cards.ts';
import { escreverLista, lerLista } from './lista.ts';

let ok = 0;
let falhas = 0;
function confere(cond: boolean, nome: string): void {
  if (cond) ok++;
  else {
    falhas++;
    console.error(`FALHOU: ${nome}`);
  }
}
const ordenado = (c: [string, number][]) => JSON.stringify([...c].sort((a, b) => a[0].localeCompare(b[0])));

for (const d of DECKS) {
  const r = lerLista(escreverLista(d));
  confere(r.warlord === d.warlord && r.nome === d.name && ordenado(r.cartas) === ordenado(d.cards) && !r.naoAchadas.length, `ida e volta: ${d.name} ${r.naoAchadas.join('; ')}`);
}

const dress = CARDS['030'];
const r = lerLista(`# Teste\n2x ${dress.name.toUpperCase()}\n${dress.name}\n3 Carta Que Não Existe\n// comentário\n`);
confere(ordenado(r.cartas) === ordenado([['030', 3]]), 'por nome, com "2x" e sem número');
confere(r.naoAchadas.length === 1 && r.naoAchadas[0] === '3 Carta Que Não Existe', 'avisa o que não reconheceu');
confere(r.warlord === '', 'sem Warlord na lista, não inventa um');
const w = lerLista(`Warlord: ${CARDS['038'].name} [038]\n3 Dress [030]`);
confere(w.warlord === '038' && w.cartas.some(([id, n]) => id === '038' && n === 1), 'o Warlord da linha entra no deck');

console.log(`listas de deck: ${ok} ok, ${falhas} falharam`);
if (falhas) process.exit(1);
