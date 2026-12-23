// Cartas da campanha registradas no banco real (CARDS) + decks das missões.
// Contrato da integração: ids do banco, textos em português com os termos do jogo
// (Furtividade, Contra-ataque, Ataque Poderoso), efeitos novos só com campos oficiais impressos
// (stealth/riposte/powerattack 603.x) ou descritos em uma frase (investida).
// Todas são `token: true` — não aparecem na coleção nem no montador do jogo.
import { CARDS, registerDeck } from '../engine/cards.ts';
import type { CardDef, DeckDef, Faction } from '../engine/cards.ts';
import { ACTS } from '../engine/novas.ts';
import type { CampanhaSave } from './tipos.ts';

const cc = (d: Partial<CardDef> & Pick<CardDef, 'id' | 'name' | 'type' | 'level' | 'classes' | 'typeline' | 'text'>): CardDef => ({
  atk: [],
  ac: 0,
  skill: 0,
  hp: 0,
  traits: [],
  token: true, // fichas de campanha: fora da coleção e do montador do jogo normal
  ...d,
});

/** Deck inicial da campanha: 20 itens inúteis do cotidiano (decisão 3 do relatório). */
export const STARTING_JUNK: string[] = Array.from({ length: 20 }, (_, i) => `lixo-${String(i + 1).padStart(2, '0')}`);

const JUNK_TEXT = 'Sem efeito no jogo. Um objeto comum que estava por perto quando a feira virou confusão.';
const JUNK_NAMES = [
  'Pedra Lisa', 'Enxada Torta', 'Corda Gasta', 'Colher de Pau', 'Baldinho Sem Asa',
  'Cravo Enferrujado', 'Moeda Falsa', 'Cabaça Oca', 'Lasca de Telha', 'Palha de Colcho',
  'Espelho Rachado', 'Osso de Galinha', 'Chinelo de Palha', 'Rolha de Bota', 'Bucha de Poço',
  'Prego Torto', 'Pano de Prato Sujo', 'Semente Amarga', 'Trempe Quebrada', 'Ficha de Taverna Vencida',
];

let registrado = false;

