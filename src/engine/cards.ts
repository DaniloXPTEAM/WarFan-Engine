// Cartas dos quatro baralhos iniciais oficiais (Into the Accordlands, Kingswood Games, 2024).
// Dados lidos das imagens das cartas; textos traduzidos para consulta. Uso particular.

import { TEXTOS_PT } from './textos-pt.ts';
import type { HeroiUnit } from './types.ts';

export type Klass = 'cleric' | 'fighter' | 'rogue' | 'wizard' | 'classless';
export type Faction = 'forges' | 'nothrog' | 'deverenian' | 'mercenary' | 'freekingdoms' | 'elves' | 'chosen';
export type CardType = 'character' | 'item' | 'action' | 'dungeon';

export interface CardDef {
  id: string;
  name: string;
  type: CardType;
  level: number;
  classes: Klass[];
  faction?: Faction;
  /** Personagem: lista de golpes (ATK). Item: bônus de ATK em [0]. */
  atk: number[];
  /** Personagem: CA. Item: bônus de CA. */
  ac: number;
  skill: number;
  hp: number;
  traits: string[];
  typeline: string;
  text: string;
  fire?: boolean;
  /** Support (BGC): os personagens adjacentes do dono ganham +2 ATK, CA e perícia. */
  support?: boolean;
  warlord?: boolean;
  unique?: boolean;
  dualWield?: boolean;
  unarmed?: boolean;
  /** Bônus de PV que o item dá. */
  hpBonus?: number;
  planar?: boolean;
  ward?: boolean;
  reach?: boolean;
  reserved?: boolean;
  /** Furtividade +N impressa (603.12). */
  stealth?: number;
  /** Contra-ataque (Riposte) +N impresso (603.9). */
  riposte?: number;
  /** "Entra em jogo como nível N" (fileira de entrada). */
  entersAs?: number;
  /** Ficha (703): não entra em deck nem coleção. */
  token?: boolean;
  /** Ataque Poderoso +N (603.7), dado por item. */
  powerattack?: number;
  /** Carisma +N (603.2): impresso no personagem ou dado por item. */
  charisma?: number;
  /** Masmorra: Nível de Desafio impresso (602.13) e Cargas iniciais. */
  cr?: number;
  dcharges?: number;
  /** Escriba +N (603.10): guarda uma magia da mão no personagem para lançar depois. */
  scribe?: number;
  /** Épica (602.8): uma cópia por deck. */
  epic?: boolean;
  /** Só pode ser usado/equipado por quem tem um destes traços (separados por '|', ex.: 'Druid|Lycanthrope') ou por esta carta (id). */
  only?: string;
  /** Ficha que usa a imagem de outra carta. */
  img?: string;
  /** Segunda facção (cartas de duas facções). */
  faction2?: Faction;
  /** Medicina +N (603.6). */
  medicine?: number;
  /** Defender +N (603.3). */
  defend?: number;
  /** Alinhamento (203.3): ícone branco = bom, preto = mau. Sem valor = não registrado. */
  align?: 'good' | 'evil';
  /** Cargas com que o item entra em jogo. */
  charges?: number;
}

const C = (d: Partial<CardDef> & Pick<CardDef, 'id' | 'name' | 'type' | 'level' | 'classes' | 'typeline' | 'text'>): CardDef => ({
  atk: [],
  ac: 0,
  skill: 0,
  hp: 0,
  traits: [],
  ...d,
});

export const CARDS: Record<string, CardDef> = {};
const add = (d: CardDef) => {
  CARDS[d.id] = d;
};

// ---------- Forjas Anãs (Memoriam) ----------
add(C({ id: '030', name: 'Dress', type: 'character', level: 1, classes: ['cleric'], faction: 'forges', atk: [1], ac: 12, skill: 2, hp: 1,
  traits: ['Dwarf', 'Cantor'], typeline: 'Personagem — Anão Cantor',
  text: 'Seus personagens das Forjas nesta fileira ganham +3 de CA enquanto tiverem um ou mais ferimentos.' }));
add(C({ id: '031', name: 'Frenzy', type: 'character', level: 4, classes: ['fighter'], faction: 'forges', atk: [4, 2], ac: 15, skill: 6, hp: 2,
  traits: ['Dwarf', 'Barbarian'], typeline: 'Personagem — Anão Bárbaro',
  text: 'Reação: depois que Frenzy sofrer ferimentos, ele ganha +6 de ATK e seus golpes corpo a corpo causam um ferimento a mais neste turno.' }));
add(C({ id: '035', name: 'Hazahk of Shadow', type: 'character', level: 3, classes: ['fighter'], faction: 'forges', atk: [3, 3], ac: 14, skill: 3, hp: 2,
  traits: ['Dwarf', 'Barbarian'], typeline: 'Personagem — Anão Bárbaro', dualWield: true,
  text: 'Duas Armas (pode equipar uma segunda Arma no lugar de um Escudo). Hazahk e os personagens adjacentes ganham +5 de ATK enquanto estiverem feridos.' }));
add(C({ id: '036', name: 'Hrun Instigator', type: 'character', level: 2, classes: ['fighter'], faction: 'forges', atk: [2], ac: 14, skill: 4, hp: 1,
  traits: ['Dwarf', 'Barbarian'], typeline: 'Personagem — Anão Bárbaro',
  text: 'Ordem Limitada: escolha um personagem inimigo a até uma fileira. Ele faz um golpe corpo a corpo. Depois, Hrun faz um golpe corpo a corpo com vantagem (rola dois dados e fica com o melhor).' }));
add(C({ id: '038', name: 'Memoriam', type: 'character', level: 5, classes: ['cleric'], faction: 'forges', atk: [7], ac: 15, skill: 9, hp: 3,
  traits: ['Dwarf', 'Scholar'], typeline: 'Personagem Warlord — Anã Estudiosa', warlord: true,
  text: 'Ordem Limitada: escolha um personagem seu das Forjas, não atordoado, na primeira fileira. Cure e prepare esse personagem.' }));
add(C({ id: '042', name: 'Salvage', type: 'character', level: 3, classes: ['cleric'], faction: 'forges', atk: [5], ac: 14, skill: 5, hp: 2,
  traits: ['Dwarf'], typeline: 'Personagem — Anão',
  text: 'Reação Limitada: antes de um personagem das Forjas morrer, devolva à mão do dono uma Armadura, Escudo ou Arma equipada nele.' }));
add(C({ id: '045', name: 'Sunforge Smith', type: 'character', level: 2, classes: ['cleric'], faction: 'forges', atk: [2], ac: 12, skill: 4, hp: 1,
  traits: ['Dwarf', 'Smith'], typeline: 'Personagem — Anão Ferreiro',
  text: 'Ordem de Gasto: escolha um personagem seu das Forjas que esteja ferido. Ele deixa de estar atordoado, ou faz um golpe corpo a corpo de +2.' }));
add(C({ id: '046', name: 'Tinker', type: 'character', level: 2, classes: ['wizard'], faction: 'forges', atk: [2], ac: 13, skill: 2, hp: 1,
  traits: ['Dwarf'], typeline: 'Personagem — Anão',
  text: 'Tinker pode equipar itens de qualquer classe e conta +1 de nível para equipá-los.' }));
add(C({ id: '047', name: 'Tunnel Vanguard', type: 'character', level: 1, classes: ['fighter'], faction: 'forges', atk: [0], ac: 8, skill: 0, hp: 1,
  traits: ['Dwarf'], typeline: 'Personagem — Anão',
  text: 'Os personagens das Forjas adjacentes ganham +1 de PV.' }));
add(C({ id: '165', name: 'Divine Respite', type: 'action', level: 4, classes: ['cleric'], typeline: 'Ação',
  text: 'Ordem de Rolagem: escolha outro personagem seu. 1–9: tira o atordoamento. 10–19: prepara. 20: prepara e ele ganha +4 de ATK e CA neste turno.' }));
add(C({ id: '170', name: 'Gift From Above', type: 'action', level: 3, classes: ['cleric'], typeline: 'Ação',
  text: 'Ordem: o personagem escolhido ganha bônus de ATK e de CA igual ao nível de quem usa esta carta, neste turno.' }));
add(C({ id: '171', name: 'Holy Might', type: 'action', level: 4, classes: ['cleric'], typeline: 'Ação',
  text: 'Ordem: escolha um personagem. Ele ganha, à sua escolha, +3 de ATK ou +3 de CA neste turno. Cure esse personagem (tire um ferimento).' }));
add(C({ id: '177', name: 'Quick Strength', type: 'action', level: 1, classes: ['cleric'], typeline: 'Ação',
  text: 'Reação: antes de um personagem a até duas fileiras rolar um golpe corpo a corpo, ele ganha bônus de ATK igual ao nível de quem usa esta carta, neste turno.' }));
add(C({ id: '263', name: 'Well Supplied', type: 'action', level: 5, classes: ['classless'], typeline: 'Ação',
  text: 'Ordem de Gasto: revele as 10 cartas do topo do seu baralho. Cada personagem seu pode equipar um item revelado que possa equipar. Depois embaralhe.' }));
add(C({ id: '269', name: "Hod's Legacy", type: 'item', level: 7, classes: ['cleric'], typeline: 'Item — Arma Cajado', traits: ['Weapon', 'Staff'], unique: true,
  text: 'Único. Ordem de Gasto: gaste o Legado de Hod para preparar um personagem de nível menor, não atordoado, da mesma facção. Ordem: gaste o Legado de Hod para tirar o atordoamento de um personagem de nível menor da mesma facção.' }));
add(C({ id: '282', name: "Bruntor's Helm", type: 'item', level: 5, classes: ['fighter'], ac: 1, hpBonus: 1, typeline: 'Item — Elmo', traits: ['Helm'],
  text: '+1 de PV.' }));
add(C({ id: '299', name: 'War Horse', type: 'item', level: 4, classes: ['fighter'], atk: [1], typeline: 'Item — Montaria', traits: ['Steed'],
  text: 'Ordem: gaste o Cavalo de Guerra para avançar uma fileira. Ordem: gaste o Cavalo de Guerra para ganhar +2 de ATK neste turno.' }));
add(C({ id: '339', name: 'Shield of Spurning', type: 'item', level: 7, classes: ['fighter', 'cleric'], ac: 3, typeline: 'Item — Escudo', traits: ['Shield'],
  text: 'Reação: depois que um personagem fizer um golpe corpo a corpo contra este personagem, gaste o Escudo para fazer o atacante recuar uma fileira.' }));
add(C({ id: '346', name: 'Hunting Staff', type: 'item', level: 5, classes: ['classless'], atk: [1], typeline: 'Item — Arma Cajado', traits: ['Weapon', 'Staff'],
  text: 'Ordem: gaste o Cajado de Caça e escolha um personagem adjacente. Ele avança uma fileira.' }));
add(C({ id: '351', name: 'Strongarm Stout', type: 'item', level: 4, classes: ['classless'], typeline: 'Item — Poção', traits: ['Potion'],
  text: 'Ordem de Destruir: cada jogador compra uma carta. Neste turno, este personagem ganha +2 de ATK e +1 de PV por carta comprada assim.' }));

// ---------- Legiões Nothrog (Vactus) ----------
add(C({ id: '133', name: "Ac'Vuk", type: 'character', level: 1, classes: ['fighter'], faction: 'nothrog', atk: [7], ac: 9, skill: 0, hp: 1,
  traits: ['Orc'], typeline: 'Personagem — Orc',
  text: 'No fim do turno, se Ac\'Vuk não tiver ferido um personagem inimigo neste turno, ele morre.' }));
add(C({ id: '135', name: 'Catapult Crew', type: 'character', level: 3, classes: ['classless'], faction: 'nothrog', atk: [0], ac: 10, skill: 1, hp: 1,
  traits: ['Siege'], typeline: 'Personagem — Cerco', unarmed: true,
  text: 'Desarmado (não pode equipar itens). Ordem de Gasto: faça um golpe à distância de +5 que pode mirar uma fileira a mais longe.' }));
add(C({ id: '136', name: "Doo'run", type: 'character', level: 3, classes: ['fighter'], faction: 'nothrog', atk: [5, 3], ac: 11, skill: 4, hp: 2,
  traits: ['Elf', 'Orc', 'Barbarian'], typeline: 'Personagem — Elfo Orc Bárbaro',
  text: 'Reação Limitada: antes de Doo\'run sofrer ferimentos, ele faz um golpe corpo a corpo.' }));
add(C({ id: '141', name: 'Joleg', type: 'character', level: 1, classes: ['rogue'], faction: 'nothrog', atk: [0], ac: 12, skill: 3, hp: 1, fire: true,
  traits: ['Goblin', 'Scout'], typeline: 'Personagem — Goblin Batedor',
  text: 'Os personagens Nothrog adjacentes ganham +2 de ATK.' }));
add(C({ id: '143', name: "Kraig'dem", type: 'character', level: 3, classes: ['wizard'], faction: 'nothrog', atk: [6, 0], ac: 14, skill: 4, hp: 2,
  traits: ['Troll', 'Shaman'], typeline: 'Personagem — Troll Xamã',
  text: 'Ordem: gaste um personagem seu adjacente para fazer um golpe à distância de +4.' }));
add(C({ id: '144', name: "'Mad' Pat Carrik", type: 'character', level: 2, classes: ['fighter'], faction: 'nothrog', atk: [3], ac: 10, skill: 2, hp: 1,
  traits: ['Giant', 'Monster', 'Orc', 'Ranger'], typeline: 'Personagem — Gigante Monstro Orc Patrulheiro',
  text: '\'Mad\' Pat Carrik causa um ferimento a mais com golpes corpo a corpo.' }));
add(C({ id: '145', name: 'Makusog Steelhorn', type: 'character', level: 4, classes: ['fighter'], faction: 'nothrog', atk: [8], ac: 12, skill: 3, hp: 2,
  traits: ['Siege', 'Beast'], typeline: 'Personagem — Cerco Fera',
  text: 'Personagens de Cerco adjacentes ganham +2 nas rolagens de golpe. Ordem Limitada: um personagem de Cerco seu avança uma fileira.' }));
add(C({ id: '149', name: 'Novice Pyro', type: 'character', level: 2, classes: ['wizard'], faction: 'nothrog', atk: [2], ac: 13, skill: 4, hp: 1, fire: true,
  traits: ['Orc', 'Shaman'], typeline: 'Personagem — Orc Xamã',
  text: 'Ordem de Gasto: faça um golpe à distância de +2.' }));
add(C({ id: '153', name: 'The Mighty Mugg', type: 'character', level: 4, classes: ['fighter'], faction: 'nothrog', atk: [13], ac: 11, skill: 1, hp: 3,
  traits: ['Siege', 'Giant'], typeline: 'Personagem — Cerco Gigante',
  text: 'Ordem Limitada: escolha um personagem seu adjacente de nível igual ou menor. Ele avança até duas fileiras, sofre um ferimento e depois pode fazer um golpe corpo a corpo.' }));
add(C({ id: '154', name: "Vactus, Spirit's Champion", type: 'character', level: 5, classes: ['fighter'], faction: 'nothrog', atk: [8, 6, 6], ac: 14, skill: 6, hp: 4,
  traits: ['Orc', 'Barbarian'], typeline: 'Personagem Warlord — Orc Bárbaro', warlord: true,
  text: 'Ordem Limitada: avance uma fileira.' }));
add(C({ id: '186', name: 'Cleave', type: 'action', level: 3, classes: ['fighter'], typeline: 'Ação',
  text: 'Reação: antes deste personagem rolar um golpe corpo a corpo, o golpe causa um ferimento a mais.' }));
add(C({ id: '190', name: 'Heroic Confrontation', type: 'action', level: 4, classes: ['fighter'], typeline: 'Ação',
  text: 'Ordem: faça um golpe corpo a corpo que causa um ferimento a mais contra personagens de nível maior.' }));
add(C({ id: '194', name: 'Prime Positioning', type: 'action', level: 3, classes: ['fighter'], typeline: 'Ação — Tática',
  text: 'Ordem de Rolagem: 1–9: avance uma fileira. 10–19: ganha +5 de ATK neste turno e avança uma fileira. 20: ganha +5 de ATK, avança uma fileira e faz um golpe corpo a corpo de +15.' }));
add(C({ id: '195', name: 'Steady Grip', type: 'action', level: 1, classes: ['fighter'], typeline: 'Ação',
  text: 'Ordem: este personagem ganha +2 de ATK e Golpe Certeiro neste turno (seus golpes não podem ser cancelados nem desviados).' }));
add(C({ id: '240', name: 'Arcane Approach', type: 'action', level: 2, classes: ['wizard', 'fighter'], typeline: 'Ação — Arcana',
  text: 'Ordem: se este personagem for mago, o personagem escolhido avança uma fileira. Se for guerreiro, faz um golpe corpo a corpo de +3.' }));
add(C({ id: '247', name: 'Pounce', type: 'action', level: 3, classes: ['rogue', 'fighter'], typeline: 'Ação — Física',
  text: 'Ordem: avance uma fileira. Reação de Gasto: depois que um personagem errar um golpe corpo a corpo, cause um ferimento nele.' }));
add(C({ id: '279', name: 'Bardiche', type: 'item', level: 6, classes: ['fighter'], atk: [5], ac: 2, typeline: 'Item — Arma Haste Escudo Manopla',
  traits: ['Weapon', 'Polearm', 'Shield', 'Gauntlet'], text: 'Sem texto de regra: +5 de ATK e +2 de CA.' }));
add(C({ id: '288', name: 'Griffon of Andover', type: 'item', level: 5, classes: ['fighter'], atk: [1], ac: 1, typeline: 'Item — Montaria', traits: ['Steed'],
  text: 'Ordem Limitada: gaste o Grifo para avançar ou recuar uma fileira. Os inimigos não podem reagir a esta ação.' }));
add(C({ id: '290', name: 'Myerdeth Mare', type: 'item', level: 6, classes: ['fighter'], atk: [3], typeline: 'Item — Montaria', traits: ['Steed'],
  text: 'Ordem Limitada: gaste a Égua para fazer um golpe corpo a corpo de +3 que só pode mirar personagens de nível menor. Ordem: gaste a Égua para avançar uma fileira.' }));
add(C({ id: '291', name: "Nothrog S'sike", type: 'item', level: 2, classes: ['fighter'], atk: [1], typeline: 'Item — Arma Haste Escudo Tesouro',
  traits: ['Weapon', 'Polearm', 'Shield', 'Treasure'],
  text: 'Reação: depois que um inimigo chegar a até uma fileira deste personagem, gaste a S\'sike para fazer um golpe corpo a corpo contra ele.' }));

// ---------- Império Deveren (Tancred) ----------
add(C({ id: '002', name: 'Ambitious Squire', type: 'character', level: 1, classes: ['fighter'], faction: 'deverenian', atk: [2], ac: 12, skill: 0, hp: 1,
  traits: ['Human'], typeline: 'Personagem — Humano',
  text: 'Ganha +2 de ATK e +2 de CA para cada personagem Deveren adjacente de nível maior.' }));
add(C({ id: '005', name: 'Auréliane', type: 'character', level: 1, classes: ['cleric'], faction: 'deverenian', atk: [0], ac: 11, skill: 2, hp: 1,
  traits: ['Human'], typeline: 'Personagem — Humana',
  text: 'Ordem de Gasto: cure (tire um ferimento de) um personagem Deveren adjacente de nível maior.' }));
add(C({ id: '006', name: 'Church Enforcer Tancred', type: 'character', level: 5, classes: ['fighter'], faction: 'deverenian', atk: [9, 7], ac: 15, skill: 7, hp: 4,
  traits: ['Human', 'Knight'], typeline: 'Personagem Warlord — Humano Cavaleiro', warlord: true,
  text: 'Ordem Limitada: um personagem seu faz um golpe corpo a corpo que causa um ferimento a mais contra personagens de nível igual ou menor que o dele.' }));
add(C({ id: '007', name: 'Church Inquisitor', type: 'character', level: 2, classes: ['fighter'], faction: 'deverenian', atk: [3], ac: 13, skill: 3, hp: 2, fire: true,
  traits: ['Human', 'Knight'], typeline: 'Personagem — Humano Cavaleiro', text: 'Sem texto de regra.' }));
add(C({ id: '011', name: 'Ghed Bane', type: 'character', level: 4, classes: ['fighter'], faction: 'deverenian', atk: [2, 2, 2], ac: 8, skill: 2, hp: 2, planar: true,
  traits: ['Stormwraith', 'Paladin'], typeline: 'Personagem — Espectro da Tempestade Paladino',
  text: 'Planar (rolagens ímpares de golpe contra ele erram). Personagens inimigos de nível menor a até uma fileira sofrem −2 de ATK e de CA. Ordem Limitada: avance uma fileira.' }));
add(C({ id: '012', name: 'Ghed Daucet', type: 'character', level: 4, classes: ['fighter'], faction: 'deverenian', atk: [7, 3], ac: 5, skill: 5, hp: 3, planar: true,
  traits: ['Stormwraith'], typeline: 'Personagem — Espectro da Tempestade',
  text: 'Planar (rolagens ímpares de golpe contra ele erram). Reação Limitada: depois que um personagem a até uma fileira atacar, se o ATK dele for menor que o nível de Daucet (4), atordoe esse personagem.' }));
add(C({ id: '018', name: 'Sister Kiren', type: 'character', level: 3, classes: ['cleric'], faction: 'deverenian', atk: [3], ac: 15, skill: 5, hp: 2,
  traits: ['Human', 'Seer'], typeline: 'Personagem — Humana Vidente',
  text: 'Ordem Limitada: um personagem Deveren seu de nível maior viaja (avança ou recua uma fileira).' }));
add(C({ id: '020', name: 'Squire Fendric', type: 'character', level: 2, classes: ['fighter'], faction: 'deverenian', atk: [3], ac: 14, skill: 2, hp: 1,
  traits: ['Human'], typeline: 'Personagem — Humano',
  text: 'Ordem Limitada: gaste um personagem desta fileira para avançar uma fileira. Se Fendric se mover, ele pode fazer um golpe corpo a corpo.' }));
add(C({ id: '023', name: 'Taumar the Protector', type: 'character', level: 3, classes: ['wizard'], faction: 'deverenian', atk: [2], ac: 13, skill: 7, hp: 1,
  traits: ['Human'], typeline: 'Personagem — Humano',
  text: 'Cada guerreiro Deveren na fileira da frente de Taumar ganha +2 de CA e de perícia.' }));
add(C({ id: '187', name: 'Crush', type: 'action', level: 2, classes: ['fighter'], typeline: 'Ação',
  text: 'Reação: antes deste personagem rolar um golpe corpo a corpo, ganha +5 de ATK no golpe. Se acertar, destrua um item equipado no alvo.' }));
add(C({ id: '191', name: 'I Have Your Back', type: 'action', level: 1, classes: ['fighter'], typeline: 'Ação',
  text: 'Reação: depois que outro personagem desta fileira for alvo de um golpe, desvie o golpe para este personagem.' }));
add(C({ id: '251', name: 'Another Tavern Brawl', type: 'action', level: 1, classes: ['classless'], typeline: 'Ação',
  text: 'Ordem: o oponente escolhe um personagem dele, que faz um golpe corpo a corpo. Depois, este personagem faz um golpe corpo a corpo.' }));
add(C({ id: '252', name: 'Even the Odds', type: 'action', level: 4, classes: ['classless'], typeline: 'Ação',
  text: 'Ordem: ganha +1 de ATK e de CA por personagem inimigo a até uma fileira, neste turno. Com cinco ou mais, ganha também Proteção (não pode ser alvo de ações inimigas que não sejam golpe).' }));
add(C({ id: '281', name: 'Breastplate of Power', type: 'item', level: 7, classes: ['fighter'], atk: [2], ac: 3, unique: true, typeline: 'Item — Armadura Placa Tesouro',
  traits: ['Armor', 'Plate', 'Treasure'], text: 'Único. Os outros personagens desta fileira ganham +2 de ATK e de CA.' }));
add(C({ id: '292', name: 'Scale Mail', type: 'item', level: 5, classes: ['fighter'], ac: 3, typeline: 'Item — Armadura Malha', traits: ['Armor', 'Mail'],
  text: 'Este personagem ganha +2 de CA enquanto for alvo de um golpe à distância.' }));
add(C({ id: '349', name: 'Riding Horse', type: 'item', level: 3, classes: ['classless'], typeline: 'Item — Montaria', traits: ['Steed'],
  text: 'Ordem: gaste o Cavalo de Montaria para avançar uma fileira.' }));

// ---------- Guildas Mercenárias (Alrayn Gaunt) ----------
add(C({ id: '098', name: 'Alrayn Gaunt', type: 'character', level: 5, classes: ['rogue'], faction: 'mercenary', atk: [5, 3, 1], ac: 16, skill: 9, hp: 3,
  traits: ['Monster', 'Assassin'], typeline: 'Personagem Warlord — Monstro Assassino', warlord: true,
  text: 'Reação: depois que Alrayn Gaunt se mover, ele faz um golpe corpo a corpo.' }));
add(C({ id: '100', name: 'Balian', type: 'character', level: 2, classes: ['cleric'], faction: 'mercenary', atk: [1], ac: 11, skill: 2, hp: 1,
  traits: ['Elf', 'Zealot'], typeline: 'Personagem — Elfo Zelote',
  text: 'Os personagens Mercenários adjacentes ganham +2 de CA.' }));
add(C({ id: '103', name: 'Blitzer', type: 'character', level: 4, classes: ['fighter'], faction: 'mercenary', atk: [6, 6], ac: 16, skill: 4, hp: 3, unique: true, unarmed: true,
  traits: ['Reindeer', 'Monster'], typeline: 'Personagem — Rena Monstro',
  text: 'Único. Desarmado (não pode equipar itens). Os golpes corpo a corpo de Blitzer causam um ferimento a mais. Ordem de Gasto: faça um golpe corpo a corpo que pode mirar uma fileira a mais longe.' }));
add(C({ id: '104', name: 'Brine Fiend', type: 'character', level: 1, classes: ['classless'], faction: 'mercenary', atk: [0], ac: 8, skill: 0, hp: 2,
  traits: ['Monster'], typeline: 'Personagem — Monstro', text: 'Sem texto de regra.' }));
add(C({ id: '109', name: 'Flame Jester', type: 'character', level: 1, classes: ['rogue'], faction: 'mercenary', atk: [3], ac: 13, skill: 3, hp: 1, fire: true, ward: true, reserved: true,
  traits: ['Human', 'Cohort'], typeline: 'Personagem — Humano Comparsa',
  text: 'Reservado (não pode começar em jogo). Proteção (não pode ser alvo de ações inimigas que não sejam golpe).' }));
add(C({ id: '119', name: 'Shambling Horror', type: 'character', level: 2, classes: ['cleric'], faction: 'mercenary', atk: [3], ac: 11, skill: 0, hp: 1, reach: true,
  traits: ['Undead', 'Monster'], typeline: 'Personagem — Morto-vivo Monstro',
  text: 'Alcance (golpes corpo a corpo miram até duas fileiras). Os personagens mortos por ele são banidos em vez de ir para o descarte.' }));
add(C({ id: '121', name: 'Starbinder', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [2], ac: 14, skill: 5, hp: 1,
  traits: ['Human', 'Illusionist'], typeline: 'Personagem — Humano Ilusionista',
  text: 'Reação Limitada: depois que um personagem seu se mover, ele ganha, à sua escolha, +3 de ATK ou de CA neste turno.' }));
add(C({ id: '122', name: 'Stirges', type: 'character', level: 1, classes: ['rogue'], faction: 'mercenary', atk: [0], ac: 7, skill: 1, hp: 1, unarmed: true,
  traits: ['Monster'], typeline: 'Personagem — Monstro',
  text: 'Desarmado (não pode equipar itens). Reação Limitada: depois que Stirges acertar um golpe corpo a corpo, faz outro golpe corpo a corpo.' }));
add(C({ id: '129', name: 'Tunnel Worm', type: 'character', level: 1, classes: ['cleric'], faction: 'mercenary', atk: [3], ac: 10, skill: 0, hp: 1,
  traits: ['Monster'], typeline: 'Personagem — Monstro',
  text: 'Reação ao Matar (depois que ele matar alguém): mude um personagem seu desta fileira para outro lugar na fileira.' }));
add(C({ id: '130', name: 'Tyren Ruskin', type: 'character', level: 2, classes: ['cleric'], faction: 'mercenary', atk: [0], ac: 9, skill: 0, hp: 2,
  traits: ['Human'], typeline: 'Personagem — Humano',
  text: 'Reação de Gasto: antes de outro personagem desta fileira sofrer ferimentos, Tyren sofre um ferimento e o alvo sofre um a menos.' }));
add(C({ id: '198', name: "Assassin's Strike", type: 'action', level: 4, classes: ['rogue'], typeline: 'Ação',
  text: 'Reação: antes deste personagem rolar um golpe contra um personagem gasto, ganha vantagem (rola dois dados e fica com o melhor) e o golpe causa um ferimento a mais.' }));
add(C({ id: '201', name: 'Cunning Shot', type: 'action', level: 2, classes: ['rogue'], typeline: 'Ação',
  text: 'Ordem: faça um golpe à distância de +4 que não causa ferimentos. Se acertar, gaste o alvo e faça-o avançar uma fileira.' }));
add(C({ id: '204', name: 'Dupe', type: 'action', level: 4, classes: ['rogue'], typeline: 'Ação',
  text: 'Reação: depois que este personagem for alvo de um golpe corpo a corpo, mude-o de lugar na fileira: o golpe é falha crítica e o atacante precisa passar num teste de destreza (CD 8 + perícia deste personagem) ou não pode mais golpear corpo a corpo neste turno.' }));
add(C({ id: '210', name: 'Rapid Dash', type: 'action', level: 3, classes: ['rogue'], typeline: 'Ação',
  text: 'Ordem de Rolagem: 1–9: viaja (avança ou recua uma fileira). 10–19: viaja e dá mais uma ordem. 20: vai para a primeira fileira e ganha Furtividade +10 neste turno.' }));
add(C({ id: '212', name: 'Sneak Attack', type: 'action', level: 2, classes: ['rogue'], typeline: 'Ação',
  text: 'Ordem: faça um golpe corpo a corpo de +4 que só pode mirar um personagem gasto.' }));
add(C({ id: '214', name: 'Swift', type: 'action', level: 1, classes: ['rogue'], typeline: 'Ação',
  text: 'Ordem: viaje (avance ou recue uma fileira).' }));
add(C({ id: '303', name: 'Cloudracer', type: 'item', level: 6, classes: ['rogue'], typeline: 'Item — Montaria', traits: ['Steed'],
  text: 'Ordem: descarte uma carta para viajar (avançar ou recuar uma fileira). Ordem: gaste o Cloudracer para viajar.' }));
add(C({ id: '306', name: 'Gapfinder', type: 'item', level: 4, classes: ['rogue'], atk: [1], typeline: 'Item — Arma Adaga', traits: ['Weapon', 'Dagger'],
  text: 'Em golpes corpo a corpo contra personagens gastos, este personagem ganha +5 de ATK.' }));
add(C({ id: '309', name: 'Revenger', type: 'item', level: 6, classes: ['rogue'], atk: [2], typeline: 'Item — Arma Espada', traits: ['Weapon', 'Sword'],
  text: 'Este personagem ganha Duas Armas (pode equipar uma segunda Arma no lugar de um Escudo) e causa um ferimento a mais em golpes corpo a corpo enquanto tiver duas ou mais Armas.' }));

// ---------- Reinos Livres (Annetta Yscar), lista "Annetta is waiting" do warlorddb ----------
add(C({ id: '075', name: 'Annetta Yscar', type: 'character', level: 4, classes: ['cleric', 'rogue'], faction: 'freekingdoms', atk: [5, 2], ac: 15, skill: 8, hp: 3,
  traits: ['Lycanthrope'], typeline: 'Personagem Warlord — Licantropo', warlord: true,
  text: 'Ordem Limitada: um personagem seu ganha +3 de ATK e o traço Licantropo neste turno, e então faz um golpe corpo a corpo.' }));
add(C({ id: '074', name: 'Albrecht Novice', type: 'character', level: 1, classes: ['cleric'], faction: 'freekingdoms', atk: [0], ac: 12, skill: 2, hp: 1,
  traits: ['Human', 'Cantor'], typeline: 'Personagem — Humano Cantor',
  text: 'Reação de Entrada: os personagens adjacentes ganham +2 de ATK e CA neste turno.' }));
add(C({ id: '087', name: 'Keen Eared Sentry', type: 'character', level: 1, classes: ['rogue'], faction: 'freekingdoms', atk: [2], ac: 11, skill: 2, hp: 1,
  traits: ['Human', 'Scout'], typeline: 'Personagem — Humano Batedor', stealth: 9,
  text: 'Furtividade +9 (Reação Limitada: depois de ser alvo de um golpe, teste de Furtividade CD 20: cancela o golpe. Entrar na primeira fileira inimiga não está no jogo).' }));
add(C({ id: '088', name: 'Leonora', type: 'character', level: 1, classes: ['rogue'], faction: 'freekingdoms', atk: [0], ac: 12, skill: 1, hp: 1,
  traits: ['Lycanthrope'], typeline: 'Personagem — Licantropo',
  text: 'Ordem Limitada: Leonora ganha um golpe corpo a corpo extra (base +0) quando atacar neste turno.' }));
add(C({ id: '080', name: 'Crownland Strategist', type: 'character', level: 2, classes: ['rogue'], faction: 'freekingdoms', atk: [2], ac: 14, skill: 3, hp: 1,
  traits: ['Human', 'Tactician'], typeline: 'Personagem — Humano Tático',
  text: 'Ordem de Gastar: descarte a carta do topo do deck de um oponente. Faça um golpe à distância com bônus igual ao nível dessa carta.' }));
add(C({ id: '096', name: 'Yscarite Berserker', type: 'character', level: 2, classes: ['fighter'], faction: 'freekingdoms', atk: [5], ac: 13, skill: 2, hp: 1,
  traits: ['Lycanthrope', 'Barbarian'], typeline: 'Personagem — Licantropo Bárbaro', riposte: 7,
  text: 'Contra-ataque +7 (Reação Limitada: depois que um personagem fizer um golpe corpo a corpo contra este, teste de Contra-ataque CD 20: faça um golpe corpo a corpo contra ele. Este golpe não pode ser desviado).' }));
add(C({ id: '085', name: 'Huggins', type: 'character', level: 3, classes: ['fighter'], faction: 'freekingdoms', atk: [3, 3, 3], ac: 13, skill: 3, hp: 3,
  traits: ['Lycanthrope'], typeline: 'Personagem — Licantropo',
  text: 'Sem texto de regra: três golpes de +3 e 3 PV.' }));
add(C({ id: '091', name: 'Sanguicorn', type: 'character', level: 4, classes: ['rogue'], faction: 'freekingdoms', atk: [4, 1], ac: 15, skill: 5, hp: 2,
  traits: ['Monster'], typeline: 'Personagem — Monstro', unarmed: true,
  text: 'Desarmado (não equipa itens). Os golpes corpo a corpo do Sanguicorn causam um ferimento a mais se a rolagem for ímpar. Ordem Limitada: avance uma fileira.' }));
add(C({ id: '093', name: 'Sister Amanda', type: 'character', level: 4, classes: ['cleric'], faction: 'freekingdoms', atk: [5, 1], ac: 16, skill: 8, hp: 3,
  traits: ['Human', 'Bard', 'Cantor'], typeline: 'Personagem — Humana Barda Cantora', unique: true, entersAs: 5,
  text: 'Única. Sister Amanda entra em jogo como nível 5. Reação Limitada de Gastar: depois que um personagem dos Reinos Livres fizer uma Ordem de Gastar, prepare-o.' }));
add(C({ id: '079', name: 'Brightwing', type: 'character', level: 5, classes: ['cleric'], faction: 'freekingdoms', atk: [8, 4], ac: 15, skill: 9, hp: 3,
  traits: ['Dragon'], typeline: 'Personagem — Dragão', unique: true, unarmed: true,
  text: 'Única, Desarmado. Ordem Limitada: viaje. Ordem Limitada: cure um personagem seu; ele pode viajar.' }));
add(C({ id: '250', name: 'Wither', type: 'action', level: 2, classes: ['cleric', 'rogue'], typeline: 'Ação — Necrótica',
  text: 'Ordem: faça um golpe corpo a corpo que não causa ferimentos. Se acertar, o alvo sofre −3 níveis neste turno (nível 0 ou menos morre).' }));
add(C({ id: '181', name: 'Shield Rune', type: 'action', level: 4, classes: ['cleric'], typeline: 'Ação',
  text: 'Ordem: equipe um Escudo Simples (ficha) num personagem seu (item de nível 1 sem classe: "Reação de Destruir: antes de sofrer ferimentos, reduza em um"). Reação de Gastar: depois que um personagem for alvo de um golpe à distância, cancele o golpe.' }));
add(C({ id: '176', name: 'Quick Shielding', type: 'action', level: 1, classes: ['cleric'], typeline: 'Ação',
  text: 'Reação: depois que um personagem a até duas fileiras for alvo de um golpe, ele ganha bônus de CA igual ao nível de quem usa esta carta neste turno.' }));
add(C({ id: '175', name: 'Pious Rebuke', type: 'action', level: 3, classes: ['cleric'], typeline: 'Ação — Radiante',
  text: 'Reação de Gastar: antes de um inimigo fazer um golpe corpo a corpo, ele faz um teste de vontade (CD 10 + perícia de quem usa). Se falhar, o golpe é cancelado e ele golpeia um personagem do próprio exército.' }));
add(C({ id: '168', name: 'Fateshift', type: 'action', level: 3, classes: ['cleric'], typeline: 'Ação',
  text: 'Reação de Gastar: antes de um personagem sofrer ferimentos, revele a carta do topo do seu deck: reduza os ferimentos em um, e ele ganha bônus de CA igual ao nível da carta revelada neste turno.' }));
add(C({ id: '169', name: 'Final Blessing', type: 'action', level: 2, classes: ['cleric'], typeline: 'Ação',
  text: 'Reação: depois que um personagem pagar uma ação para pegar cartas de uma pilha de descarte, cancele-a e fira-o. Reação: antes de um personagem sofrer ferimentos, ele ganha +1 PV neste turno.' }));
add(C({ id: '243', name: 'Dissolve', type: 'action', level: 2, classes: ['cleric', 'wizard'], typeline: 'Ação — Arcana',
  text: 'Ordem de Gastar: destrua um item a até duas fileiras com nível menor que o nível de quem usa +5.' }));
add(C({ id: '242', name: 'Curse of Greed', type: 'action', level: 4, classes: ['cleric', 'rogue'], typeline: 'Ação',
  text: 'Reação: depois que um personagem pagar uma ação para comprar ou pegar carta do próprio deck, cancele-a e fira-o. Ordem de Gastar: fira este personagem para comprar uma carta.' }));
