export type Orient = 'ready' | 'spent' | 'stunned';
export type Phase = 'setup' | 'ready' | 'draw' | 'initiative' | 'order' | 'end' | 'over';

export interface Card {
  uid: number;
  id: string;
  /** Dono da carta, quando ela fica anexada a um personagem de outro jogador (Assault on Mourn). */
  owner?: number;
  /** Controle interno: se true, a carta será banida após afterSpell (ex.: Mana Shield). */
  banishAfterUse?: boolean;
}

export interface Item {
  uid: number;
  id: string;
  orient: Orient;
  /** Cargas no item (Yscar's Rage, The Cardinals' Blessing). */
  charges?: number;
  /** Consume (BGC): da próxima vez que sair de jogo, é banido em vez de ir ao descarte. */
  banish?: boolean;
  /** Cartas anexadas ao item (Rabid Bite numa Forma); vão para o descarte com ele. */
  attached?: Card[];
}

export interface Temp {
  atk: number;
  ac: number;
  hp: number;
  strikeRoll: number;
  extraWounds: number;
  trueStrike: boolean;
  /** Furtividade (bônus no teste para cancelar um golpe). */
  stealth: number;
  /** Proteção: não pode ser alvo de ações inimigas que não sejam golpe. */
  ward: boolean;
  /** Níveis ganhos ou perdidos neste turno (Wither: −3). */
  level: number;
  /** Polymorph: neste turno os atributos base viram nível 2, +3/+3, CA 13, perícia +3, 2 PV. */
  poly?: boolean;
  /** Chosen: +ATK e um ferimento a mais contra alinhamento oposto ao do clérigo que lançou. */
  chosen?: number;
  chosenAlign?: 'good' | 'evil';
  /** Bônus temporário de perícia (ex.: Glimmer X413). */
  skill?: number;
}

/** Habilidade do herói da campanha (a Carta do Destino), escolhida na criação. */
export type PericiaHeroi = 'powerattack' | 'riposte' | 'stealth' | 'marksmanship' | 'medicine';

export interface HeroiUnit {
  pericia: PericiaHeroi;
  /** ATK do golpe à distância (Ordem de Gasto). Só o Patrulheiro tem. */
  distancia?: number;
  /** Texto curto para o zoom da carta, ex.: "Guerreiro · Rank 1". */
  rotulo?: string;
}

export interface Unit {
  uid: number;
  id: string;
  /** Só o herói da campanha. */
  heroi?: HeroiUnit;
  /** Efeitos permanentes (ex.: 'ashveil' = Reação de Morte que prepara Ashveil). */
  perm?: string[];
  owner: number;
  orient: Orient;
  wounds: number;
  items: Item[];
  temp: Temp;
  limited: string[];
  woundedFoe: boolean;
  warlord: boolean;
  /** Morto por quem bane (Shambling Horror): vai para fora do jogo, não para o descarte. */
  banish?: boolean;
  /** Magias guardadas com Escriba (603.10), lançadas depois como se viessem da mão. */
  scribed?: Card[];
  /** Bônus permanentes (Corpse Crowd). */
  permAtk?: number;
  permHp?: number;
  /** CA perdida para sempre (Goodwife's Parry: −2); negativo = CA ganha para sempre (Ablung, Sir Lucian). */
  permAc?: number;
  /** Ganhos permanentes de perícia e nível (Ablung the Maker, Sir Lucian). */
  permSkill?: number;
  permLevel?: number;
  /** Feats ganhos para sempre (Ablung): carisma, furtividade, contra-ataque. */
  permFeat?: Record<string, number>;
  /** Cartas de ação anexadas (Lay Hands); vão para o descarte quando ele sai de jogo. */
  attached?: Card[];
}

export interface Player {
  name: string;
  deckKey: string;
  deck: Card[];
  hand: Card[];
  discard: Card[];
  /** Cartas tiradas do jogo (banidas): nenhum efeito de descarte, deck ou mão as enxerga. */
  removed?: Card[];
  ranks: Unit[][];
  /** Só na cópia enviada ao outro aparelho: quantas cartas há na mão/baralho escondidos. */
  handCount?: number;
  deckCount?: number;
  /** Dupla (2x2). No X2 e no X4 cada jogador é a própria dupla. */
  team?: number;
  /** X4/2x2: o Warlord morreu (ou desistiu); saiu da partida. */
  out?: boolean;
}