/** Registra as cartas da campanha uma única vez (chamar na inicialização). */
export function registraCartasCampanha(): void {
  if (registrado) return;
  registrado = true;

  add(cc({
    id: 'joana', name: 'Joana', type: 'character', token: true, level: 1, classes: ['classless'],
    faction: 'freekingdoms', atk: [0], ac: 10, skill: 1, hp: 2, traits: ['Human'],
    typeline: 'Personagem — Vendedora de Ponte Velha',
    text: 'Joana entra em jogo ao lado do herói no primeiro combate. Age como qualquer personagem: golpeia, equipa e reage pelas regras gerais.',
  }));

  add(cc({
    id: 'capanga', name: 'Capanga de Silas', type: 'character', token: true, level: 1, classes: ['classless'],
    faction: 'mercenary', atk: [0], ac: 12, skill: 1, hp: 1, traits: ['Human'],
    typeline: 'Personagem — Ladrão de Estrada',
    text: 'Sem habilidade especial. Cai com um único ferimento.',
  }));

  // Capangas dos contratos M2–M4 (clones de capanga; o contrato usa o id).
  add(cc({
    id: 'cap1', name: 'Bandido da Estrada', type: 'character', level: 2, classes: ['classless'],
    faction: 'mercenary', atk: [1, 1], ac: 11, skill: 2, hp: 2, traits: ['Human'],
    typeline: 'Personagem — Mercenário Humano',
    text: 'Sem habilidade especial.',
  }));

  add(cc({
    id: 'm4-cap1', name: 'Brigadeiro de Kazkah', type: 'character', level: 2, classes: ['classless'],
    faction: 'mercenary', atk: [1, 1], ac: 12, skill: 3, hp: 2, traits: ['Human'],
    typeline: 'Personagem — Mercenário Humano',
    text: 'Sem habilidade especial.',
  }));

  add(cc({
    id: 'silas', name: 'Silas Roldan', type: 'character', token: true, level: 2, classes: ['classless'],
    faction: 'mercenary', atk: [1, 1], ac: 10, skill: 0, hp: 2, traits: ['Human'], warlord: true,
    typeline: 'Personagem Warlord — “Mão de Ferro”',
    text: 'Silas faz dois golpes corpo a corpo por turno, cada um com +1 de ATK.',
  }));

  add(cc({
    id: 'faca-trabalho', name: 'Faca de Trabalho', type: 'item', level: 1, classes: ['classless'],
    faction: 'freekingdoms', atk: [1], traits: ['Weapon', 'Dagger'],
    typeline: 'Item — Faca · Arma',
    text: 'Equipe em um personagem. Enquanto equipada, ele ganha +1 de ATK.',
  }));

  add(cc({
    id: 'investida', name: 'Investida', type: 'action', token: true, level: 1, classes: ['classless'],
    typeline: 'Ação — Tática de Carga',
    text: 'Ordem: escolha um inimigo na primeira fileira: ele sofre um ferimento. Depois, descarte esta carta.',
  }));

  // ---- Companheiros do resgate (M2): só campos oficiais impressos ----
  add(cc({
    id: 'campanha-arqueiro', name: 'Arqueiro', type: 'character', level: 1, classes: ['rogue'],
    faction: 'freekingdoms', atk: [1], ac: 11, skill: 4, hp: 1, stealth: 8, traits: ['Human', 'Scout'],
    typeline: 'Personagem — Humano Batedor',
    text: 'Furtividade +8 (Reação Limitada: depois de ser alvo de um golpe, teste de Furtividade CD 20: cancele o golpe).',
  }));

  add(cc({
    id: 'campanha-rastreador', name: 'Rastreador', type: 'character', level: 1, classes: ['rogue'],
    faction: 'freekingdoms', atk: [1], ac: 12, skill: 4, hp: 2, riposte: 6, traits: ['Human', 'Scout'],
    typeline: 'Personagem — Humano Batedor',
    text: 'Contra-ataque +6 (Reação Limitada: depois que um personagem fizer um golpe corpo a corpo contra este, teste de Contra-ataque CD 20: faça um golpe corpo a corpo contra ele. Este golpe não pode ser desviado).',
  }));

  add(cc({
    id: 'campanha-cacador', name: 'Caçador de Combate', type: 'character', level: 1, classes: ['fighter'],
    faction: 'freekingdoms', atk: [2], ac: 12, skill: 2, hp: 2, powerattack: 5, traits: ['Human'],
    typeline: 'Personagem — Humano Caçador',
    text: 'Ataque Poderoso +5 (Reação Limitada: antes de um golpe corpo a corpo deste personagem, teste de Ataque Poderoso CD 20: o golpe causa um ferimento a mais).',
  }));

  for (let i = 0; i < 20; i++) {
    const id = STARTING_JUNK[i];
    add(cc({
      id, name: JUNK_NAMES[i], type: 'item', level: 1, classes: ['classless'],
      faction: 'freekingdoms', typeline: 'Item — Utensílio', text: JUNK_TEXT,
    }));
  }

  // ---- Cartas novas do Capítulo 1: personagens da história (ficha completa) ----
  add(cc({
    id: 'campanha-viajante', name: 'Mira, a Viajante', type: 'character', level: 2, classes: ['rogue'],
    faction: 'freekingdoms', atk: [1, 1], ac: 13, skill: 5, hp: 2, stealth: 10, traits: ['Human', 'Scout'],
    typeline: 'Personagem — Humano Batedor',
    text: 'Furtividade +10 (Reação Limitada: depois de ser alvo de um golpe, teste de Furtividade CD 20: cancele o golpe).',
  }));

  add(cc({
    id: 'campanha-elvira', name: 'Dona Elvira', type: 'character', level: 2, classes: ['fighter'],
    faction: 'freekingdoms', atk: [2], ac: 12, skill: 3, hp: 3, powerattack: 5, traits: ['Human'],
    typeline: 'Personagem — Ferreira de Ponte Velha',
    text: 'Ataque Poderoso +5 (Reação Limitada: antes de um golpe corpo a corpo deste personagem, teste de Ataque Poderoso CD 20: o golpe causa um ferimento a mais).',
  }));

  // Efeito novo (uma frase, aprovado no Ciclo 1): 1 ferimento na primeira fileira
  // inimiga, depois descarta. Registrado no ACTS do jogo sem editar novas.ts.
  ACTS['investida'] = {
    usable: (e, u) => u.orient === 'ready' && e.foeUnits(u.owner).some((x) => e.pos(x).r === 0),
    run: async (e, p, u, card) => {
      const alvos = e.foeUnits(p).filter((x) => e.pos(x).r === 0);
      if (!alvos.length) return false;
      const t = await e.pickUnit(p, alvos, 'Investida: quem sofre 1 ferimento?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await e.applyWounds(t, 1, u);
      });
      return true;
    },
    ai: () => 0.7,
  };
}