add(C({ id: '265', name: "Balian's Helm", type: 'item', level: 5, classes: ['cleric'], ac: 2, typeline: 'Item — Elmo', traits: ['Helm'],
  text: 'Os personagens adjacentes ganham +2 de CA.' }));
add(C({ id: '305', name: 'Fatestring Bow', type: 'item', level: 5, classes: ['rogue'], typeline: 'Item — Arco', traits: ['Bow'],
  text: 'Ordem: gaste o Fatestring Bow: descarte a carta do topo do deck de um oponente e faça um golpe à distância com bônus igual ao nível dela.' }));
add(C({ id: '274', name: 'Shillelagh', type: 'item', level: 2, classes: ['cleric'], typeline: 'Item — Arma Clava', traits: ['Weapon', 'Club'],
  text: 'Este personagem ganha bônus de ATK igual à metade da perícia dele, arredondada para cima.' }));
// Ficha criada pelo Shield Rune (703): some quando sai de jogo, não vai para o descarte.
add(C({ id: 'T01', name: 'Escudo Simples', type: 'item', level: 1, classes: ['classless'], typeline: 'Item — Escudo (ficha)', traits: ['Shield'], token: true,
  text: 'Ficha do Shield Rune. Reação de Destruir: antes deste personagem sofrer ferimentos, reduza-os em um.' }));
// Ficha padrão Armadilha (703.9.1): item de nível 1, sem classe; some ao sair de jogo.
add(C({ id: 'TKTR', name: 'Armadilha', type: 'item', level: 1, classes: ['classless'], typeline: 'Item — Armadilha (ficha)', traits: ['Trap'], token: true, img: 'T01',
  text: 'Ficha de Armadilha. Reação de Destruir: depois que um personagem mirar este personagem com um golpe, o alvo deve passar num teste de reflexos (CD 10) ou sofre um ferimento.' }));

// ---------- Guildas Mercenárias (Commander Retsov), lista "Russel - 2026 Saga Worlds" (Top 8) do warlorddb ----------
add(C({ id: '106', name: 'Commander Retsov', type: 'character', level: 5, classes: ['fighter'], faction: 'mercenary', atk: [8, 0], ac: 15, skill: 8, hp: 3, fire: true,
  traits: ['Human', 'Knight'], typeline: 'Personagem Warlord — Humano Cavaleiro', warlord: true,
  text: 'Seus Dragões não sofrem penalidade de lealdade. Ordem Limitada: descarte uma carta: ponha em jogo, ao lado do Commander Retsov, um personagem da sua mão de nível igual ou menor.' }));
add(C({ id: '014', name: 'Kingslayer', type: 'character', level: 5, classes: ['wizard'], faction: 'deverenian', atk: [8], ac: 17, skill: 8, hp: 3, fire: true,
  traits: ['Dragon'], typeline: 'Personagem — Dragão', unique: true, unarmed: true,
  text: 'Única, Sobrecarregado, Desarmado. Ordem Limitada: viaje. Ordem Limitada: um personagem Sobrecarregado (3 ou mais itens) a até uma fileira fica gasto ou pronto.' }));
add(C({ id: '029', name: 'Darkwatcher', type: 'character', level: 5, classes: ['cleric'], faction: 'forges', atk: [7, 0], ac: 14, skill: 7, hp: 3, fire: true,
  traits: ['Dragon'], typeline: 'Personagem — Dragão', unique: true,
  text: 'Única. Pode equipar itens de guerreiro. Ordem Limitada: viaje. Ordem Limitada: prepare um item.' }));
add(C({ id: '050', name: 'Ashveil', type: 'character', level: 5, classes: ['wizard'], faction: 'elves', atk: [6, 6], ac: 16, skill: 12, hp: 3,
  traits: ['Dragon'], typeline: 'Personagem — Dragão', unique: true, unarmed: true,
  text: 'Única, Desarmado. Ordem Limitada: viaje. Ordem Limitada: um personagem seu ganha para sempre "Reação de Morte: prepare Ashveil".' }));
add(C({ id: '107', name: 'Dreadfang', type: 'character', level: 5, classes: ['wizard'], faction: 'mercenary', atk: [7, 5], ac: 17, skill: 10, hp: 3,
  traits: ['Dragon'], typeline: 'Personagem — Dragão', unique: true, unarmed: true,
  text: 'Única, Desarmado. Ordem Limitada: viaje. Reação: depois que o Dreadfang acertar um golpe corpo a corpo, o alvo faz um teste de veneno (CD 16) ou sofre um ferimento.' }));
add(C({ id: '113', name: 'Master Dresden', type: 'character', level: 4, classes: ['rogue', 'wizard'], faction: 'mercenary', atk: [5, 5], ac: 15, skill: 8, hp: 2, charisma: 0, scribe: 0,
  traits: ['Human', 'Scholar'], typeline: 'Personagem — Humano Erudito',
  text: 'Carisma +0, Escriba +0. Reação Limitada: depois que um personagem seu se mover, um inimigo faz teste de vontade (CD 15) ou fica gasto. Com Warlord Mercenário, duas vezes por turno.' }));
add(C({ id: '115', name: 'Oracle of Kavara', type: 'character', level: 3, classes: ['cleric'], faction: 'mercenary', atk: [3], ac: 11, skill: 5, hp: 2,
  traits: ['Human', 'Seer'], typeline: 'Personagem — Humano Vidente',
  text: 'Ordem de Gastar: descarte uma carta: Vistorie (olhe as 2 do topo do deck e ponha cada uma no topo ou no fundo). Compre uma carta.' }));
add(C({ id: '125', name: 'Swiftcloud', type: 'character', level: 5, classes: ['wizard'], faction: 'mercenary', atk: [8, 6], ac: 16, skill: 10, hp: 3,
  traits: ['Dragon'], typeline: 'Personagem — Dragão', unique: true, unarmed: true,
  text: 'Única, Desarmado. Ordem Limitada: viaje. Ordem Limitada: ponha em jogo um personagem da sua mão sem penalidade de lealdade; se for Mercenário, ele pode entrar uma fileira mais à frente.' }));
add(C({ id: '127', name: 'Thunic Yeti', type: 'character', level: 4, classes: ['fighter'], faction: 'mercenary', atk: [5, 5], ac: 13, skill: 5, hp: 3,
  traits: ['Monster', 'Barbarian'], typeline: 'Personagem — Monstro Bárbaro',
  text: 'Reação de Matar: os personagens que estavam ao lado do morto fazem teste de fortitude (CD 18) ou ficam gastos.' }));
add(C({ id: '180', name: 'Sacrifice', type: 'action', level: 1, classes: ['cleric'], typeline: 'Ação',
  text: 'Reação: antes de um personagem seu sofrer ferimentos, quem usa esta carta sofre um ferimento: reduza em um os ferimentos do alvo.' }));
add(C({ id: '246', name: 'Lights of Revealing Sword', type: 'action', level: 3, classes: ['wizard', 'fighter'], typeline: 'Ação',
  text: 'Ordem: revele as 10 cartas do topo do deck, ponha uma Arma revelada na mão e embaralhe. Ou Ordem: um personagem ganha +5 de ATK neste turno.' }));
add(C({ id: '255', name: 'Meet at the Inn!', type: 'action', level: 1, classes: ['classless'], typeline: 'Ação',
  text: 'Ordem: cada jogador pode comprar uma carta. Você pode comprar mais uma.' }));
add(C({ id: '280', name: 'Blade of Antiquity', type: 'item', level: 9, classes: ['fighter'], atk: [5], ac: 2, skill: 5, hpBonus: 1, typeline: 'Item — Arma Espada', traits: ['Weapon', 'Sword'], powerattack: 5, charisma: 5,
  text: 'Carisma +5, Ataque Poderoso +5. +5 de perícia, +1 PV. Ganha um golpe corpo a corpo extra (base +5) ao atacar.' }));
add(C({ id: '295', name: 'Steelforge Regalia', type: 'item', level: 8, classes: ['fighter'], atk: [2], ac: 4, typeline: 'Item — Armadura Manopla Elmo Escudo', traits: ['Armor', 'Gauntlet', 'Helm', 'Shield'], unique: true,
  text: 'Única. Reação de Matar, duas vezes por turno: faça um golpe corpo a corpo.' }));
add(C({ id: '338', name: 'Rockarm', type: 'item', level: 5, classes: ['cleric', 'fighter'], atk: [1], typeline: 'Item',
  text: 'Reação: antes deste personagem fazer um golpe corpo a corpo, gaste o Rockarm: o golpe causa um ferimento a mais.' }));
add(C({ id: '344', name: 'Ardian Greathawk', type: 'item', level: 6, classes: ['classless'], ac: 1, skill: 3, typeline: 'Item — Familiar', traits: ['Familiar'],
  text: '+3 de perícia. Reação: depois que um inimigo se mover, gaste o Ardian Greathawk: viaje.' }));
add(C({ id: '347', name: 'Medical Kit', type: 'item', level: 6, classes: ['classless'], typeline: 'Item — Ferramenta', traits: ['Tool'],
  text: 'Medicina +5 (Ordem Limitada: um personagem ferido desta fileira, teste de Medicina CD 20: remova um ferimento).' }));
add(C({ id: '350', name: 'Storm Shard', type: 'item', level: 7, classes: ['classless'], typeline: 'Item', epic: true,
  text: 'Épica (uma cópia por deck). Ordem: prepare cada Warlord seu e compre uma carta para cada um preparado. Bana o Storm Shard. Ninguém reage a esta ação.' }));

// ---------- Ramos Élficos: Lord Barrow (deck "Eu conjuro mísseis mágicos", warlorddb, pedido do primo) ----------
add(C({ id: '061', name: 'Lord Barrow', type: 'character', level: 5, classes: ['wizard'], faction: 'elves', atk: [5], ac: 13, skill: 9, hp: 3, warlord: true, scribe: 5,
  traits: ['Elf', 'Warlock'], typeline: 'Warlord Personagem — Elfo Bruxo',
  text: 'Escriba +5. Uma vez por turno, Lord Barrow pode lançar uma magia de mago de nível 1 ou 2 do seu descarte; depois, bana essa magia. Reação: depois que Lord Barrow lançar uma magia, faça um golpe à distância de +0.' }));
add(C({ id: '054', name: 'Corpse Crowd', type: 'character', level: 1, classes: ['classless'], faction: 'elves', atk: [3], ac: 9, skill: 0, hp: 1,
  traits: ['Undead'], typeline: 'Personagem — Morto-vivo',
  text: 'Reação de Morte: cada personagem adjacente chamado Corpse Crowd ganha +3 de ATK e +1 de PV para sempre.' }));
add(C({ id: '057', name: 'Graveyard Librarian', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [1], ac: 13, skill: 5, hp: 1,
  traits: ['Undead', 'Elf', 'Scholar'], typeline: 'Personagem — Elfo Morto-vivo Erudito',
  text: 'Ordem de Gastar: faça um golpe à distância de +3. Se o golpe for matar o alvo, bana-o em vez disso.' }));
add(C({ id: '052', name: 'Callow Rowan', type: 'character', level: 4, classes: ['wizard'], faction: 'elves', atk: [4, 0], ac: 14, skill: 7, hp: 2,
  traits: ['Elf', 'Summoner'], typeline: 'Personagem — Elfo Invocador',
  text: 'Reação Limitada: antes de um personagem seu morrer, ponha um personagem da mão em jogo. Você pode fazê-lo entrar uma fileira à frente.' }));
add(C({ id: '053', name: 'Ciane', type: 'character', level: 1, classes: ['fighter'], faction: 'elves', atk: [1], ac: 11, skill: 1, hp: 1,
  traits: ['Elf'], typeline: 'Personagem — Elfo',
  text: 'Reação: antes de Ciane rolar um golpe corpo a corpo, ele ganha +5 de ATK no golpe e o golpe causa um ferimento a mais. Depois do golpe, Ciane sofre um ferimento.' }));
add(C({ id: '062', name: "Lord's Assailant", type: 'character', level: 3, classes: ['rogue'], faction: 'elves', atk: [5, 3], ac: 13, skill: 5, hp: 2,
  traits: ['Elf', 'Assassin'], typeline: 'Personagem — Elfo Assassino',
  text: 'Reação: depois que um mago seu lançar uma magia, viaje (avance ou recue uma fileira).' }));
add(C({ id: '066', name: 'Skitterleap', type: 'character', level: 4, classes: ['cleric', 'wizard'], faction: 'elves', atk: [6, 4], ac: 15, skill: 7, hp: 2, reach: true,
  traits: ['Elf', 'Seer', 'Warlock'], typeline: 'Personagem — Elfo Vidente Bruxo',
  text: 'Alcance, Prestidigitação +5. As magias de Skitterleap causam um ferimento a mais em personagens gastos. Reação: depois que um personagem seu morrer, gaste um personagem de nível menor a até duas fileiras.' }));
add(C({ id: '068', name: 'Tresven', type: 'character', level: 2, classes: ['rogue'], faction: 'elves', atk: [3], ac: 12, skill: 4, hp: 1,
  traits: ['Elf', 'Scout'], typeline: 'Personagem — Elfo Batedor',
  text: 'Reação de Entrada: faça um golpe à distância de +4 que só pode mirar um personagem gasto. Ordem de Gastar: faça um golpe à distância de +1.' }));
add(C({ id: '071', name: 'Veera and Bones', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [0], ac: 11, skill: 3, hp: 1,
  traits: ['Elf', 'Undead', 'Beast'], typeline: 'Personagem — Elfo Morto-vivo Fera',
  text: 'Reação de Entrada: cada oponente descarta uma carta. Reação de Morte: cada oponente descarta uma carta. Bana Veera and Bones.' }));
add(C({ id: '319', name: 'Bloodsteed', type: 'item', level: 4, classes: ['wizard'], typeline: 'Item — Montaria', traits: ['Steed'],
  text: 'Ordem: gaste o Bloodsteed: viaje (avance ou recue uma fileira). Ordem de Destruir: mova-se para qualquer fileira sua.' }));
add(C({ id: '325', name: 'Kaballite Regalia', type: 'item', level: 8, classes: ['wizard'], ac: 5, unique: true, typeline: 'Item — Armadura Manopla Elmo Escudo',
  traits: ['Armor', 'Gauntlet', 'Helm', 'Shield'],
  text: 'Única. Reação: depois que este personagem lançar uma magia, gaste a Kaballite Regalia: um personagem a até duas fileiras precisa passar num teste de vontade (CD 5 + perícia deste personagem) ou fica gasto e sofre um ferimento.' }));
add(C({ id: '327', name: 'Unicorn of Thun', type: 'item', level: 6, classes: ['wizard'], skill: 2, typeline: 'Item — Montaria', traits: ['Steed'],
  text: '+2 de perícia. Ordem: gaste o Unicorn of Thun: viaje. Ordem: gaste o Unicorn of Thun e bana duas cartas de ação do seu descarte: cure este personagem.' }));
add(C({ id: '216', name: 'Blast', type: 'action', level: 1, classes: ['wizard'], typeline: 'Ação — Fogo', traits: ['Fire'],
  text: 'Ordem: faça um golpe à distância de +3.' }));
add(C({ id: '219', name: 'Darkflame Bolts', type: 'action', level: 2, classes: ['wizard'], typeline: 'Ação — Fogo Necrótica', traits: ['Fire', 'Necrotic'],
  text: 'Ordem de Gastar: escolha dois personagens a até duas fileiras: cada um precisa passar num teste de reflexos (CD 8 + perícia deste personagem) ou sofre um ferimento.' }));
add(C({ id: '224', name: 'Flamelance', type: 'action', level: 3, classes: ['wizard'], typeline: 'Ação — Fogo', traits: ['Fire'],
  text: 'Os ferimentos desta ação não podem ser reduzidos. Ordem: faça um golpe à distância de +5. Ordem de Gastar: faça um golpe à distância de +5 que causa um ferimento a mais.' }));
add(C({ id: '227', name: 'Grave Exchange', type: 'action', level: 5, classes: ['wizard'], typeline: 'Ação — Necrótica', traits: ['Necrotic'],
  text: 'Ordem de Gastar: faça dois golpes à distância de +5. Se um personagem for morrer por esta ação, bana-o em vez disso e ponha em jogo um personagem do seu descarte.' }));
add(C({ id: '230', name: 'Magic Missiles', type: 'action', level: 1, classes: ['wizard'], typeline: 'Ação',
  text: 'Ordem de Gastar: faça um número de golpes à distância de +0 igual ao nível deste personagem. Estes golpes não recebem bônus na rolagem.' }));
add(C({ id: '232', name: 'Polymorph', type: 'action', level: 4, classes: ['wizard'], typeline: 'Ação',
  text: 'Ordem: escolha um personagem seu: neste turno, os atributos base dele viram nível 2, +3/+3 de ATK, CA 13, perícia +3 e 2 PV, e ele ganha o traço Monstro.' }));

// ---------- Terak Justicebringer (Reinos Livres, cartas antigas da AEG: CE 2004 e Good and Evil 2001; pedido do primo) ----------
// O bônus do Terak vale só para personagens bons, como impresso. Nos itens, "Paladino bom" virou "Paladino".
add(C({ id: 'A854', name: 'Terak Justicebringer', type: 'character', level: 5, classes: ['fighter'], faction: 'freekingdoms', atk: [5, 0], ac: 15, skill: 9, hp: 3, warlord: true,
  traits: ['Human', 'Paladin'], typeline: 'Warlord Personagem — Paladino',
  text: 'Terak pode lançar magias de clérigo de nível 1 e 2. Seus outros personagens bons na mesma fileira de Terak ganham +2 de CA. Seus personagens bons adjacentes a Terak ganham +3 de ATK.' }));
add(C({ id: 'A2040', name: 'Avenger', type: 'item', level: 8, classes: ['fighter'], atk: [5], unique: true, only: 'Paladin', typeline: 'Item — Arma', traits: ['Weapon'],
  text: 'Única. Só um Paladino pode equipar. Reação: depois que este personagem for alvo de uma magia, role um dado: se sair par, a magia é cancelada.' }));
add(C({ id: 'A458', name: 'Golden Dragon Shield', type: 'item', level: 6, classes: ['fighter'], ac: 2, unique: true, only: 'Paladin', typeline: 'Item — Escudo', traits: ['Shield'],
  text: 'Única. Só Paladino. Ordem: se este personagem estiver na primeira fileira, gaste o Escudo: faça um golpe corpo a corpo de base +3, que não recebe bônus de ATK de Armas.' }));
add(C({ id: 'A2055', name: 'Dragon Plate', type: 'item', level: 7, classes: ['fighter'], ac: 4, hpBonus: 1, unique: true, only: 'Paladin', typeline: 'Item — Armadura', traits: ['Armor'],
  text: 'Única. Só um Paladino pode equipar. +1 PV.' }));
add(C({ id: 'A2074', name: 'Helix', type: 'item', level: 7, classes: ['fighter'], unique: true, only: 'A854', typeline: 'Item — Montaria', traits: ['Steed'],
  text: 'Única. Só Terak Justicebringer pode equipar. O primeiro golpe corpo a corpo de Terak em cada turno causa um ferimento a mais se acertar. Ordem: gaste Helix para avançar ou recuar uma fileira.' }));

// ---------- Deck de torneio do Terak ("June Ancients '24", Kamacausey, sagaofthestorm.com) ----------
// Cartas antigas (AEG/Phoenix); imagem = a impressão mais recente de cada nome. Sem alinhamento no jogo:
// "bom/personagens bons" virou "seus personagens", como no Terak.
const FK = (d: Partial<CardDef> & Pick<CardDef, 'id' | 'name' | 'level' | 'classes' | 'typeline' | 'text'>) =>
  C({ type: 'character', faction: 'freekingdoms', ...d });
add(FK({ id: 'TK01', name: 'Baqbou Umbala', level: 2, classes: ['cleric'], atk: [2], ac: 10, skill: 1, hp: 1, traits: ['Seer', 'Human'], typeline: 'Personagem — Humano Vidente',
  text: 'Ordem de Gastar: escolha um personagem do seu exército: Baqbou troca de lugar com ele.' }));
add(FK({ id: 'TK02', name: 'Novice Ruth', level: 2, classes: ['cleric', 'fighter'], atk: [1], ac: 12, skill: 3, hp: 1, traits: ['Human'], typeline: 'Personagem — Humana',
  text: 'Novice Ruth é clériga e guerreira. Os personagens adjacentes têm +1 de ATK para cada personagem nesta fileira. Novice Ruth tem +1 de CA para cada personagem nesta fileira.' }));
add(FK({ id: 'TK03', name: 'Llyr Militia', level: 1, classes: ['fighter'], atk: [1], ac: 11, skill: 1, hp: 1, typeline: 'Personagem — Milícia',
  text: 'Reação de Gastar: antes de Llyr Militia morrer, embaralhe-o no seu deck: procure no deck um personagem dos Reinos Livres de nível 1 que não seja Llyr Militia, mostre ao oponente e ponha na mão.' }));
add(FK({ id: 'TK04', name: 'Adept Rey', level: 1, classes: ['classless'], atk: [1], ac: 11, skill: 2, hp: 1, traits: ['Monk'], typeline: 'Personagem — Monge',
  text: 'Reação: depois que Adept Rey entrar em jogo: até o fim do turno, ele faz um golpe corpo a corpo extra (base +1) quando atacar.' }));
add(FK({ id: 'TK05', name: 'Brother Dominy', level: 1, classes: ['cleric'], atk: [0], ac: 11, skill: 3, hp: 1, typeline: 'Personagem — Clérigo',
  text: 'Enquanto um ou mais Brother Dominy estiverem numa fileira com um guerreiro, todos os personagens desta fileira têm +3 de ATK e +3 de CA (não soma com outro Dominy).' }));
add(FK({ id: 'TK06', name: 'Kun Iacob', level: 1, classes: ['fighter'], atk: [2], ac: 10, skill: 1, hp: 1, traits: ['Monk'], typeline: 'Personagem — Monge',
  text: 'Kun Iacob ignora os traços Astral e Etéreo (Planar) nos golpes corpo a corpo.' }));
add(FK({ id: 'TK07', name: 'Squire Orban', level: 2, classes: ['fighter'], atk: [2], ac: 13, skill: 4, hp: 1, typeline: 'Personagem — Escudeiro',
  text: 'Orban tem +3 de ATK e +2 de CA quando o Warlord do exército dele é guerreiro. Reação: depois que seu Warlord for alvo de um golpe corpo a corpo, se ele for guerreiro e estiver adjacente a Orban: o golpe vai para Orban.' }));
add(FK({ id: 'TK08', name: 'Stanley', level: 1, classes: ['fighter'], atk: [1], ac: 11, skill: 1, hp: 1, typeline: 'Personagem — Guerreiro',
  text: 'Stanley ganha bônus de ATK, CA e perícia igual ao maior nível de um personagem dos Reinos Livres adjacente.' }));
add(C({ id: 'TK09', name: 'Aroch Mail', type: 'item', level: 6, classes: ['fighter'], atk: [1], ac: 3, unique: true, typeline: 'Item — Armadura Cota', traits: ['Armor', 'Mail'],
  text: 'Única. Se quem usa for clérigo ou Paladino, os outros personagens seus desta fileira ganham +1 de ATK e +3 de CA.' }));
add(C({ id: 'TK10', name: 'Blazing Medallion', type: 'item', level: 6, classes: ['fighter'], typeline: 'Item', charisma: 5,
  text: 'Carisma +5. Ordem de Gastar, uma vez por turno: prepare um personagem seu de nível 1 ou 2 que não esteja atordoado. Warlords fazem isso sem gastar.' }));
add(C({ id: 'TK11', name: 'Commanding Presence', type: 'item', level: 4, classes: ['fighter'], typeline: 'Item — Postura', traits: ['Stance'],
  text: 'Os personagens adjacentes de nível menor ganham +3 de ATK. Este guerreiro ganha +1 de ATK, CA e perícia para cada outro personagem nesta fileira que recebe esse bônus dele.' }));
add(C({ id: 'TK12', name: "Kringle's Sleigh", type: 'item', level: 6, classes: ['fighter'], atk: [2], ac: 2, unique: true, typeline: 'Item — Montaria', traits: ['Steed'],
  text: 'Única. As Renas do seu exército têm: "Ordem, uma vez por turno: avance ou recue uma fileira". Ordem, uma vez por turno: avance ou recue uma fileira.' }));
add(C({ id: 'TK13', name: 'Aura of Protection', type: 'action', level: 1, classes: ['cleric'], typeline: 'Ação',
  text: 'Reação: depois que este clérigo for alvo de uma ação que não produz golpe: a ação é cancelada.' }));
add(C({ id: 'TK14', name: 'Close Combat', type: 'action', level: 3, classes: ['fighter'], typeline: 'Ação',
  text: 'Ordem: avance uma fileira, se puder. Se for Bárbaro, pode fazer um golpe corpo a corpo de +4. Se for Paladino, até o fim do turno os personagens na mesma fileira dele têm +3 de ATK e CA (o bônus acompanha o Paladino). Se for Patrulheiro, você pode fazer outro personagem do seu exército avançar uma fileira.' }));
add(C({ id: 'TK15', name: 'Code of Chivalry', type: 'action', level: 4, classes: ['fighter'], typeline: 'Ação',
  text: 'Ordem: até o fim do turno, os personagens na mesma fileira deste guerreiro ganham +3 de ATK e CA. Ordem: escolha um inimigo a até uma fileira: se este guerreiro for Paladino, até o fim do turno os seus golpes corpo a corpo contra ele causam um ferimento a mais.' }));
add(C({ id: 'TK16', name: "Goodwife's Parry", type: 'action', level: 2, classes: ['fighter'], typeline: 'Ação',
  text: 'Reação: antes de este guerreiro sofrer ferimentos de um golpe, atordoe um Escudo equipado nele ou, se ele estiver na primeira fileira, sofra −2 de CA para sempre: os ferimentos viram zero. Se escolher o −2, esta carta sai do jogo.' }));
add(C({ id: 'TK17', name: 'Lay Hands', type: 'action', level: 4, classes: ['fighter'], only: 'Paladin', typeline: 'Ação',
  text: 'Só Paladino. Ordem: anexe esta carta a este personagem (se ele não tiver Lay Hands). Enquanto anexada, ele tem: "Reação, uma vez por turno: quando outro personagem desta fileira for sofrer ferimentos, reduza em um".' }));
add(C({ id: 'TK18', name: 'Secrets of the Suns', type: 'action', level: 9, classes: ['fighter'], typeline: 'Ação',
  text: 'Antes de pagar, gaste X guerreiros do seu exército: este personagem tem +X níveis para fazer esta ação. Ordem: faça um golpe corpo a corpo de +6 contra cada personagem inimigo a até duas fileiras.' }));
add(C({ id: 'TK19', name: 'Sudden Reversal', type: 'action', level: 2, classes: ['fighter'], typeline: 'Ação — Tática', traits: ['Tactics'],
  text: 'Reação: depois que um personagem da sua primeira fileira for alvo de um golpe corpo a corpo: este guerreiro avança uma fileira ou muda de lugar na fileira, se puder. Se ficar adjacente ao alvo, o golpe vai para ele.' }));

// ---------- Warlords pedidos pelo usuário (11/12/2026): cartas antigas e de Box of Greed ----------
add(C({ id: 'W01', name: 'Ablung the Maker', type: 'character', level: 2, classes: ['cleric', 'fighter', 'rogue', 'wizard'], faction: 'mercenary', atk: [1, 1], ac: 11, skill: 5, hp: 2, warlord: true,
  traits: ['Siege'], typeline: 'Warlord Personagem — Cerco',
  text: 'Ordem Limitada: Ablung ganha para sempre +4 de ATK, +4 de CA, +6 de perícia, +1 PV, +1 nível ou um feat com bônus +1 (Carisma, Furtividade ou Contra-ataque).' }));
add(C({ id: 'W02', name: 'Sir Lucian', type: 'character', level: 2, classes: ['fighter'], faction: 'freekingdoms', atk: [3, 2], ac: 13, skill: 7, hp: 3, warlord: true,
  traits: ['Human', 'Paladin'], typeline: 'Warlord Personagem — Humano Paladino',
  text: 'Depois que os exércitos iniciais forem revelados, Sir Lucian pode trocar de lugar com outro personagem seu. Reação Limitada: depois que um personagem seu dos Reinos Livres matar um personagem inimigo de nível igual ou maior que o dele: esse personagem ganha para sempre +1 nível, +3 de ATK, +3 de CA, +2 de perícia e +1 PV (pode ser o próprio Lucian).' }));
add(C({ id: 'W03', name: 'Jautya Syne', type: 'character', level: 5, classes: ['classless'], faction: 'mercenary', atk: [11, 6, 1], ac: 13, skill: 9, hp: 4, warlord: true, planar: true,
  traits: ['Astral'], typeline: 'Warlord Personagem — Astral',
  text: 'Planar. Depois que os exércitos iniciais forem revelados: ponha em jogo, pronto, na fileira 3, um personagem do seu deck de nível menor e de uma só classe. Ele ganha para sempre o traço Warlord, +1 PV e a habilidade "Ordem: mostre Jautya Syne da sua mão e embaralhe-o no deck: prepare este personagem". Embaralhe Jautya Syne no seu deck.' }));

// ---------- Licantropos: Yscar the Elder e as cartas "Lycanthrope only" (Formas etc.) ----------
// "only" vale por traço: qualquer personagem com o traço Licantropo (impresso ou ganho, como pela Annetta Yscar) usa estas cartas.
add(C({ id: 'YS01', name: 'Yscar the Elder', type: 'character', level: 5, classes: ['rogue'], faction: 'mercenary', atk: [6, 1], ac: 15, skill: 8, hp: 3, warlord: true, align: 'good',
  traits: ['Lycanthrope'], typeline: 'Warlord Personagem — Mercenário Licantropo',
  text: 'Ordem, uma vez por turno: busque uma Forma de Licantropo no seu deck, mostre ao oponente e ponha na mão. Ordem, uma vez por turno: descarte uma Forma de Licantropo equipada no Yscar.' }));
const FORM = 'Licantropo apenas. Depois de equipar, descarte todos os outros itens deste personagem. Ele não pode equipar itens que não sejam Formas de Licantropo.';
add(C({ id: 'LF01', name: 'Wolf Form', type: 'item', level: 5, classes: ['classless'], atk: [2], ac: 5, only: 'Lycanthrope', traits: ['Lycanthrope Form'], typeline: 'Item — Forma de Licantropo', text: FORM }));
add(C({ id: 'LF02', name: 'Bear Form', type: 'item', level: 6, classes: ['classless'], atk: [7], ac: 1, only: 'Lycanthrope', traits: ['Lycanthrope Form'], typeline: 'Item — Forma de Licantropo', text: FORM }));
add(C({ id: 'LF03', name: 'Tiger Form', type: 'item', level: 6, classes: ['classless'], atk: [4], ac: 2, only: 'Lycanthrope', traits: ['Lycanthrope Form'], typeline: 'Item — Forma de Licantropo',
  text: FORM + ' Reação: depois que um personagem pronto se mover para uma fileira adjacente, faça um golpe corpo a corpo contra ele.' }));
add(C({ id: 'LF04', name: 'Elephant Form', type: 'item', level: 5, classes: ['classless'], atk: [2], ac: -1, hpBonus: 2, only: 'Lycanthrope', traits: ['Lycanthrope Form'], typeline: 'Item — Forma de Licantropo', text: '+2 PV. ' + FORM }));
add(C({ id: 'LF05', name: 'Roc Form', type: 'item', level: 6, classes: ['classless'], ac: -1, only: 'Lycanthrope', traits: ['Lycanthrope Form'], typeline: 'Item — Forma de Licantropo',
  text: FORM + ' Ordem, até duas vezes por turno: avance ou recue uma fileira.' }));
add(C({ id: 'LF06', name: 'Spider Form', type: 'item', level: 6, classes: ['classless'], atk: [3], ac: 1, only: 'Lycanthrope', traits: ['Lycanthrope Form'], typeline: 'Item — Forma de Licantropo',
  text: FORM + ' Este personagem tem um golpe corpo a corpo extra de base +2 (+5 com o bônus de ATK da Forma) quando ataca.' }));
add(C({ id: 'LF07', name: 'Chameleon Form', type: 'item', level: 6, classes: ['classless'], ac: 3, stealth: 5, medicine: 5, only: 'Lycanthrope', traits: ['Lycanthrope Form'], typeline: 'Item — Forma de Licantropo',
  text: 'Furtividade +5, Medicina +5. ' + FORM + ' Os feitos deste personagem contam como ações de Furtividade.' }));
add(C({ id: 'LF08', name: "Yscar's Rage", type: 'item', level: 6, classes: ['classless'], unique: true, charges: 1, only: 'Lycanthrope', typeline: 'Item',
  text: 'Única, 1 Carga. Licantropo apenas. Todos os Licantropos (dos dois lados) têm +1 de ATK e +1 de CA por Carga no Yscar\'s Rage. No fim de cada turno, ponha uma Carga; com 5 ou mais, tire todas.' }));
add(C({ id: 'LF09', name: 'Rabid Bite', type: 'action', level: 3, classes: ['classless'], only: 'Druid|Lycanthrope', typeline: 'Ação',
  text: 'Druida e Licantropo apenas. Reação: antes de causar ferimentos com um golpe corpo a corpo, o alvo faz um teste de Fortitude (CD 15) ou sofre um ferimento a mais. Ordem: anexe esta carta a uma Forma de Licantropo; enquanto anexada, quem usa a Forma pode usar a Rabid Bite uma vez por turno como se viesse da mão.' }));
add(C({ id: 'LF10', name: 'Heart of the Beast', type: 'action', level: 4, classes: ['classless'], only: 'Lycanthrope', typeline: 'Ação',
  text: 'Licantropo apenas. Reação: depois de equipar uma Forma de Licantropo tendo uma ou mais Formas diferentes já equipadas: não descarte a Forma atual.' }));
add(C({ id: 'LF11', name: 'Assault on Mourn', type: 'action', level: 1, classes: ['classless'], only: 'Lycanthrope', typeline: 'Ação',
  text: 'Licantropo apenas. Reação: depois que este personagem acertar um inimigo com um golpe corpo a corpo, anexe a Assault on Mourn a ele. Enquanto houver cópias anexadas a inimigos, seus Licantropos têm "Ordem, uma vez por turno: avance ou recue uma fileira".' }));

// ---------- Deck de torneio do Yscar the Elder: "June Ancients '24", ChrisVac (sagaofthestorm.com/yscar-the-elder) ----------
add(C({ id: 'YS02', name: 'Gilbert Basc', type: 'character', level: 2, classes: ['cleric'], faction: 'mercenary', atk: [0], ac: 11, skill: 3, hp: 1, align: 'evil',
  typeline: 'Personagem — Mercenário',
  text: 'Ordem de Gastar: remova do jogo um personagem do seu descarte: um personagem que não seja Monstro ganha para sempre o traço Monstro, +1 de ATK e +1 de CA.' }));
add(C({ id: 'YS03', name: 'Fire Fiends', type: 'character', level: 1, classes: ['classless'], faction: 'mercenary', atk: [0], ac: 5, skill: 0, hp: 1, unarmed: true, align: 'evil',
  traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro',
  text: 'Não equipa itens. Ordem: se estiverem na sua primeira fileira, descarte os Fire Fiends para matar um personagem de nível 1 ou 2 na primeira fileira inimiga.' }));
add(C({ id: 'YS04', name: 'Ghost Bog', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [0], ac: 10, skill: 0, hp: 1, align: 'good',
  traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro',
  text: 'Reação de Gastar: depois que um personagem fizer uma ação, gaste esse personagem.' }));
add(C({ id: 'YS05', name: 'Heresk', type: 'character', level: 3, classes: ['cleric'], faction: 'mercenary', atk: [4], ac: 14, skill: 5, hp: 2, align: 'evil',
  traits: ['Exile'], typeline: 'Personagem — Mercenário Exilado',
  text: 'Reação, uma vez por turno: depois que um personagem seu mirar outro com uma ação ou golpe, os ferimentos dessa ação ou golpe não podem ser reduzidos nem anulados.' }));
add(C({ id: 'YS06', name: 'Ivaas', type: 'character', level: 4, classes: ['cleric'], faction: 'mercenary', atk: [2], ac: 13, skill: 6, hp: 2, unique: true, align: 'good',
  traits: ['Monster', 'Seer'], typeline: 'Personagem — Monstro Vidente',
  text: 'Única. Reação de Gastar: depois de olhar uma ou mais cartas do seu deck, descarte uma carta: compre uma carta ou embaralhe o deck. Ordem Limitada: olhe as cinco cartas do topo do seu deck.' }));
add(C({ id: 'YS07', name: 'Kardak-Vash', type: 'character', level: 4, classes: ['cleric'], faction: 'mercenary', atk: [4, 1], ac: 15, skill: 6, hp: 2, medicine: 6, align: 'evil',
  traits: ['Monster', 'Sutek'], typeline: 'Personagem — Mercenário Monstro Sutek',
  text: 'Medicina +6. Só pode usar Medicina em Monstros, mas em Monstros a até uma fileira. Ordem, uma vez por turno: cause um ferimento num personagem: até o fim do turno ele ganha +5 de ATK e, se for Monstro, um golpe corpo a corpo extra (base +0) quando atacar.' }));
add(C({ id: 'YS08', name: "R'Veeka", type: 'character', level: 4, classes: ['cleric'], faction: 'mercenary', atk: [8], ac: 16, skill: 5, hp: 2, defend: 7, align: 'good',
  traits: ['Human', 'Guardian'], typeline: 'Personagem — Humana Guardiã',
  text: 'Defender +7 (Reação Limitada: depois que um personagem adjacente seu for alvo de um golpe, teste de Defender CD 20: o golpe passa para ela). Golpes que causariam mais de 1 ferimento causam só 1 nela. Reação Limitada: antes de um personagem sofrer ferimentos de um golpe, descarte uma carta: o golpe só causa 1 ferimento (com Warlord Mercenário, pode em vez disso reduzir em 1).' }));
add(C({ id: 'YS09', name: 'The Temple of Lore', type: 'character', level: 1, classes: ['classless'], faction: 'mercenary', atk: [0], ac: 4, skill: 0, hp: 2, unique: true, reserved: true, planar: true, align: 'good',
  traits: ['Siege'], typeline: 'Personagem — Mercenário Cerco Planar',
  text: 'Única, Planar. Não começa em jogo e não faz ações. Seus personagens entram em jogo como se tivessem um nível a mais; os que entram depois dele ganham +X de ATK, CA e perícia, onde X é o nível deles; e os de nível 4 ou mais ganham +1 PV.' }));