/** Masmorra em jogo (zona compartilhada, regra 408). */
export interface DungeonState {
  uid: number;
  id: string;
  owner: number;
  charges: number;
  /** Longtusk's Arena: os personagens escolhidos. */
  picks: number[];
  /** Knights Repose: turno em que cada jogador já usou o efeito. */
  used: Record<number, number>;
}

export interface State {
  players: Player[];
  dungeon?: DungeonState | null;
  turn: number;
  phase: Phase;
  initiative: number;
  active: number;
  winner: number | null;
  actionZone: { owner: number; id: string; uid: number; by: number } | null;
  log: string[];
}

// ----- Pedidos que o motor faz a quem controla cada lado -----

export type Purpose =
  | 'strike' | 'buff' | 'heal' | 'ready' | 'unstun' | 'move' | 'fall' | 'spendCost' | 'mugg' | 'performer' | 'equip' | 'enemyStrikeTarget' | 'generic' | 'selfStrike' | 'enemyItem';

export interface OrderOpt {
  key: string;
  label: string;
  kind: 'play' | 'equip' | 'action' | 'attack' | 'maneuver' | 'ability' | 'item';
  cardUid?: number;
  unitUid?: number;
  itemUid?: number;
  /** Cena para a IA. */
  score?: number;
}

export interface ReactOpt {
  label: string;
  /** Carta ou personagem de onde vem a reação, para destacar na mesa. */
  cardUid?: number;
  unitUid?: number;
}

export type Req =
  /** `cancelled`: ordens que o jogador começou e cancelou nesta mesma vez (os bots não as repetem). */
  | { kind: 'order'; player: number; orders: OrderOpt[]; cancelled?: OrderOpt[] }
  | { kind: 'unit'; player: number; prompt: string; uids: number[]; cancel?: boolean; skip?: string; purpose: Purpose; actor?: number }
  | { kind: 'slot'; player: number; owner: number; rank: number; count: number; prompt: string; moving?: number; cancel?: boolean }
  | { kind: 'option'; player: number; prompt: string; options: string[]; cancel?: boolean; purpose?: string }
  | { kind: 'react'; player: number; prompt: string; options: ReactOpt[] }
  | { kind: 'discard'; player: number; prompt: string };

/** Resposta: índice, uid, lista de uids (descarte) ou -1 para cancelar/pular/passar. */
export type Answer = number | number[];

export type Fx =
  | { t: 'sync' }
  | { t: 'phase'; phase: Phase; turn: number }
  | { t: 'initiative'; rolls: number[][]; winner: number; bonus?: number[] }
  | { t: 'draw'; player: number; uids: number[] }
  | { t: 'play'; player: number; uid: number; id: string }
  | { t: 'equip'; player: number; uid: number; id: string; unit: number }
  | { t: 'action'; player: number; uid: number; id: string; by: number }
  | { t: 'actionDone'; player: number; uid: number }
  | { t: 'ability'; unit: number; text: string }
  | { t: 'roll'; unit: number; dice: number[]; kept: number; bonus: number; total: number; vs: number | null; label: string; ok: boolean | null }
  | { t: 'strike'; attacker: number; target: number; ranged: boolean; hit: boolean; fire: boolean }
  | { t: 'wound'; unit: number; n: number }
  | { t: 'heal'; unit: number }
  | { t: 'death'; unit: number; id: string; owner: number; banish?: boolean }
  /** Carta tirada do jogo (sem personagem na mesa): a tela mostra o buraco negro. */
  | { t: 'move'; unit: number; fall?: boolean }
  | { t: 'orient'; unit: number }
  | { t: 'msg'; text: string; player?: number }
  | { t: 'gameover'; winner: number };

export interface IO {
  ask(req: Req): Promise<Answer>;
  fx(ev: Fx, state: State): Promise<void>;
}