function add(d: CardDef): void {
  CARDS[d.id] = d;
}

/** Cria/atualiza a carta do herói da campanha (a Carta do Destino virou o Warlord).
 *  Rank N: número só — +1 HP e +1 ATK por Rank acima de 1 (sem trocar a carta). */
export function garanteHeroi(save: CampanhaSave): string {
  registraCartasCampanha();
  const base = CARDS[save.drawnId];
  if (!base) throw new Error('carta sorteada não encontrada: ' + save.drawnId);
  const rank = Math.max(1, Math.min(5, save.hero.rank));
  const bump = rank - 1;
  CARDS['campanha-heroi'] = {
    ...base,
    id: 'campanha-heroi',
    img: save.drawnId, // reusa a arte oficial da carta sorteada (banco local, sem Oracle)
    warlord: true,
    token: true,
    hp: base.hp + bump,
    atk: base.atk.map((a) => a + bump),
    name: base.name,
  };
  return 'campanha-heroi';
}

/** Deck do jogador: Warlord (herói) + Joana + companheiro resgatado (M2) + 20 lixo + loot. */
export function deckCampanha(save: CampanhaSave): DeckDef {
  const heroId = garanteHeroi(save);
  const cards: [string, number][] = [[heroId, 1], ['joana', 1]];
  if (save.companheiro && CARDS[save.companheiro]) cards.push([save.companheiro, 1]);
  const fora = new Set(save.deckFora ?? []);
  const lixoFora = new Set(save.junkFora ?? []);
  for (const id of STARTING_JUNK) if (!lixoFora.has(id)) cards.push([id, 1]);
  for (const id of save.extra) if (!fora.has(id) && !cards.some(([x]) => x === id)) cards.push([id, 1]);
  const base = CARDS[save.drawnId];
  return {
    key: 'campanha-heroi',
    name: 'Herói da Campanha',
    subtitle: `Capítulo 1 · Rank ${save.hero.rank}`,
    faction: base.faction ?? 'freekingdoms',
    warlord: heroId,
    cards,
    army: [['joana'], [], [heroId]],
    color: '#7a1f1f',
  };
}

/** Total de cartas REAIS no deck (sem o lixo inicial) — meta do Capítulo 1: 20+. */
export function contaReais(save: CampanhaSave): number {
  return deckCampanha(save).cards.filter(([id]) => !STARTING_JUNK.includes(id)).length;
}

/** Deck inimigo montado do contrato da missão (dados.json): fileiras + boss. */
export function deckDeContrato(
  missaoId: string,
  titulo: string,
  inimigos: { carta: string; fileira: number; copias?: number; boss?: boolean }[],
  factionFallback: Faction = 'mercenary',
): DeckDef {
  registraCartasCampanha();
  const rows: string[][] = [[], [], []];
  const counts = new Map<string, number>();
  let warlord = '';
  for (const e of inimigos) {
    if (!CARDS[e.carta]) throw new Error(`contrato ${missaoId}: carta desconhecida ${e.carta}`);
    const n = e.copias ?? 1;
    const r = Math.min(2, Math.max(0, e.fileira));
    for (let i = 0; i < n; i++) rows[r].push(e.carta);
    counts.set(e.carta, (counts.get(e.carta) ?? 0) + n);
    if (e.boss) warlord = e.carta;
  }
  if (!warlord) throw new Error(`contrato ${missaoId}: sem boss (a vitória exige derrubar o Warlord inimigo)`);
  const d: DeckDef = {
    key: `deck-${missaoId}`,
    name: titulo,
    subtitle: missaoId.toUpperCase(),
    faction: CARDS[warlord].faction ?? factionFallback,
    warlord,
    cards: [...counts].map(([id, n]) => [id, n] as [string, number]),
    army: rows,
    color: '#3a1414',
  };
  registerDeck(d); // registro real: sem isso o motor cai no deck padrão
  return d;
}

export function registraDecksCampanha(save: CampanhaSave): void {
  registraCartasCampanha();
  registerDeck(deckCampanha(save));
}