add(C({ id: 'YS10', name: 'Toren Yscar', type: 'character', level: 3, classes: ['cleric'], faction: 'mercenary', atk: [0], ac: 11, skill: 5, hp: 2, align: 'good',
  traits: ['Monster', 'Seer'], typeline: 'Personagem — Monstro Vidente',
  text: 'Ordem Limitada: descarte uma carta: olhe as cinco cartas do topo do seu deck. Pode pôr uma delas na mão; as outras voltam ao topo na mesma ordem.' }));
add(C({ id: 'YS11', name: "The Cardinals' Blessing", type: 'item', level: 4, classes: ['cleric'], charges: 3, typeline: 'Item',
  text: '3 Cargas. Reação: depois que este personagem fizer uma ação que dê bônus de ATK, CA e/ou perícia a outro personagem, tire uma Carga: aumente o bônus (ou bônus) em +5.' }));
add(C({ id: 'YS12', name: 'Anticipate', type: 'action', level: 5, classes: ['rogue'], typeline: 'Ação',
  text: 'Reação: depois que este ladino for alvo de um golpe ou ação de um personagem, faça um golpe corpo a corpo contra esse personagem.' }));
add(C({ id: 'YS13', name: 'Chosen', type: 'action', level: 2, classes: ['cleric'], typeline: 'Ação',
  text: 'Ordem: um personagem seu, até o fim do turno, ganha +4 de ATK e um ferimento a mais nos golpes contra personagens de alinhamento oposto ao deste clérigo.' }));
add(C({ id: 'YS14', name: 'Prey on the Hunter', type: 'action', level: 4, classes: ['rogue'], typeline: 'Ação',
  text: 'Reação: depois que este ladino for alvo de uma ação que não produz golpe: cancele a ação. Este ladino pode fazer a ação cancelada, sem restrição de classe e nível, pagando os custos normalmente.' }));
add(C({ id: 'YS15', name: 'Reconnaissance', type: 'action', level: 4, classes: ['rogue'], typeline: 'Ação',
  text: 'Ordem: se este ladino estiver na sua primeira fileira, mova-o para a primeira fileira inimiga. Ele ganha Furtividade +3 até o fim do turno. No fim do turno, se estiver numa formação inimiga, você pode trazê-lo de volta à sua primeira fileira.' }));
add(C({ id: 'YS16', name: 'Threaten', type: 'action', level: 4, classes: ['rogue'], typeline: 'Ação',
  text: 'Ordem de Gastar: mova-se para perto de um inimigo a até duas fileiras, em qualquer exército. O alvo faz um teste de destreza (CD 20) ou fica gasto. Se este ladino passar num teste de Furtividade (CD 20), ele se prepara.' }));

// ---------- Renas (Santa Slayer, AEG): com Kringle's Sleigh no exército, toda Rena ganha a ordem de mover ----------
add(C({ id: 'RD01', name: 'Blade Dancer', type: 'character', level: 4, classes: ['rogue'], faction: 'mercenary', atk: [5, 5], ac: 18, skill: 3, hp: 3, unarmed: true,
  traits: ['Reindeer', 'Monster'], typeline: 'Personagem — Rena Monstro',
  text: 'Não pode equipar itens. Ordem de Gastar: escolha um personagem atordoado a até duas fileiras: ele morre.' }));
add(C({ id: 'RD02', name: 'Comet', type: 'character', level: 4, classes: ['wizard'], faction: 'mercenary', atk: [5], ac: 16, skill: 6, hp: 2, unarmed: true,
  traits: ['Reindeer', 'Monster'], typeline: 'Personagem — Rena Monstro',
  text: 'Não pode equipar itens. Reação, uma vez por turno: depois que Comet matar um personagem com golpe corpo a corpo ou ação, o dono dele descarta uma carta da mão.' }));
add(C({ id: 'RD03', name: 'Storm Dasher', type: 'character', level: 4, classes: ['cleric'], faction: 'mercenary', atk: [5, 5], ac: 16, skill: 5, hp: 2, unarmed: true,
  traits: ['Reindeer', 'Monster'], typeline: 'Personagem — Rena Monstro',
  text: 'Não pode equipar itens. Reação, uma vez por turno: depois que uma Rena sua for alvo de um golpe corpo a corpo ou à distância, cancele o golpe.' }));

export const EQUIP_LOCATIONS = ['Armor', 'Arrow', 'Bow', 'Familiar', 'Gauntlet', 'Helm', 'Shield', 'Stance', 'Steed', 'Trap', 'Weapon'];

export interface DeckDef {
  key: string;
  name: string;
  subtitle: string;
  faction: Faction;
  warlord: string;
  cards: [string, number][];
  /** Exército inicial: [fileira 1], [fileira 2], [fileira 3]. */
  army: string[][];
  color: string;
  /** Campanha: o Warlord deste deck é o herói. Entra como Warlord mesmo que a carta não seja,
   *  com a habilidade escolhida e bônus permanentes (PV, ATK e CA) sobre a carta. */
  heroi?: HeroiUnit & { hp?: number; atk?: number; ca?: number };
}

export const DECKS: DeckDef[] = [

  {
    key: 'vexahlia', name: 'Ladinos de Todas as Facções', subtitle: "Vex'ahlia, a Teia da Sombra", faction: 'mercenary', warlord: 'VEX01', color: '#2d1b3d',
    // 50 cartas só de ladinos (qualquer facção), ações e itens de ladino; sem magia de mago. Montado por simulação.
    cards: [['VEX01', 1], ['141', 1], ['087', 2], ['088', 1], ['X206', 1], ['X002', 3], ['X085', 1], ['080', 1], ['X016', 1], ['X026', 1], ['X090', 1], ['X050', 1], ['X134', 1], ['X148', 2], ['113', 1], ['091', 1], ['062', 1], ['303', 2], ['305', 2], ['306', 2], ['309', 3], ['X196', 1], ['X197', 3], ['198', 1], ['201', 1], ['204', 2], ['212', 1], ['214', 1], ['242', 2], ['250', 1], ['YS12', 2], ['YS15', 1], ['X023', 1], ['X011', 1], ['X214', 1], ['X008', 1]],
    army: [['X002','X002','X002'],['X148','X148'],['VEX01']],
  },
  {
    key: 'jarra', name: 'Crepúsculo', subtitle: 'Zarra, a Sombra', faction: 'elves', warlord: 'ZARRA', color: '#4a8fa5',
    // Ladina/Maga elfa: golpes à distância + magias. Montado por simulação com elfos ladinos/magos.
    cards: [['ZARRA', 1], ['X134', 1], ['X002', 3], ['X008', 1], ['X085', 1], ['057', 1], ['068', 1], ['071', 1], ['X050', 1], ['X057', 1], ['X093', 2], ['X118', 1], ['X146', 1], ['X148', 1], ['X220', 2], ['062', 2], ['X011', 1], ['X015', 1], ['305', 2], ['319', 1], ['306', 2], ['X009', 2], ['303', 2], ['X024', 1], ['X140', 1], ['309', 1], ['201', 2], ['198', 1], ['240', 1], ['230', 1], ['216', 1], ['224', 1], ['219', 1], ['232', 1], ['X059', 1], ['X199', 1], ['214', 1], ['X159', 1], ['X084', 1], ['YS12', 1]],
    army: [['X002','X002','X002'],['X093','X093'],['ZARRA']],
  },
  {
    key: 'thalaasa', name: 'Crepúsculo das Marés', subtitle: 'Thalaasa, a Maré Vaneris', faction: 'elves', warlord: 'FEL13', color: '#2f7fb8',
    // Baralho HB do Felipe: elfos aquáticos Vaneris + magias de Água (Gelo) e itens FEL.
    cards: [['FEL13', 1], ['X002', 3], ['FEL12', 3], ['FEL11', 2], ['X010', 2], ['X146', 2], ['FEL10', 3], ['X157', 3], ['X115', 1], ['FEL09', 2], ['X036', 1], ['FEL08', 1],
      ['FEL01', 1], ['FEL02', 2], ['FEL03', 2], ['X120', 1], ['319', 1],
      ['FEL04', 2], ['FEL05', 2], ['FEL06', 3], ['FEL07', 2], ['230', 3], ['X032', 2], ['216', 2], ['219', 1], ['X199', 1], ['X156', 1]],
    army: [['X002','X002','X002'],['FEL12','FEL12'],['FEL13']],
  },
  {
    key: 'taoth', name: 'Iceman (Taoth)', subtitle: 'Taoth, o Xamã das Legiões', faction: 'nothrog', warlord: 'X223', color: '#6aa6c9',
    // Lista de torneio "Iceman": Taoth na 3ª fileira; compra de cartas, magias de wizard e Staff of Secrets.
    cards: [['X223', 1], ['X226', 3], ['X227', 3], ['X228', 2], ['X229', 3], ['X185', 3], ['X230', 2], ['YS10', 1], ['X231', 1], ['X224', 3], ['X225', 1],
      ['X203', 3], ['X200', 3], ['X232', 3], ['X233', 3], ['X234', 3], ['X116', 3], ['X235', 3], ['X236', 2], ['X128', 2], ['X237', 2]],
    army: [['X224', 'X225', 'X224'], ['X229', 'X185'], ['X223']],
  },
  {
    key: 'taoth-magia', name: 'Taoth (Magia)', subtitle: 'Taoth, o Xamã das Legiões', faction: 'nothrog', warlord: 'X223', color: '#7a5ac9',
    // Lista de torneio "Faction War 25" (iamfritch, Warfan/pesquisa-navegador/decks-torneio/Taoth/Taoth-IMF.png), copiada como está:
    // magia, CA e CD. A imagem diz "Items (5)" mas lista só 4 itens: o deck tem 49 cartas (sem completar com outras).
    cards: [['X223', 1], ['X185', 1], ['X239', 1], ['X238', 3],
      ['X243', 1], ['X242', 2], ['X226', 3], ['X240', 3], ['X081', 3], ['X228', 3], ['X241', 3], ['YS10', 1],
      ['X244', 1], ['X120', 1], ['X245', 2], ['X237', 1],
      ['X030', 2], ['X246', 2], ['X232', 2], ['X247', 3], ['X248', 2], ['X233', 3], ['X249', 3], ['X250', 1], ['X251', 2]],
    army: [['X238', 'X238', 'X238'], ['X185', 'X239'], ['X223']],
  },
  {
    key: 'anoes', name: 'Clãs das Forjas', subtitle: 'Por Rockhome!', faction: 'forges', warlord: '038', color: '#c9a24a',
    cards: [['047', 3], ['038', 1], ['045', 3], ['046', 3], ['042', 3], ['036', 3], ['035', 3], ['031', 3], ['030', 3], ['299', 3], ['351', 2],
      ['339', 1], ['346', 3], ['269', 1], ['282', 3], ['263', 2], ['177', 3], ['171', 3], ['170', 3], ['165', 1]],
    army: [['047', '030', '047'], ['045', '036'], ['038']],
  },
  {
    key: 'nothrog', name: 'Legiões da Ferrugem', subtitle: 'Rio de Sangue', faction: 'nothrog', warlord: '154', color: '#4e9a4a',
    cards: [['154', 1], ['149', 3], ['141', 3], ['153', 1], ['145', 2], ['143', 3], ['136', 2], ['135', 3], ['133', 3], ['144', 3], ['291', 3],
      ['290', 2], ['288', 1], ['282', 2], ['279', 3], ['299', 3], ['195', 3], ['194', 2], ['247', 2], ['190', 1], ['186', 2], ['240', 2]],
    army: [['141', '133', '141'], ['149', '144'], ['154']],
  },
  {
    key: 'deveren', name: 'Império de Aurivale', subtitle: 'Missionários da Tempestade', faction: 'deverenian', warlord: '006', color: '#b8322c',
    cards: [['006', 1], ['002', 3], ['020', 3], ['023', 3], ['018', 3], ['012', 3], ['011', 1], ['109', 2], ['007', 3], ['005', 3],
      ['299', 3], ['292', 3], ['349', 3], ['290', 2], ['281', 1], ['191', 3], ['252', 1], ['187', 3], ['240', 3], ['251', 3]],
    army: [['002', '002', '002'], ['020', '020'], ['006']],
  },
  {
    key: 'mercenarios', name: 'Guildas da Sucata', subtitle: 'Sob a Lua de Sangue', faction: 'mercenary', warlord: '098', color: '#2f7fa8',
    cards: [['098', 1], ['104', 3], ['130', 2], ['129', 3], ['122', 3], ['121', 3], ['119', 3], ['109', 3], ['103', 1], ['100', 3],
      ['349', 3], ['309', 1], ['306', 3], ['303', 2], ['214', 3], ['212', 3], ['210', 3], ['247', 2], ['204', 1], ['201', 2], ['198', 2]],
    army: [['104', '104', '104'], ['130', '130'], ['098']],
  },
  {
    key: 'lobisomem', name: 'Aldeias de Lumeira', subtitle: 'Os Licantropos de Yscar', faction: 'freekingdoms', warlord: '075', color: '#7a8f3a',
    cards: [['075', 1], ['074', 3], ['087', 3], ['088', 3], ['080', 3], ['096', 3], ['085', 3], ['091', 3], ['093', 1], ['079', 1],
      ['250', 3], ['181', 2], ['176', 3], ['175', 2], ['171', 3], ['168', 2], ['169', 3], ['243', 2], ['242', 2],
      ['265', 1], ['305', 1], ['274', 1], ['303', 1]],
    army: [['087', '087', '087'], ['080', '080'], ['075']],
  },
  {
    key: 'retsov', name: 'Dragões de Retsov', subtitle: 'Mercenários dos Mundiais 2026', faction: 'mercenary', warlord: '106', color: '#3a8f8a',
    cards: [['106', 1], ['104', 3], ['130', 2], ['103', 1], ['113', 3], ['115', 3], ['127', 2], ['107', 1], ['125', 2], ['014', 2], ['029', 2], ['050', 1], ['079', 2],
      ['180', 3], ['243', 3], ['246', 3], ['255', 3],
      ['280', 3], ['288', 2], ['295', 3], ['338', 1], ['344', 2], ['347', 1], ['350', 1]],
    army: [['104', '104', '104'], ['130', '130'], ['106']],
  },
  {
    key: 'barrow', name: 'Corte do Crepúsculo', subtitle: 'Eu conjuro mísseis mágicos', faction: 'elves', warlord: '061', color: '#6a4fa0',
    cards: [['061', 1], ['054', 3], ['057', 2], ['052', 2], ['053', 3], ['062', 3], ['115', 3], ['066', 3], ['068', 2], ['071', 3],
      ['319', 3], ['325', 1], ['350', 1], ['327', 1],
      ['216', 3], ['219', 1], ['243', 3], ['224', 3], ['227', 3], ['230', 3], ['232', 3]],
    army: [['054', '054', '054'], ['057', '057'], ['061']],
  },
  {
    key: 'terak', name: 'Aldeias de Lumeira', subtitle: 'Terak, o Justiceiro', faction: 'freekingdoms', warlord: 'A854', color: '#c9a227',
    // Lista do torneio "June Ancients '24" (Kamacausey, sagaofthestorm.com/terak-justicebringer), copiada como está (51 cartas).
    cards: [['A854', 1], ['TK01', 1], ['TK02', 3], ['TK03', 3], ['TK04', 3], ['TK05', 3], ['TK06', 3], ['088', 3], ['TK07', 2], ['TK08', 3],
      ['TK09', 3], ['279', 2], ['TK10', 1], ['TK11', 2], ['TK12', 1],
      ['TK13', 3], ['TK14', 3], ['TK15', 3], ['TK16', 2], ['TK17', 1], ['TK18', 3], ['TK19', 2]],
    army: [['TK03', 'TK03', 'TK03'], ['TK01', 'TK02'], ['A854']],
  },
  {
    key: 'monstros', name: 'Monstros', subtitle: "Shah'syss", faction: 'mercenary', warlord: 'X130', color: '#3f7d52',
    // Base: lista "December Ancients 23" (Hosh, sagaofthestorm.com/shahsyss), com os monstros das fotos do usuário (uma cópia de cada)
    // no lugar de parte das cópias repetidas, mais Tower Shield e Metamorphosis. Blood Wyrm não existe no banco: entrou Slash.
    cards: [['X130', 1], ['X155', 3], ['X136', 1], ['X123', 3], ['X122', 1], ['YS07', 1], ['X052', 1], ['X081', 2], ['X138', 1], ['X166', 1], ['X033', 1], ['X135', 1], ['X069', 1], ['X158', 1], ['X094', 1], ['X104', 1], ['X022', 1], ['X026', 1], ['X018', 1], ['X013', 1], ['X152', 1], ['X046', 1], ['X055', 1], ['104', 1], ['X014', 2], ['X019', 1], ['X021', 3], ['TK10', 1], ['X035', 3], ['TK11', 2], ['347', 1], ['X153', 1], ['X017', 3], ['TK14', 3], ['X060', 3], ['X107', 2], ['X143', 1], ['X100', 3]],
    army: [['X155', 'X155', 'X155'], ['X136', 'X123'], ['X130']],
  },
  {
    key: 'necro', name: 'Necromantes', subtitle: 'Morghen Dythanus', faction: 'elves', warlord: 'X102', color: '#5b4a86',
    // Lista "October Ugly 23" (PJ), 50 cartas, mais uma cópia de oito mortos-vivos/necromantes e oito magias das fotos do usuário.
    cards: [['X102', 1], ['X221', 2], ['X002', 3], ['X015', 1], ['X008', 3], ['X057', 3], ['X082', 3], ['X216', 1], ['X218', 2], ['X151', 3], ['X220', 3], ['X003', 1], ['X086', 1], ['X064', 1], ['X088', 1], ['X127', 1], ['X134', 1], ['X148', 1], ['X159', 1], ['X024', 1], ['X028', 2], ['X080', 2], ['X120', 2], ['X132', 1], ['X030', 2], ['X032', 3], ['X059', 3], ['230', 3], ['X128', 3], ['X161', 3], ['X031', 1], ['X039', 1], ['X078', 1], ['X156', 1], ['X070', 1], ['X117', 1], ['X063', 1], ['X095', 1]],
    army: [['X002', 'X002', 'X002'], ['X220', 'X220'], ['X102']],
  },
  {
    key: 'cemiterio', name: 'Cemitério de Morghen', subtitle: 'Morghen Dythanus (Reações de Morte)', faction: 'elves', warlord: 'X102', color: '#3f3a5c',
    // Deck temático (não é lista de torneio): personagens com Reação de Morte + cartas que trazem mortos de volta do descarte.
    cards: [['X102', 1], ['054', 3], ['X008', 2], ['X050', 3], ['071', 2], ['X220', 3], ['X160', 3], ['X075', 3], ['X151', 3], ['X115', 2], ['X015', 1], ['X224', 1], ['X229', 1], ['X185', 1],
      ['X253', 3], ['X254', 2], ['X128', 3], ['X117', 2], ['X059', 3], ['230', 3], ['X105', 1], ['X030', 2], ['X031', 1],
      ['X256', 3], ['X255', 2], ['X072', 2], ['X020', 1], ['X132', 1], ['X080', 1]],
    army: [['054', '054', 'X008'], ['X050', 'X220'], ['X102']],
  },
  {
    key: 'cemiterio-rustiq', name: 'Cemitério de Rustiq', subtitle: 'Rustiq Umbala (+2 ATK aos Mortos-vivos)', faction: 'elves', warlord: 'X259', color: '#5c3a4a',
    cards: [['X259',1], ['054',3], ['X008',2], ['X050',3], ['071',2], ['X220',3], ['X160',3], ['X075',3], ['X151',3], ['X115',2], ['X015',1], ['X224',1], ['X229',1], ['X185',1], ['X059',3], ['230',3], ['X256',3], ['171',2], ['X145',3], ['X142',2], ['177',2], ['165',1], ['X253',1], ['X117',3], ['274',3], ['265',2], ['349',1], ['344',1]],
    army: [['054','054','X008'], ['X050','X220'], ['X259']],
  },
  {
    key: 'cemiterio-menhetiri', name: 'Cemitério de Menhetiri', subtitle: 'Menhetiri (drena níveis, Mercenários Mortos-vivos)', faction: 'mercenary', warlord: 'X262', color: '#4a4a3a',
    cards: [['X262',1], ['X155',3], ['X025',2], ['X099',1], ['X016',3], ['X216',3], ['119',3], ['X218',3], ['X073',1], ['X066',1], ['X151',2], ['X253',3], ['X059',3], ['230',3], ['X032',2], ['219',3], ['216',2], ['X020',1], ['X080',2], ['X021',3], ['349',2], ['X132',1], ['224',2]],
    army: [['X155','X025','X025'], ['X016','119'], ['X262']],
  },
  {
    key: 'ilusao', name: 'Ilusionistas', subtitle: 'The Eldest Aboleth', faction: 'mercenary', warlord: 'FEL15', color: '#2b4a63',
    // Warlord personalizado do usuário com as cartas de ilusão das fotos dele (não há lista de torneio para ele).
    cards: [['FEL15', 1], ['TA01', 1], ['X175', 2], ['X176', 2], ['X179', 2], ['X215', 3], ['X222', 3], ['X162', 2], ['X004', 2], ['X053', 3], ['X219', 3], ['X044', 2], ['X005', 2], ['X129', 2], ['X217', 1], ['X042', 2], ['X083', 3], ['X110', 3], ['X077', 2], ['X076', 3], ['X056', 3], ['X039', 3], ['X098', 2], ['X116', 2], ['X054', 3], ['X031', 1], ['X095', 2], ['230', 3]],
    army: [['X215', 'X215', 'X215'], ['X162', 'X004'], ['FEL15']],
  },
  {
    key: 'chosen', name: 'Voz Enterrada', subtitle: 'Princess Alizeh', faction: 'chosen', warlord: 'X184', color: '#5b2a5e',
    // Lista de torneio "May Ancients 23" (discgolf), 50 cartas.
    cards: [['X184', 1], ['X187', 3], ['X185', 1], ['X186', 1], ['X188', 3], ['X189', 2], ['X190', 3], ['X191', 3], ['X192', 3], ['X193', 2], ['X194', 2], ['X195', 1], ['X196', 1], ['X197', 1], ['X198', 3], ['X204', 2], ['X199', 2], ['X200', 3], ['X201', 1], ['X203', 3], ['X114', 3], ['X141', 3], ['X202', 3]],
    army: [['X187', 'X187', 'X187'], ['X194', 'X186'], ['X184']],
  },
  {
    key: 'yscar', name: 'Catadores da Sucata', subtitle: 'Yscar the Elder', faction: 'mercenary', warlord: 'YS01', color: '#8a6d3b',
    // Lista do torneio "June Ancients '24" (ChrisVac, sagaofthestorm.com/yscar-the-elder), 50 cartas, mais uma cópia de cada
    // carta "Lycanthrope only" que faltava nela (Bear, Tiger e Elephant Form, Yscar's Rage, Rabid Bite, Assault on Mourn): 56.
    cards: [['YS01', 1], ['YS02', 1], ['130', 3], ['YS03', 1], ['104', 3], ['YS04', 2], ['YS05', 3], ['YS06', 1], ['YS07', 3], ['YS08', 3],
      ['YS09', 3], ['YS10', 1], ['LF07', 2], ['LF05', 2], ['LF06', 2], ['YS11', 3], ['LF01', 1],
      ['YS12', 2], ['YS13', 2], ['LF10', 3], ['YS14', 2], ['YS15', 3], ['YS16', 3],
      ['LF02', 1], ['LF03', 1], ['LF04', 1], ['LF08', 1], ['LF09', 1], ['LF11', 1]],
    army: [['YS03', '104', '104'], ['YS02', '130'], ['YS01']],
  },
  {
    key: 'alcateia', name: 'Alcateia', subtitle: 'Varson Yscar', faction: 'mercenary', warlord: 'X205', color: '#6b5b3e',
    // Deck temático montado aqui (não é lista de torneio): todos os personagens são Licantropos.
    cards: [['X205', 1], ['088', 3], ['X206', 3], ['X207', 3], ['096', 3], ['X208', 3], ['X209', 2], ['085', 3], ['X210', 2], ['X211', 1], ['X214', 1], ['X213', 2], ['X212', 1],
      ['LF01', 2], ['LF02', 2], ['LF03', 2], ['LF04', 1], ['LF05', 1], ['LF06', 3], ['LF07', 1], ['LF08', 1],
      ['LF10', 3], ['LF09', 3], ['LF11', 2], ['YS15', 3], ['YS16', 2], ['YS14', 2]],
    army: [['088', 'X206', 'X207'], ['096', 'X208'], ['X205']],
  },
  {
    key: 'fottrakka', name: 'Nothrogs Feridos', subtitle: "Fo'ttr'ak'ka, o Sacerdote da Dor", faction: 'nothrog', warlord: 'X287', color: '#6a8f3a',
    // Deck refeito por simulação (17/12/2026), partindo do deck dos Nothrog e de monstros mercenários sem penalidade de lealdade: feridos golpeiam uma fileira a mais e ganham +1 PV na hora de morrer.
    cards: [['X287', 1], ['149', 3], ['141', 3], ['143', 3], ['136', 3], ['135', 2], ['133', 3], ['144', 3], ['291', 1], ['290', 1], ['282', 2], ['279', 2], ['299', 3], ['247', 2], ['186', 2], ['240', 3], ['338', 1], ['219', 1], ['347', 2], ['281', 1], ['X166', 2], ['TK09', 1], ['X228', 1], ['194', 1], ['339', 1], ['X232', 1], ['X158', 1]],
    army: [['141', '141', '141'], ['149', '149'], ['X287']],
  },
  {
    key: 'ginerva', name: 'Ginerva da Lua', subtitle: 'Ginerva of the Moon, a Vidente dos Dados', faction: 'deverenian', warlord: 'X288', color: '#6f5aa8',
    // Deck montado por simulação (17/12/2026), partindo do deck de Deveren: os dois d20 da Ginerva viram acertos ou erros.
    cards: [['X288', 1], ['002', 2], ['020', 2], ['023', 3], ['018', 3], ['012', 3], ['109', 2], ['007', 3], ['005', 3], ['299', 3], ['292', 2], ['290', 2], ['191', 3], ['252', 1], ['187', 3], ['240', 3], ['251', 3], ['X143', 1], ['170', 1], ['TK16', 1], ['X290', 1], ['168', 1], ['224', 1], ['175', 1], ['201', 1]],
    army: [['005', '005', '005'], ['007', '007'], ['X288']],
  },
  {
    key: 'annetta', name: 'Annetta, a Líder da Festa', subtitle: 'Revel Rallier Annetta', faction: 'freekingdoms', warlord: 'X295', color: '#c0562e',
    // Deck próprio da Annetta (17/12/2026): Licantropos com Support (+2 ATK, CA e perícia aos adjacentes) e as Formas do deck do Yscar; montado por simulação.
    cards: [['X295', 1], ['088', 2], ['X206', 3], ['X207', 3], ['096', 3], ['X208', 2], ['X209', 3], ['085', 2], ['X210', 2], ['X211', 1], ['X214', 1], ['X213', 2], ['X212', 1], ['LF01', 1], ['LF02', 2], ['LF03', 1], ['LF04', 1], ['LF05', 1], ['LF06', 3], ['LF07', 1], ['LF08', 1], ['LF10', 3], ['LF09', 2], ['LF11', 2], ['YS15', 3], ['YS16', 2], ['YS14', 1], ['YS13', 1], ['299', 1], ['X142', 1], ['201', 1], ['309', 1], ['176', 1]],
    army: [['X206', 'X206', 'X206'], ['096', '096'], ['X295']],
  },
];

export const deckByKey = (k: string): DeckDef => DECKS.find((d) => d.key === k) ?? DECKS[0];

