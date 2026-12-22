// Lista de deck em texto, para copiar, mandar a alguém e importar. Uma carta por linha:
//   3 Dress [030]
// O código entre colchetes diz qual versão é; sem ele, vale o nome.

import { CARDS } from '../engine/cards.ts';
import type { CardType, DeckDef } from '../engine/cards.ts';

const TIPOS: [CardType, string][] = [['character', 'Personagens'], ['item', 'Itens'], ['action', 'Ações'], ['dungeon', 'Masmorras']];

export function escreverLista(d: Pick<DeckDef, 'name' | 'warlord' | 'cards'>): string {
  const linhas = [`# ${d.name}`, `Warlord: ${CARDS[d.warlord].name} [${d.warlord}]`];
  for (const [tipo, nome] of TIPOS) {
    const cartas = d.cards
      .filter(([id]) => CARDS[id].type === tipo)
      .sort((a, b) => CARDS[a[0]].level - CARDS[b[0]].level || CARDS[a[0]].name.localeCompare(CARDS[b[0]].name));
    if (!cartas.length) continue;
    linhas.push('', `// ${nome} (${cartas.reduce((s, [, n]) => s + n, 0)})`, ...cartas.map(([id, n]) => `${n} ${CARDS[id].name} [${id}]`));
  }
  return linhas.join('\n');
}

const chave = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘`´]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();

/** Procura a carta pelo código entre colchetes ou pelo nome. Fichas não entram em deck. */
function achar(texto: string, porNome: Map<string, string>): string | undefined {
  const codigo = texto.match(/\[([^\]]+)\]\s*$/)?.[1].trim().toUpperCase();
  if (codigo && CARDS[codigo] && !CARDS[codigo].token) return codigo;
  return porNome.get(chave(texto.replace(/\[[^\]]*\]\s*$/, '')));
}

export function lerLista(texto: string): { nome: string; warlord: string; cartas: [string, number][]; naoAchadas: string[] } {
  const porNome = new Map<string, string>();
  for (const c of Object.values(CARDS)) if (!c.token && !porNome.has(chave(c.name))) porNome.set(chave(c.name), c.id);
  const cartas = new Map<string, number>();
  const naoAchadas: string[] = [];
  let nome = '';
  let warlord = '';
  for (const bruta of texto.split(/\r?\n/)) {
    const linha = bruta.trim();
    if (!linha || linha.startsWith('//')) continue;
    if (linha.startsWith('#')) {
      nome ||= linha.replace(/^#+\s*/, '');
      continue;
    }
    const lider = linha.match(/^warlord\s*:\s*(.+)$/i);
    if (lider) {
      warlord = achar(lider[1], porNome) ?? '';
      if (!warlord) naoAchadas.push(linha);
      continue;
    }
    // "3 Nome", "3x Nome" ou só "Nome" (uma cópia)
    const m = linha.match(/^(\d{1,3})\s*[x×]?\s+(.+)$/i);
    const id = achar(m ? m[2] : linha, porNome);
    if (!id) {
      naoAchadas.push(linha);
      continue;
    }
    cartas.set(id, (cartas.get(id) ?? 0) + (m ? Number(m[1]) : 1));
  }
  warlord ||= [...cartas.keys()].find((id) => CARDS[id].warlord) ?? '';
  if (warlord && !cartas.has(warlord)) cartas.set(warlord, 1);
  return { nome, warlord, cartas: [...cartas].filter(([, n]) => n > 0), naoAchadas };
}