export const CLASS_NAMES: Record<Klass, string> = {
  cleric: 'Clérigo', fighter: 'Guerreiro', rogue: 'Ladino', wizard: 'Mago', classless: 'Sem classe',
};
// ---------- Cartas novas (necromante, ilusão e monstros); efeitos em novas.ts ----------
add(C({ id: 'X001', name: 'Adoramus Te', type: 'character', level: 4, classes: ['cleric', 'wizard'], faction: 'elves', atk: [5], ac: 14, skill: 9, hp: 3, warlord: true, unique: true, scribe: 6, entersAs: 5, align: 'good', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'Adoramus Te is both a cleric and a wizard. Adoramus Te enters play as if he were level 5. Order: Discard a card from your hand to give Adoramus Te +1 level until the end of the turn.' }));
add(C({ id: 'X002', name: 'Amatria Tansiq', type: 'character', level: 1, classes: ['rogue'], faction: 'elves', atk: [2], ac: 11, skill: 2, hp: 1, align: 'evil', traits: ['Assassin', 'Elf'], typeline: 'Personagem — Elfo Assassino', text: 'React: Before target opposing character kills Amatria with a strike or action: The target must succeed with a poison check (DC 12) or suffer a wound.' }));
add(C({ id: 'X003', name: 'Amon-Ka', type: 'character', level: 4, classes: ['cleric', 'wizard'], faction: 'elves', faction2: 'chosen', atk: [7, 5], ac: 14, skill: 7, hp: 3, unique: true, entersAs: 5, align: 'evil', traits: ['Necromancer', 'Undead'], typeline: 'Personagem — Elfo Necromante Morto-vivo', text: 'Amon-Ka is a cleric and a wizard and enters play as if he were Level 5. Order: Once per turn, kill an Undead or a Thrall: Remove one wound from Amon-Ka. React: Before target character kills Amon-Ka with a melee strike: The target must succeed with a magic save (DC 20) or suffer 2 wounds.' }));
add(C({ id: 'X004', name: 'Amoudasi\'s Blaze', type: 'character', level: 2, classes: ['wizard'], faction: 'mercenary', atk: [5, 3], ac: 14, skill: 4, hp: 1, align: 'good', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'After Amoudasi\'s Blaze attacks: Kill Amoudasi\'s Blaze and search your deck for a card named Amoudasi\'s Inferno, and put it into play spent in this rank.' }));
add(C({ id: 'X005', name: 'Amoudasi\'s Inferno', type: 'character', level: 4, classes: ['wizard'], faction: 'mercenary', atk: [5, 3], ac: 14, skill: 6, hp: 2, align: 'good', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'React: After a melee strike or action targets Amoudasi\'s Inferno: Perform a +5 melee strike targeting that character.' }));
add(C({ id: 'X006', name: 'Anton Cyldragen', type: 'character', level: 5, classes: ['wizard'], faction: 'freekingdoms', atk: [4], ac: 12, skill: 9, hp: 3, warlord: true, unique: true, align: 'good', traits: ['Human'], typeline: 'Personagem — Reinos Livres', text: 'May start the game with wizards from other factions. Wizards joining your army suffer no loyalty penalty. Spend React: Perform before equipping a wizard in your army with an item. The wizard is +2 levels for equipping this item.' }));
add(C({ id: 'X007', name: 'Aquiela', type: 'character', level: 5, classes: ['wizard'], faction: 'elves', atk: [7], ac: 13, skill: 10, hp: 3, warlord: true, align: 'evil', traits: ['Summoner'], typeline: 'Personagem — Elfo Invocador', text: 'Order: Once per turn, put a card from your hand into play in this rank face down, as a Unique Level 3 fighter named Lorand with +3/+1 ATK, 8 AC, +4 Skill, 2 HP, and the Ethereal trait.' }));
add(C({ id: 'X008', name: 'Ardanaalis', type: 'character', level: 1, classes: ['rogue'], faction: 'elves', atk: [3], ac: 8, skill: 0, hp: 1, align: 'evil', traits: ['Undead', 'Elf', 'Aquatic'], typeline: 'Personagem — Elfo Aquático Morto-vivo', text: 'React: After entering play from the discard pile: Perform a melee strike.' }));
add(C({ id: 'X009', name: 'Arrow of Slaying', type: 'item', level: 7, classes: ['rogue'], traits: [], typeline: 'Item', text: 'Order: Discard the Arrow of Slaying to make this character\'s ranged attacks inflict 2 additional wounds against a specific faction until the end of the turn. Roll a die: 1-3 Mercenaries, 4-6 Deverenians, 7-9 Dwarves, 10-12 Elves, 13-15 Free Kingdoms, 16-18 Nothrogs, 19-20 any character.' }));
add(C({ id: 'X010', name: 'Artheon', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [0], ac: 10, skill: 3, hp: 1, align: 'evil', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'Spend Order: Perform a +5 ranged strike.' }));
add(C({ id: 'X011', name: 'Atheris', type: 'character', level: 3, classes: ['cleric', 'rogue'], faction: 'elves', atk: [5, 1], ac: 14, skill: 5, hp: 2, align: 'evil', traits: ['Undead', 'Elf'], typeline: 'Personagem — Elfo Morto-vivo', text: 'Atheris is a cleric and a rogue. After a non-Undead within one rank is killed, remove it from the game. React: Once per turn, after Atheris kills an equal or higher Level character: Atheris permanently gains +1 HP.' }));
add(C({ id: 'X012', name: 'Avatar of Magic', type: 'character', level: 4, classes: ['wizard'], faction: 'mercenary', atk: [2], ac: 10, skill: 9, hp: 2, unique: true, scribe: 5, align: 'good', traits: ['Avatar'], typeline: 'Personagem — Mercenário Avatar', text: 'This card is also a level 1 wizard spell. React: Once per turn, after you play a spell, perform a Scribe check (DC 20). If successful, attach the spell to this character, as if it were scribed. This ability may not be used on scribed spells.' }));
add(C({ id: 'X013', name: 'Avatar of Yscar', type: 'character', level: 3, classes: ['cleric'], faction: 'mercenary', atk: [0], ac: 2, skill: 0, hp: 1, unique: true, align: 'evil', traits: ['Seer', 'Monster', 'Avatar'], typeline: 'Personagem — Mercenário Vidente Monstro Avatar', text: 'When a Monster of 5th level or less is brought into play, Avatar of Yscar copies the ATK, AC, skill, and hit points of the Monster. The Avatar also gains all of the text and abilities in the Monster\'s text box while losing any other previous abilities. The Avatar retains this ability and all its printed traits.' }));
add(C({ id: 'X014', name: 'Axe of Fury', type: 'item', level: 6, classes: ['fighter'], atk: [2], powerattack: 2, traits: ['Weapon'], typeline: 'Item — Arma', text: 'React: Once per turn, before target opposing character is killed with a melee strike by this fighter: This fighter gains a bonus to ATK and AC equal to the target\'s Level until end of turn.' }));
add(C({ id: 'X015', name: 'Ayaaba Waverunner', type: 'character', level: 3, classes: ['wizard'], faction: 'elves', atk: [4], ac: 15, skill: 7, hp: 2, epic: true, align: 'evil', traits: ['Necromancer', 'Hero', 'Elf'], typeline: 'Personagem — Elfo Necromante Herói', text: 'Spend Order: Put a Level 1 or 2 Undead from your discard pile into play.' }));
add(C({ id: 'X016', name: 'Barrow Wight', type: 'character', level: 2, classes: ['rogue'], faction: 'mercenary', atk: [2], ac: 13, skill: 0, hp: 1, align: 'evil', traits: ['Undead'], typeline: 'Personagem — Mercenário Morto-vivo', text: 'While Barrow Wight is in your discard pile, your Warlord has the text: "Order: Once per turn: Barrow Wight performs a melee strike as if it were in your front rank. If the strike misses, remove it from the game."' }));
add(C({ id: 'X017', name: 'Bear\'s Soul', type: 'action', level: 5, classes: ['fighter'], traits: [], typeline: 'Ação', text: 'Order: Perform a melee strike. You may shuffle Bear\'s Soul into your deck.' }));
add(C({ id: 'X018', name: 'Behemoth', type: 'character', level: 5, classes: ['classless'], faction: 'mercenary', atk: [7, 5], ac: 15, skill: 7, hp: 3, unique: true, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'React: Once per turn, when a character moves within 1 rank of the Behemoth, inflict 1 wound on the character.' }));
add(C({ id: 'X019', name: 'Belt of Bear', type: 'item', level: 4, classes: ['fighter'], atk: [1], powerattack: 5, traits: [], typeline: 'Item', text: 'If this fighter is a Barbarian, he may perform the Powerattack feat an additional time per turn.' }));
add(C({ id: 'X020', name: 'Black Journal', type: 'item', level: 3, classes: ['wizard'], traits: [], typeline: 'Item', text: 'Evil characters only. This character is a Necromancer.' }));
add(C({ id: 'X021', name: 'Black Moss', type: 'item', level: 2, classes: ['classless'], traits: [], typeline: 'Item', text: 'Order: Spend Black Moss to do 1 wound to this character and 1 wound to a character in an adjacent rank. If Black Moss kills this character, you may choose to equip Black Moss to one of your characters in the same rank.' }));
add(C({ id: 'X022', name: 'Blackwaters', type: 'character', level: 3, classes: ['classless'], faction: 'mercenary', atk: [1, 1], ac: 16, skill: 0, hp: 2, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'May not equip items. React: Before Blackwaters suffers more than one wound: Make a Fortitude save (DC 10 + level of the characters inflicting the wounds) to reduce the wounds inflicted to one.' }));
add(C({ id: 'X023', name: 'Bone Fiend', type: 'character', level: 3, classes: ['rogue'], faction: 'elves', atk: [3, 3, 3], ac: 11, skill: 0, hp: 2, align: 'evil', traits: ['Undead'], typeline: 'Personagem — Elfo Morto-vivo', text: 'At end of turn, kill your Elven Branches character or banish an Elven Branches character in your discard pile. Order: Kill your other Undead: Bone Fiend gains +3 ATK this turn.' }));
add(C({ id: 'X024', name: 'Bracers of Deflection', type: 'item', level: 6, classes: ['wizard'], ac: 2, traits: ['Shield'], typeline: 'Item — Escudo', text: 'React: Once per turn, after this wizard is targeted with a strike: This wizard gains +2 AC until end of turn.' }));
add(C({ id: 'X025', name: 'Brinespawn', type: 'character', level: 1, classes: ['classless'], faction: 'mercenary', atk: [2], ac: 9, skill: 1, hp: 1, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'At the end of each turn, Brinespawn gains 1 Hit Point permanently.' }));
add(C({ id: 'X026', name: 'Burrowing Basilisk', type: 'character', level: 2, classes: ['rogue'], faction: 'mercenary', atk: [0, 0], ac: 12, skill: 0, hp: 1, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'React: Once per turn, after target character is hit with a melee strike by Basilisk: The target suffers one wound the next time he spends or stuns this turn.' }));
add(C({ id: 'X027', name: 'Cael Ben-Jinn', type: 'character', level: 4, classes: ['wizard'], faction: 'mercenary', atk: [5], ac: 10, skill: 11, hp: 2, align: 'good', traits: ['Summoner', 'Djinn'], typeline: 'Personagem — Mercenário Invocador Djinn', text: 'Spend React: After a melee strike, ranged strike, or action targets Cael, move him backward one rank: Cancel the action or strike.' }));
add(C({ id: 'X028', name: 'Camel', type: 'item', level: 6, classes: ['classless'], ac: 1, traits: ['Steed'], typeline: 'Item — Montaria', text: 'Order: Spend Camel: Move this character either forward one rank or to another position in this rank. Order: Once per turn, spend Camel: Ready a non-stunned item of Level 5 or less equipped to this character.' }));
add(C({ id: 'X029', name: 'Carcass Wyrm', type: 'character', level: 6, classes: ['wizard'], faction: 'mercenary', atk: [9, 5], ac: 19, skill: 13, hp: 4, unique: true, align: 'evil', traits: ['Dragon', 'Undead', 'Necromancer'], typeline: 'Personagem — Mercenário Dragão Morto-vivo Necromante', text: 'May not equip items. React: After Carcass Wyrm hits with a melee strike: The target must make a poison save (DC 15) or lose two levels permanently. Kill the target if this reduces him below level one. Order: Once per turn: Move forward or backward one rank.' }));
add(C({ id: 'X030', name: 'Chain Lightning', type: 'action', level: 5, classes: ['wizard'], traits: ['Lightning'], typeline: 'Ação — Raio', text: 'Spend Order: Perform a +7 ranged strike. If it kills, then this wizard may perform a +4 ranged strike against a character in a rank adjacent to the first target\'s rank. If the second strike kills, then this wizard may perform a +0 ranged strike against a character in a rank adjacent to the second target\'s rank. No rank can contain more than one target. These strikes inflict an additional wound.' }));
add(C({ id: 'X031', name: 'Chain the Psyche', type: 'action', level: 6, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: This wizard targets a character up to three ranks away. The target must succeed with a magic save (DC 21) or suffer two wounds.' }));
add(C({ id: 'X032', name: 'Churning Wrath', type: 'action', level: 2, classes: ['wizard'], traits: ['Frost'], typeline: 'Ação — Gelo', text: 'Spend Order: Perform a +3 ranged strike that inflicts an additional wound.' }));
add(C({ id: 'X033', name: 'Clay Golem', type: 'character', level: 3, classes: ['classless'], faction: 'mercenary', atk: [2], ac: 10, skill: 0, hp: 1, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'React: Before you put Clay Golem into play, stun any number of your ready characters. For each character you stun in this way, Clay Golem gains +1 ATK and +1 AC permanently. React: Before you put Clay Golem into play, kill any number of your ready characters. For each character you kill in this way, Clay Golem gains +1 hit point permanently.' }));
add(C({ id: 'X034', name: 'Cloak of Flames', type: 'item', level: 8, classes: ['wizard'], atk: [2], ac: 2, traits: ['Armor'], typeline: 'Item — Armadura', text: 'React: When this wizard is targeted with a melee strike or ranged strike, discard a spell from your hand to give the wizard an AC bonus until the end of the turn equal to twice the spell\'s level.' }));
add(C({ id: 'X035', name: 'Cobalt Land Dragon', type: 'item', level: 4, classes: ['fighter'], traits: ['Steed'], typeline: 'Item — Montaria', text: 'Order: Spend Land Dragon: Move forward one rank. Order: If Land Dragon is ready, put him into play adjacent to this fighter as a Level 2 classless character with only the Monster trait, +3 ATK, 12 AC, +0 Skill, 1 HP, and the text, "May not equip items."' }));
add(C({ id: 'X036', name: 'Corsis', type: 'character', level: 4, classes: ['wizard'], faction: 'elves', atk: [4], ac: 14, skill: 8, hp: 1, unique: true, align: 'good', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'React: Once per turn, after Corsis casts a spell: Return the spell to your hand from your discard pile.' }));
add(C({ id: 'X037', name: 'Croupir Dythanus', type: 'character', level: 4, classes: ['cleric'], faction: 'elves', atk: [5], ac: 15, skill: 9, hp: 1, unique: true, align: 'evil', traits: [], typeline: 'Personagem — Elfo', text: 'Spend Order: If Croupir is in your last occupied rank, stun Croupir: A target Warlord\'s player discards a number of cards from his hand equal to the number of other characters in this rank.' }));
add(C({ id: 'X038', name: 'Curious Mephit', type: 'item', level: 6, classes: ['wizard'], traits: ['Familiar'], typeline: 'Item — Familiar', text: 'React: Before target character within 2 ranks makes a save roll, spend Mephit: The target uses two dice for the roll. You may choose which one to use for the result.' }));
add(C({ id: 'X039', name: 'Curse of Broken Spire', type: 'action', level: 3, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Target character within three ranks (Two characters if the caster is an Illusionist) must succeed with a magic save (DC 8 + the caster\'s Skill + 5 if the caster is a Necromancer) or suffer a wound and, if the caster is a Summoner, you may search your deck for an equal or lower Level character and put it in your hand.' }));
add(C({ id: 'X040', name: 'Daanso Batoq', type: 'character', level: 4, classes: ['classless'], faction: 'mercenary', atk: [1], ac: 17, skill: 4, hp: 2, align: 'evil', traits: ['Monster', 'Undead'], typeline: 'Personagem — Mercenário Monstro Morto-vivo', text: 'May not equip items. Spend Order: Target a stunned character in an adjacent rank. The character suffers one wound and permanently loses a level. If the target is level zero, he or she is killed.' }));
add(C({ id: 'X041', name: 'Dark Monolith', type: 'character', level: 5, classes: ['wizard'], faction: 'elves', atk: [10], ac: 16, skill: 3, hp: 3, unique: true, align: 'evil', traits: ['Undead', 'Siege'], typeline: 'Personagem — Elfo Morto-vivo Cerco', text: 'May not equip items. Before Monolith is killed: Reveal all face down cards attached to Monolith. Put up to 7 Levels of revealed Elves into play, if possible. Remove Monolith and all other revealed cards from the game. Order: Once per turn, attach a card from your discard pile face down to Monolith: Target character within two ranks must succeed with a Magic save (DC 16) or suffer a wound.' }));
add(C({ id: 'X042', name: 'Death Fog', type: 'character', level: 4, classes: ['fighter'], faction: 'mercenary', atk: [5, 5], ac: 10, skill: 4, hp: 2, align: 'evil', traits: [], typeline: 'Personagem — Mercenário', text: 'May not equip items. When Death Fog enters play, all players may put a character with the Monster or Undead trait into their hands from their discard piles.' }));
add(C({ id: 'X043', name: 'Death Knight\'s Mail', type: 'item', level: 10, classes: ['cleric', 'fighter'], ac: 2, traits: ['Armor'], typeline: 'Item — Armadura', text: 'Fighter or cleric only. Elves equip this as an 8th level item. This character gains the Ethereal trait (odd strikes miss).' }));
add(C({ id: 'X044', name: 'Demon of Kvar', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [0], ac: 11, skill: 6, hp: 1, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'Spend Order: Perform a +8 ranged strike that stuns instead of wounds.' }));
add(C({ id: 'X045', name: 'Dimension Door', type: 'action', level: 5, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Target a number of characters whose combined Levels are less than or equal to this character\'s Level +2. Move each target forward or backward one rank. You may not move an opposing character if it will create an illegal rank.' }));
add(C({ id: 'X046', name: 'Doppleganger', type: 'character', level: 3, classes: ['classless'], faction: 'mercenary', atk: [3], ac: 14, skill: 3, hp: 2, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'React: After the Doppleganger kills an opposing character with a melee strike, the Doppleganger may permanently copy one of the following from that character (replacing the Doppleganger\'s stat): Class, Level, base ATKs, AC, hit points, or skill.' }));
add(C({ id: 'X047', name: 'Dragonkin', type: 'character', level: 4, classes: ['wizard'], faction: 'mercenary', atk: [5], ac: 14, skill: 6, hp: 2, align: 'evil', traits: ['Dragon'], typeline: 'Personagem — Mercenário Dragão', text: 'May not equip items. React: Once per turn, before falling forward: Do not spend or stun before moving. Spend Order: Perform a +3 ranged strike. Dragonkin may then perform a +3 ranged strike against a character that was adjacent to the first target.' }));
add(C({ id: 'X048', name: 'Dusty Shelves', type: 'item', level: 7, classes: ['wizard'], traits: ['Stance'], typeline: 'Item — Postura', text: 'Actins from items performed by this wizard gain +2 to strike rolls and DC saves. React: Before target character you control equips an item, spend Dusty Shelves: The target gains +1 Level for equipping the item. React: After performing a Spend Order from an item, spend Dusty Shelves: Ready this wizard.' }));
add(C({ id: 'X049', name: 'Ebonwood', type: 'item', level: 7, classes: ['cleric'], traits: [], typeline: 'Item', text: 'Order: Spend Ebonwood to give a character to give a character in this or an adjacent rank either +3 ATK or +3 AC until the end of the turn.' }));
add(C({ id: 'X050', name: 'Eirlas', type: 'character', level: 2, classes: ['rogue'], faction: 'elves', atk: [0], ac: 12, skill: 2, hp: 1, align: 'evil', traits: ['Scout', 'Elf'], typeline: 'Personagem — Elfo Batedor', text: 'Spend Order: Perform a +2 ranged strike. React: Before Eirlas dies: Perform a +4 ranged strike. Eirlas may perform this action while stunned.' }));
add(C({ id: 'X051', name: 'Ellyah', type: 'character', level: 4, classes: ['cleric'], faction: 'elves', atk: [4], ac: 14, skill: 8, hp: 2, align: 'evil', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'Spend Order: Target an opposing character up to two ranks away and a character in your army. Until the end of turn, the opposing character suffers -4 AC and the character in your army gains +4 AC.' }));
add(C({ id: 'X052', name: 'Enigmist', type: 'character', level: 3, classes: ['fighter'], faction: 'mercenary', atk: [3, 2], ac: 8, skill: 3, hp: 2, planar: true, align: 'evil', traits: ['Monster', 'Elemental'], typeline: 'Personagem — Mercenário Monstro Elemental', text: 'May not equip items. React: Once per turn, after another Monster in your army suffers wounds: Move forward one rank.' }));
add(C({ id: 'X053', name: 'Essila, Wild Raven', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [5], ac: 13, skill: 5, hp: 2, align: 'evil', traits: ['Illusionist', 'Human'], typeline: 'Personagem — Mercenário Ilusionista Humano', text: 'React: Once per turn: After a melee strike targets a character in this rank: Cancel the strike. One of your characters in this rank performs a melee strike.' }));
add(C({ id: 'X054', name: 'Extensions', type: 'action', level: 3, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: This wizard lets you look at the top five cards of your deck. You may put one card in your hand. Return the remaining cards to either the top or bottom of your deck, in any order.' }));
add(C({ id: 'X055', name: 'Eye Eater', type: 'character', level: 4, classes: ['wizard'], faction: 'mercenary', atk: [0], ac: 13, skill: 7, hp: 2, align: 'evil', traits: ['Monster', 'Mentalist'], typeline: 'Personagem — Mercenário Monstro Mentalista', text: 'May not equip items. Spend Order: Inflict 2 wounds on a stunned character within 1 rank. Spend Order: Target a character in a adjacent rank. That character must succeed at a magic save (DC 18) or become stunned.' }));
add(C({ id: 'X056', name: 'Face of Mirrors', type: 'action', level: 5, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Illusionists play this as a 3rd Level spell. Spend React: After an opposing character inflicts wounds on a character in your army with a melee strike: Inflict that many wounds on a character adjacent to the opposing character. Reduce the wounds being suffered by your characters to zero.' }));
add(C({ id: 'X057', name: 'Fayed Dythanus', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [2], ac: 11, skill: 4, hp: 1, align: 'evil', traits: ['Undead'], typeline: 'Personagem — Elfo Morto-vivo', text: 'Enter React: Fayed Dythanus casts a spell from your discard pile, then banish the spell.' }));
add(C({ id: 'X058', name: 'Fire Imp', type: 'item', level: 9, classes: ['wizard'], skill: 5, traits: ['Familiar'], typeline: 'Item — Familiar', text: '+5 Skill React: When targeting a spell, spend the Fire Imp to increase the range of the spell by two ranks.' }));
add(C({ id: 'X059', name: 'Flame Arrows', type: 'action', level: 2, classes: ['wizard'], traits: ['Fire'], typeline: 'Ação — Fogo', text: 'Spend Order: Perform a +2 ranged strike. This wizard may then perform a +2 ranged strike against a character that was adjacent to the first target.' }));
add(C({ id: 'X060', name: 'Flame Blade', type: 'action', level: 4, classes: ['fighter', 'wizard'], traits: ['Fire'], typeline: 'Ação — Fogo', text: 'Fighter and wizard only. While Flame Blade is scribed, this character gains +2 ATK and his actions that produce melee strikes are Fire actions. Order: Perform a +5 melee or ranged strike or attach Flame Blade to this character as if scribed.' }));
add(C({ id: 'X061', name: 'Flash Freeze', type: 'action', level: 5, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Until the end of the turn this wizard has the ability, "React: After an opposing character attacks: Target a character within two ranks who must succeed with a magic save (DC 6 + caster\'s skill) or suffer a wound."' }));
add(C({ id: 'X062', name: 'Flesh Gorger', type: 'character', level: 3, classes: ['rogue'], faction: 'elves', atk: [1, 1], ac: 13, skill: 3, hp: 2, align: 'evil', traits: ['Undead'], typeline: 'Personagem — Elfo Morto-vivo', text: 'Flesh Gorger gains +1 ATK for each Charge on all Flesh Gorgers in play. While Flesh Gorger has 3 or more Charges, he gains +3 AC and +1 HP. Order: Once per turn, remove a character in any discard pile from the game: Put a Charge on each Flesh Gorger in play.' }));
add(C({ id: 'X063', name: 'Frozen Tomb', type: 'action', level: 5, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Target a character within two ranks. Until the end of the turn, the character gains +5 AC and may not perform actions. The next two wounds inflicted on the character this turn are negated.' }));
add(C({ id: 'X064', name: 'Geltran', type: 'character', level: 3, classes: ['wizard'], faction: 'elves', atk: [3], ac: 12, skill: 4, hp: 1, align: 'evil', traits: ['Necromancer', 'Elf'], typeline: 'Personagem — Elfo Necromante', text: 'React: After Geltran is targeted with an opposing character\'s melee strike, if he is spent, you may take one character card from your discard pile and add it to your hand. This ability may be performed while stunned.' }));
add(C({ id: 'X065', name: 'Getraxos', type: 'character', level: 5, classes: ['fighter'], atk: [12, 6], ac: 10, skill: 6, hp: 3, unique: true, planar: true, align: 'evil', traits: ['Daemon'], typeline: 'Personagem — Demônio', text: 'Getraxos inflicts an additional wound with melee strikes and cannot be stunned by card effects. Order: Once per turn, kill a ready Thrall: Move forward one rank.' }));
add(C({ id: 'X066', name: 'Giehox Nemesis', type: 'character', level: 4, classes: ['wizard'], faction: 'mercenary', atk: [1, 1], ac: 15, skill: 10, hp: 2, unique: true, align: 'evil', traits: ['Necromancer', 'Undead', 'Lich'], typeline: 'Personagem — Mercenário Necromante Morto-vivo Lich', text: 'Order: Kill a character in your army to remove all wounds from Giehox.' }));
add(C({ id: 'X067', name: 'Gravity Well', type: 'action', level: 5, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Target up to two characters within four ranks who must each succeed with a magic save (DC 8 + caster\'s skill) or count as three characters for determining illegal ranks until the end of the turn. If the caster has no subclass, this spell\'s effects last until the end of the next turn. Characters may choose to fail.' }));
add(C({ id: 'X068', name: 'Greater Regeneration', type: 'action', level: 6, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Spend Order: Target a character in your army without a Greater Regeneration attached, and attach this card to the target. While this card is attached, that character has the ability: "Order: Once per turn, remove one wound from this character."' }));
add(C({ id: 'X069', name: 'Hack', type: 'character', level: 2, classes: ['cleric'], faction: 'mercenary', atk: [0], ac: 13, skill: 4, hp: 1, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'Spend Order: Target a character within two ranks. Inflict a penalty to AC on the target equal to twice the number of characters in the target\'s rank.' }));
add(C({ id: 'X070', name: 'Hail Storm', type: 'action', level: 6, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Select a rank within two ranks of this wizard. Perform a +2 ranged strike targeting each character in that rank.' }));
add(C({ id: 'X071', name: 'Havellin Tansiq', type: 'character', level: 5, classes: ['cleric'], faction: 'elves', atk: [2], ac: 14, skill: 10, hp: 2, warlord: true, unique: true, align: 'evil', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'Order: If Havellin Tansiq is your Warlord, kill an Elf in your army to give an Elf in your army +1 HP permanently.' }));
add(C({ id: 'X072', name: 'Helm of Undying', type: 'item', level: 8, classes: ['wizard'], ac: 1, only: 'Necromancer', traits: ['Helm'], typeline: 'Item — Elmo', text: 'Necromancer only. Order: Once per turn, kill a ready character in your army to put a character of equal or lower level from your discard pile into your hand. Spend Order: Kill a ready character in your army to put a character of equal or lower level from your discard pile into your hand.' }));
add(C({ id: 'X073', name: 'Hema', type: 'character', level: 4, classes: ['wizard'], faction: 'mercenary', atk: [4], ac: 10, skill: 6, hp: 1, align: 'evil', traits: ['Undead', 'Vampire'], typeline: 'Personagem — Mercenário Morto-vivo Vampiro', text: 'React: Once per turn, when a character within 2 ranks dies from a melee strike or ranged strike, Hema makes a Charisma check (DC 20). If successful, Hema gains 1 HP permanently.' }));
add(C({ id: 'X074', name: 'Howling Vardog', type: 'item', level: 7, classes: ['wizard'], skill: 3, traits: ['Familiar'], typeline: 'Item — Familiar', text: '+3 Skill Order: Suffer a wound: Put Howling Vardog into play adjacent to this character as a 1 HP character with Level, ATK, AC, and Skill equal to this character.' }));
add(C({ id: 'X075', name: 'Hungry Dead', type: 'character', level: 3, classes: ['rogue'], faction: 'elves', atk: [3, 3], ac: 15, skill: 2, hp: 1, charges: 1, align: 'evil', traits: ['Undead'], typeline: 'Personagem — Elfo Morto-vivo', text: 'React: Before Hungry Dead is killed, remove a charge token: After dying, return Hungry Dead to play in its current rank and orientation and without any charge tokens.' }));
add(C({ id: 'X076', name: 'Illusionary Defense', type: 'action', level: 5, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Illusionists play this as a 3rd level spell. Spend Order: Until the end of the turn, any character making a melee strike against a character in this wizard\'s army must make a magic save (DC 10 + the targeted character\'s level) or their melee strike is cancelled.' }));
add(C({ id: 'X077', name: 'Improved Invisibility', type: 'action', level: 4, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Illusionists play this as a 2nd level spell. Spend Order: Attach this card to a character within 2 ranks. While this card is attached, the character gains Stealth +10 and may not be targeted by characters. This effect ends after the character performs a strike or action that targets another character, or the end of the next turn, whichever comes first.' }));
add(C({ id: 'X078', name: 'Infernal Designs', type: 'action', level: 5, classes: ['cleric', 'wizard'], traits: [], typeline: 'Ação', text: 'Wizard or cleric only. This is a spell. A character may play only one Infernal Designs per turn. React: After this character kills an opposing character with a strike or action, attach this card to this character. While it is attached this character has +1 Hit Point.' }));
add(C({ id: 'X079', name: 'Ironhall\'s Rise', type: 'action', level: 6, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Gargoyle and Druid only. Spend Order: Target a rank in play. Each character in that rank must make a Dexterity save (DC 15, DC 20 if the caster is a Gargoyle) or move back one rank and become spent.' }));
add(C({ id: 'X080', name: 'Ivory Ring', type: 'item', level: 5, classes: ['wizard'], traits: [], typeline: 'Item', text: 'React: Before another character you control makes a ranged strike roll, spend Ivory Ring: The strike gains +5.' }));
add(C({ id: 'X081', name: 'Jackals of Mourn', type: 'character', level: 4, classes: ['rogue'], faction: 'mercenary', atk: [4, 6], ac: 6, skill: 0, hp: 1, planar: true, align: 'good', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'May not equip items. Order: Once per turn, if Jackals of Mourn are in rank 4 or higher, move forward three ranks Order: Move backward three ranks.' }));
add(C({ id: 'X082', name: 'Jevae', type: 'character', level: 3, classes: ['wizard'], faction: 'elves', atk: [1], ac: 12, skill: 5, hp: 1, align: 'evil', traits: ['Necromancer', 'Elf'], typeline: 'Personagem — Elfo Necromante', text: 'Spend React: After Jevae enters play, target an opposing first rank: Each character in that rank must succeed with a magic save (DC 9) or suffer a wound.' }));
add(C({ id: 'X083', name: 'Journal Entry', type: 'item', level: 7, classes: ['classless'], traits: ['Book'], typeline: 'Item — Livro', text: 'Spend Order: Banish Journal Entry: Search your deck for an action this character can perform while ready, reveal it, put it into your hand, then shuffle.' }));
add(C({ id: 'X084', name: 'Kaimir', type: 'character', level: 3, classes: ['rogue', 'wizard'], faction: 'elves', atk: [4], ac: 14, skill: 8, hp: 2, scribe: 3, entersAs: 4, align: 'evil', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'Kaimir is a rogue and a wizard. Kaimir enters play as if she were Level 4. Spend Order: Perform two +5 ranged strikes. This action is a spell.' }));
add(C({ id: 'X085', name: 'Kapix', type: 'character', level: 1, classes: ['rogue'], faction: 'elves', atk: [0], ac: 11, skill: 1, hp: 1, align: 'evil', traits: ['Scout'], typeline: 'Personagem — Elfo Batedor', text: 'React: After Kapix enters play: Discard an item within two ranks.' }));
add(C({ id: 'X086', name: 'Kargaz Dythanus', type: 'character', level: 4, classes: ['wizard'], faction: 'elves', atk: [5], ac: 11, skill: 8, hp: 2, scribe: 6, align: 'evil', traits: ['Necromancer'], typeline: 'Personagem — Elfo Necromante', text: 'Kargaz may perform actions while stunned. React: After Kargaz enters play: Put a Level 1 Undead from your discard pile into play in any rank. React: Before Kargaz leaves play: Put a Level 1 Undead from your discard pile into play in any of your ranks.' }));
add(C({ id: 'X087', name: 'Kcal\'den\'s Bracers', type: 'item', level: 9, classes: ['wizard'], ac: 1, unique: true, skill: 6, hpBonus: 1, traits: ['Shield'], typeline: 'Item — Escudo', text: 'This wizard has +1 level, +6 skill, and +1 Hit Point. Order: Once per turn: Gain Charisma +4, Scribe +4, or Magic Resistance +4 until the end of the turn.' }));
add(C({ id: 'X088', name: 'Kelemmen', type: 'character', level: 3, classes: ['wizard'], faction: 'elves', atk: [0], ac: 12, skill: 5, hp: 1, align: 'evil', traits: ['Necromancer'], typeline: 'Personagem — Elfo Necromante', text: 'Spend Order: Put an Elf from your discard pile into play face down in rank 1 as a level 1 Undead Skeleton with +3 ATK, 10 AC, and 1 HP. When that Skeleton dies, remove it from the game.' }));
add(C({ id: 'X089', name: 'Kerebrus\' Signet', type: 'item', level: 9, classes: ['classless'], unique: true, skill: 3, traits: [], typeline: 'Item', text: '+3 Skill May only be equipped by a Mercenary character. React: Before you put a Mercenary into play, discard the signet to reduce the entering rank of the character by up to 2 ranks.' }));
add(C({ id: 'X090', name: 'Keridwen', type: 'character', level: 2, classes: ['rogue'], faction: 'mercenary', atk: [0], ac: 9, skill: 0, hp: 1, align: 'good', traits: ['Human'], typeline: 'Personagem — Mercenário Humano', text: 'Spend Order: Perform a +4 ranged strike.' }));
add(C({ id: 'X091', name: 'Khilkhameth', type: 'character', level: 5, classes: ['cleric'], faction: 'elves', atk: [5, 0], ac: 15, skill: 10, hp: 3, warlord: true, align: 'evil', traits: ['Elf', 'Druid'], typeline: 'Personagem — Elfo Druida', text: 'Opposing stunned characters suffer -3 AC. Order: Once per turn, discard a card: Put a Forest of Bone from your collection into play in an opposing front rank.' }));
add(C({ id: 'X092', name: 'Kilis of Flesh', type: 'character', level: 4, classes: ['wizard'], faction: 'elves', atk: [1], ac: 13, skill: 6, hp: 2, unique: true, align: 'evil', traits: ['Necromancer', 'Monster', 'Elf'], typeline: 'Personagem — Elfo Necromante Monstro', text: 'May remain spent. Spend React: After an Elf dies during the decree phase: Return the Elf to play spent in the same location. It permanently gains the Undead trait, +3 ATK and +1 HP. Kill the Elf if Kilis of Flesh readies, stuns, or leaves play.' }));
add(C({ id: 'X093', name: 'Kinnell', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [2], ac: 11, skill: 4, hp: 1, align: 'evil', traits: [], typeline: 'Personagem — Elfo', text: 'Kinnell inflicts an additional wound with ranged strikes against lower Level characters. Spend Order: Perform a +2 ranged strike.' }));
add(C({ id: 'X094', name: 'Leviathan', type: 'character', level: 6, classes: ['classless'], faction: 'mercenary', atk: [11, 9, 5], ac: 16, skill: 7, hp: 5, unique: true, align: 'evil', traits: ['Monster', 'Aquatic'], typeline: 'Personagem — Mercenário Monstro Aquático', text: 'May not equip items. React: After target ready character is hit with a melee strike by Leviathan: The target must succeed with a reflex save (DC 15) or become spent.' }));
add(C({ id: 'X095', name: 'Lordly Might', type: 'action', level: 5, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Order: All target non-stunned characters within two ranks must succeed with a magic save (DC = this wizard\'s Skill) or become stunned. Spend Order: All target opposing non-stunned characters within two ranks must succeed with a magic save (DC 5 + this wizard\'s Skill) or become spent. Spent characters who fail become stunned instead.' }));
add(C({ id: 'X096', name: 'Maingal Tansiq', type: 'character', level: 1, classes: ['fighter'], faction: 'elves', atk: [0], ac: 10, skill: 1, hp: 1, align: 'evil', traits: ['Undead', 'Knight'], typeline: 'Personagem — Elfo Morto-vivo Cavaleiro', text: 'While you have 12 or more cards in your discard pile Maingal Tansiq has +4 ATK, +4 AC, +1 HP, the Paladin trait, and the text "Wounds from this character\'s melee strikes may not be reduced."' }));
add(C({ id: 'X097', name: 'Mana Shield', type: 'action', level: 2, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Remove Mana Shield from the game after you play it. Order: Attach a wizard spell from your discard pile to a character in play. While it is attached, the character has +2 AC and Magic Resistance +2. If the character leaves play, put the wizard spell in your hand.' }));
add(C({ id: 'X098', name: 'Mass Hallucination', type: 'action', level: 6, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Illusionist only. Spend Order: Target an army in play. As long as this character is spent, characters in the target army must succeed at a perception check (DC = 15) after targeting each melee and ranged strike or the strike is cancelled. The effects of this spell end immediately if the caster becomes Stunned or Ready. The caster may choose to remain spent during the Ready phase.' }));
add(C({ id: 'X099', name: 'Meri-es-anch', type: 'character', level: 1, classes: ['cleric'], faction: 'mercenary', atk: [2], ac: 12, skill: 2, hp: 1, charisma: 10, align: 'good', traits: ['Knight'], typeline: 'Personagem — Mercenário Cavaleiro', text: 'Sem texto de regra.' }));
add(C({ id: 'X100', name: 'Metamorphosis', type: 'action', level: 3, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Monster only. Order: Kill this character: Put a Monster up to two levels higher from your hand into play in this character\'s position before fixing any illegal ranks.' }));
add(C({ id: 'X101', name: 'Mistiff', type: 'character', level: 3, classes: ['rogue'], faction: 'mercenary', atk: [2, 2], ac: 14, skill: 3, hp: 2, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'You must have an Illusionist in your army to bring Mistiff in to play. Characters hit by Mistiff\'s melee strikes are stunned but not wounded.' }));
add(C({ id: 'X102', name: 'Morghen Dythanus', type: 'character', level: 5, classes: ['wizard'], faction: 'elves', atk: [1, 1], ac: 15, skill: 11, hp: 3, warlord: true, unique: true, align: 'evil', traits: ['Lich', 'Necromancer', 'Undead', 'Elf'], typeline: 'Personagem — Elfo Lich Necromante Morto-vivo', text: 'Other Elf wizards in this rank are +1 level for casting spells.' }));
add(C({ id: 'X103', name: 'Necklace of Spell Storing', type: 'item', level: 7, classes: ['wizard'], scribe: 2, traits: ['Necklace'], typeline: 'Item — Colar', text: 'Limited React: After this character casts a non-scribed spell: Succeed with a Scribe check (DC 22) to attach the spell to this character as if scribed.' }));
add(C({ id: 'X104', name: 'Nightclaw', type: 'character', level: 1, classes: ['fighter'], faction: 'mercenary', atk: [1], ac: 1, skill: 1, hp: 1, planar: true, align: 'evil', traits: ['Monster', 'Abyssal'], typeline: 'Personagem — Mercenário Monstro Abissal', text: 'Nightclaw gains +1 ATK for each other Abyssal in this rank.' }));
add(C({ id: 'X105', name: 'No Rest', type: 'action', level: 4, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Necromancer only. Spend React: After target opposing character dies: If this wizard succeeds with a Skill check (DC = five times the target\'s Level) return the character to play, spent, in your first rank under your control with the Undead trait.' }));
add(C({ id: 'X106', name: 'Nothiel Elestra', type: 'character', level: 4, classes: ['cleric'], faction: 'elves', atk: [3, 0], ac: 13, skill: 7, hp: 2, align: 'evil', traits: ['Druid', 'Elf'], typeline: 'Personagem — Elfo Druida', text: 'Order: Once per turn, remove a card in any dicard pile from the game, target a non-Warlord Undead that has not received any permanent bonuses: The target permanently gains +2 ATK and AC. Spend Order: Move an Undead you control forward one rank.' }));
add(C({ id: 'X107', name: 'Obliterate', type: 'action', level: 5, classes: ['fighter'], traits: [], typeline: 'Ação', text: 'Spend Order: If this character is in your first rank, target up to two non-Warlord characters within 2 ranks: Perform a melee strike against each target. If the strike hits, move the target forward one rank. Perform an attack without spending.' }));
add(C({ id: 'X108', name: 'Ophorus', type: 'character', level: 5, classes: ['cleric'], faction: 'elves', atk: [4, 1], ac: 15, skill: 11, hp: 2, unique: true, align: 'evil', traits: ['Druid'], typeline: 'Personagem — Elfo Druida', text: 'Spend Order: Target a rank within three ranks. Ready characters moving out of that rank become spent before moving, and spent characters moving out become stunned.' }));
add(C({ id: 'X109', name: 'Paradigm Shift', type: 'action', level: 4, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'React: Before an illegal rank is fixed: Target a character in that rank. The target must fall forward to fix the illegal rank.' }));
add(C({ id: 'X110', name: 'Phantasm', type: 'action', level: 4, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Illusionists cast this as a 2nd level spell. Spend Order: Search your deck for a character of equal or lower level and put it into play in the first rank, ignoring level requirements and loyalty penalties. The character is killed after it suffers one or more wounds or at the end of the turn, whichever comes first.' }));
add(C({ id: 'X111', name: 'Pledged Oath', type: 'item', level: 6, classes: ['cleric'], traits: [], typeline: 'Item', text: 'React: Before this cleric casts a spell, inflict one wound on him: Raise his level by 2 for casting the spell.' }));
add(C({ id: 'X112', name: 'Power Word Kill', type: 'action', level: 5, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'React: After target character targets this wizard with a melee strike: The target must succeed with a magic save (DC 20) or suffer two wounds.' }));
add(C({ id: 'X113', name: 'Pravian', type: 'character', level: 3, classes: ['fighter'], faction: 'elves', atk: [5, 2], ac: 8, skill: 5, hp: 1, planar: true, align: 'evil', traits: ['Paladin', 'Undead'], typeline: 'Personagem — Elfo Paladino Morto-vivo', text: 'Daybreak - React: After entering play: If it is the first turn, move forward one rank and gain Powerattack +10 permanently. Nightfall - React: After entering play: If it is not the first turn permanently gain +1 HP and "After you roll Initiative: Opposing characters within one rank must succeed with a magic save (DC 11) or suffer a wound."' }));
add(C({ id: 'X114', name: 'Pull the Strings', type: 'action', level: 4, classes: ['wizard', 'wizard'], traits: [], typeline: 'Ação', text: 'Bards and wizards only. This is a spell. Spend Order: Target a lower-level non-Warlord character who must make a will save (DC 20). If that character fails the save, that character gains Stealth +15 and is under your control until the end of the turn.' }));
add(C({ id: 'X115', name: 'Remorna', type: 'character', level: 3, classes: ['wizard'], faction: 'elves', atk: [0], ac: 15, skill: 8, hp: 1, align: 'evil', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'Limited Order: Attach a card from your discard pile face down to Remorna: Perform a +4 ranged strike. This is a Frost action and a spell. Death React: Reveal all face down cards attached to Remorna. Shuffle all revealed spells into your deck. Banish all other revealed cards.' }));
add(C({ id: 'X116', name: 'Rescue', type: 'action', level: 3, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Warlord only. React: After a character in your army is targeted by an action (not a melee strike): Cancel the action and attach Rescue. While it is attached, this character has -5 skill.' }));
add(C({ id: 'X117', name: 'Return to Us', type: 'action', level: 5, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Necromancers may perform this spell regardless of class restrictions. Spend Order: You may discard a card, target one (two if you discarded a card) lower Level character(s) in your discard pile: Retrieve the target(s) and put them into your hand.' }));
add(C({ id: 'X118', name: 'Revsheth', type: 'character', level: 2, classes: ['rogue'], faction: 'elves', atk: [3], ac: 13, skill: 1, hp: 1, align: 'evil', traits: ['Undead'], typeline: 'Personagem — Elfo Morto-vivo', text: 'Your Level 3 or greater Necromancers have the ability "Spend Order: Return Revsheth from your discard pile to your hand."' }));
add(C({ id: 'X119', name: 'Ring of Spell Storing', type: 'item', level: 6, classes: ['wizard'], traits: [], typeline: 'Item', text: 'Spend Order: Reveal from your hand and attach to this item a wizard spell of 5th level or less. You may discard the attached spell at any time to play it as if it were in your hand.' }));
add(C({ id: 'X120', name: 'Ring of Vorn', type: 'item', level: 3, classes: ['wizard'], traits: [], typeline: 'Item', text: 'Order: Spend Ring of Vorn, target a character in this rank: Move the target forward or backward one rank.' }));
add(C({ id: 'X121', name: 'Rise, and Obey!', type: 'action', level: 5, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Summoner only. Spend Order: Search your deck for a character card, show it to the other players, and put it in your hand.' }));
add(C({ id: 'X122', name: 'SS-Slik', type: 'character', level: 1, classes: ['fighter'], faction: 'mercenary', atk: [2], ac: 10, skill: 0, hp: 1, align: 'evil', traits: ['Barbarian', 'Monster', 'Sutek'], typeline: 'Personagem — Mercenário Bárbaro Monstro Sutek', text: 'React: After SS-Slik enters play: If your Warlord is a Mercenary, SS-Slik gains +2 ATK and Powerattack +8 until end of turn.' }));
add(C({ id: 'X123', name: 'SS-saurth', type: 'character', level: 2, classes: ['fighter'], faction: 'mercenary', atk: [1], ac: 13, skill: 1, hp: 1, align: 'evil', traits: ['Barbarian', 'Monster'], typeline: 'Personagem — Mercenário Bárbaro Monstro', text: 'SS-saurth may not equip Armor. Order: Once per turn: Perform a melee strike with an ATK of +3. Weapons equipped by SS-saurth are considered blank for the duration of this strike.' }));
add(C({ id: 'X124', name: 'Sal\'Azar', type: 'character', level: 5, classes: ['wizard'], faction: 'mercenary', atk: [1, 1], ac: 14, skill: 11, hp: 3, warlord: true, align: 'evil', traits: ['Daemon', 'Summoner'], typeline: 'Personagem — Mercenário Demônio Invocador', text: 'Your Daemons do not suffer a loyalty penalty. Your characters that are not Daemons or Monsters gain the Thrall trait. Order: Twice per turn, kill a Level X Thrall: Reveal the top 7 cards of your deck. You may put a Level X+1 or lower Daemon or Monster into play into the former location of the Thrall and with the same orientation.' }));
add(C({ id: 'X125', name: 'Sal\'Azar the Gilded', type: 'character', level: 7, classes: ['wizard'], faction: 'mercenary', atk: [9, 7, 5], ac: 17, skill: 13, hp: 5, align: 'evil', traits: ['Daemon', 'Lich', 'Necromancer', 'Summoner'], typeline: 'Personagem — Mercenário Demônio Lich Necromante Invocador', text: 'Sal\'Azar may target spells as if he were in the same location of any ready Monster or Daemon you control. Order: Kill target Level X character: Put an X+2 or lower Level character from your hand into play in the target\'s former location. React: After Sal\'Azar targets a strike or spell: Destroy an item equipped to the target or discard a card attached to the target.' }));
add(C({ id: 'X126', name: 'Sedwin Elfhunter', type: 'character', level: 3, classes: ['wizard'], faction: 'elves', atk: [0], ac: 11, skill: 3, hp: 1, align: 'evil', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'Spend Order: Perform a ranged strike with a bonus equal to Sedwin\'s Skill. React: After Sedwin kills a character: Sedwin permanently gains +1 Skill. If the character was an Elf, he also permanently gains +1 Level. Sedwin cannot exceed Level 5 using this react.' }));
add(C({ id: 'X127', name: 'Severed of Bone', type: 'character', level: 4, classes: ['cleric'], faction: 'elves', atk: [5, 0], ac: 15, skill: 6, hp: 2, align: 'evil', traits: ['Undead'], typeline: 'Personagem — Elfo Morto-vivo', text: 'Saves from Severed of Bone\'s actions gain +1 DC for each Necromancer you control. Order: Once per turn, discard a card: Target character within three ranks must succeed with a magic save (DC 15) or become stunned.' }));
add(C({ id: 'X128', name: 'Severed of Flesh', type: 'action', level: 4, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'React: After one of your unstunned characters dies, before fixing ranks: Return the character to play in the same location with the Undead trait and one hit point. If the caster is not a Necromancer, spend the target.' }));
add(C({ id: 'X129', name: 'Shadow Breath', type: 'character', level: 4, classes: ['rogue'], faction: 'mercenary', atk: [7, 2], ac: 5, skill: 4, hp: 2, planar: true, align: 'evil', traits: ['Monster', 'Abyssal', 'Illusionist'], typeline: 'Personagem — Mercenário Monstro Abissal Ilusionista', text: 'Order: Once per game, attach a level 1 or 2 wizard spell from your discard pile to Shadow Breath. React: After Shadow Breath performs a melee strike, spend a spell attached to him: Cast the spell as if he were a wizard.' }));
add(C({ id: 'X130', name: 'Shah\'syss', type: 'character', level: 5, classes: ['fighter'], faction: 'mercenary', atk: [6, 6], ac: 15, skill: 6, hp: 4, warlord: true, align: 'evil', traits: ['Barbarian', 'Monster', 'Sutek'], typeline: 'Personagem — Mercenário Bárbaro Monstro Sutek', text: 'Your other Monsters gain +2 ATK. React: After Shah\'syss kills an opposing character: Move a Monster you control forward one rank.' }));
add(C({ id: 'X131', name: 'Shan-Kassyn', type: 'character', level: 6, classes: ['wizard'], atk: [8, 5, 2], ac: 10, skill: 10, hp: 3, planar: true, align: 'evil', traits: ['Daemon', 'Summoner'], typeline: 'Personagem — Demônio Invocador', text: 'While in your hand, your The Chosen have the ability, "Spend Order: Reveal and shuffle Shan-Kassyn into your deck: Draw a card." React: Once per turn, before you put a Daemon into play: Reduce the Daemon\'s entering rank by one, if possible.' }));
add(C({ id: 'X132', name: 'Shroud of Lost Souls', type: 'item', level: 7, classes: ['wizard'], ac: 2, unique: true, traits: ['Armor'], typeline: 'Item — Armadura', text: 'Order: Spend Shroud of Lost Souls, remove a character in any discard pile from the game, target a character within two ranks: The target must succeed with a magic save (DC 11 + Level of the removed character) or suffer a wound (two if this wizard is a Necromancer).' }));
add(C({ id: 'X133', name: 'Sigil of Salvation', type: 'action', level: 4, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Spend Order: Attach Sigil of Salvation to another character. While it is attached, that character has the ability "React: Before suffering wounds discard Sigil of Salvation: The character inflicting the wounds must succeed with a magic save (DC 17) or the wounds are reduced to zero and the character suffers and equal number of wounds."' }));
add(C({ id: 'X134', name: 'Skeletal Archer', type: 'character', level: 2, classes: ['rogue'], faction: 'elves', atk: [2], ac: 13, skill: 2, hp: 1, align: 'evil', traits: ['Undead'], typeline: 'Personagem — Elfo Morto-vivo', text: 'While there is a dungeon in play, Skeletal Archer has Marksmanship +8. Spend Order: Perform a +2 ranged strike.' }));
add(C({ id: 'X135', name: 'Skincrawler', type: 'character', level: 2, classes: ['fighter'], faction: 'mercenary', atk: [0, 0], ac: 5, skill: 4, hp: 1, planar: true, align: 'evil', traits: ['Monster', 'Abyssal'], typeline: 'Personagem — Mercenário Monstro Abissal', text: 'Order: Spend an Abyssal in the rank in front of this one: Move Skincrawler forward one rank. If Skincrawler is in the 1st rank, he may attack.' }));
add(C({ id: 'X136', name: 'Slash', type: 'character', level: 2, classes: ['cleric'], faction: 'mercenary', atk: [3], ac: 10, skill: 4, hp: 1, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'Spend Order: Target a character within two ranks. Inflict a penalty to ATK and ranged strikes on the target equal to the number of characters in the target\'s rank.' }));
add(C({ id: 'X137', name: 'Spectre of Madness', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [2], ac: 10, skill: 4, hp: 1, align: 'evil', traits: ['Undead'], typeline: 'Personagem — Elfo Morto-vivo', text: 'While Spectre of Madness is in the discard pile your Necromancers have the ability "Spend Order: Remove Spectre of Madness from the game and target an item within 2 ranks: Succeed with a Skill check (DC 8 + item\'s Level) to destroy the item." Spend Order: Perform a +4 ranged strike.' }));
add(C({ id: 'X138', name: 'Spirit Wing', type: 'character', level: 3, classes: ['classless'], faction: 'mercenary', atk: [2, 2, 4], ac: 13, skill: 0, hp: 2, align: 'evil', traits: ['Dragon', 'Monster'], typeline: 'Personagem — Mercenário Dragão Monstro', text: 'May not equip items. Order: Once per turn, discard a card from your hand to move forward or backward one rank.' }));
add(C({ id: 'X139', name: 'Ssithiss, Sutek King', type: 'character', level: 6, classes: ['fighter', 'rogue'], faction: 'mercenary', atk: [15, 8], ac: 18, skill: 9, hp: 4, align: 'evil', traits: ['Assassin', 'Barbarian', 'Monster'], typeline: 'Personagem — Mercenário Assassino Bárbaro Monstro', text: 'Ssithiss, Sutek King is a rogue and a fighter. React: Once per turn, after a character targets a spell or ranged strike: Perform a melee strike targeting that character.' }));
add(C({ id: 'X140', name: 'Staff of Command', type: 'item', level: 7, classes: ['wizard'], traits: [], typeline: 'Item', text: 'Order: Spend Staff of Command: Target a character within four ranks. The target must succeed with a magic save (DC 15) or count as three charactes for determing illegal ranks unitl the end of turn.' }));
add(C({ id: 'X141', name: 'Stolen Destiny', type: 'action', level: 1, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Spend Order: Target non-Warlord character within 2 ranks must succeed with a destiny save (DC 15) or this character is killed and you permanently gain control of the target.' }));
add(C({ id: 'X142', name: 'Strengthen', type: 'action', level: 1, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Order: Target character has +1 Level until end of turn.' }));
add(C({ id: 'X143', name: 'Suicidal Charge', type: 'action', level: 1, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Spend Order: Move this character forward one rank. If this moves the character into the 1st rank, he or she may immediately perform an attack without spending, and with an additional melee strike (ATK +1). This character is killed at the end of the turn.' }));
add(C({ id: 'X144', name: 'Summon Lesser Fiend', type: 'action', level: 6, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Summoners have +1 Level for performing this action. Spend Order: Remove target ready character in your army from the game: Put this card into play in the target\'s location as a Level 4 fighter with the Monster trait, +5/+3/+1 ATK, 17 AC, +5 Skill and HP equal to the target\'s Level.' }));
add(C({ id: 'X145', name: 'Sustaining Aura', type: 'action', level: 3, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Spend Order: Target a spent but not stunned lower-Level character: Ready the target. If this character is a Cantor, the target has +5 ATK, AC, and Skill until end of turn. If this character is a Druid, you may move the target forward or backward one rank. If this character is a Seer, the target\'s next die roll this turn is a Critical Success.' }));
add(C({ id: 'X146', name: 'Talyn', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [0], ac: 10, skill: 3, hp: 1, align: 'good', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'Spend Order: Discard a card: Perform a number of +0 ranged strikes equal to Talyn\'s Level.' }));
add(C({ id: 'X148', name: 'The Biting West Wind', type: 'character', level: 2, classes: ['rogue'], faction: 'elves', atk: [4], ac: 4, skill: 3, hp: 1, planar: true, align: 'evil', traits: ['Monster', 'Undead'], typeline: 'Personagem — Elfo Monstro Morto-vivo', text: 'May not equip items. React: Once per turn, after an opposing character spends or stuns due to a card effect or falling forward: Perform a +6 ranged strike.' }));
add(C({ id: 'X149', name: 'The Cutting North Wind', type: 'character', level: 4, classes: ['fighter'], faction: 'elves', atk: [6, 6], ac: 8, skill: 5, hp: 2, planar: true, align: 'evil', traits: ['Undead', 'Monster'], typeline: 'Personagem — Elfo Morto-vivo Monstro', text: 'May not equip items. The Cutting North Wind\'s melee strikes inflict an additional wound. Order: Inflict a wound on target spent character within 1 rank: Move the target forward or backward one rank.' }));
add(C({ id: 'X150', name: 'The Howling East Wind', type: 'character', level: 3, classes: ['wizard'], faction: 'elves', atk: [3, 3], ac: 6, skill: 6, hp: 2, planar: true, align: 'evil', traits: ['Monster', 'Undead'], typeline: 'Personagem — Elfo Monstro Morto-vivo', text: 'May not equip items. React: Once per turn, after target opposing equal or lower Level character enters play: The target may not attack or maneuver until end of turn. Spend Order: Spend target equal or lower Level character within 2 ranks.' }));
add(C({ id: 'X151', name: 'The Lost Bride', type: 'character', level: 3, classes: ['fighter', 'rogue'], faction: 'elves', atk: [6, 2], ac: 15, skill: 7, hp: 2, entersAs: 4, align: 'evil', traits: ['Undead', 'Elf'], typeline: 'Personagem — Elfo Morto-vivo', text: 'The Lost Bride is a fighter and a rogue and enters play as if she were Level 4. Remove The Lost Bride from the game after she dies. React: After The Lost Bride enters play: Draw a card. React: Before target character is killed by her: Remove the target from the game after he dies. Remove all wounds from her.' }));
add(C({ id: 'X152', name: 'Thunic Wyvern', type: 'character', level: 2, classes: ['classless'], faction: 'mercenary', atk: [3], ac: 13, skill: 1, hp: 1, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'Wyvern may perform rogue action cards. Order: Once per turn: Move forward or backward one rank.' }));
add(C({ id: 'X153', name: 'Tower Shield', type: 'item', level: 5, classes: ['fighter'], ac: 2, traits: ['Shield', 'Treasure'], typeline: 'Item — Escudo Tesouro', text: 'React: After this fighter is targeted with a ranged strike, spend Tower Shield: Gain +10 AC for the duration of the strike.' }));
add(C({ id: 'X154', name: 'Treyik', type: 'character', level: 1, classes: ['cleric'], faction: 'elves', atk: [2], ac: 10, skill: 3, hp: 1, align: 'evil', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'After Treyik is discarded from your hand, you may put him into play. Order: Kill one of your Undead: Target Elven Branches character gains +3 ATK and AC this turn.' }));
add(C({ id: 'X155', name: 'Trogid', type: 'character', level: 1, classes: ['cleric'], faction: 'mercenary', atk: [2], ac: 10, skill: 2, hp: 1, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'Death React: Your target Monster Journeys (moves forward or backward one rank).' }));
add(C({ id: 'X156', name: 'Tsunami', type: 'action', level: 5, classes: ['wizard'], traits: ['Frost'], typeline: 'Ação — Gelo', text: 'Spend Order: Target all characters in a rank within two ranks: Each target must make two magic saves (DC 5 + this wizard\'s Skill). If one save is failed, the target becomes spent. If both are failed, the target becomes spent and suffers two wounds.' }));
add(C({ id: 'X157', name: 'Tyyphera', type: 'character', level: 3, classes: ['wizard'], faction: 'elves', atk: [4], ac: 13, skill: 8, hp: 2, align: 'evil', traits: ['Aquatic', 'Elf'], typeline: 'Personagem — Elfo Aquático', text: 'While Tyyphera is in your discard pile, if you control an [Elf] Warlord, opposing characters suffer -2 skill. This penalty only applies once for all cards named Tyyphera. Limited Order: You may spend Tyyphera: Target character within two ranks must succeed with a poison save (DC 11, 15 if you spent Tyyphera) or suffer a wound.' }));
add(C({ id: 'X158', name: 'Unakhan', type: 'character', level: 4, classes: ['fighter'], faction: 'mercenary', atk: [4, 4], ac: 14, skill: 3, hp: 2, align: 'evil', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'May not equip Weapons. React: After Unakhan hits with a melee strike, make a Skill check (DC 15). If successful, his next melee strike is a Critical Success. This effect is lost at the end of the turn.' }));
add(C({ id: 'X159', name: 'Unclean Spirits', type: 'character', level: 3, classes: ['rogue'], faction: 'elves', atk: [1], ac: 6, skill: 2, hp: 2, planar: true, align: 'evil', traits: ['Undead'], typeline: 'Personagem — Elfo Morto-vivo', text: 'React: After Unclean Spirits inflict a wound with a melee strike or spell, remove one wound from them.' }));
add(C({ id: 'X160', name: 'Undead Sahuagin', type: 'character', level: 3, classes: ['rogue'], faction: 'elves', atk: [5, 1], ac: 14, skill: 4, hp: 2, stealth: 8, align: 'evil', traits: ['Undead'], typeline: 'Personagem — Elfo Morto-vivo', text: 'While adjacent to Undead Sahuagin, opposing characters gain the Poison trait. React: Before Undead Sahuagin is killed: All opposing characters witin one rank gain the Poison trait until end of turn.' }));
add(C({ id: 'X161', name: 'Venom Vines', type: 'action', level: 4, classes: ['wizard'], traits: ['Physical'], typeline: 'Ação — Físico', text: 'React: Before this character kills target opposing character: Characters in the first rank of the target\'s formation gain the Poison trait and suffer -2 ATK and AC this turn. If this character is a Necromancer, you may put into play up to two Level 1 characters from your discard pile. Banish the target after it dies.' }));
add(C({ id: 'X162', name: 'Weirdling', type: 'character', level: 2, classes: ['classless'], faction: 'mercenary', atk: [4], ac: 0, skill: 3, hp: 1, stealth: 10, align: 'evil', traits: [], typeline: 'Personagem — Mercenário', text: 'Weirdling is Astral if your initiative roll was odd, and Ethereal if it was even. React: Before Weirdling enters play, spend an Illusionist in your army: Weirdling enters play in an opposing first rank. This is a Stealth action.' }));
add(C({ id: 'X163', name: 'Whirlwind', type: 'action', level: 4, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Druids play this as a 3rd Level spell. Order: Target character must succeed with a magic save (DC 15) or become stunned.' }));
add(C({ id: 'X164', name: 'Whizzwhir', type: 'character', level: 2, classes: ['classless'], faction: 'mercenary', atk: [0, 0], ac: 10, skill: 0, hp: 1, align: 'evil', traits: ['Monster', 'Construct'], typeline: 'Personagem — Mercenário Monstro Constructo', text: 'React: After your Warlord rolls initiative, reveal a Level X action card from your hand: Until end of turn, Whizzwhir gains the card\'s class(es) and +X ATK, AC, and Skill.' }));
add(C({ id: 'X165', name: 'Wolf Companion', type: 'item', level: 4, classes: ['cleric'], only: 'Druid', traits: ['Familiar'], typeline: 'Item — Familiar', text: 'Druid only. React: Once per strike, after a melee strike targeting this character, spend the Wolf Companion: Perform a melee strike (ATK +0) targeting the striking character. React: Before this character suffers one or more wounds, discard Wolf Companion: Reduce the wounds by one.' }));
add(C({ id: 'X166', name: 'Xantin', type: 'character', level: 3, classes: ['fighter'], faction: 'mercenary', atk: [5, 2], ac: 12, skill: 2, hp: 1, align: 'good', traits: ['Monster'], typeline: 'Personagem — Mercenário Monstro', text: 'Order: Put a Charge on Xantin: Move forward one rank. Opposing Warlords have the ability "React: After you perform an Order, remove a Charge from Xantin: Perform another Order after this one."' }));

add(C({ id: 'TA01', name: 'Terror from the Abyss', type: 'character', level: 4, classes: ['wizard'], faction: 'mercenary', atk: [10], ac: 10, skill: 8, hp: 3, unique: true, align: 'evil', traits: ['Aquatic', 'Illusionist', 'Reaver'], typeline: 'Personagem — Mercenário Aquático Ilusionista Observador (Reaver)',
  text: 'Só pode equipar itens com "Eyestalk" no nome. Depois de sofrer um ferimento, descarta um Eyestalk sorteado. Ao entrar em jogo, equipe-o com um Eyestalk do seu baralho. Ordem, uma vez por turno: descarte uma carta da sua mão: ponha na mão um Eyestalk do seu descarte.' }));

add(C({ id: 'X167', name: 'Terror of Sharn Keep', type: 'character', level: 5, classes: ['wizard'], faction: 'nothrog', atk: [13], ac: 11, skill: 13, hp: 4, warlord: true, unique: true, align: 'evil', traits: ['Reaver'], typeline: 'Personagem — Nothrog Reaver', text: 'May only equip items with "Eyestalk" in the title. After the Terror suffers a wound, it must discard a random item with "Eyestalk" in the title.' }));
add(C({ id: 'X168', name: 'Terror of Ithan Spire', type: 'character', level: 12, classes: ['wizard'], faction: 'nothrog', atk: [19], ac: 16, skill: 21, hp: 6, align: 'evil', traits: ['Reaver'], typeline: 'Personagem — Nothrog Reaver', text: 'May only equip items with "Eyestalk" in the title, and begins the game with any number of items equipped. Actions on Terror\'s items may be used one rank farther than usual. DCs of Magic Saves from the Terror\'s actions are increased by 5. The Terror\'s items may not be targeted by other characters. The Terror may not target Kerebrus with actions printed on items.' }));
add(C({ id: 'X169', name: 'B\'haya', type: 'character', level: 4, classes: ['wizard'], faction: 'nothrog', atk: [8], ac: 14, skill: 10, hp: 2, align: 'evil', traits: ['Reaver'], typeline: 'Personagem — Nothrog Reaver', text: 'May only equip items with "Eyestalk" in the title. After B\'haya suffers a wound, it must discard a random item with "Eyestalk" in the title. While B\'haya is in the 1st rank, players may not bring 1st and 2nd level characters into play.' }));
add(C({ id: 'X170', name: 'B\'haya, the Fiend', type: 'character', level: 3, classes: ['wizard'], faction: 'nothrog', atk: [4], ac: 13, skill: 6, hp: 1, epic: true, align: 'evil', traits: ['Hero', 'Reaver'], typeline: 'Personagem — Nothrog Herói Reaver', text: 'May begin the game in rank one instead of one Level 1 and one Level 2 Nothrog. React: After initiative is rolled, put target character into play from your hand: Until end of turn, your opponent\'s characters with the same Level as the target enter play as though they were one Level higher.' }));
add(C({ id: 'X171', name: 'The Horror of Merrick', type: 'character', level: 3, classes: ['wizard'], faction: 'nothrog', atk: [7], ac: 10, skill: 8, hp: 2, align: 'evil', traits: ['Reaver'], typeline: 'Personagem — Nothrog Reaver', text: 'May only equip items with "Eyestalk" in the title. After the Horror suffers a wound, it must discard a random item with "Eyestalk" in the title. Spend Order: Target a card with "Eyestalk" in the title in your army and add that card to your hand.' }));
add(C({ id: 'X172', name: 'Terror of Condor Pass', type: 'character', level: 4, classes: ['wizard'], faction: 'nothrog', atk: [10], ac: 10, skill: 8, hp: 3, unique: true, align: 'evil', traits: ['Reaver', 'Human'], typeline: 'Personagem — Nothrog Reaver Humano', text: 'May only equip items with "Eyestalk" in the title. After the Terror suffers a wound, it must discard a random item with "Eyestalk" in the title.' }));
add(C({ id: 'X173', name: 'Destin the Sighted', type: 'character', level: 3, classes: ['wizard'], faction: 'nothrog', atk: [2], ac: 12, skill: 5, hp: 2, align: 'evil', traits: [], typeline: 'Personagem — Nothrog', text: 'Destin may equip and use "Eyestalk" cards as if he were three levels higher and a Reaver. After Destin uses an action on an "Eyestalk" card, the "Eyestalk" card is discarded.' }));
add(C({ id: 'X174', name: 'Eyestalk of Will', type: 'item', level: 5, classes: ['wizard'], only: 'Reaver', traits: [], typeline: 'Item', text: 'Reaver only. React: Spend the Eyestalk before a character up to 3 ranks away makes a save. The DC of the save is increased by twice the number of Eyestalks equipped to this character.' }));
add(C({ id: 'X175', name: 'Eyestalk of Confusion', type: 'item', level: 6, classes: ['wizard'], ac: 1, only: 'Reaver', traits: [], typeline: 'Item', text: 'Reaver only. Order: Spend this eyestalk to target a ready character of lower level. The target must succeed with a magic save (DC 16) or become spent.' }));
add(C({ id: 'X176', name: 'Eyestalk of Disintegration', type: 'item', level: 6, classes: ['wizard'], ac: 1, only: 'Reaver', traits: [], typeline: 'Item', text: 'Reaver only. Order: Spend the Eyestalk to perform a +5 ranged strike. Armor and Helms do not add to the target\'s AC for this strike. Order: Spend the Eyestalk to target an item card up to 2 ranks away. The target\'s character must succeed with a magic save (DC 14) or discard the item.' }));
add(C({ id: 'X177', name: 'Eyestalk of Resistance', type: 'item', level: 6, classes: ['wizard'], ac: 1, only: 'Reaver', traits: [], typeline: 'Item', text: 'Reaver only.' }));
add(C({ id: 'X178', name: 'Eyestalk of Sloth', type: 'item', level: 6, classes: ['wizard'], ac: 1, only: 'Reaver', traits: [], typeline: 'Item', text: 'Reaver only. Order: Spend the Eyestalk to target a character with more than one melee strike per attack. Until the end of the turn, the target loses his or her last strike per attack.' }));
add(C({ id: 'X179', name: 'Eyestalk of Fear', type: 'item', level: 7, classes: ['wizard'], ac: 1, only: 'Reaver', traits: [], typeline: 'Item', text: 'Reaver only. React: Spend the Eyestalk before a melee strike roll targeting this character. The attacking character must succeed with a magic save (DC 20) or the strike automatically fails. Order: Spend the Eyestalk to target an opposing character up to two ranks away. The target must succeed with a magic save (DC 14) or move back one rank.' }));
add(C({ id: 'X180', name: 'Eyestalk of Stoneflesh', type: 'item', level: 7, classes: ['wizard'], ac: 1, only: 'Reaver', traits: [], typeline: 'Item', text: 'Reaver only. Spend Order: Target a character up to two ranks away. The target must succeed with a magic save (DC 17) or suffer two wounds.' }));
add(C({ id: 'X181', name: 'Eyestalk of Sleep', type: 'item', level: 8, classes: ['wizard'], ac: 1, only: 'Reaver', traits: [], typeline: 'Item', text: 'Reaver only. Order: Spend the Eyestalk to target a character up to two ranks away. The target must succeed with a magic save (DC 16) or become stunned.' }));
add(C({ id: 'X182', name: 'Eyestalk of Control', type: 'item', level: 10, classes: ['wizard'], ac: 1, only: 'Reaver', traits: [], typeline: 'Item', text: 'Reaver only. You begin the game with three Level 3 Reavers in rank 1 and two Reavers in rank 2. Your Reavers are +3 Levels for equipping items. You may ignore "Unique", "Warlord", and faction traits when putting Reavers into play.' }));
add(C({ id: 'X183', name: 'Eyestalk of Insight', type: 'item', level: 10, classes: ['wizard'], ac: 1, only: 'Reaver', traits: [], typeline: 'Item', text: 'Reaver only. React: When another player draws or retrieves one or more cards: Retrieve the same number of cards from the deck or discard pile. Card effects may not React to this effect. Order: Discard a card: Ready an Eyestalk.' }));
add(C({ id: 'X184', name: 'Princess Alizeh', type: 'character', level: 5, classes: ['rogue'], faction: 'chosen', atk: [6, 3], ac: 16, skill: 9, hp: 3, warlord: true, align: 'good', traits: ['Bard'], typeline: 'Personagem — The Chosen Bardo', text: 'Your characters may perform printed Reacts to an opposing character killing your Thrall as if the Thrall were killed as part of an action\'s payment or by a character you control. Order: Once per turn: Ready target non-stunned Thrall you control.' }));
add(C({ id: 'X185', name: 'Yeg-Igryll\'s Altar', type: 'character', level: 2, classes: ['wizard'], faction: 'nothrog', faction2: 'chosen', atk: [2], ac: 12, skill: 6, hp: 1, charges: 1, align: 'evil', traits: ['Siege'], typeline: 'Personagem — Nothrog Cerco', text: 'May not equip items. Order: Kill a Level X character: Put X Charges on Yeg-Igryll\'s Altar. React: Before target character makes a melee strike roll, remove a Charge: The target gains +4 ATK for the strike. Wounds from the strike may not be reduced.' }));
add(C({ id: 'X186', name: 'Wailing Scrambler', type: 'character', level: 2, classes: ['wizard'], faction: 'chosen', atk: [0], ac: 11, skill: 4, hp: 1, align: 'evil', traits: ['Daemon', 'Summoner'], typeline: 'Personagem — The Chosen Demônio Invocador', text: 'Wailing Scrambler\'s actions that produce strikes are Fire actions. Order: Once per turn, you may spend Wailing Scrambler: Perform a +2 ranged strike. If you spent Wailing Scrambler, the strike inflicts an additional wound.' }));
add(C({ id: 'X187', name: 'Mitrasz', type: 'character', level: 1, classes: ['classless'], faction: 'chosen', atk: [0], ac: 10, skill: 0, hp: 2, align: 'good', traits: ['Thrall'], typeline: 'Personagem — The Chosen Servo', text: 'May not attack. Order: Once per turn, spend a higher Level The Chosen: Mitrasz performs a melee strike.' }));
add(C({ id: 'X188', name: 'Mistress Flavia', type: 'character', level: 3, classes: ['rogue', 'wizard'], faction: 'chosen', atk: [6], ac: 16, skill: 6, hp: 1, align: 'evil', traits: ['Necromancer'], typeline: 'Personagem — The Chosen Necromante', text: 'Flavia is a rogue and a wizard. Before Flavia leaves play, remove her from the game. React: After Flavia enters play: Put target lower level character in an opposing discard pile into play ready, under your control. The target permanently gains the Thrall trait.' }));
add(C({ id: 'X189', name: 'Mistress Sanai', type: 'character', level: 4, classes: ['cleric'], faction: 'chosen', atk: [5, 0], ac: 15, skill: 7, hp: 2, unique: true, align: 'evil', traits: [], typeline: 'Personagem — The Chosen', text: 'React: After a Thrall you control is killed as part of an action\'s payment: Put Charge on Sanai. Order: Twice per turn, remove three Charges: Ready target The Chosen. Order: Once per turn: Target non-Warlord character gains the Thrall trait.' }));
add(C({ id: 'X190', name: 'Redu Carr', type: 'character', level: 3, classes: ['fighter'], faction: 'chosen', atk: [4, 3], ac: 14, skill: 2, hp: 2, align: 'evil', traits: ['Thrall'], typeline: 'Personagem — The Chosen Servo', text: 'React: Before one of your Thralls is killed by a character you control: Move Carr forward one rank. React: Before Carr is killed by a character you control: Remove Carr from the game after he dies. If you do, draw a card.' }));
add(C({ id: 'X191', name: 'Redu Firam', type: 'character', level: 4, classes: ['fighter'], faction: 'chosen', atk: [7, 2], ac: 14, skill: 4, hp: 2, align: 'evil', traits: ['Thrall'], typeline: 'Personagem — The Chosen Servo', text: 'While Firam has 3 or more Charges, he gains the Daemon trait, +3 ATK, +3 AC, +1 HP, and he inflicts an additional wound with melee strikes. React: Before one of your Thralls is killed by a character you control: Put a Charge on Firam.' }));
add(C({ id: 'X192', name: 'Redu Tam', type: 'character', level: 3, classes: ['fighter'], faction: 'chosen', atk: [0, 0], ac: 12, skill: 4, hp: 1, align: 'evil', traits: ['Thrall'], typeline: 'Personagem — The Chosen Servo', text: 'React: Before Tam is killed as part of an action\'s payment: If Tam does not have the Daemon trait, he is not killed but the cost is considered paid, and he permanently gains +5 ATK, -6 AC, +1 HP, and the Daemon and Planar traits. Remove all wounds from Tam.' }));
add(C({ id: 'X193', name: 'Urshambi', type: 'character', level: 4, classes: ['rogue'], faction: 'mercenary', faction2: 'chosen', atk: [8], ac: 17, skill: 7, hp: 2, align: 'evil', traits: ['Daemon', 'Pirate'], typeline: 'Personagem — Mercenário Demônio Pirate', text: 'Order: Once per turn, kill target character: The next strike against a character you control this turn is a Critical Failure. React: Once per turn, after target character within 2 ranks (3 if your Warlord is a Mercenary) performs a melee strike that was a Critical Failure: Perform a melee strike against the target.' }));
add(C({ id: 'X194', name: 'Winti', type: 'character', level: 2, classes: ['wizard'], faction: 'chosen', atk: [0], ac: 12, skill: 3, hp: 1, align: 'evil', traits: ['Thrall'], typeline: 'Personagem — The Chosen Servo', text: 'Spend Order: Perform a +2 ranged strike. React: Before Winti is killed as part of an action\'s payment: Perform a +4 ranged strike.' }));
add(C({ id: 'X195', name: 'Yil-Grayl', type: 'character', level: 4, classes: ['cleric'], faction: 'chosen', atk: [8, 4], ac: 15, skill: 8, hp: 2, epic: true, align: 'evil', traits: ['Cantor', 'Hero'], typeline: 'Personagem — The Chosen Cantor Herói', text: 'Order: Once per turn, kill a Thrall: All opposing characters within 1 rank suffer -4 ATK, AC, and Skill. React: After Yil-Grayl enters play: Put each of the top two cards of your deck into play as Yil-Grayl\'s Dream Guard, a Level 3 classless character with the Thrall trait, +2 ATK, 12 AC, +0 Skill, 1 HP, and the ability, "This character may enter play in an illegal rank."' }));
add(C({ id: 'X196', name: 'Drums of Panic', type: 'item', level: 7, classes: ['rogue'], only: 'Bard', traits: [], typeline: 'Item', text: 'Bard only. Order: Spend the Drums: Target a character, who must make a fear save (DC 10) or be moved back one rank. Spend Order: Target a character, who must make a fear save (DC 20) or be moved back one rank and then become spent, if ready.' }));
add(C({ id: 'X197', name: 'Portable Hole', type: 'item', level: 7, classes: ['rogue'], traits: [], typeline: 'Item', text: 'Order: Spend the Portable Hole to move this rogue up to two ranks forward or backward. Order: Once per turn, discard an item equipped by this rogue to draw a card.' }));
add(C({ id: 'X198', name: 'Bardic Knowledge', type: 'action', level: 1, classes: ['rogue'], traits: [], typeline: 'Ação', text: 'Bard only. Order: Choose a number. If this character succeeds with a skill check (DC 10 + chosen number), look at a number of cards from the top of your deck equal to the chosen number. Put one of the cards in your hand. Return the remaining cards to the top of your deck in the same order.' }));
add(C({ id: 'X199', name: 'Counterspell', type: 'action', level: 3, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Bards may perform this action regardless of class restrictions. React: After target opposing character pays the costs for an action card that is a spell: Succeed with a magic check (DC 3 + the target\'s Skill) to cancel the action.' }));
add(C({ id: 'X200', name: 'Exhaustion', type: 'action', level: 1, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Spend React: After a character performs an action: Spend the character. Spend React: After a spent character pays the costs of an action: Cancel the action.' }));
add(C({ id: 'X201', name: 'Incentives', type: 'action', level: 4, classes: ['cleric', 'rogue'], traits: ['Fire'], typeline: 'Ação — Fogo', text: 'This card is also a Level 3 rogue action. Spend Order: Target up to two non-opposing characters, you may inflict a wound on each: Each target performs a melee strike. If he suffered a wound, he gains +5 ATK and Powerattack +5 for this strike.' }));
add(C({ id: 'X202', name: 'Thwarted', type: 'action', level: 1, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Spend React: After target character of equal or lower Level performs an action: Spend the target. Spend React: After target spent character of equal or lower Level pays the costs of an action without spending: Cancel the action.' }));
add(C({ id: 'X203', name: 'Meet at the Inn!', type: 'action', level: 1, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Order: Each player may draw a card. You may draw an additional card (two total).' }));
add(C({ id: 'X204', name: 'Burn the Inn!', type: 'action', level: 1, classes: ['classless'], traits: [], typeline: 'Ação', text: 'React: After an opposing character performs an action to draw one or more cards, reduce the number of cards that player draws by two. Draw a card.' }));

// ---------- Fichas: personagens criados por cartas (a carta real fica por baixo) ----------
add(C({ id: 'TKLO', name: 'Lorand', type: 'character', level: 3, classes: ['fighter'], faction: 'elves', atk: [3, 1], ac: 8, skill: 4, hp: 2, unique: true, planar: true, token: true, img: 'X007', traits: [], typeline: 'Ficha — Etéreo', text: 'Carta virada para baixo pela Aquiela.' }));
add(C({ id: 'TKDG', name: 'Dream Guard', type: 'character', level: 3, classes: ['classless'], faction: 'chosen', atk: [2], ac: 12, skill: 0, hp: 1, token: true, img: 'X195', traits: ['Thrall'], typeline: 'Ficha — The Chosen Servo', text: 'Posto por Yil-Grayl: duas cartas do topo do deck. Pode entrar numa fileira ilegal.' }));
add(C({ id: 'TKSK', name: 'Skeleton', type: 'character', level: 1, classes: ['classless'], faction: 'elves', atk: [3], ac: 10, skill: 0, hp: 1, token: true, img: 'X088', traits: ['Undead'], typeline: 'Ficha — Morto-vivo', text: 'Erguido por Kelemmen. Quando morre, sai do jogo.' }));
add(C({ id: 'TKVD', name: 'Howling Vardog', type: 'character', level: 1, classes: ['classless'], faction: 'mercenary', atk: [0], ac: 10, skill: 0, hp: 1, token: true, img: 'X074', traits: [], typeline: 'Ficha — Familiar', text: 'Tem nível, ATK, CA e perícia de quem o soltou.' }));
add(C({ id: 'TKLD', name: 'Cobalt Land Dragon', type: 'character', level: 2, classes: ['classless'], atk: [3], ac: 12, skill: 0, hp: 1, token: true, unarmed: true, img: 'X035', traits: ['Monster'], typeline: 'Ficha — Monstro', text: 'May not equip items. (Cobalt Land Dragon em jogo: quando morre, a carta vai ao descarte.)' }));
add(C({ id: 'TKLF', name: 'Lesser Fiend', type: 'character', level: 4, classes: ['fighter'], faction: 'mercenary', atk: [5, 3, 1], ac: 17, skill: 5, hp: 1, token: true, img: 'X144', traits: ['Monster'], typeline: 'Ficha — Monstro', text: 'Invocado: tem PV iguais ao nível de quem foi sacrificado.' }));
add(C({ id: 'TKFB', name: 'Forest of Bone', type: 'character', level: 3, classes: ['classless'], faction: 'elves', atk: [0], ac: 10, skill: 0, hp: 2, token: true, traits: ['Undead', 'Siege'], typeline: 'Ficha — Morto-vivo Cerco', text: 'Ganha +1 ATK e CA por outra Forest of Bone. Não manobra nem equipa itens. Uma vez por turno, quem entra nesta fileira faz teste de magia (CD 14) ou sofre um ferimento.' }));

// Ficha de Animal (703, regra das Regras Completas): Mercenário nível 2, bom, sem classe, Fera, +2 ATK, CA 8, perícia +0, 1 PV. Imagem própria.
add(C({ id: 'TKAN', name: 'Animal', type: 'character', level: 2, classes: ['classless'], faction: 'mercenary', atk: [2], ac: 8, skill: 0, hp: 1, token: true, align: 'good', traits: ['Beast'], typeline: 'Ficha de Personagem — Fera', text: 'Ficha de Animal (posta por cartas como Wa\'San Wolf-Spirit).' }));

// ---------- Licantropos (Alcateia de Varson); efeitos em resto.ts e engine.ts ----------
add(C({ id: 'X205', name: 'Varson Yscar', type: 'character', level: 4, classes: ['cleric', 'rogue'], faction: 'mercenary', atk: [4, 4], ac: 15, skill: 8, hp: 3, warlord: true, unique: true, scribe: 7, entersAs: 5, align: 'good', traits: ['Lycanthrope'], typeline: 'Personagem — Mercenário Licantropo', text: 'Varson is both a cleric and a rogue, and enters play as if he were level 5. Your Lycanthrope characters suffer no loyalty penalty. Varson may have Lycanthropes from other factions in his starting army. Varson may use the Scribe feat with Rogue actions. Varson has +1 level for equipping items.' }));
add(C({ id: 'X206', name: 'Leon Yscar', type: 'character', level: 1, classes: ['rogue'], faction: 'freekingdoms', atk: [2], ac: 11, skill: 2, hp: 1, align: 'evil', traits: ['Lycanthrope'], typeline: 'Personagem — Reinos Livres Licantropo', text: 'React: After Leon hits target character with a melee strike: The target must succeed with a Poison save (DC 14) or the strike inflicts an additional wound.' }));
add(C({ id: 'X207', name: 'Tyron Yscar', type: 'character', level: 1, classes: ['fighter'], faction: 'freekingdoms', atk: [0], ac: 11, skill: 1, hp: 1, align: 'good', traits: ['Lycanthrope'], typeline: 'Personagem — Reinos Livres Licantropo', text: 'Spend Order: Once per game: Tyron Yscar permanently gains: +3 ATK, +3 AC, +3 Skill and Riposte +5.' }));
add(C({ id: 'X208', name: 'Jethro', type: 'character', level: 2, classes: ['fighter'], faction: 'freekingdoms', atk: [2], ac: 10, skill: 4, hp: 2, align: 'good', traits: ['Lycanthrope'], typeline: 'Personagem — Reinos Livres Licantropo', text: 'Order: Once per game, inflict one wound on Jethro: Jethro permanently has an additional melee strike (base +2 ATK) when he attacks.' }));
add(C({ id: 'X209', name: 'Ananasia Yscar', type: 'character', level: 2, classes: ['cleric'], faction: 'freekingdoms', atk: [2], ac: 12, skill: 2, hp: 1, align: 'evil', traits: ['Lycanthrope'], typeline: 'Personagem — Reinos Livres Licantropo', text: 'Order: Equip the Spider Form, ignoring level requirements.' }));
add(C({ id: 'X210', name: 'Lost Yscarite', type: 'character', level: 3, classes: ['rogue'], faction: 'mercenary', atk: [5], ac: 13, skill: 5, hp: 2, stealth: 6, align: 'evil', traits: ['Assassin', 'Lycanthrope'], typeline: 'Personagem — Mercenário Assassino Licantropo', text: 'Lost Yscarite has an extra melee strike (+5 ATK) while attacking if in an opposing formation.' }));
add(C({ id: 'X211', name: 'Maddock Yscar', type: 'character', level: 3, classes: ['fighter'], faction: 'freekingdoms', atk: [5, 2], ac: 14, skill: 5, hp: 2, align: 'good', traits: ['Lycanthrope'], typeline: 'Personagem — Reinos Livres Licantropo', text: 'While adjacent to a cleric, Maddock has an additional melee strike (base +2 ATK) when he attacks.' }));
add(C({ id: 'X212', name: 'Otho Yscar', type: 'character', level: 4, classes: ['classless'], faction: 'mercenary', atk: [4, 4], ac: 15, skill: 3, hp: 3, align: 'evil', traits: ['Lycanthrope', 'Monster'], typeline: 'Personagem — Mercenário Licantropo Monstro', text: 'Sem texto de regra.' }));
add(C({ id: 'X213', name: 'Moon Fever', type: 'character', level: 4, classes: ['fighter'], faction: 'mercenary', atk: [4, 0], ac: 12, skill: 4, hp: 2, align: 'good', traits: ['Lycanthrope'], typeline: 'Personagem — Mercenário Licantropo', text: 'When Moon Fever enters play, search your deck for a Lycanthrope Form and attach it to him. React: When Moon Fever is targeted with a melee strike, the opponent must succeed with a fear save (DC 12) or the strike is canceled.' }));
add(C({ id: 'X214', name: 'Nehris Yscar', type: 'character', level: 3, classes: ['rogue'], faction: 'mercenary', atk: [4], ac: 14, skill: 3, hp: 2, align: 'good', traits: ['Lycanthrope'], typeline: 'Personagem — Mercenário Licantropo', text: 'Sem texto de regra.' }));

add(C({ id: 'X215', name: 'Barnas', type: 'character', level: 1, classes: ['wizard'], faction: 'mercenary', atk: [2], ac: 10, skill: 0, hp: 1, align: 'evil', traits: ['Illusionist'], typeline: 'Personagem — Mercenário Ilusionista', text: 'React: Once per turn, after Barnas kills a character of equal or greater Level: Barnas permanently gains +1 Level, +1 HP, and Stealth +3. Spend Order: Target lower Level character has -1 Level permanently.' }));
add(C({ id: 'X216', name: 'Bansidhe', type: 'character', level: 2, classes: ['wizard'], faction: 'mercenary', atk: [0], ac: 10, skill: 5, hp: 1, align: 'evil', traits: ['Necromancer', 'Undead'], typeline: 'Personagem — Mercenário Necromante Morto-vivo', text: 'May not attack. Spend Order: Bansidhe gains +1 level permanently. Bansidhe cannot exceed level 5 using this ability.' }));
add(C({ id: 'X217', name: 'Stenis Elshemeer', type: 'character', level: 4, classes: ['wizard'], faction: 'mercenary', atk: [1], ac: 13, skill: 9, hp: 2, align: 'evil', traits: ['Illusionist', 'Necromancer', 'Summoner', 'Elf'], typeline: 'Personagem — Mercenário Ilusionista Necromante Invocador Elfo', text: 'Sem texto de regra.' }));
add(C({ id: 'X218', name: 'Vengeful Spirit', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [4, 4], ac: 8, skill: 6, hp: 2, planar: true, align: 'evil', traits: ['Necromancer', 'Undead'], typeline: 'Personagem — Mercenário Necromante Morto-vivo', text: 'Vengeful Spirit gains +3 to strike rolls and DC saves against Dwarves. React: After target character is hit with a melee strike by Vengeful Spirit: The target must succeed with a Magic Save (DC 13) or permanently lose one Level.' }));
add(C({ id: 'X219', name: 'Zandara', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [3], ac: 13, skill: 6, hp: 1, align: 'good', traits: ['Illusionist'], typeline: 'Personagem — Mercenário Ilusionista', text: 'Spend Order: Perform two consecutive +3 ranged strikes. Characters hit by these strikes are spent instead of wounded.' }));
add(C({ id: 'X220', name: 'Tisiphone', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [1], ac: 13, skill: 4, hp: 1, align: 'evil', traits: ['Necromancer'], typeline: 'Personagem — Elfo Necromante', text: 'Spend Order: If Tisiphone is in your first rank: Put a Level 2 or lower Undead Elf into play from your discard pile.' }));
add(C({ id: 'X221', name: 'Austerion', type: 'character', level: 3, classes: ['wizard'], faction: 'elves', atk: [5], ac: 13, skill: 7, hp: 2, align: 'evil', traits: ['Necromancer'], typeline: 'Personagem — Elfo Necromante', text: 'Austerion\'s ranged strikes gain a bonus equal to the number of Elves in your dscard pile. Spend Order: Perform a +0 ranged strike.' }));

add(C({ id: 'X222', name: 'Asimon', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [0], ac: 12, skill: 5, hp: 1, align: 'evil', traits: ['Illusionist'], typeline: 'Personagem — Mercenário Ilusionista', text: 'React: Once per turn, after an opponent discards a card from his or her hand as a result of an action, draw a card.' }));

// Baralho HB do Felipe (cartas feitas por ele, de elfos aquáticos Vaneris e magias de Água). Imagens: public/cartas/FELxx.webp.
add(C({ id: 'FEL01', name: 'Giant Turtle', type: 'item', level: 8, classes: ['classless'], atk: [1], ac: 1, traits: ['Steed'], typeline: 'Item — Montaria',
  text: 'Water actions gain -2 to strike rolls and DC saves against this character and any adjacent characters. Order: Spend Turtle: Move this character and up to two adjacent characters forward one rank.' }));
add(C({ id: 'FEL02', name: 'Black Pearl', type: 'item', level: 4, classes: ['wizard'], typeline: 'Item',
  text: 'React: Before target character is killed with a spell by this wizard, destroy Black Pearl: Target character adjacent to the first target must succeed with a Magic save (DC 12 + the spell\'s level) or suffer a wound.' }));
add(C({ id: 'FEL03', name: 'Cloak of the Leech', type: 'item', level: 5, classes: ['wizard'], ac: 1, charges: 1, traits: ['Armor', 'Cursed'], typeline: 'Item — Armadura Amaldiçoada',
  text: 'Armor, 1 Charge, Cursed. After the ready phase: Put a Charge on Cloak. Spells cast by this wizard gain a bonus to ranged strike rolls and DC saves equal to the number of Charges on Cloak.' }));
add(C({ id: 'FEL04', name: 'Confound', type: 'action', level: 2, classes: ['wizard'], typeline: 'Ação',
  text: 'Spend React: After target character targets a strike: Redirect the strike to another character, if possible. If this wizard is an Illusionist, you may cancel the strike instead.' }));
add(C({ id: 'FEL05', name: 'Dancing Lights', type: 'action', level: 2, classes: ['wizard'], typeline: 'Ação',
  text: 'Order: Target a non-Warlord lower level character within two ranks: The target must succeed with a Magic save (DC 5 + this wizard\'s Skill, +5 if this wizard is an Illusionist) or may not perform actions until end of turn.' }));
add(C({ id: 'FEL06', name: 'Hoarfrost', type: 'action', level: 4, classes: ['wizard'], traits: ['Water'], typeline: 'Ação — Água',
  text: 'Spend Order: Target a character two ranks away, target any characters adjacent to the target: Perform a +7 ranged strike against the first target. After the strike, all targets must succeed with a Magic save (DC 5 + this wizard\'s Skill) or become spent or, if already spent, stunned.' }));
add(C({ id: 'FEL07', name: 'Tidal Mastery', type: 'action', level: 3, classes: ['wizard'], typeline: 'Ação',
  text: 'Order: Attach Tidal Mastery to this wizard. While this wizard has one or more Tidal Mastery attached, he gains +1 level for casting Water spells and Water spells cast by this wizard gain +3 to DC saves and ranged strikes.' }));
add(C({ id: 'FEL08', name: 'The Moon and the Sea', type: 'character', level: 5, classes: ['fighter'], faction: 'elves', atk: [8, 8], ac: 8, skill: 7, hp: 3, align: 'evil', unique: true, traits: ['Elf', 'Planar', 'Water', 'Elemental'], typeline: 'Personagem — Elfo Planar Elemental da Água',
  text: 'The Moon\'s actions that produce strikes are Water actions. React: After target opposing character is hit with a melee strike by The Moon: The target must succeed with a Magic save (DC 16) or perform a melee strike against a target of your choice.' }));
add(C({ id: 'FEL09', name: 'Bake-kujira', type: 'character', level: 4, classes: ['fighter'], faction: 'elves', atk: [6], ac: 15, skill: 4, hp: 2, align: 'evil', traits: ['Elf', 'Aquatic', 'Undead'], typeline: 'Personagem — Elfo Aquático Morto-vivo',
  text: 'React: Once per turn, after a character performs a Frost action: Move forward one rank. Order: Once per turn, discard the top card of your deck: Perform a melee or +4 ranged strike. This is a Frost action and a spell.' }));
add(C({ id: 'FEL10', name: 'Caliopea', type: 'character', level: 3, classes: ['wizard'], faction: 'elves', atk: [4], ac: 15, skill: 6, hp: 1, align: 'evil', traits: ['Aquatic', 'Monster'], typeline: 'Personagem — Monstro Aquático',
  text: 'Caliopea\'s spells gain +2 to DC saves and strike rolls against characters with the Poison trait. React: After target opposing character is targeted by Caliopea: The target must succeed with a Magic save (DC 15) or permanently gain the Poison trait.' }));
add(C({ id: 'FEL11', name: 'Andros', type: 'character', level: 2, classes: ['fighter'], faction: 'elves', atk: [4], ac: 11, skill: 2, hp: 1, align: 'evil', traits: ['Elf', 'Aquatic'], typeline: 'Personagem — Elfo Aquático',
  text: 'Your Elves\' Frost actions gain +1 to DC saves and strike rolls. Fire actions against your Elves suffer -1 to DC saves and strike rolls.' }));
add(C({ id: 'FEL12', name: 'Seloch', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [2], ac: 12, skill: 4, hp: 1, align: 'evil', traits: ['Elf', 'Aquatic'], typeline: 'Personagem — Elfo Aquático',
  text: 'Seloch gains +1 level for casting Frost spells. Spend Order: Perform a +0 ranged strike. This is a Frost action.' }));
add(C({ id: 'FEL13', name: 'Thalaasa', type: 'character', level: 5, classes: ['wizard'], faction: 'elves', atk: [5], ac: 13, skill: 11, hp: 3, warlord: true, unique: true, align: 'evil', traits: ['Elf', 'Warlord', 'Aquatic', 'Vaneris'], typeline: 'Warlord Personagem — Elfo Aquático Vaneris',
  text: 'Thalaasa\'s spells are Water actions. Spend React: After the decree phase, remove up to four spells in your discard pile from the game, target all opposing characters within three ranks: Each target must succeed with a Stamina save (DC 9 + 2 per removed spell) or suffer a wound and may not ready during the next ready phase. This is a Water action.' }));
add(C({ id: 'FEL15', name: 'The Eldest Aboleth', type: 'character', level: 5, classes: ['wizard'], faction: 'mercenary', atk: [7], ac: 14, skill: 10, hp: 3, warlord: true, unique: true, align: 'evil', traits: ['Mercenary', 'Warlord', 'Monster', 'Aquatic', 'Illusionist'], typeline: 'Warlord Personagem — Mercenário Monstro Aquático Ilusionista',
  text: 'Order: Twice per turn, target an opposing character within two ranks: The target must succeed with a Magic save (DC 14) or perform a melee strike against a target of your choice.' }));

add(C({ id: 'FEL16', name: 'Fulthreth', type: 'character', level: 1, classes: ['wizard'], faction: 'mercenary', atk: [2], ac: 10, skill: 0, hp: 1, align: 'evil', traits: ['Aquatic', 'Monster', 'Illusionist'], typeline: 'Personagem — Mercenário Monstro Aquático Ilusionista',
  text: 'React: Once per turn, after Fulthreth kills a character of equal or greater Level: Fulthreth permanently gains +1 Level, +1 HP and Stealth +3. Spend Order: Target lower Level character has -1 Level permanently.' }));
add(C({ id: 'FEL17', name: 'Vidileths', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [5], ac: 13, skill: 5, hp: 2, align: 'evil', traits: ['Aquatic', 'Monster', 'Illusionist'], typeline: 'Personagem — Mercenário Monstro Aquático Ilusionista',
  text: 'React: Once per turn: After a melee strike targets a character in this rank: Cancel the strike. One of your characters in this rank performs a melee strike.' }));
add(C({ id: 'FEL18', name: 'Omnipath', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [5], ac: 14, skill: 7, hp: 2, stealth: 6, align: 'evil', traits: ['Aquatic', 'Monster', 'Illusionist'], typeline: 'Personagem — Mercenário Monstro Aquático Ilusionista',
  text: 'Stealth +6. React: Once per turn, after Omnipath or an adjacent Warlord targets an opposing character with an action, target a character within two ranks: The target suffers -2 AC and Skill until end of turn.' }));
add(C({ id: 'FEL19', name: 'Uldraaghu', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [3], ac: 13, skill: 6, hp: 1, align: 'evil', traits: ['Aquatic', 'Monster', 'Illusionist'], typeline: 'Personagem — Mercenário Monstro Aquático Ilusionista',
  text: 'Spend Order: Perform two consecutive +3 ranged strikes. Characters hit by these strikes are spent instead of wounded.' }));
add(C({ id: 'FEL20', name: 'Alghollthu', type: 'character', level: 5, classes: ['wizard'], faction: 'mercenary', atk: [4, 1], ac: 14, skill: 9, hp: 3, unique: true, align: 'evil', traits: ['Aquatic', 'Monster', 'Illusionist'], typeline: 'Personagem — Mercenário Monstro Aquático Ilusionista',
  text: 'React: Once per turn, after a character in your army is targeted with a melee strike, ranged strike or action, select another character in the same rank who becomes the new target.' }));
add(C({ id: 'FEL21', name: 'Baracuuda', type: 'character', level: 1, classes: ['wizard'], faction: 'elves', atk: [0], ac: 12, skill: 3, hp: 1, align: 'evil', traits: ['Elf', 'Aquatic'], typeline: 'Personagem — Elfo Aquático',
  text: 'While in your discard pile, this card is also a level 1 wizard spell. Spend Order: Perform a +1 ranged strike that does not inflict wounds and may target within 1 rank. If it hits, spend the target.' }));
add(C({ id: 'FEL22', name: 'Dragon Turtle', type: 'character', level: 7, classes: ['wizard'], faction: 'mercenary', atk: [14, 6, 6], ac: 20, skill: 10, hp: 5, unique: true, powerattack: 4, align: 'evil', traits: ['Aquatic', 'Dragon'], typeline: 'Personagem — Mercenário Dragão Aquático',
  text: 'Dragon Turtle gains +4 AC while ready. May not equip items. Spend Order: Target all characters in an adjacent rank: Constitution save (DC 18) or one wound; characters who fail by 10 or more suffer an additional wound. This is a Water action.' }));

// Deck Iceman do Taoth (Nothrog): cartas novas X223–X237.
add(C({ id: 'X223', name: 'Taoth', type: 'character', level: 5, classes: ['wizard'], faction: 'nothrog', atk: [4], ac: 13, skill: 9, hp: 3, warlord: true, align: 'evil', traits: ['Orc', 'Shaman'], typeline: 'Personagem — Nothrog Orc Shaman', text: 'Taoth gains +4 to ranged strike rolls. Magic saves from Taoth\'s spells gain +3 DC.' }));
add(C({ id: 'X224', name: 'Gush', type: 'character', level: 1, classes: ['fighter'], faction: 'nothrog', atk: [1], ac: 10, skill: 1, hp: 1, align: 'evil', traits: [], typeline: 'Personagem — Nothrog', text: 'React: Before Gush dies: Perform a melee strike.' }));
add(C({ id: 'X225', name: 'Urg', type: 'character', level: 1, classes: ['fighter'], faction: 'nothrog', atk: [1], ac: 11, skill: 1, hp: 1, align: 'evil', traits: ['Guardian'], typeline: 'Personagem — Nothrog Guardião', text: 'React: Once per turn, after an adjacent character is targeted with a melee strike or ranged strike: Urg becomes the target instead.' }));
add(C({ id: 'X226', name: 'Carg\'rag', type: 'character', level: 1, classes: ['fighter'], faction: 'nothrog', atk: [2], ac: 10, skill: 1, hp: 1, align: 'evil', traits: ['Ranger'], typeline: 'Personagem — Nothrog Patrulheiro', text: 'Daybreak - React: After Carg\'rag enters play: If it is the first turn, draw a card.' }));
add(C({ id: 'X227', name: 'Daedelia', type: 'character', level: 3, classes: ['rogue'], faction: 'elves', atk: [1], ac: 12, skill: 1, hp: 1, align: 'evil', traits: ['Bard', 'Noble'], typeline: 'Personagem — Elfo Bardo Noble', text: 'After Daedelia enters play, draw a card.' }));
add(C({ id: 'X228', name: 'Sethusk', type: 'character', level: 4, classes: ['fighter'], faction: 'nothrog', atk: [5], ac: 13, skill: 6, hp: 1, align: 'evil', traits: ['Orc'], typeline: 'Personagem — Nothrog Orc', text: 'Spend Order: Draw a card.' }));
add(C({ id: 'X229', name: 'Brakil', type: 'character', level: 2, classes: ['rogue'], faction: 'nothrog', atk: [3], ac: 13, skill: 0, hp: 1, align: 'evil', traits: ['Orc'], typeline: 'Personagem — Nothrog Orc', text: 'React: Before Brakil dies: Perform a +3 ranged strike.' }));
add(C({ id: 'X230', name: 'Sken', type: 'character', level: 1, classes: ['rogue'], faction: 'nothrog', atk: [1], ac: 10, skill: 1, hp: 1, align: 'evil', traits: ['Orc'], typeline: 'Personagem — Nothrog Orc', text: 'React: Before Sken dies: Perform a melee strike which can only target a spent character.' }));
add(C({ id: 'X231', name: 'Disabling Unit', type: 'character', level: 2, classes: ['rogue'], faction: 'nothrog', atk: [2], ac: 12, skill: 2, hp: 1, align: 'evil', traits: ['Siege'], typeline: 'Personagem — Nothrog Cerco', text: 'Order: Once per turn: Perform a +6 ranged strike that may target a character within one rank and does not inflict wounds. If the strike hits, spend the target.' }));
add(C({ id: 'X232', name: 'Evoke Crisis', type: 'action', level: 1, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Ranged strikes from this spell may target an adjacent rank. Order: Discard any number of cards, up to this character\'s Level: Perform a +2 ranged strike. Perform a +0 ranged strike for each card discarded.' }));
add(C({ id: 'X233', name: 'From Dust to Dust', type: 'action', level: 1, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Target Level X character within 3 ranks must succeed with a magic save (DC 12 + this wizard\'s Skill) or suffer a wound. If the target is killed (or wounded if this wizard is a Summoner) by this action, you may search your deck for a Level X or lower character and put it into your hand.' }));
add(C({ id: 'X234', name: 'Blood Price', type: 'action', level: 3, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Order: This wizard suffers a wound: Look at the top 7 cards of your deck. You may choose a wizard spell and attach it to this wizard, as if it had been successfully scribed. Shuffle your deck.' }));
add(C({ id: 'X235', name: 'Wyvern\'s Flames', type: 'action', level: 4, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Target a character within three ranks. Until the end of the turn, that character gains +7 ATK, and must make a magic save (DC 19) after he performs an action or suffer 1 wound.' }));
add(C({ id: 'X236', name: 'Back Alley Tavern', type: 'action', level: 3, classes: ['classless'], traits: [], typeline: 'Ação', text: 'React: After another player uses a card effect to draw a card or retrieve a card from their deck: Draw two cards. Spend Order: Draw a card.' }));
add(C({ id: 'X237', name: 'Staff of Secrets', type: 'item', level: 5, classes: ['wizard'], traits: ['Weapon'], typeline: 'Item — Arma', text: 'React: After a character performs an action to draw a card or retrieve a card from their deck, spend the Staff: Cancel the action. Spend Order: Until the end of the turn, characters may not perform actions to draw cards.' }));

// Deck "Taoth (Magia)" (Faction War 25, iamfritch): cartas novas X238–X251.
add(C({ id: 'X238', name: 'Gunda', type: 'character', level: 1, classes: ['fighter'], faction: 'nothrog', atk: [3], ac: 9, skill: 0, hp: 1, align: 'good', traits: ['Orc', 'Barbarian'], typeline: 'Personagem — Nothrog Orc Bárbaro', text: 'Limited React: Before Gunda suffers wounds: She gains +5 ATK, +1 HP, and +1 level this turn.' }));
add(C({ id: 'X239', name: 'Temb\'w\'bam', type: 'character', level: 2, classes: ['wizard'], faction: 'nothrog', atk: [3], ac: 12, skill: 3, hp: 1, align: 'evil', traits: [], typeline: 'Personagem — Nothrog', text: 'React: After Temb\'w\'bam performs an action that moved her: Perform a +2 ranged strike that may not receive any other bonuses or penalties to the roll.' }));
add(C({ id: 'X240', name: 'FirRal', type: 'character', level: 4, classes: ['fighter'], faction: 'nothrog', atk: [5, 5], ac: 10, skill: 4, hp: 2, align: 'evil', traits: ['Barbarian', 'VoTaurr'], typeline: 'Personagem — Nothrog Bárbaro VoTaurr', text: 'Daybreak - React: After FirRal enters play: If it is the first turn move FirRal forward three ranks. Kill him at end of turn. Nightfall - React: After FirRal enters play: If it is not the first turn he and one of your other Nothrog that has not gained any permanent HP, gain +1 HP permanently.' }));
add(C({ id: 'X241', name: 'Sir\'kan', type: 'character', level: 1, classes: ['wizard'], faction: 'nothrog', atk: [3], ac: 10, skill: 2, hp: 1, align: 'evil', traits: ['Ogre'], typeline: 'Personagem — Nothrog Ogre', text: 'React: Before a Nothrog targets a strike: Put Sir\'kan into play from your hand. If Sir\'kan entered play, the strike gains the Physical Damage Type and cannot be canceled or redirected.' }));
add(C({ id: 'X242', name: 'Bohst', type: 'character', level: 4, classes: ['rogue'], faction: 'nothrog', atk: [4, 3], ac: 15, skill: 4, hp: 2, align: 'good', traits: ['Scout', 'Orc'], typeline: 'Personagem — Nothrog Batedor Orc', text: 'React: After Bohst enters play: Make a skill check (DC 9). If successful, move one of your Nothrogs forward one rank.' }));
add(C({ id: 'X243', name: 'Archer Tower', type: 'character', level: 2, classes: ['classless'], faction: 'mercenary', atk: [0], ac: 7, skill: 0, hp: 2, align: 'good', traits: ['Siege'], typeline: 'Personagem — Mercenário Cerco', text: 'May not attack, equip items or use action cards. All other characters in a rank with one or more non-stunned Archer Towers add +6 to their ranged strike rolls.' }));
add(C({ id: 'X244', name: 'Ring of Blasting', type: 'item', level: 6, classes: ['wizard'], epic: true, traits: [], typeline: 'Item', text: 'May start in play equipped to your Warlord. Characters in your army have -3 ATK. Order: Remove a spell in your discard pile from the game: This wizard\'s spells have a +2 bonus to DC and ranged strike rolls until end of turn. Order: Discard a spell: Your spells inflict an additional wound until end of turn.' }));
add(C({ id: 'X245', name: 'Robe of the Planes', type: 'item', level: 7, classes: ['wizard'], ac: 2, traits: ['Armor', 'Cursed'], typeline: 'Item — Armadura Amaldiçoado', text: 'Order: Once per turn, inflict a wound on this wizard: Play a spell from your discard pile, then remove it from the game.' }));
add(C({ id: 'X246', name: 'Elemental Bolt', type: 'action', level: 2, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Elemental (Choose Fire, Frost, Lightning, or Physical) Spend Order: Perform a +X ranged strike, where X equals this wizard\'s Level. If this wizard is Level 5 or higher, perform two additional +X ranged strikes.' }));
add(C({ id: 'X247', name: 'Fiery Bolts', type: 'action', level: 2, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Order: Perform a +4 ranged strike. If there are at least two other characters in this rank, this character has Marksmanship +5 for this strike, and may apply Marksmanship to this spell.' }));
add(C({ id: 'X248', name: 'Final Power', type: 'action', level: 2, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Order: Perform a +5 ranged strike. If you have any copies of Final Rage in your discard pile, perform another +5 ranged strike.' }));
add(C({ id: 'X249', name: 'Incinerate', type: 'action', level: 4, classes: ['wizard'], traits: ['Fire'], typeline: 'Ação — Fogo', text: 'Order: Perform a +6 ranged strike. Spend Order: Perform two +9 ranged strikes.' }));
add(C({ id: 'X250', name: 'Medusan Lords\' Gambit', type: 'action', level: 5, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Target up to two characters in different ranks who must succeed with a magic save (DC 5 + caster\'s Skill) or suffer a wound. If a target fails by 10 or more or rolls a Critical Failure, he suffers an additional wound. Characters may not perform Reacts to or during this action.' }));
add(C({ id: 'X251', name: 'The Wind at Your Back', type: 'action', level: 3, classes: ['wizard'], only: 'Shaman', traits: [], typeline: 'Ação', text: 'Shaman only. This action may be performed by a stunned character. Order: Ready this Shaman.' }));
add(C({ id: 'X252', name: 'Final Rage', type: 'action', level: 2, classes: ['fighter'], traits: [], typeline: 'Ação', text: 'Order: This fighter\'s next melee strike has +5 ATK and inflicts an additional wound if it hits. If you have any copies of Final Trickery in your discard pile, perform a melee strike.' }));

// Cemitério de Morghen: cartas de voltar do descarte (X253-X256).
add(C({ id: 'X253', name: 'Grave Robbing', type: 'action', level: 3, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Target a lower Level character in your discard pile: On your next Order, skip that Order and instead put the target into play in your front rank with 1 HP and the Undead trait. If this character is not a Necromancer, kill the target at end of turn.' }));
add(C({ id: 'X254', name: 'Bolt of Unrest', type: 'action', level: 4, classes: ['wizard'], traits: ['Lightning', 'Necrotic'], typeline: 'Ação — Raio Necrótica', text: 'Spend Order: Target an equal or lower level character in a discard pile: Put the target into play ready in your first rank under your control. The target performs a melee strike. Banish the target.' }));
add(C({ id: 'X255', name: 'Tepheroth\'s Scepter', type: 'item', level: 8, classes: ['wizard'], atk: [1], traits: ['Weapon'], typeline: 'Item — Arma', text: 'Necromancers have +2 levels to equip this item. React: After this wizard puts a character into play from the discard pile, spend the Scepter: The returned character permanently gains the Undead trait and +1 hit point.' }));
add(C({ id: 'X256', name: 'Bloodstone Rose', type: 'item', level: 7, classes: ['classless'], unique: true, only: 'Elf', charisma: 2, traits: [], typeline: 'Item', text: 'Elf only. Order: Spend Bloodstone Rose, discard a card: Retrieve a Level 1 or 2 Undead from your discard pile and put it into play.' }));

// Warlords de Ramos Élficos e Menhetiri (Necromantes): X257–X262.
add(C({ id: 'X257', name: 'Coreos Bodach', type: 'character', level: 5, classes: ['wizard'], faction: 'elves', atk: [4], ac: 8, skill: 10, hp: 3, warlord: true, planar: true, align: 'evil', traits: ['Elf', 'Necromancer', 'Undead'], typeline: 'Personagem — Elfo Necromante Morto-vivo', text: 'Order: Once per turn, kill an Undead in your army: Your next melee strike is a Critical Success.' }));
add(C({ id: 'X258', name: 'Thekem Netheryn', type: 'character', level: 5, classes: ['wizard'], faction: 'elves', atk: [5, 0], ac: 13, skill: 10, hp: 3, warlord: true, align: 'evil', traits: ['Elf', 'Necromancer'], typeline: 'Personagem — Elfo Necromante', text: 'React: Once per turn, after Thekem Netheryn kills target opposing character: Remove the target from the game and put a Level 4 or lower Elf from your discard pile into play in the same location, army, and orientation as the target. The Elf permanently gains the Undead trait.' }));
add(C({ id: 'X259', name: 'Rustiq Umbala', type: 'character', level: 5, classes: ['cleric'], faction: 'elves', atk: [4, 0], ac: 6, skill: 9, hp: 3, warlord: true, planar: true, align: 'evil', traits: ['Elf', 'Undead', 'Necromancer'], typeline: 'Personagem — Elfo Morto-vivo Necromante', text: 'Other Undead characters in Rustiq Umbala\'s army have +2 ATK. Rustiq may cast level 1 and 2 wizard spells. Order: Once per turn, move another Undead Elf forward or backward one rank.' }));
add(C({ id: 'X260', name: 'Tazian Dythanus', type: 'character', level: 5, classes: ['wizard'], faction: 'elves', atk: [6, 3], ac: 14, skill: 10, hp: 3, warlord: true, align: 'evil', traits: ['Elf', 'Necromancer'], typeline: 'Personagem — Elfo Necromante', text: 'Limited Order: Target up to two characters in any discard piles: Banish the targets. Perform a +3 ranged strike for each character banished this way.' }));
add(C({ id: 'X261', name: 'Feyd Rowan', type: 'character', level: 4, classes: ['cleric', 'rogue', 'wizard'], faction: 'elves', atk: [5, 0], ac: 8, skill: 12, hp: 3, warlord: true, planar: true, align: 'evil', traits: ['Undead', 'Necromancer'], typeline: 'Personagem — Elfo Morto-vivo Necromante', text: 'Limited Order: Banish an [Elf] character in your discard pile: Perform a ranged strike with a bonus equal to the banished character\'s level.' }));
add(C({ id: 'X262', name: 'Menhetiri', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [6], ac: 13, skill: 11, hp: 3, warlord: true, align: 'evil', traits: ['Necromancer', 'Undead'], typeline: 'Personagem — Mercenário Necromante Morto-vivo', text: 'React: Once per turn, after an opposing Level 0 character is killed: Retrieve a character from your discard pile and put it into play. Order: Once per turn, target a lower Level opposing character within 3 ranks: The target must succeed with a magic save (DC 14 + Menhetiri\'s Level) or permanently lose one Level and Menhetiri permanently gains one Level.' }));

// Oito magos que faltavam (Ilusionistas Mercenários e Necromantes Élficos): X263–X270.
add(C({ id: 'X263', name: 'Green Hag', type: 'character', level: 3, classes: ['wizard'], faction: 'mercenary', atk: [5], ac: 14, skill: 7, hp: 2, stealth: 6, align: 'evil', traits: ['Illusionist', 'Hag'], typeline: 'Personagem — Mercenário Ilusionista Bruxa', text: 'React: Once per turn, after Green Hag or an adjacent Warlord targets an opposing character with an action, target a character within two ranks: The target suffers -2 AC and Skill until end of turn.' }));
add(C({ id: 'X264', name: 'Ravenwild', type: 'character', level: 5, classes: ['wizard'], faction: 'mercenary', atk: [4, 1], ac: 14, skill: 9, hp: 3, unique: true, align: 'evil', traits: ['Illusionist'], typeline: 'Personagem — Mercenário Ilusionista', text: 'React: Once per turn, after a character in your army is targeted with a melee strike, ranged strike, or action, select another character in the same rank who becomes the new target.' }));
add(C({ id: 'X265', name: 'Skyyrek', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [0], ac: 11, skill: 5, hp: 1, align: 'evil', traits: ['Necromancer', 'Elf'], typeline: 'Personagem — Elfo Necromante', text: 'React: Before Skyyrek dies, remove him from the game: Retrieve a lower Level Undead Elf from your discard pile and put it into play. This action may be performed while stunned.' }));
add(C({ id: 'X266', name: 'Kyros Calix', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [0], ac: 11, skill: 4, hp: 1, align: 'evil', traits: ['Necromancer'], typeline: 'Personagem — Elfo Necromante', text: 'Spend React: Before a target Level 3 or lower Undead within one rank dies, kill Kyros: Remove all wounds from the target, who does not die. The target gains the Ethereal trait and loses -5 AC permanently.' }));
add(C({ id: 'X267', name: 'Amon Dythanus', type: 'character', level: 2, classes: ['wizard'], faction: 'elves', atk: [0], ac: 11, skill: 4, hp: 1, align: 'evil', traits: ['Necromancer'], typeline: 'Personagem — Elfo Necromante', text: 'While Amon has 6 or greater skill, he has +1 level. Spend React: Before a character of equal or lower level performs a melee or ranged strike, kill Amon: The strike is a Critical Failure.' }));
add(C({ id: 'X268', name: 'Cyrus Netheryn', type: 'character', level: 3, classes: ['wizard'], faction: 'elves', atk: [3], ac: 12, skill: 6, hp: 2, scribe: 6, align: 'evil', traits: ['Necromancer'], typeline: 'Personagem — Elfo Necromante', text: 'React: After Cyrus enters play, kill a Level X Elf: Put an Undead of Level X or lower into play from your discard pile.' }));
add(C({ id: 'X269', name: 'Terbero', type: 'character', level: 4, classes: ['wizard'], faction: 'elves', atk: [6], ac: 13, skill: 8, hp: 2, align: 'evil', traits: ['Necromancer'], typeline: 'Personagem — Elfo Necromante', text: 'React: Once per turn, after one of your Elves dies, discard 1 card: Put a Level 1 Elf from your discard pile into play.' }));
add(C({ id: 'X270', name: 'Donatien', type: 'character', level: 4, classes: ['wizard'], faction: 'elves', atk: [6], ac: 15, skill: 8, hp: 2, scribe: 10, align: 'evil', traits: ['Necromancer', 'Undead'], typeline: 'Personagem — Elfo Necromante Morto-vivo', text: 'Order: Once per turn: The next time Donatien casts a spell this turn, if the spell kills an opposing character, Donatien permanently gains +2 Level and +4 Skill.' }));

// Warlords de Warlordsrenew (16/12/2026): X271–X286. Efeitos em senhores.ts.
add(C({ id: 'X271', name: 'Rabinus the Elder', type: 'character', level: 4, classes: ['cleric', 'rogue'], faction: 'freekingdoms', atk: [6, 0], ac: 15, skill: 11, hp: 3, warlord: true, medicine: 3, align: 'good', traits: [], typeline: 'Personagem — Reinos Livres', text: 'Rabinus is a cleric and a rogue and gains +1 Level for performing Frost actions. React: After an Initiative Roll: Target Free Kingdoms gains Powerattack and Riposte +5 React: Once per turn, before target character you control suffers wounds, inflict a wound on a different character: Reduce the target\'s wounds by 1.' }));
add(C({ id: 'X272', name: 'Beastmaster Eladric', type: 'character', level: 5, classes: ['cleric'], faction: 'freekingdoms', atk: [5, 0], ac: 16, skill: 8, hp: 3, warlord: true, align: 'good', traits: ['Druid'], typeline: 'Personagem — Reinos Livres Druida', text: 'Your Lycanthropes have +2 ATK, AC, and Skill. React: Once per turn, after one of your Lycanthropes suffers a wound from target opposing character: The target must succeed with a magic save (DC 18) or stun.' }));
add(C({ id: 'X273', name: 'Captain Alera', type: 'character', level: 5, classes: ['fighter'], faction: 'freekingdoms', atk: [5, 3], ac: 15, skill: 8, hp: 3, warlord: true, align: 'good', traits: ['Ranger', 'Lycanthrope', 'Aquatic', 'Pirate'], typeline: 'Personagem — Reinos Livres Patrulheiro Licantropo Aquático Pirata', text: 'Your Rangers may equip two Weapons. Order: Once per turn: Perform a +3 ranged strike. React: After an opposing character enters play: Put a character into play. If you put a Lycanthrope into play, it may maneuver.' }));
add(C({ id: 'X274', name: 'Loki', type: 'character', level: 5, classes: ['wizard'], faction: 'forges', atk: [5], ac: 15, skill: 9, hp: 3, warlord: true, align: 'evil', traits: ['Dwarf', 'Artificer'], typeline: 'Personagem — Anão Artífice', text: 'Loki gains +1 Level for equipping items, but suffers -1 Level for casting spells. Constructs you control gain +1 ATK for each item equipped to Loki. Ranged strikes and save DCs from actions performed by Loki from items gain +2.' }));
add(C({ id: 'X275', name: 'Parak Soulsaver', type: 'character', level: 5, classes: ['fighter'], faction: 'forges', atk: [3, 1], ac: 15, skill: 9, hp: 4, warlord: true, align: 'good', traits: ['Dwarf', 'Paladin'], typeline: 'Personagem — Anão Paladino', text: 'Opposing card effects cannot change Parak\'s Level if there is another Dwarf in this rank. Order: Three times per turn: Parak has +2 ATK and +2 AC until end of turn. Order: Once per turn, discard two item cards from your hand: If Parak is in the front rank, ready him.' }));
add(C({ id: 'X276', name: 'Seeker', type: 'character', level: 5, classes: ['classless'], faction: 'forges', atk: [7, 0], ac: 15, skill: 7, hp: 3, warlord: true, align: 'good', traits: ['Dwarf', 'Cantor'], typeline: 'Personagem — Anão Cantor', text: 'After starting armies are revealed, choose a class. Seeker permanently gains that class. Limited Order: Your other target Dwarven Forges character gains +1 HP this turn.' }));
add(C({ id: 'X277', name: 'Kurak Stonejaw', type: 'character', level: 4, classes: ['cleric', 'fighter'], faction: 'forges', atk: [8], ac: 16, skill: 6, hp: 4, warlord: true, defend: 8, riposte: 8, align: 'good', traits: ['Dwarf', 'Guardian'], typeline: 'Personagem — Anão Guardião', text: 'Kurak may perform Defend twice per turn, and is considered adjacent to each of your Dwarven Forges characters for using it. Limited Order: Perform a melee strike. If the target performed a strike this turn, this strike inflicts an additional wound.' }));
add(C({ id: 'X278', name: 'Archivist Myrina', type: 'character', level: 5, classes: ['classless'], faction: 'deverenian', atk: [6, 1], ac: 15, skill: 8, hp: 3, warlord: true, align: 'good', traits: ['Human', 'Scholar'], typeline: 'Personagem — Deveren Humano Erudito', text: 'After starting armies are revealed, chose a class. Archivist Myrina permanently gains that class. Limited Order: Your other target Deverenian Empire character gains +1 level this turn.' }));
add(C({ id: 'X279', name: 'Gorthos, Shadow\'s Axe', type: 'character', level: 5, classes: ['fighter'], faction: 'forges', atk: [5, 0], ac: 15, skill: 7, hp: 4, warlord: true, align: 'evil', traits: ['Dwarf', 'Barbarian'], typeline: 'Personagem — Anão Bárbaro', text: 'Limited Order: Your target Barbarian gains +5 ATK, +2 HP, and an additional strike (base +0) while attacking this turn. The target may not perform actions other than to attack or maneuver this turn.' }));
add(C({ id: 'X280', name: 'Sklot the Cruel', type: 'character', level: 5, classes: ['rogue'], faction: 'nothrog', atk: [4, 8], ac: 15, skill: 8, hp: 3, warlord: true, fire: true, align: 'evil', traits: ['Goblin', 'Assassin'], typeline: 'Personagem — Nothrog Goblin Assassino', text: 'Order: Twice per turn, destroy an equipped item: Perform a +6 ranged strike. After the strike, each character that was adjacent to the target must succeed with a reflex save (DC 12) or suffer a wound and spend.' }));
add(C({ id: 'X281', name: 'Kazkah', type: 'character', level: 5, classes: ['classless'], faction: 'nothrog', atk: [9, 1], ac: 14, skill: 6, hp: 3, warlord: true, align: 'evil', traits: ['Human', 'Orc'], typeline: 'Personagem — Nothrog Humano Orc', text: 'After starting armies are revealed, choose a class. Kazkah permanently gains that class. Limited Order: Your other target Nothrog Legions character gains +3 ATK this turn.' }));
add(C({ id: 'X282', name: 'Librarian Shastra', type: 'character', level: 5, classes: ['wizard'], faction: 'deverenian', atk: [7], ac: 14, skill: 11, hp: 3, warlord: true, charisma: 3, align: 'good', traits: ['Human', 'Scholar'], typeline: 'Personagem — Deveren Humano Erudito', text: 'Limited Order: Discard a card and target two characters within three ranks: The targets must succeed with a Will save (DC 15) or spend.' }));
add(C({ id: 'X283', name: 'Behlial', type: 'character', level: 5, classes: ['cleric'], faction: 'elves', atk: [4, 0], ac: 14, skill: 10, hp: 3, warlord: true, unique: true, align: 'evil', traits: ['Elf', 'Seer'], typeline: 'Personagem — Elfo Vidente', text: 'May start the game with clerics from other factions. Clerics joining your army suffer no loyalty penalty Order: Once per turn, look at the top five cards of your deck. You may return them to the top of the deck in the same order, or shuffle them into the deck. Draw a card.' }));
add(C({ id: 'X284', name: 'Lord Winter', type: 'character', level: 5, classes: ['fighter'], faction: 'elves', atk: [5, 2], ac: 8, skill: 5, hp: 4, warlord: true, unique: true, planar: true, align: 'evil', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'Wounds taken by Lord Winter may not be reduced or removed. React: When Lord Winter takes a wound, ready him.' }));
add(C({ id: 'X285', name: 'Ichaerus', type: 'character', level: 3, classes: ['cleric', 'fighter', 'wizard'], faction: 'elves', atk: [6, 5], ac: 15, skill: 8, hp: 3, warlord: true, align: 'evil', traits: ['Elf'], typeline: 'Personagem — Elfo', text: 'Ichaerus is a fighter, a cleric, and a wizard. Order: Once per turn: Ready an item equipped by Ichaerus.' }));
add(C({ id: 'X286', name: 'Saunginel', type: 'character', level: 5, classes: ['wizard'], faction: 'elves', atk: [5], ac: 13, skill: 10, hp: 4, warlord: true, unique: true, scribe: 6, align: 'evil', traits: ['Elf', 'Necromancer'], typeline: 'Personagem — Elfo Necromante', text: 'Your hand size is increased by one. Characters in your army may not use card effects to draw cards or retrieve cards from your deck.' }));

// Alinhamento impresso (banco oficial) das cartas que foram cadastradas sem ele. Ficha sem registro não é boa nem má.
const ALINHAMENTO_DO_BANCO = {
  good: '106 113 115 121 125 130 143 030 031 038 042 045 046 047 075 074 087 088 080 096 085 093 079 029 068 A854 TK01 TK02 TK03 TK04 TK05 TK06 TK07 TK08 W02',
  evil: '100 103 104 107 109 119 122 127 129 133 135 136 141 144 145 149 153 154 035 036 002 006 007 011 012 018 020 023 098 091 014 050 061 054 057 052 053 062 066 071 W01 W03 RD01 RD02 RD03 TKSK TKFB',
} as const;
for (const a of ['good', 'evil'] as const) for (const id of ALINHAMENTO_DO_BANCO[a].split(' ')) CARDS[id].align ??= a;

add(C({ id: 'X287', name: 'Fo\'ttr\'ak\'ka', type: 'character', level: 5, classes: ['cleric'], faction: 'nothrog', atk: [3, 2], ac: 14, skill: 8, hp: 3, warlord: true, align: 'evil', traits: [], typeline: 'Personagem — Nothrog', text: 'Your Nothrog\'s melee strikes may target an additional rank away while they have one or more wounds on them. React: Once per turn, after target Nothrog suffers wounds: The target has +1 HP until end of turn.' }));
add(C({ id: 'X288', name: 'Ginerva of the Moon', type: 'character', level: 5, classes: ['cleric'], faction: 'deverenian', atk: [6, 1], ac: 16, skill: 8, hp: 3, warlord: true, align: 'evil', traits: ['Seer'], typeline: 'Personagem — Deveren Vidente', text: 'After Initiative is rolled each turn: Roll 2 d20\'s and place them on Ginerva of the Moon. Remove them at end of turn. React: After a melee or ranged strike roll, remove a d20 from Ginerva: Change the die roll to the value on the removed d20.' }));
add(C({ id: 'X289', name: 'Master Halvedar', type: 'character', level: 5, classes: ['fighter'], faction: 'deverenian', atk: [6, 5], ac: 19, skill: 7, hp: 2, unique: true, riposte: 3, align: 'evil', traits: ['Human'], typeline: 'Personagem — Deveren Humano', text: 'Master Halvedar has +1 Hit Point if he has Armor equipped.' }));
add(C({ id: 'X290', name: 'Count Damien', type: 'character', level: 4, classes: ['fighter'], faction: 'deverenian', atk: [5, 2, 2], ac: 13, skill: 5, hp: 2, align: 'evil', traits: ['Ranger'], typeline: 'Personagem — Deveren Patrulheiro', text: 'Sem texto de regra.' }));
add(C({ id: 'X291', name: 'Squire Igerne', type: 'character', level: 2, classes: ['fighter'], faction: 'deverenian', atk: [2], ac: 13, skill: 1, hp: 1, align: 'evil', traits: ['Guardian'], typeline: 'Personagem — Deveren Guardião', text: 'Deverenians adjacent to Igerne have +2 AC.' }));
add(C({ id: 'X292', name: 'Bishop Koenraad', type: 'character', level: 2, classes: ['cleric'], faction: 'deverenian', atk: [1], ac: 12, skill: 3, hp: 1, align: 'evil', traits: ['Human'], typeline: 'Personagem — Deveren Humano', text: 'Other Deverenians in this rank have +2 AC.' }));
add(C({ id: 'X293', name: 'Squire Fastus', type: 'character', level: 2, classes: ['fighter'], faction: 'deverenian', atk: [2], ac: 13, skill: 1, hp: 1, align: 'evil', traits: ['Paladin'], typeline: 'Personagem — Deveren Paladino', text: 'Higher Level Deverenians in this rank gain +1 ATK and +2 AC.' }));
add(C({ id: 'X294', name: 'Dame Selen', type: 'character', level: 4, classes: ['fighter'], faction: 'deverenian', atk: [3, 2], ac: 16, skill: 6, hp: 2, align: 'evil', traits: ['Paladin'], typeline: 'Personagem — Deveren Paladino', text: 'React: After losing initiative: Gain +4 AC until the end of the turn. React: After winning initiative: Gain +4 ATK until the end of the turn.' }));

add(C({ id: 'X295', name: 'Revel Rallier Annetta', type: 'character', level: 4, classes: ['cleric'], faction: 'freekingdoms', atk: [4, 1], ac: 14, skill: 8, hp: 3, warlord: true, unique: true, traits: ['Lycanthrope'], typeline: 'Personagem Warlord — Licantropo', text: 'Your Lycanthropes gain Support. (Your adjacent characters gain +2 ATK, AC, and skill.) Limited Order: Move your target character with Support forward one rank.' }));
add(C({ id: 'X296', name: 'Lord Barrow of Logos', type: 'character', level: 4, classes: ['cleric', 'wizard'], faction: 'elves', atk: [5, 1], ac: 14, skill: 9, hp: 3, warlord: true, unique: true, scribe: 5, align: 'evil', traits: ['Elf', 'Warlock'], typeline: 'Personagem Warlord — Elfo Bruxo', text: 'Scribe +5. Level 1 and 2 spells in your discard pile gain Consume 2. Limited Order: Spend your character: Perform a +0 ranged strike. If you spent a wizard, the strike gains +5. If you spent a cleric and the strike would kill the target, banish it instead.' }));
add(C({ id: 'X297', name: 'Muerta', type: 'character', level: 4, classes: ['rogue'], faction: 'mercenary', atk: [4, 1], ac: 14, skill: 9, hp: 3, warlord: true, unique: true, align: 'evil', traits: ['Undead', 'Assassin'], typeline: 'Personagem Warlord — Morto-vivo Assassino', text: "Muerta's ranged strikes may target characters with counters an additional rank away. Whisper a Name - Limited Order: Put a bounty counter on target opposing character in a first rank. Perform a +6 ranged strike." }));
add(C({ id: 'X298', name: 'Guild Automaton', type: 'character', level: 1, classes: ['classless'], faction: 'mercenary', atk: [0], ac: 8, skill: 0, hp: 1, traits: ['Construct'], typeline: 'Personagem — Constructo', text: 'Guild Automaton gains a bonus for each of the following classes among your characters within one rank: Cleric - +1 HP; Fighter - +3 ATK; Rogue - +3 AC; Wizard - +3 skill.' }));
add(C({ id: 'X299', name: 'Hearthsglow', type: 'character', level: 1, classes: ['classless'], faction: 'forges', atk: [0], ac: 10, skill: 2, hp: 1, support: true, traits: ['Siege'], typeline: 'Personagem — Cerco', text: 'Support (Your adjacent characters gain +2 ATK, AC, and skill.) Adjacent characters are considered ready for the purpose of card effects, targeting, and react triggers, and may perform non-Spend actions while stunned.' }));
add(C({ id: 'X300', name: 'Archon Privateer', type: 'character', level: 2, classes: ['rogue'], faction: 'deverenian', atk: [2], ac: 13, skill: 1, hp: 1, traits: ['Human', 'Pirate'], typeline: 'Personagem — Deveren Humano Pirata', text: 'Enter React: Trade (draw a card, then discard a card). If you discarded a wizard card this way, your target character Journeys (moves forward or backward one rank). If you discarded a fighter card this way, your target character performs a melee strike.' }));
add(C({ id: 'X301', name: 'Logos Companion', type: 'item', level: 4, classes: ['cleric', 'wizard'], atk: [0], ac: 0, traits: ['Familiar'], typeline: 'Item — Familiar', text: 'Order: Spend Logos Companion and target your character within one rank: Cleric - Unstun the target. Wizard - The target may Journey (move forward or backward one rank).' }));
add(C({ id: 'X302', name: 'Spectral Steed', type: 'item', level: 3, classes: ['fighter'], atk: [2], ac: 0, traits: ['Steed'], typeline: 'Item — Montaria', text: 'Consume 3 (You may play this card from your discard pile by banishing 3 cards from your discard pile. The next time it would leave play, banish it instead.) Destroy Order: Move forward one rank.' }));
add(C({ id: 'X303', name: 'Abscond', type: 'action', level: 2, classes: ['classless'], atk: [0], ac: 0, traits: [], typeline: 'Ação', text: 'Order: Journey (move forward or backward one rank). React: After this character moves: Trade (draw a card, then discard a card).' }));
add(C({ id: 'X304', name: 'Worthy Foe', type: 'action', level: 1, classes: ['rogue'], atk: [0], ac: 0, traits: [], typeline: 'Ação', text: "Hunter's Mark - Order: Put a bounty counter on target character within one rank. Perform a +0 melee strike targeting a character with a bounty counter." }));
add(C({ id: 'X305', name: 'Heavy Crossbow', type: 'item', level: 5, classes: ['fighter', 'rogue'], atk: [0], ac: 0, traits: ['Bow'], typeline: 'Item — Arco', text: 'Spend Order: Perform a +4 ranged strike. Spend Order: Perform a +2 ranged strike targeting a character three ranks away.' }));
add(C({ id: 'X306', name: "Deverenus' Axe", type: 'item', level: 7, classes: ['fighter'], atk: [3], ac: 0, traits: ['Weapon', 'Axe', 'Treasure'], typeline: 'Item — Arma Machado Tesouro', text: 'React: After this character hits with a melee strike: The target of the strike and up to one opposing character adjacent to the target must succeed with a reflex save (DC 18) or spend and suffer a wound.' }));
add(C({ id: 'X307', name: 'Serolia Calix', type: 'character', level: 4, classes: ['cleric', 'wizard'], faction: 'elves', atk: [6], ac: 14, skill: 11, hp: 3, warlord: true, align: 'evil', traits: ['Elf', 'Seer'], typeline: 'Personagem Warlord — Elfa Vidente', text: 'Serolia Calix is a wizard and a cleric. Daybreak - If it is the first turn your Elves have the ability "Order: Once per turn: Succeed with a Skill check (DC 20) to inflict a wound on a character within one rank." Order: Kill one of your Elves: Reveal the top 5 cards of your deck. You may put a revealed spell into your hand.' }));
add(C({ id: 'X308', name: 'Ricart Darpor', type: 'character', level: 6, classes: ['rogue'], faction: 'freekingdoms', atk: [5, 2, 2], ac: 17, skill: 9, hp: 4, unique: true, align: 'good', traits: ['Scout', 'Marksmanship +0'], typeline: 'Personagem — Batedor', text: 'Spend Order: Perform a +5 ranged strike, then a +3 ranged strike. These may target characters an additional rank away.' }));
add(C({ id: 'X309', name: 'Bhaine of Miscaris', type: 'character', level: 5, classes: ['fighter'], faction: 'mercenary', atk: [7, 2], ac: 15, skill: 7, hp: 4, warlord: true, unique: true, align: 'evil', traits: ['Servant', 'Human', 'Paladin'], typeline: 'Personagem Warlord — Serviçal Humana Paladina', text: 'You can Limit this character to one per formation. It may not be sent to Discard from play. Speed 2: Bhaine of Miscaris may make a +1 ATK attack against a target in an adjacent rank this turn.' }));
add(C({ id: 'X310', name: 'Blade of Dark Tidings', type: 'item', level: 5, classes: ['rogue'], atk: [3], traits: ['Weapon'], typeline: 'Item — Arma', text: 'If this rogue is an Elf, wounds from their melee strikes may not be reduced. Order: Spend Blade of Dark Tidings: Perform a +0 melee strike.' }));
add(C({ id: 'X311', name: 'Staff of the Storm', type: 'item', level: 7, classes: ['wizard'], scribe: 0, traits: ['Weapon'], typeline: 'Item — Arma', text: 'Scribe +0. If this wizard is a Deverenian, their scribed spells gain +2 to DC saves and strikes. Order: Once per turn: Target X characters within two ranks must succeed with a magic save (DC 11) or suffer a wound, where X is the number of spells scribed to this wizard.' }));
add(C({ id: 'X312', name: 'High Priest Nassiral', type: 'character', level: 5, classes: ['cleric'], faction: 'nothrog', atk: [6, 4], ac: 15, skill: 8, hp: 3, warlord: true, align: 'evil', traits: ['Seer'], typeline: 'Personagem Warlord — Nothrog Vidente', text: 'May start the game with a level 3 Nothrog single-class fighter in rank two instead of one of your level 2 characters. Order: Once per turn, target a character within two ranks: Succeed with a Medicine check (DC 20) to inflict or remove one wound on the target.' }));
add(C({ id: 'X313', name: 'Master Assassin Cear', type: 'character', level: 5, classes: ['rogue'], faction: 'elves', atk: [6, 6], ac: 16, skill: 8, hp: 3, warlord: true, align: 'evil', traits: ['Elf', 'Assassin', 'Stealth +0'], typeline: 'Personagem Warlord — Elfa Assassina', text: 'During the draw phase you have +1 hand size if you kept any cards when discarding. React: Once per turn, after Cear targets a ready character with a melee strike: The target must succeed with a fear save (DC 16) or become spent.' }));
add(C({ id: 'X314', name: 'Rafkin the Impure', type: 'character', level: 2, classes: ['cleric'], faction: 'elves', atk: [0], ac: 12, skill: 3, hp: 1, align: 'good', traits: ['Elf', 'Druid'], typeline: 'Personagem — Elfa Druida', text: "Spend Order: Once per turn: Choose an opposing player who targets one of their characters. The target permanently gains +2 ATK and +2 AC. Ready a number of characters whose combined Level is equal to or less than the target's Level." }));
add(C({ id: 'X315', name: 'Yavlo the Kindled', type: 'character', level: 5, classes: ['wizard'], faction: 'deverenian', atk: [5], ac: 13, skill: 11, hp: 3, warlord: true, align: 'evil', traits: [], typeline: 'Personagem Warlord — Deverenian', text: 'Yavlo adds +3 to strike rolls and DCs from Fire spells. React: Once per turn, after spending as part of the cost of a Fire spell: Ready Yavlo. (The cost is still considered paid.)' }));
add(C({ id: 'X316', name: 'Niobe', type: 'character', level: 5, classes: ['cleric'], faction: 'freekingdoms', atk: [5, 0], ac: 15, skill: 9, hp: 3, warlord: true, align: 'good', traits: ['Druid', 'Nymph'], typeline: 'Personagem Warlord — Reinos Livres Druida Ninfa (Isle of the Gods)', text: 'While Niobe is spent, she and adjacent Free Kingdoms gain +2 AC and Riposte +5. Spend Order: Target a Free Kingdoms you control within 2 ranks: Move the target adjacent to Niobe.' }));
add(C({ id: 'X317', name: 'Raimund Aedroud', type: 'character', level: 4, classes: ['fighter'], faction: 'deverenian', atk: [6, 3], ac: 15, skill: 6, hp: 3, align: 'evil', traits: ['Paladin', 'Riding +6'], typeline: 'Personagem — Deverenian Paladino Cavalgar +6', text: 'Order: Spend an equipped Steed: Raimund Aedroud gains a bonus to ATK, AC or Skill equal to his Level until end of turn.' }));
add(C({ id: 'X318', name: 'Grihilga', type: 'character', level: 5, classes: ['cleric'], faction: 'mercenary', atk: [5, 0], ac: 15, skill: 11, hp: 3, unique: true, align: 'good', traits: [], typeline: 'Personagem — Mercenário', text: "Order: Once per turn, all players reveal the top card of their deck. You choose whether the cards are all drawn or all discarded." }));
// Cartas do baralho do Felipe (17/12/2026): Deverenianos, Nothrog e Forjas. Textos e números conferidos no banco oficial e nas imagens ITA.
add(C({ id: 'X319', name: 'Abd al-Rahiim', type: 'character', level: 3, classes: ['wizard'], faction: 'deverenian', atk: [1], ac: 9, skill: 4, hp: 2, planar: true, align: 'evil', traits: ['Human', 'Illusionist'], typeline: 'Personagem — Deveren Humano Ilusionista', text: 'Spend React: After a strike or action targets a Deverenian Empire character in this rank: Redirect the strike or action to a character adjacent to the original target.' }));
add(C({ id: 'X320', name: 'Archivist Augustin', type: 'character', level: 4, classes: ['wizard'], faction: 'deverenian', atk: [5], ac: 14, skill: 7, hp: 2, scribe: 7, align: 'good', traits: ['Human', 'Sorcerer'], typeline: 'Personagem — Deveren Humano Feiticeiro', text: 'Scribe +7. Limited Order: Discard a scribed spell: Destroy target item within two ranks.' }));
add(C({ id: 'X321', name: 'Duke Richter', type: 'character', level: 4, classes: ['fighter', 'wizard'], faction: 'deverenian', atk: [7, 5], ac: 15, skill: 7, hp: 2, ward: true, defend: 5, align: 'evil', traits: ['Human', 'Knight'], typeline: 'Personagem — Deveren Humano Cavaleiro', text: 'Defend +5. Limited React: After Duke Richter is targeted with a strike: Cancel the strike.' }));
add(C({ id: 'X322', name: 'Eager Novice', type: 'character', level: 1, classes: ['wizard'], faction: 'deverenian', atk: [2], ac: 10, skill: 2, hp: 1, align: 'evil', traits: ['Human', 'Sorcerer'], typeline: 'Personagem — Deveren Humano Feiticeiro', text: 'Lightning Resistance (Lightning strikes targeting this character suffer disadvantage. This character gains advantage on saves from Lightning Damage actions.)' }));
add(C({ id: 'X323', name: 'Lady Estelle', type: 'character', level: 5, classes: ['wizard'], faction: 'deverenian', atk: [5, 1], ac: 14, skill: 12, hp: 2, align: 'evil', traits: ['Human', 'Sorcerer'], typeline: 'Personagem — Deveren Humano Feiticeiro', text: 'Limited Order: Target a lower level character in an opposing front rank: The target must succeed with a will save (DC15) or spend.' }));
add(C({ id: 'X324', name: 'High Acolyte Hellene', type: 'character', level: 5, classes: ['cleric'], faction: 'deverenian', atk: [5, 3], ac: 15, skill: 9, hp: 3, warlord: true, align: 'evil', traits: ['Human', 'Cantor'], typeline: 'Personagem Warlord — Deveren Humano Cantor', text: 'Your level 4 Deverenian Empire characters may enter play as if they were one level lower. Limited React: After High Acolyte Hellene targets your Deverenian Empire character with a spell: Spend target non-Warlord character in an opposing first rank.' }));
add(C({ id: 'X325', name: 'Lord Belasco', type: 'character', level: 4, classes: ['fighter', 'wizard'], faction: 'deverenian', atk: [8, 4], ac: 15, skill: 8, hp: 3, warlord: true, align: 'evil', traits: ['Human', 'Noble'], typeline: 'Personagem Warlord — Deveren Humano Nobre', text: 'True Strike. Limited Order: Move target equal or lower level character forward or backward one rank. This move may not create an illegal rank.' }));
add(C({ id: 'X326', name: 'Anvil', type: 'character', level: 4, classes: ['cleric'], faction: 'forges', atk: [6], ac: 13, skill: 4, hp: 2, align: 'good', traits: ['Dwarf', 'Smith'], typeline: 'Personagem — Anão Ferreiro', text: 'Limited Order: Discard a card and target your Dwarven Forges character within two ranks: Equip a Simple Shield token to the target.' }));
add(C({ id: 'X327', name: 'Beacon', type: 'character', level: 3, classes: ['cleric', 'fighter'], faction: 'forges', atk: [6], ac: 13, skill: 3, hp: 3, align: 'good', traits: ['Dwarf', 'Paladin'], typeline: 'Personagem — Anão Paladino', text: 'Limited Order: Wound Beacon: Heal target adjacent non-Warlord character. Limited Order: Perform a melee strike for each wound on Beacon. Heal Beacon.' }));
add(C({ id: 'X328', name: 'Gadgeteer Bilder', type: 'character', level: 4, classes: ['wizard'], faction: 'forges', atk: [4, 2], ac: 15, skill: 7, hp: 2, align: 'good', traits: ['Dwarf', 'Artificer'], typeline: 'Personagem — Anão Artífice', text: 'Spend Order: Target an Encumbered character within two ranks: Ready or destroy an item equipped to the target.' }));
add(C({ id: 'X329', name: 'Chovan Voidcaller', type: 'character', level: 5, classes: ['cleric'], faction: 'forges', atk: [8, 6], ac: 15, skill: 8, hp: 2, align: 'evil', traits: ['Dwarf', 'Warlock'], typeline: 'Personagem — Anão Bruxo', text: 'Spend Order: Target a lower level character within 3 ranks: Heal or wound the target.' }));
add(C({ id: 'X330', name: 'Grand Inventor Otto', type: 'character', level: 5, classes: ['wizard'], faction: 'forges', atk: [4], ac: 14, skill: 12, hp: 3, warlord: true, align: 'good', traits: ['Dwarf', 'Artificer'], typeline: 'Personagem Warlord — Anão Artífice', text: 'Otto gains +1 level for equipping items. Limited Order: Equip a Trap token to each of your characters in your first rank without a Trap equipped.' }));
add(C({ id: 'X331', name: 'Bear Legion Recruit', type: 'character', level: 1, classes: ['fighter'], faction: 'nothrog', atk: [2], ac: 11, skill: 1, hp: 1, align: 'evil', traits: ['Orc'], typeline: 'Personagem — Nothrog Orc', text: 'Death React: Your target fighter moves forward one rank.' }));
add(C({ id: 'X332', name: 'Draljaca Tar', type: 'character', level: 1, classes: ['wizard'], faction: 'nothrog', atk: [0], ac: 9, skill: 3, hp: 1, align: 'evil', traits: ['Orc'], typeline: 'Personagem — Nothrog Orc', text: 'Spend Order: Target character within one rank suffers -5 AC this turn.' }));
add(C({ id: 'X333', name: 'Hagunk', type: 'character', level: 2, classes: ['wizard'], faction: 'nothrog', atk: [2], ac: 12, skill: 3, hp: 1, align: 'evil', traits: ['Orc'], typeline: 'Personagem — Nothrog Orc', text: 'Hagunk\'s ranged strikes may target an additional rank away.' }));
add(C({ id: 'X334', name: "Mo'can", type: 'character', level: 4, classes: ['rogue'], faction: 'nothrog', atk: [6, 2], ac: 14, skill: 6, hp: 2, align: 'evil', traits: ['Orc', 'Scout'], typeline: 'Personagem — Nothrog Orc Batedor', text: 'Spend Order: Perform two +4 ranged strikes. Limited React: After an opposing character moves without spending or stunning: Move forward one rank or perform a +7 ranged strike.' }));
add(C({ id: 'X335', name: 'Muddflek', type: 'character', level: 1, classes: ['rogue'], faction: 'nothrog', atk: [2], ac: 9, skill: 1, hp: 1, align: 'evil', traits: ['Orc', 'Scout'], typeline: 'Personagem — Nothrog Orc Batedor', text: 'Order: Perform a +8 ranged strike. Kill Muddflek.' }));
add(C({ id: 'X336', name: 'Nog, Pog, and Snivels', type: 'character', level: 1, classes: ['rogue'], faction: 'nothrog', atk: [2], ac: 6, skill: 3, hp: 1, reserved: true, align: 'evil', traits: ['Goblin', 'Assassin'], typeline: 'Personagem — Nothrog Goblin Assassino', text: 'Reserved. Enter React: Perform a melee strike. Death React: Perform a melee strike. Banish Nog, Pog, and Snivels.' }));
add(C({ id: 'X337', name: 'Flamefall', type: 'character', level: 5, classes: ['rogue'], faction: 'nothrog', atk: [8, 0, 0], ac: 14, skill: 7, hp: 3, unique: true, unarmed: true, align: 'evil', traits: ['Siege', 'Dragon'], typeline: 'Personagem — Nothrog Cerco Dragão', text: 'Unique, Unarmed. Order: Spend your character in this rank: Move forward up to two ranks.' }));
add(C({ id: 'X338', name: 'Greenflower Warden', type: 'character', level: 2, classes: ['wizard'], faction: 'nothrog', atk: [2], ac: 12, skill: 2, hp: 1, align: 'good', traits: ['Shaman', 'VoTaurr'], typeline: 'Personagem — Nothrog Xamã VoTaurr', text: 'Greenflower Warden gains +1 level for casting spells.  Limited Order: Discard a card from your hand or the top card of your deck.' }));
// Expansão 2026 (Drive do usuário) e cartas do baralho do Felipe: 12 personagens, 24 itens (até nível 7) e 52 ações (até nível 4).
add(C({ id: 'X339', name: 'Skyborne Initiate', type: 'character', level: 2, classes: ['wizard'], faction: 'deverenian', atk: [2], ac: 10, skill: 4, hp: 1, ward: true, align: 'good', traits: ['Human', 'Sorcerer'], typeline: 'Personagem — Deveren Humano Feiticeiro', text: 'Ward.' }));
add(C({ id: 'X340', name: 'Squire Parthus', type: 'character', level: 1, classes: ['fighter'], faction: 'deverenian', atk: [2], ac: 10, skill: 1, hp: 1, align: 'good', traits: ['Human'], typeline: 'Personagem — Deveren Humano', text: 'Spend Order: Perform a number of melee strikes equal to Squire Parthus\' level.' }));
add(C({ id: 'X341', name: 'Storm\'s Attendant', type: 'character', level: 3, classes: ['cleric'], faction: 'deverenian', atk: [3], ac: 13, skill: 5, hp: 2, align: 'evil', traits: ['Human', 'Seer'], typeline: 'Personagem — Deveren Humano Vidente', text: 'Limited Order: If Storm\'s Attendant is adjacent to a higher level character: Survey (Look at the top 2 cards of your deck. Put any number of them on top or bottom in any order.)' }));
add(C({ id: 'X342', name: 'Zaina', type: 'character', level: 4, classes: ['rogue'], faction: 'deverenian', atk: [6], ac: 11, skill: 5, hp: 2, planar: true, align: 'evil', traits: ['Human', 'Assassin', 'Stealth +5'], typeline: 'Personagem — Deveren Humano Assassino', text: 'Planar. Stealth +5. React: After an opposing character targets Zaina with a non-melee strike action: Perform a melee strike.' }));
add(C({ id: 'X343', name: 'Quartermaster Dirge', type: 'character', level: 1, classes: ['cleric'], faction: 'forges', atk: [0], ac: 11, skill: 2, hp: 1, align: 'good', traits: ['Dwarf'], typeline: 'Personagem — Forjas Anão', text: 'Death React: Target Dwarven Forges character gains +1 level for equipping items this turn and another target character suffers -1 level for equipping items this turn.' }));
add(C({ id: 'X344', name: 'Quicksilver Gargoyle', type: 'character', level: 4, classes: ['rogue'], faction: 'forges', atk: [6], ac: 15, skill: 5, hp: 2, align: 'good', traits: ['Gargoyle', 'Assassin'], typeline: 'Personagem — Forjas Gárgula Assassino', text: 'Limited React: Before Quicksilver Gargoyle suffers wounds: Ready it. This action may be performed while stunned.' }));
add(C({ id: 'X345', name: 'Quazlan Rivet', type: 'character', level: 3, classes: ['wizard'], faction: 'forges', atk: [0, 0], ac: 13, skill: 5, hp: 2, align: 'good', traits: ['Dwarf', 'Artificer'], typeline: 'Personagem — Forjas Anão Artífice', text: 'While Encumbered, Quazlan Rivet gains +5 ATK and an additional melee strike (base +0) while attacking.' }));
add(C({ id: 'X346', name: 'Shadow Clan Slayer', type: 'character', level: 2, classes: ['rogue'], faction: 'forges', atk: [3], ac: 13, skill: 3, hp: 1, align: 'evil', traits: ['Dwarf', 'Assassin', 'Stealth +7'], typeline: 'Personagem — Forjas Anão Assassino', text: 'Stealth +7.' }));
add(C({ id: 'X347', name: 'Valdimar', type: 'character', level: 1, classes: ['fighter'], faction: 'forges', atk: [0], ac: 13, skill: 0, hp: 1, align: 'good', traits: ['Dwarf'], typeline: 'Personagem — Forjas Anão', text: 'Limited React: After an adjacent Dwarven Forges character equips an item: Ready Valdimar.' }));
add(C({ id: 'X348', name: 'Rrok', type: 'character', level: 5, classes: ['fighter'], faction: 'nothrog', atk: [12, 8], ac: 12, skill: 7, hp: 3, unique: true, align: 'good', traits: ['Orc', 'Barbarian'], typeline: 'Personagem — Nothrog Orc Bárbaro', text: 'Unique. Wounds inflicted by Rrok\'s melee strikes may not be reduced. Limited Order: Move forward one rank.' }));
add(C({ id: 'X349', name: 'Wa\'San Wolf-Spirit', type: 'character', level: 5, classes: ['wizard'], faction: 'nothrog', atk: [4], ac: 14, skill: 9, hp: 3, warlord: true, align: 'good', traits: ['VoTaurr', 'Shaman'], typeline: 'Personagem Warlord — Nothrog VoTaurr Xamã', text: 'Limited Order: Perform a +4 ranged strike. Limited Order: Put an Animal token into play adjacent to Wa\'San Wolf-Spirit.' }));
add(C({ id: 'X350', name: 'Warboss Azh\'kal', type: 'character', level: 5, classes: ['fighter'], faction: 'nothrog', atk: [7, 5], ac: 13, skill: 7, hp: 4, warlord: true, align: 'evil', traits: ['Orc', 'Tactician'], typeline: 'Personagem Warlord — Nothrog Orc Tático', text: 'Your fighters who have moved this turn gain Powerattack +5. Limited Order: Target your fighter and choose two: The target moves forward one rank; gains +5 ATK this turn; gains advantage on their next melee strike this turn; or performs a melee strike.' }));
add(C({ id: 'X351', name: 'Scout Pony', type: 'item', level: 2, classes: ['rogue'], traits: ['Steed'], typeline: 'Item — Montaria', text: 'Order: Spend Scout Pony: Journey.' }));
add(C({ id: 'X352', name: 'Sutek Shank', type: 'item', level: 2, classes: ['classless'], atk: [1], traits: ['Weapon', 'Dagger'], typeline: 'Item — Arma Adaga', text: 'This character\'s melee strikes inflict an additional wound against stunned characters. Death React: Equip this item to an adjacent Sutek ignoring level requirements.' }));
add(C({ id: 'X353', name: 'Tattered Armaments', type: 'item', level: 3, classes: ['classless'], atk: [1], ac: 1, traits: [], typeline: 'Item', text: 'Your deck may include any number of cards named Tattered Armaments.' }));
add(C({ id: 'X354', name: 'Premonition Pendant', type: 'item', level: 4, classes: ['rogue', 'wizard'], traits: [], typeline: 'Item', text: 'Order: Spend Premonition Pendant: Survey.' }));
add(C({ id: 'X355', name: 'Silversteel Gauntlets', type: 'item', level: 4, classes: ['fighter'], ac: 1, traits: ['Gauntlet'], typeline: 'Item — Manopla', text: 'React: Before this character targets a strike, spend Silversteel Gauntlets: This character gains True Strike for the strike.' }));
add(C({ id: 'X356', name: 'Steel Darts', type: 'item', level: 4, classes: ['rogue'], traits: ['Bow'], typeline: 'Item — Arco', text: 'Order: Spend Steel Darts: Perform a +0 ranged strike.' }));
add(C({ id: 'X357', name: 'Sunforge Aspis', type: 'item', level: 4, classes: ['cleric'], ac: 1, traits: ['Shield'], typeline: 'Item — Escudo', text: 'React: After target adjacent character is targeted with a strike, spend Sunforge Aspis: The target gains +2 AC for the strike.' }));
add(C({ id: 'X358', name: 'Sunseeker\'s Goggles', type: 'item', level: 4, classes: ['fighter', 'wizard'], ac: 1, skill: 2, traits: [], typeline: 'Item', text: '+2 skill' }));
add(C({ id: 'X359', name: 'Throwing Shield', type: 'item', level: 4, classes: ['fighter'], ac: 2, traits: ['Shield'], typeline: 'Item — Escudo', text: 'Destroy Order: Perform a +0 ranged strike.' }));
add(C({ id: 'X360', name: 'Woestone', type: 'item', level: 4, classes: ['wizard'], ac: 3, traits: ['Cursed'], typeline: 'Item', text: 'Cursed. This character suffers disadvantage on strike rolls.' }));
add(C({ id: 'X361', name: 'Ritual Dagger', type: 'item', level: 5, classes: ['cleric', 'rogue'], atk: [2], traits: ['Weapon', 'Dagger'], typeline: 'Item — Arma Adaga', text: 'This character gains +2 ATK for each wounded character in play.' }));
add(C({ id: 'X362', name: 'Shadow Tunic', type: 'item', level: 5, classes: ['rogue'], ac: 2, traits: ['Armor', 'Cloth'], typeline: 'Item — Armadura Tecido', text: 'Sem texto de regra.' }));
add(C({ id: 'X363', name: 'Spellblocker', type: 'item', level: 5, classes: ['fighter', 'wizard'], ac: 2, traits: ['Shield'], typeline: 'Item — Escudo', text: 'Magic Resistance +5.' }));
add(C({ id: 'X364', name: 'Swampbook', type: 'item', level: 5, classes: ['rogue', 'wizard'], skill: 1, traits: ['Book'], typeline: 'Item — Livro', text: '+1 Skill React: After another character within one rank is targeted by a strike, spend Swampbook: Redirect the strike to a character adjacent to the strike\'s original target.' }));
add(C({ id: 'X365', name: 'Xcalam Coatl', type: 'item', level: 5, classes: ['cleric'], skill: 3, traits: ['Familiar'], typeline: 'Item — Familiar', text: '+3 skill Order: Spend Xcalam Coatl: You and target opponent both reveal the top card of your decks. If your card is higher level, your next die roll this turn gains advantage.' }));
add(C({ id: 'X366', name: 'Scepter of Djarat', type: 'item', level: 6, classes: ['cleric'], atk: [1], traits: ['Weapon', 'Wand'], typeline: 'Item — Arma Varinha', text: 'Order: Spend Scepter of Djarat: Target character within two ranks must succeed with a reflex save (DC 15) or spend and suffer a wound. Characters that were adjacent to the target must succeed with a reflex save (DC 10) or spend.' }));
add(C({ id: 'X367', name: 'Shocksaber', type: 'item', level: 6, classes: ['fighter'], atk: [2], ac: 2, traits: ['Weapon', 'Shield', 'Sword'], typeline: 'Item — Arma Escudo Espada', text: 'This character gains advantage on melee strikes targeting Planar characters. React: After this character is targeted with a ranged strike, spend Shocksaber: Gain +10 AC for the duration of the strike.' }));
add(C({ id: 'X368', name: 'Talisman of Faith', type: 'item', level: 6, classes: ['cleric'], atk: [1], ac: 1, traits: [], typeline: 'Item', text: 'Your clerics in this rank gain +1 AC.' }));
add(C({ id: 'X369', name: 'Talisman of Might', type: 'item', level: 6, classes: ['fighter'], atk: [1], ac: 1, traits: [], typeline: 'Item', text: 'Your fighters in this rank gain +1 ATK.' }));
add(C({ id: 'X370', name: 'Trinket of Malice', type: 'item', level: 6, classes: ['rogue'], ac: 1, traits: [], typeline: 'Item', text: 'When Trinket of Malice enters your discard pile, choose a character in an opposing first rank who suffers -2 AC and skill this turn, then banish Trinket of Malice.' }));
add(C({ id: 'X371', name: 'Venomtipped Arrows', type: 'item', level: 6, classes: ['rogue'], traits: ['Arrow'], typeline: 'Item — Flecha', text: 'React: After this character hits target character with a ranged strike: The target must succeed with a fortitude save (DC 13) or spend.' }));
add(C({ id: 'X372', name: 'Shrapnelball', type: 'item', level: 7, classes: ['rogue'], traits: ['Bomb'], typeline: 'Item — Bomba', text: 'Destroy Order: Target up to three characters within two ranks: Perform a +0 ranged strike against each target.' }));
add(C({ id: 'X373', name: 'Teufeltiger\'s Shroud', type: 'item', level: 7, classes: ['rogue'], ac: 2, traits: ['Armor', 'Cloth', 'Treasure'], typeline: 'Item — Armadura Tecido Tesouro', text: 'Marksmanship +5. Sleight of Hand +5. Limited React: After this character is targeted by a strike: Redirect the strike to an adjacent character.' }));
add(C({ id: 'X374', name: 'Well of Screams', type: 'item', level: 7, classes: ['wizard'], traits: ['Treasure'], typeline: 'Item —  Tesouro', text: 'React: Twice per turn, before target character is killed: Banish the target instead and add a charge counter to Well of Screams. Order: Spend Well and remove any number of charges from it: This character casts a spell from your discard pile with a level equal to the number of charges removed, then banish the spell.' }));
add(C({ id: 'X375', name: 'Resurrection', type: 'action', level: 3, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Spend Order: Discard a card, target an equal or lower level character in your discard pile: Put the target into your hand.' }));
add(C({ id: 'X376', name: 'Revitalizing Roots', type: 'action', level: 3, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Spend Order: Target up to three characters: Heal each target.' }));
add(C({ id: 'X377', name: 'The Quick and the Dead', type: 'action', level: 4, classes: ['fighter'], traits: [], typeline: 'Ação', text: 'Spend Order: Each Warlord makes an initiative roll with a bonus equal to their ATK. If your Warlord wins the roll, your target character performs two melee strikes.' }));
add(C({ id: 'X378', name: 'Pin Down', type: 'action', level: 2, classes: ['rogue'], traits: [], typeline: 'Ação', text: 'Order: Perform a +0 ranged strike. If the strike hits, the target may not move this turn unless falling forward. Spend React: After target opposing character moves without spending: Spend the target.' }));
add(C({ id: 'X379', name: 'Quick Dodge', type: 'action', level: 1, classes: ['rogue'], traits: [], typeline: 'Ação', text: 'React: After this character is targeted with a strike: This character gains +5 AC for the strike.' }));
add(C({ id: 'X380', name: 'Sneak', type: 'action', level: 4, classes: ['rogue'], traits: [], typeline: 'Ação', text: 'React: After this character is targeted with a non-attack action: Succeed with a perception check (DC 18) to cancel the action.' }));
add(C({ id: 'X381', name: 'Spiked Pit Trap', type: 'action', level: 1, classes: ['rogue'], traits: [], typeline: 'Ação', text: 'Spend Order: Target a rank: Whenever a character moves into that rank this turn, they must succeed with a reflex save (DC 12) or suffer a wound.' }));
add(C({ id: 'X382', name: 'Retreat from the Roil', type: 'action', level: 3, classes: ['wizard'], traits: ['Lightning'], typeline: 'Ação', text: 'Spend Order: Target each character in a rank within two ranks: Each target must succeed with a reflex save (DC 15) or move backward one rank.' }));
add(C({ id: 'X383', name: 'Shatter', type: 'action', level: 2, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Order: If this character is in a first rank, destroy target item in a first rank.' }));
add(C({ id: 'X384', name: 'Sleep', type: 'action', level: 1, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Target two level 1 characters or one level 2 character. Each target must succeed with a magic save (DC 13) or stun.' }));
add(C({ id: 'X385', name: 'Spit Fire', type: 'action', level: 1, classes: ['wizard'], traits: ['Fire'], typeline: 'Ação', text: 'Spend Order: Target character within two ranks must succeed with a reflex save (DC 13) or suffer a wound. If this character is a Dragon, target up to two characters instead.' }));
add(C({ id: 'X386', name: 'Terrorize', type: 'action', level: 2, classes: ['wizard'], traits: ['Necrotic'], typeline: 'Ação', text: 'Roll Order: Target a character within two ranks, 1-9: The target suffers -2 AC and skill this turn. 10-19: The target suffers -4 AC and skill this turn.  20: The target suffers -4 AC and skill this turn. Its controller banishes a card from their hand.' }));
add(C({ id: 'X387', name: 'Unsummon', type: 'action', level: 3, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Return target unequipped character in a first rank to its owner\'s hand. If this character is a Warlock, Survey.' }));
add(C({ id: 'X388', name: 'Walk on Wind', type: 'action', level: 3, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Order: Move another target character in this rank forward or backward one rank. If this character is a Shaman, this character may Journey.' }));
add(C({ id: 'X389', name: 'Shadow Bolts', type: 'action', level: 3, classes: ['rogue', 'wizard'], traits: ['Necrotic'], typeline: 'Ação', text: 'Spend Order: Perform a +4 ranged strike. If this character is a rogue, this strike inflicts an additional wound against spent characters. If this character is a wizard, perform another +4 ranged strike.' }));
add(C({ id: 'X390', name: 'Summon Avalanche', type: 'action', level: 3, classes: ['cleric', 'wizard'], traits: ['Frost'], typeline: 'Ação', text: 'Spend Order: Target each character in a rank within two ranks: Each target must succeed with a reflex save (DC 14) or spend. Spent characters stun instead. Stunned characters suffer a wound instead.' }));
add(C({ id: 'X391', name: 'Pack Tactics', type: 'action', level: 2, classes: ['classless'], traits: ['Tactics'], typeline: 'Ação', text: 'Spend Order: Your two target characters attack (spending as normal).' }));
add(C({ id: 'X392', name: 'Punitive Strike', type: 'action', level: 2, classes: ['classless'], traits: [], typeline: 'Ação', text: 'React: Before this character makes a melee strike roll: The strike gains +3 ATK. Order: Perform a melee strike that may only target a stunned character.' }));
add(C({ id: 'X393', name: 'Skulk in the Shallows', type: 'action', level: 1, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Roll Spend Order: 1-9: Your target equal or lower level character Journeys. 10-19: Up to two of your target equal or lower characters Journey. 20: Any number of your target equal or lower level characters Journey.' }));
add(C({ id: 'X394', name: 'Viscous Goo', type: 'action', level: 2, classes: ['classless'], traits: ['Poison'], typeline: 'Ação', text: 'Sutek may perform this action without spending. Spend Order: Perform a +5 ranged strike that stuns instead of wounds.' }));
add(C({ id: 'X395', name: 'Tide Turner', type: 'action', level: 3, classes: ['fighter'], traits: [], typeline: 'Ação', text: 'Order: You may spend this character: Perform a +3 melee strike. If the strike hits, move the target backward one rank, or two ranks if you spent this character.' }));
add(C({ id: 'X396', name: 'Close Wounds', type: 'action', level: 1, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Spend Order: Target your character within one rank: Heal the target. The target gains +1 HP this turn.' }));
add(C({ id: 'X397', name: 'Courage from Faith', type: 'action', level: 2, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Order: Unstun target character.' }));
add(C({ id: 'X398', name: 'Divine Barrier', type: 'action', level: 2, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'React: After target character targets this character with a melee strike: Perform a melee strike against the target.' }));
add(C({ id: 'X399', name: 'Kor\'s Patience', type: 'action', level: 2, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Order: Perform a +5 ranged strike that stuns instead of wounds.' }));
add(C({ id: 'X400', name: 'Nature\'s Ally', type: 'action', level: 2, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Spend Order: Put an Animal token into play within one rank. If this character is a Druid, Survey.' }));
add(C({ id: 'X401', name: 'Berserk', type: 'action', level: 2, classes: ['fighter'], traits: [], typeline: 'Ação', text: 'Order: This turn, this character inflicts an additional wound with melee strikes, and opposing characters gain advantage on strike rolls against this character.' }));
add(C({ id: 'X402', name: 'Choke', type: 'action', level: 1, classes: ['fighter'], traits: [], typeline: 'Ação', text: 'Spend Order: Spend target equal or lower level character within one rank.' }));
add(C({ id: 'X403', name: 'Guard Duty', type: 'action', level: 2, classes: ['fighter'], traits: [], typeline: 'Ação', text: 'Order: This character gains +1 HP and Defend +10 this turn.' }));
add(C({ id: 'X404', name: 'Improvised Weapon', type: 'action', level: 1, classes: ['fighter'], traits: ['Physical'], typeline: 'Ação', text: 'React: Before this character makes a melee strike roll: This character gains +3 ATK and is considered to have a Weapon equipped for the strike.' }));
add(C({ id: 'X405', name: 'Blackoak Arrows', type: 'action', level: 1, classes: ['rogue'], traits: [], typeline: 'Ação', text: 'React: Before this character makes a ranged strike roll: Gain +3 for the die roll.' }));
add(C({ id: 'X406', name: 'Crypt Wine', type: 'action', level: 2, classes: ['rogue'], traits: [], typeline: 'Ação', text: 'React: Before this character makes a ranged strike roll: The strike inflicts an additional wound.' }));
add(C({ id: 'X407', name: 'Death From Below', type: 'action', level: 3, classes: ['rogue'], traits: [], typeline: 'Ação', text: 'React: After target opposing character moves into a rank two ranks away: Perform a +4 ranged strike against the target.' }));
add(C({ id: 'X408', name: 'Dizzying Footwork', type: 'action', level: 4, classes: ['rogue'], traits: [], typeline: 'Ação', text: 'React: Before target character makes a strike roll: The target suffers disadvantage for the strike.' }));
add(C({ id: 'X409', name: 'Charm Person', type: 'action', level: 2, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Order: Target lower level character may not attack this turn.' }));
add(C({ id: 'X410', name: 'Disperse', type: 'action', level: 2, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend React: After target opposing character pays the cost of an action card: The target must succeed with a will save (DC 10 + this character\'s skill) or the action is canceled.' }));
add(C({ id: 'X411', name: 'Essence Drain', type: 'action', level: 4, classes: ['wizard'], traits: ['Necrotic'], typeline: 'Ação', text: 'Order: Target character within two ranks must succeed with a fortitude save (DC 15) or suffer -1 level and -1 HP this turn.' }));
add(C({ id: 'X412', name: 'Glaciate', type: 'action', level: 4, classes: ['wizard'], traits: ['Frost'], typeline: 'Ação', text: 'Order: Target character within three ranks must succeed with a fortitude save (DC 5 + this wizard\'s skill) or stun and attach Glaciate. Attached character suffers -2 ATK, AC, and Skill.' }));
add(C({ id: 'X413', name: 'Glimmer', type: 'action', level: 2, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Target character suffers a penalty to their skill equal to this character\'s skill this turn.' }));
add(C({ id: 'X414', name: 'Jump', type: 'action', level: 1, classes: ['wizard'], traits: [], typeline: 'Ação', text: 'Order: Journey.' }));
add(C({ id: 'X415', name: 'Lightning Blast', type: 'action', level: 1, classes: ['wizard'], traits: ['Lightning'], typeline: 'Ação', text: 'Spend Order: Perform a +5 ranged strike. If the target is Encumbered, the strike gains an additional +5.' }));
add(C({ id: 'X416', name: 'Melt Metal', type: 'action', level: 3, classes: ['wizard'], traits: ['Fire'], typeline: 'Ação', text: 'Order: Target a character within two ranks: For each item the target has equipped, they must succeed with a fortitude save (DC 13) or suffer a wound.' }));
add(C({ id: 'X417', name: 'Change of Hands', type: 'action', level: 2, classes: ['rogue', 'wizard'], traits: [], typeline: 'Ação', text: 'Spend Order: Target a character within two ranks: Return an item equipped to the target to its owner\'s hand. If a Bow, Shield, or Weapon is returned this way, the target\'s controller discards a card.' }));
add(C({ id: 'X418', name: 'Final Farewell', type: 'action', level: 2, classes: ['cleric', 'fighter'], traits: ['Necrotic'], typeline: 'Ação', text: 'Death React: Perform a +2 melee strike that inflicts an additional wound.' }));
add(C({ id: 'X419', name: 'Fire Brand', type: 'action', level: 2, classes: ['cleric', 'rogue'], traits: ['Fire'], typeline: 'Ação', text: 'Order: This character gain Fire Resistance this turn. Order: This character\'s damage type becomes Fire and their strikes ignore Planar this turn.' }));
add(C({ id: 'X420', name: 'Keep Watch', type: 'action', level: 3, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Order: Survey. Spend React: After a character in this rank is targeted with a strike: Cancel the strike.' }));
add(C({ id: 'X421', name: 'Midnight Madness', type: 'action', level: 3, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Spend Order: Return target opposing unequipped non-Warlord character in a first rank to its owner\'s hand. Spend Order: Target opponent discards a card.' }));
add(C({ id: 'X422', name: 'Noble Sacrifice', type: 'action', level: 1, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Spend React: After your character is targeted by a strike or action, and if this character is in a first rank, kill this character: Cancel the strike or action.' }));
add(C({ id: 'X423', name: 'Out of Options', type: 'action', level: 2, classes: ['classless'], traits: [], typeline: 'Ação', text: 'Your deck may include any number of cards named Out of Options Order: This character gains your choice of +2 ATK or AC this turn.' }));
add(C({ id: 'X424', name: 'Earthen Embrace', type: 'action', level: 4, classes: ['cleric'], traits: [], typeline: 'Ação', text: 'Spend Order: Heal each character in play. For each character healed this way, your target character gains +3 skill this turn.' }));
add(C({ id: 'X425', name: 'Hunt From Above', type: 'action', level: 3, classes: ['rogue'], traits: [], typeline: 'Ação', text: 'Order: Gain Stealth +10 this turn. Survey. If this character is a Scout, gain True Strike this turn.' }));
add(C({ id: 'X426', name: 'Fireball', type: 'action', level: 3, classes: ['wizard'], traits: ['Fire'], typeline: 'Ação', text: 'Spend Order: Perform a +4 ranged strike. After the strike, any characters who were adjacent to the target must succeed with a magic save (DC 9) or suffer a wound.' }));
add(C({ id: 'X427', name: "Ablung's Plate", type: 'item', level: 7, classes: ['fighter'], ac: 4, traits: ['Armor'], typeline: 'Item — Armadura', text: "Mercenaries gain +1 level for equipping Ablung's Plate. React: After this fighter is targeted by a ranged strike, spend and stun an equipped Armor, Gauntlet, or Shield: The strike is a Critical Failure." }));

/** Traços em português: montador (filtro) e linha de tipo das cartas geradas pela skill warlord-adicionar-carta. */
export const TRAIT_PT: Record<string, string> = {
  Axe: 'Machado', Bow: 'Arco',
  Dungeon: 'Masmorra', Artificer: 'Artífice', Scholar: 'Erudito',
  Reaver: 'Observador (Reaver)', Pirate: 'Pirata',
  Lycanthrope: 'Licantropo', 'Lycanthrope Form': 'Forma de Licantropo', Necromancer: 'Necromante', Illusionist: 'Ilusionista', Summoner: 'Invocador',
  Monster: 'Monstro', Undead: 'Morto-vivo', Dragon: 'Dragão', Paladin: 'Paladino', Barbarian: 'Bárbaro', Ranger: 'Patrulheiro', Druid: 'Druida',
  Human: 'Humano', Elf: 'Elfo', Dwarf: 'Anão', Weapon: 'Arma', Armor: 'Armadura', Shield: 'Escudo', Helm: 'Elmo', Steed: 'Montaria', Familiar: 'Familiar',
  Siege: 'Cerco', Gargoyle: 'Gárgula', Reindeer: 'Rena', Vampire: 'Vampiro', Lich: 'Lich', Construct: 'Constructo', Wraith: 'Espectro', Seer: 'Vidente',
  Dagger: 'Adaga', Cloth: 'Tecido', Wand: 'Varinha', Sword: 'Espada', Arrow: 'Flecha', Bomb: 'Bomba', Sorcerer: 'Feiticeiro', Smith: 'Ferreiro', Trap: 'Armadilha', Servant: 'Serviçal', Nymph: 'Ninfa', Cantor: 'Cantor', Bard: 'Bardo', Scout: 'Batedor', Tactician: 'Tático', Assassin: 'Assassino', Priest: 'Sacerdote', Avatar: 'Avatar', Astral: 'Astral',
  Aquatic: 'Aquático', Water: 'Água', Vaneris: 'Vaneris', Planar: 'Planar', Hag: 'Bruxa', Cursed: 'Amaldiçoado', Ethereal: 'Etéreo', Abyssal: 'Abissal', Exile: 'Exilado', Guardian: 'Guardião', Monk: 'Monge', Goblin: 'Goblin', Orc: 'Orc',
  Daemon: 'Demônio', Djinn: 'Djinn', Sutek: 'Sutek', Knight: 'Cavaleiro', Hero: 'Herói', Elemental: 'Elemental', Mentalist: 'Mentalista', Fire: 'Fogo',
  Noble: 'Nobre', Shaman: 'Xamã', Frost: 'Gelo', Lightning: 'Raio', Necrotic: 'Necrótica', Stance: 'Postura', Book: 'Livro', Necklace: 'Colar', Treasure: 'Tesouro', Physical: 'Físico', Cohort: 'Comparsa',
  Ogre: 'Ogro', VoTaurr: 'VoTaurr', Thrall: 'Servo', Mercenary: 'Mercenário', Spirit: 'Espírito', Demon: 'Demônio', Ring: 'Anel', Warlock: 'Bruxo', Boots: 'Botas', Cloak: 'Capa', Gauntlets: 'Manoplas',
};

/** A carta conta como da facção? (cartas de duas facções contam para as duas) */
export const isFaction = (c: CardDef, f?: Faction) => !!f && (c.faction === f || c.faction2 === f);
export const sharesFaction = (a: CardDef, b: CardDef) => isFaction(a, b.faction) || isFaction(a, b.faction2);

export const FACTION_NAMES: Record<Faction, string> = { chosen: 'Voz Enterrada', forges: 'Clãs das Forjas', nothrog: 'Legiões da Ferrugem', deverenian: 'Império de Aurivale', mercenary: 'Guildas da Sucata', freekingdoms: 'Aldeias de Lumeira', elves: 'Corte do Crepúsculo' };

declare const __BUILD_ID__: string;
/** Parâmetro de versão das imagens de carta: cada build muda, então o navegador não usa a imagem antiga do cache. */
const IMG_V = typeof __BUILD_ID__ !== 'undefined' ? `?v=${__BUILD_ID__}` : '';
export const cardImage = (id: string) => `cartas/${CARDS[id]?.img ?? id}.webp${IMG_V}`;
export const cardImageSmall = (id: string) => `cartas/m/${CARDS[id]?.img ?? id}.webp${IMG_V}`;
/** Recorte da ilustração (sem moldura nem texto). */
export const cardArt = (id: string) => `arte/${CARDS[id]?.img ?? id}.webp${IMG_V}`;

// ---------- Decks montados pelo jogador ----------

/** Põe (ou troca) um deck na lista; usado pelos decks montados e pelos que chegam do outro celular. */
export function registerDeck(d: DeckDef): void {
  const i = DECKS.findIndex((x) => x.key === d.key);
  if (i >= 0) DECKS[i] = d;
  else DECKS.push(d);
}

export function removeDeck(key: string): void {
  const i = DECKS.findIndex((x) => x.key === key);
  if (i >= 0 && key.startsWith('meu-')) DECKS.splice(i, 1);
}

export const isCustomDeck = (key: string) => key.startsWith('meu-');

/** Cartas que um Warlord pode levar: personagens da facção dele ou Mercenários (sem penalidade de
 *  lealdade, 507.1.9), nenhum outro Warlord (108.6), e qualquer item ou ação. */
export function cardAllowed(warlord: string, id: string): boolean {
  const c = CARDS[id];
  if (c.token) return false;
  if (c.type !== 'character') return true;
  // Decisão do usuário (17/12/2026): como nas regras antigas, nada proíbe mais de um Warlord no deck. Só o Warlord do deck inicia o jogo
  // como Warlord; os outros são cartas comuns (507: personagem Warlord que entra em jogo perde a designação). As regras atuais (108.6) proíbem.
  void warlord;
  void id;
  return true;
}

/** Confere um deck pelas regras de montagem (108) e escolhe o exército inicial (500.2–500.3). */
/** Personagens que podem estar no exército inicial numa fileira (500.2): nível certo, facção do Warlord, sem Reservado. */
export function armyCandidates(warlord: string, cards: [string, number][], lvl: number): string[] {
  return cards.filter(([id]) => armyOk(warlord, cards, id, lvl)).map(([id]) => id);
}

/** A carta pode estar no exército inicial na fileira `lvl`? */
function armyOk(warlord: string, cards: [string, number][], id: string, lvl: number): boolean {
  const c = CARDS[id];
  const w = CARDS[warlord];
  if (c.type !== 'character' || c.warlord || c.reserved) return false;
  // Eyestalk of Control (Warlord Reaver): Reavers de nível 3 na fileira 1 e quaisquer Reavers na fileira 2.
  if (w.traits.includes('Reaver') && cards.some(([x]) => x === 'X182') && c.traits.includes('Reaver') && (lvl === 2 || c.level === 3)) return true;
  // B'haya, the Fiend: na fileira 1 no lugar de um personagem de nível 1 (e de um de nível 2) Nothrog.
  if (id === 'X170' && lvl === 1) return isFaction(w, 'nothrog');
  // High Priest Nassiral (X312): pode começar com um Nothrog lutador de classe única nível 3 na fileira 2 em vez de um nível 2.
  if (warlord === 'X312' && lvl === 2 && c.faction === 'nothrog' && c.level === 3 && c.classes.length === 1 && c.classes[0] === 'fighter') return true;
  // High Priest Nassiral (X312): para validação do exército automático, permite nível 3 lutador Nothrog classe única na fileira 2.
  if (warlord === 'X312' && lvl === 3 && c.faction === 'nothrog' && c.level === 3 && c.classes.length === 1 && c.classes[0] === 'fighter') return true;
  if (c.level !== lvl) return false;
  // Anton Cyldragen: começa com magos de outras facções.
  // Varson Yscar: começa com Licantropos de outras facções.
  // Vex'ahlia (Black Tom): começa com Ladinos de outras facções.
  return sharesFaction(c, w) || (warlord === 'X006' && c.classes.includes('wizard')) || (warlord === 'X205' && c.traits.includes('Lycanthrope')) || (warlord === 'VEX01' && c.classes.includes('rogue')) || (warlord === 'X283' && c.classes.includes('cleric'));
}

/** O exército escolhido pelo jogador vale se cada fileira tiver só candidatos e não usar mais cópias do que há no deck. */
function armyValid(warlord: string, cards: [string, number][], army: string[][]): boolean {
  if (army.length !== 3 || army[0].length !== 3 || army[1].length !== 2 || army[2][0] !== warlord) return false;
  const have = new Map(cards);
  const used = new Map<string, number>();
  for (const [k, row] of [army[0], army[1]].entries()) {
    const ok = armyCandidates(warlord, cards, k + 1);
    for (const id of row) {
      if (!ok.includes(id)) return false;
      used.set(id, (used.get(id) ?? 0) + 1);
    }
  }
  return [...used].every(([id, n]) => n <= (have.get(id) ?? 0) && (!CARDS[id].unique || n === 1));
}

export function checkDeck(warlord: string, cards: [string, number][], prefer?: string[][] | null): { errors: string[]; army: string[][] | null; total: number } {
  const errors: string[] = [];
  const total = cards.reduce((s, [, n]) => s + n, 0);
  if (total < 50) errors.push(`Faltam ${50 - total} cartas (mínimo 50, regra 108.2).`);
  for (const [id, n] of cards) if (n > 3 && !/any number of cards named|qualquer quantidade de cartas chamadas/i.test(CARDS[id].text)) errors.push(`${CARDS[id].name}: no máximo 3 cópias (108.3).`);
  for (const [id, n] of cards) if (CARDS[id].epic && n > 1) errors.push(`${CARDS[id].name} é Épica: só uma cópia (602.8).`);
  const wl = cards.find(([id]) => id === warlord)?.[1] ?? 0;
  if (wl < 1) errors.push('O deck precisa do seu Warlord (108.1).');
  for (const t of ['character', 'item', 'action'] as const) {
    const n = cards.filter(([id]) => CARDS[id].type === t).reduce((s, [, k]) => s + k, 0);
    if (n > total / 2) errors.push(`${t === 'character' ? 'Personagens' : t === 'item' ? 'Itens' : 'Ações'}: ${n}, no máximo metade do deck (108.4).`);
  }
  for (const [id] of cards) if (!cardAllowed(warlord, id)) errors.push(`${CARDS[id].name} não pode entrar neste deck.`);
  const pick = (lvl: number, k: number): string[] | null => {
    const pool = cards
      .filter(([id]) => id !== 'X170' && armyOk(warlord, cards, id, lvl))
      .sort((a, b) => b[1] - a[1]);
    const out: string[] = [];
    for (const [id, n] of pool) for (let j = 0; j < Math.min(n, CARDS[id].unique ? 1 : n) && out.length < k; j++) out.push(id);
    return out.length === k ? out : null;
  };
  
  // High Priest Nassiral (X312): rank 2 tem 1 nível 2 + 1 nível 3 lutador Nothrog de classe única
  const pickNassiralRank2 = (): string[] | null => {
    if (warlord !== 'X312') return null;
    // Pool de nível 2: apenas personagens de nível 2 (não incluir nível 3 que passa no armyOk especial)
    const pool2 = cards
      .filter(([id]) => id !== 'X170' && CARDS[id].level === 2 && armyOk(warlord, cards, id, 2))
      .sort((a, b) => b[1] - a[1]);
    // Pool de nível 3: apenas lutadores Nothrog de classe única nível 3
    const pool3 = cards
      .filter(([id]) => id !== 'X170' && CARDS[id].level === 3 && CARDS[id].faction === 'nothrog' && CARDS[id].classes.length === 1 && CARDS[id].classes[0] === 'fighter' && armyOk(warlord, cards, id, 3))
      .sort((a, b) => b[1] - a[1]);
    const out: string[] = [];
    // 1 nível 2
    for (const [id, n] of pool2) for (let j = 0; j < Math.min(n, CARDS[id].unique ? 1 : n) && out.length < 1; j++) out.push(id);
    if (out.length < 1) return null;
    // 1 nível 3 lutador Nothrog classe única
    for (const [id, n] of pool3) for (let j = 0; j < Math.min(n, CARDS[id].unique ? 1 : n) && out.length < 2; j++) out.push(id);
    return out.length === 2 ? out : null;
  };
  
  if (prefer && armyValid(warlord, cards, prefer)) return { errors, total, army: prefer.map((r) => [...r]) };
  const r1 = pick(1, 3);
  const r2 = warlord === 'X312' ? pickNassiralRank2() : pick(2, 2);
  if (!r1) errors.push(`Exército inicial: precisa de 3 personagens de nível 1 da facção do Warlord (500.2).`);
  if (!r2) errors.push(warlord === 'X312' ? `Exército inicial (Nassiral): precisa de 1 personagem nível 2 e 1 lutador Nothrog nível 3 na fileira 2.` : `Exército inicial: precisa de 2 personagens de nível 2 da facção do Warlord (500.2).`);
  return { errors, total, army: r1 && r2 ? [r1, r2, [warlord]] : null };
}

// Cartas cadastradas em inglês: o texto mostrado no jogo e no montador é a tradução.

// Vex'Ahlia (Drow Warlord)
CARDS['VEX01'] = { id: 'VEX01', name: "Vex'ahlia, the Shadow Web", type: 'character', level: 5, classes: ['rogue'], faction: 'mercenary', atk: [6, 1], ac: 16, skill: 8, hp: 3, warlord: true, unique: true, align: 'evil', traits: ['Mercenary', 'Warlord', 'Assassin'],
  typeline: 'Warlord Character - Rogue',
  text: "May start the game with Rogues from other factions in play. Your Rogues do not suffer loyalty penalties. Spend React: After target character performs a melee strike that missed: The target suffers one wound." };

// Zarra, The Shadow - Corrected
CARDS['ZARRA'] = { id: 'ZARRA', name: "Zarra, The Shadow", type: 'character', level: 4, classes: ['rogue', 'wizard'], faction: 'elves', atk: [5], ac: 15, skill: 7, hp: 3, warlord: true, unique: true, align: 'evil', traits: ['Warlord', 'Elf', 'Mercenary', 'Assassin', 'Marksmanship +2', 'Stealth +2'], reach: true,
  typeline: 'Warlord Personagem - Ladino/Mago',
  text: "Não pode fazer ataques corpo a corpo. Itens e reações que aumentam o ATK de Zarra também se aplicam aos seus ataques à distância. Seus ataques à distância podem atingir inimigos a uma distância menor que 2 espaços. Ordem: realize um ataque à distância com bônus de +6 e um ataque à distância com bônus de +2. Você pode usar uma magia da sua mão como reação (mesmo que essa magia normalmente exija um tipo de ação diferente), mirando o mesmo inimigo ou um inimigo adjacente a ele." };
// ---------------------------------------------------------------- Masmorras (Dungeons, regra 304): tipo de carta próprio, zona compartilhada.
CARDS['DG01'] = { id: 'DG01', name: 'Blackiron Mine', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 7, text: 'Warlords têm o texto: "No fim de cada turno, todos os personagens da última fileira deste exército caem uma fileira para a frente, se possível. Se nenhum personagem cair assim, remova Blackiron Mine do jogo."' };
CARDS['DG02'] = { id: 'DG02', name: 'Shifting Sands', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 4, text: 'Depois que um jogador passa, esse jogador deve gastar um personagem pronto do seu exército, se possível.' };
CARDS['DG03'] = { id: 'DG03', name: 'Damothien\'s Dungeon', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 5, text: 'Todos os personagens que não são Astral têm -3 de CA e os traços Etéreo e Morto-vivo.' };
CARDS['DG04'] = { id: 'DG04', name: 'Syneri\'s Complex', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 5, text: 'Os jogadores não podem preparar mais de 3 personagens na fase de preparo.' };
CARDS['DG05'] = { id: 'DG05', name: 'The Shattered Spire', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 8, text: 'Os personagens têm uma penalidade de ATK, CA e Perícia igual ao seu Nível.' };
CARDS['DG06'] = { id: 'DG06', name: 'Baraxton\'s Graveyard', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 4, text: 'Depois que a Iniciativa é rolada, até o fim do turno, os Warlords ganham a habilidade: "Ordem: Uma vez por turno: ponha em jogo um personagem do seu descarte."' };
CARDS['DG07'] = { id: 'DG07', name: 'Blackthorne\'s Quarters', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 10, dcharges: 3, text: 'Quando Blackthorne\'s Quarters não tiver Cargas, remova-a do jogo. Ladinos têm a habilidade: "Ordem de Gasto: Passe num teste de percepção (CD 15) ou sofra um ferimento. Se passar, procure no seu deck um item de Nível igual ou menor que o dobro do Nível deste ladino, ponha-o na sua mão e remova uma Carga de Blackthorne\'s Quarters."' };
CARDS['DG08'] = { id: 'DG08', name: 'Longtusk\'s Arena', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 7, text: 'Depois que Longtusk\'s Arena entra em jogo, cada jogador escolhe um personagem do seu exército. Cada um tem +3 de ATK e +3 de CA enquanto Longtusk\'s Arena permanecer em jogo e pode ser alvo de golpes corpo a corpo e à distância ignorando restrições de fileira.' };
CARDS['DG09'] = { id: 'DG09', name: 'Castle Loranth', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 10, text: 'Você deve gastar 12 Níveis de Paladinos para pôr Castle Loranth em jogo. Castle Loranth tem +1 de Nível de Desafio para cada Paladino em jogo. Seus Paladinos têm bônus de ATK, CA e Perícia igual ao Nível deles.' };
CARDS['DG10'] = { id: 'DG10', name: 'Hall of Legends', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 5, text: 'Warlords e Heróis têm +3 de ATK, +3 de CA e +3 de Perícia.' };
CARDS['DG11'] = { id: 'DG11', name: 'Malrog\'s Lair', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 10, dcharges: 3, text: 'Malrog\'s Lair tem +5 de Nível de Desafio para cada Carga nela. Quando você fosse derrotar Malrog\'s Lair, pode em vez disso remover uma Carga. Se isso remover a última Carga, você vence o jogo. Dragões e Monstros não podem ser gastos para derrotar Malrog\'s Lair.' };
CARDS['DG12'] = { id: 'DG12', name: 'Reches\' Labyrinth', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 2, text: 'Reches\' Labyrinth tem +2 de Nível de Desafio para cada Carga nele. Depois que for derrotado, cada jogador descarta a mão e compra 5 cartas. Cada Warlord tem a habilidade: "Reação: Depois que outro jogador gasta personagens para derrotar Reches\' Labyrinth, gaste X personagens do seu exército: ponha X Cargas em Reches\' Labyrinth."' };
CARDS['DG13'] = { id: 'DG13', name: 'Nexus of Secrets', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 7, text: 'Todos os jogadores jogam com a mão revelada e têm +1 de tamanho de mão.' };
CARDS['DG14'] = { id: 'DG14', name: 'Fires of Fate', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 8, dcharges: 3, text: 'Warlords e Heróis têm a habilidade: "Ordem: Uma vez por turno, escolha um personagem de Nível igual ou menor no descarte de um jogador e faça um teste de Carisma (CD 20): se passar, realize uma Ordem impressa no alvo. Remova uma Carga de Fires of Fate. Se não puder, remova Fires of Fate do jogo."' };
CARDS['DG15'] = { id: 'DG15', name: 'Knights Repose', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 6, text: 'A primeira vez em cada turno que um jogador põe um personagem em jogo: esse jogador pode procurar no seu deck outra cópia desse personagem e pô-la em jogo.' };
CARDS['DG16'] = { id: 'DG16', name: 'Troll\'s Warren', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 8, text: 'Você deve gastar um Vidente para pôr Troll\'s Warren em jogo. Monstros têm +2 de ATK, +2 de CA e +2 de Perícia. Depois que Troll\'s Warren for derrotado: o jogador que o derrotou compra duas cartas.' };
CARDS['DG17'] = { id: 'DG17', name: 'Isle of Madness', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 9, text: 'Amanhecer: Warlords têm a habilidade "Ordem de Gasto: Descarte duas cartas: se for o primeiro turno, compre duas cartas." Anoitecer: Depois da fase de compra, se não for o primeiro turno, cada jogador revela a mão. O oponente de sua escolha escolhe qualquer número de cartas da mão dele, que são descartadas. Então o jogador compra essa quantidade de cartas.' };
CARDS['DG18'] = { id: 'DG18', name: 'Isle of Sorrow', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 7, text: 'Amanhecer: Se Isle of Sorrow for derrotada no primeiro turno, cada jogador procura no seu deck um personagem e o põe na mão. Anoitecer: Se Isle of Sorrow for derrotada em um turno que não seja o primeiro, cada jogador revela a mão e descarta os personagens revelados.' };
CARDS['DG19'] = { id: 'DG19', name: 'The Bastion of Bascaron', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 8, text: 'É o primeiro turno.' };
CARDS['DG20'] = { id: 'DG20', name: 'Isle of Wind', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 7, text: 'Amanhecer: Se for o primeiro turno, golpes à distância podem mirar uma fileira a mais de distância. Anoitecer: Se não for o primeiro turno, personagens não podem fazer golpes à distância.' };
CARDS['DG21'] = { id: 'DG21', name: 'Isle of Secrets', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 7, text: 'Amanhecer: Se for o primeiro turno, quando Isle of Secrets for posta em jogo: cada jogador descarta duas cartas. Anoitecer: Se não for o primeiro turno, quando Isle of Secrets for derrotada: todos os jogadores compram duas cartas.' };
CARDS['DG22'] = { id: 'DG22', name: 'Isle of Ice', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 6, text: 'Personagens atordoados devem passar num teste de magia (CD 15) para deixarem de estar atordoados na fase de preparo. Warlords têm a habilidade: "Ordem: Uma vez por turno, escolha um personagem do seu exército: até o fim do turno o alvo tem +5 de CA e +1 PV. Atordoe o alvo, se possível."' };
CARDS['DG23'] = { id: 'DG23', name: 'Isle of Fire', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 6, text: 'Personagens que deixam de estar atordoados na fase de preparo podem tentar um teste de magia (CD 15) para ficarem prontos. Warlords têm a habilidade: "Ordem: Uma vez por turno, cause um ferimento num personagem do seu exército: até o fim do turno o alvo tem +5 de ATK e causa um ferimento a mais com golpes corpo a corpo."' };
CARDS['DG24'] = { id: 'DG24', name: 'Malrog\'s First Test', type: 'dungeon', level: 0, classes: ['classless'], atk: [0], ac: 0, skill: 0, hp: 0, traits: ['Dungeon'], typeline: 'Masmorra', cr: 8, text: 'Quando Malrog\'s First Test for derrotado, esse jogador ganha o controle dele e o põe na sua primeira fileira como um Dragão Mago Mercenário de Nível 4 com +6/+6 de ATK, 16 de CA, +6 de Perícia e 3 PV.' };
CARDS['DG24D'] = { id: 'DG24D', name: "Malrog's First Test (Dragão)", type: 'character', level: 4, classes: ['wizard'], faction: 'mercenary', atk: [6, 6], ac: 16, skill: 6, hp: 3, token: true, img: 'DG24', traits: ['Mercenary', 'Dragon'], typeline: 'Personagem — Mercenário Mago Dragão (ficha)', text: 'Entra em jogo quando Malrog\'s First Test é derrotado.' };
for (const [id, text] of Object.entries(TEXTOS_PT)) if (CARDS[id]) CARDS[id].text = text;
