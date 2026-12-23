// Motor de regras do Warlord: Saga of the Storm (regras de 2024 da Kingswood Games),
// implementado para as 40 cartas dos dois baralhos iniciais.
// O motor é assíncrono: pergunta as escolhas a quem controla cada lado (pessoa, computador ou
// o outro celular) e espera cada efeito visual terminar antes de seguir.

import { CARDS, EQUIP_LOCATIONS, deckByKey, isFaction, sharesFaction } from './cards.ts';
import type { CardDef } from './cards.ts';
import * as NV from './novas.ts';
import * as MD from './masmorras.ts';
import * as SN from './senhores.ts';
import * as D17 from './deck17.ts';
import * as BG from './bgc.ts';
import * as HB from './hb.ts';
import * as FX from './fx.ts';
import * as FX3 from './fx3.ts';
import * as FX4 from './fx4.ts';
import * as HR from './heroi.ts';
import type { Answer, Card, Fx, IO, Item, OrderOpt, Player, Purpose, ReactOpt, State, Temp, Unit } from './types.ts';

export class GameOver extends Error {
  winner: number;
  constructor(winner: number) {
    super('game over');
    this.winner = winner;
  }
}

export const def = (id: string): CardDef => {
  const d = CARDS[id];
  if (!d) throw new Error('carta desconhecida ' + id);
  return d;
};

const zeroTemp = (): Temp => ({ atk: 0, ac: 0, hp: 0, strikeRoll: 0, extraWounds: 0, trueStrike: false, stealth: 0, ward: false, level: 0 });

export interface StrikeOpts {
  /** Avisa se a rolagem acertou (Barrow Wight). */
  onRoll?: (hit: boolean) => void;
  ranged?: boolean;
  /** Bônus base fixado pelo efeito (ex.: "golpe de +2"). */
  base?: number;
  /** Qual golpe impresso usar num ataque (0, 1, 2...). */
  k?: number;
  extraRange?: boolean;
  /** Marksmanship +N dado só a este golpe (Fiery Bolts): vale também numa magia. */
  mark?: number;
  target?: Unit;
  extra?: number;
  vsHigher?: boolean;
  onlyLower?: boolean;
  adv?: boolean;
  chooser?: number;
  /** Só pode mirar personagens que passem neste filtro (ex.: só gastos). */
  filter?: (t: Unit) => boolean;
  /** Tancred: +1 ferimento contra nível igual ou menor que o de quem golpeia. */
  extraVsLowerEq?: boolean;
  /** Golpe que não fere (Cunning Shot); onHit roda se acertar. */
  noWounds?: boolean;
  onHit?: (t: Unit) => Promise<void>;
  /** Golpe que não pode ser desviado (Contra-ataque) nem sofrer Pious Rebuke de novo. */
  noRedirect?: boolean;
  /** Golpe feito por magia: ignora Planar (602.5.1); Skitterleap fere a mais quem está gasto. */
  spell?: boolean;
  /** Magic Missiles: o golpe não recebe bônus na rolagem. */
  noBonus?: boolean;
  /** Se o golpe for matar, o alvo é banido (Graveyard Librarian, Grave Exchange). */
  banish?: boolean;
  /** Flamelance: os ferimentos não podem ser reduzidos. */
  noReduce?: boolean;
  /** Roda se o alvo morreu por este golpe. */
  onKill?: (t: Unit) => Promise<void>;
}

export interface EngineOptions {
  rng?: () => number;
  /** Dupla de cada assento (2x2: [0, 1, 0, 1]). Sem isso, cada um por si. */
  teams?: number[];
  maxTurns?: number;
  names?: string[];
  /** Bônus fixo na iniciativa, por assento (a abordagem escolhida numa missão da campanha). */
  initiativeBonus?: number[];
}

export class Engine {
  s: State;
  private initBonus: number[] = [];
  /** De onde vem a próxima carta de ação: 'scribe' (Escriba) ou 'discard' (Lord Barrow). */
  castFrom: 'hand' | 'scribe' | 'discard' = 'hand';
  /** A magia em andamento foi cancelada (Avenger): golpes seguintes dela não acontecem. */
  spellCanceled = false;
  /** Os próximos ferimentos vêm de um golpe (Goodwife's Parry só reage a golpe). */
  fromStrike = false;
  /** Oponentes adjacentes ao alvo do último golpe, vistos antes dos ferimentos (o Deverenus' Axe ainda atinge o vizinho se o alvo morre). */
  lastStrikeAdj: Unit[] = [];
  /** Os ferimentos em curso vêm de um golpe corpo a corpo (Axe of Fury). */
  meleeStrike = false;
  io: IO;
  rng: () => number;
  maxTurns: number;
  private nextUid = 1;

  /** Última rolagem de iniciativa de cada lado (Weirdling). */
  initRolls = [0, 0];
  /** Quem está lançando agora (Sal'Azar) e o alcance extra dele (Fire Imp). */
  casting: number | null = null;
  /** Carta da magia em andamento (para efeitos que olham o tipo de dano). */
  castId: string | null = null;
  /** Medusan Lords' Gambit: ninguém pode fazer Reações a esta ação nem durante ela. */
  noReacts = false;
  reach: { uid: number; bonus: number } | null = null;
  /** Último alvo de golpe (Zarra: a magia mira o mesmo inimigo ou um adjacente). */
  lastStrikeTarget: Unit | null = null;
  /** Masmorra que deu habilidades aos Warlords só neste turno (Baraxton's Graveyard). */
  dgGrant: string | null = null;
  /** Zarra: inimigos que a magia pode mirar = o alvo ou quem está ao lado dele. */
  spellTargetLimit: { by: number; ok: Set<number> } | null = null;
  /** CD extra nos testes pedidos pela ação em andamento (Dusty Shelves, Terror of Ithan Spire). */
  dcBonus = { owner: -1, n: 0 };

  newUid(): number {
    return this.nextUid++;
  }

  constructor(io: IO, decks: string[], opts: EngineOptions = {}) {
    this.io = io;
    this.rng = opts.rng ?? Math.random;
    this.maxTurns = opts.maxTurns ?? 999;
    this.initBonus = opts.initiativeBonus ?? [];
    const names = opts.names ?? decks.map((_, i) => `Jogador ${i + 1}`);
    this.s = {
      players: decks.map((d, i) => ({ ...this.makePlayer(d, names[i], i), team: opts.teams?.[i] ?? i })),
      turn: 0,
      phase: 'setup',
      initiative: 0,
      active: 0,
      winner: null,
      actionZone: null,
      dungeon: null,
      log: [],
    };
  }

  // ------------------------------------------------------------------ montagem

  private makePlayer(deckKey: string, name: string, owner: number): Player {
    const d = deckByKey(deckKey);
    const all: Card[] = [];
    for (const [id, n] of d.cards) for (let k = 0; k < n; k++) all.push({ uid: this.nextUid++, id });
    // B'haya, the Fiend ocupa o lugar de um nível 1 e de um nível 2: a fileira 2 fica com um só.
    const army = d.army.map((row, k) => (k === 1 && d.army[0].includes('X170') ? row.slice(0, 1) : row));
    const ranks: Unit[][] = army.map((row) =>
      row.map((id) => {
        const i = all.findIndex((c) => c.id === id);
        const card = all.splice(i, 1)[0];
        const u = this.mkUnit(card, owner);
        u.warlord = !!def(id).warlord;
        return u;
      }),
    );
    // Campanha: o herói é a Carta do Destino. Vira o Warlord em jogo, com os bônus e a habilidade dele.
    const h = d.heroi && ranks.flat().find((u) => u.id === d.warlord);
    if (h && d.heroi) {
      const { hp = 0, atk = 0, ca = 0, ...heroi } = d.heroi;
      h.warlord = true;
      h.heroi = heroi;
      if (hp) h.permHp = hp;
      if (atk) h.permAtk = atk;
      if (ca) h.permAc = -ca;
    }
    // Eyestalk of Control: com o exército de Reavers, o olho começa equipado no Warlord.
    const eye = all.findIndex((c) => c.id === 'X182');
    if (eye >= 0 && army[0].every((id) => def(id).traits.includes('Reaver') && def(id).level === 3) && army[1].every((id) => def(id).traits.includes('Reaver'))) {
      const [c] = all.splice(eye, 1);
      ranks[2][0].items.push({ uid: c.uid, id: c.id, orient: 'ready' });
    }
    this.shuffle(all);
    const hand = all.splice(all.length - 5, 5);
    return { name, deckKey, deck: all, hand, discard: [], ranks };
  }

  mkUnit(card: Card, owner: number): Unit {
    return { uid: card.uid, id: card.id, owner, orient: 'ready', wounds: 0, items: [], temp: zeroTemp(), limited: [], woundedFoe: false, warlord: false };
  }

  shuffle<T>(a: T[]): void {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
  }

  d20(): number {
    return 1 + Math.floor(this.rng() * 20);
  }

  // ------------------------------------------------------------------ assentos (X2, X4 cada um por si e 2x2)
  // Os assentos seguem o sentido horário (regra 800.3); no 2x2 as duplas são 0+2 contra 1+3 (parceiro à frente).

  team(p: number): number {
    return this.s.players[p]?.team ?? p;
  }

  isFoe(a: number, b: number): boolean {
    return this.team(a) !== this.team(b);
  }

  /** Jogadores ainda na partida, em sentido horário a partir de `p`. */
  seatsFrom(p: number): number[] {
    const n = this.s.players.length;
    const out: number[] = [];
    for (let k = 0; k < n; k++) {
      const q = (p + k) % n;
      if (!this.s.players[q].out) out.push(q);
    }
    return out;
  }

  seats(): number[] {
    return this.seatsFrom(0);
  }

  nextSeat(p: number): number {
    return this.seatsFrom(p + 1)[0] ?? p;
  }

  foes(p: number): number[] {
    return this.seatsFrom(p).filter((q) => this.isFoe(p, q));
  }

  /** O próprio jogador e o parceiro (se houver). */
  allies(p: number): number[] {
    return this.seatsFrom(p).filter((q) => !this.isFoe(p, q));
  }

  foeUnits(p: number): Unit[] {
    return this.foes(p).flatMap((q) => this.units(q));
  }

  /** Personagens seus e do parceiro: alvos de cura, bônus e preparo. */
  friendUnits(p: number): Unit[] {
    return this.allies(p).flatMap((q) => this.units(q));
  }

  /** "Um oponente": com mais de um, quem usa a carta escolhe. -1 se nenhum atende. */
  async chooseFoe(p: number, prompt: string, ok: (q: number) => boolean = () => true): Promise<number> {
    const cands = this.foes(p).filter(ok);
    if (cands.length <= 1) return cands[0] ?? -1;
    const k = await this.pickOption(p, prompt, cands.map((q) => this.s.players[q].name), false, 'foe');
    return cands[Math.max(0, Math.min(cands.length - 1, k))];
  }

  /** Fim de jogo quando só resta uma dupla; senão o jogador sai e a partida segue (regra 800.2). */
  async eliminate(p: number): Promise<void> {
    const pl = this.s.players[p];
    if (pl.out) return;
    pl.out = true;
    const left = this.seats();
    if (left.every((q) => this.team(q) === this.team(left[0]))) throw new GameOver(left[0] ?? -1);
    pl.ranks = pl.ranks.map(() => []);
    pl.hand = [];
    await this.say(`${pl.name} está fora da partida.`, p);
    await this.emit({ t: 'sync' });
  }

  // ------------------------------------------------------------------ consultas

  units(p?: number): Unit[] {
    const out: Unit[] = [];
    const ps = p === undefined ? this.seatsFrom(this.s.initiative) : [p];
    for (const i of ps) for (const row of this.s.players[i].ranks) out.push(...row);
    return out;
  }

  unit(uid: number): Unit | undefined {
    for (const pl of this.s.players) for (const row of pl.ranks) for (const u of row) if (u.uid === uid) return u;
    return undefined;
  }

  inPlay(u: Unit | undefined): u is Unit {
    return !!u && this.unit(u.uid) === u;
  }

  pos(u: Unit): { r: number; i: number } {
    const ranks = this.s.players[u.owner].ranks;
    for (let r = 0; r < ranks.length; r++) {
      const i = ranks[r].indexOf(u);
      if (i >= 0) return { r, i };
    }
    return { r: -1, i: -1 };
  }

  rankNo(u: Unit): number {
    return this.pos(u).r + 1;
  }

  dist(a: Unit, b: Unit): number {
    return NV.dist(this, a, b);
  }

  adjacent(u: Unit): Unit[] {
    const { r, i } = this.pos(u);
    if (r < 0) return [];
    const row = this.s.players[u.owner].ranks[r];
    return [row[i - 1], row[i + 1]].filter((x): x is Unit => !!x);
  }

  name(u: Unit | Card | Item | string): string {
    return def(typeof u === 'string' ? u : u.id).name;
  }

  /** Traço impresso ou ganho (Annetta Yscar dá Licantropo no turno; Gilbert Basc dá Monstro para sempre). */
  hasTrait(u: Unit, t: string): boolean {
    return def(u.id).traits.includes(t) || (u.perm ?? []).includes('trait:' + t) || u.limited.includes('trait:' + t) || NV.extraTrait(this, u, t);
  }

  /** Restrição "X only" da carta: vale qualquer personagem com um dos traços (ou esta carta, pelo id). */
  onlyOk(u: Unit, d: CardDef): boolean {
    return !d.only || d.only.split('|').some((t) => this.hasTrait(u, t) || u.id === t);
  }

  isForm(id: string): boolean {
    return def(id).traits.includes('Lycanthrope Form');
  }

  /** Yscar's Rage: +1 de ATK e CA por Carga em todos os Licantropos (dos dois lados). */
  rageBonus(u: Unit): number {
    if (!this.hasTrait(u, 'Lycanthrope')) return 0;
    let v = 0;
    for (const x of this.units()) for (const i of x.items) if (i.id === 'LF08') v += i.charges ?? 0;
    return v;
  }

  /** The Temple of Lore em jogo no exército do jogador. */
  temple(p: number): boolean {
    return this.units(p).some((x) => x.id === 'YS09');
  }

  /** The Temple of Lore: os personagens do dono ganham +X de ATK, CA e perícia (X = nível deles). */
  templeBonus(u: Unit): number {
    return this.temple(u.owner) && (u.perm ?? []).includes('temple') ? Math.max(0, this.level(u)) : 0;
  }

  level(u: Unit): number {
    return SN.levelFloor(this, u, (u.temp.poly ? 2 : def(u.id).level) + u.temp.level + (u.permLevel ?? 0) + NV.levelBonus(u, this) + SN.levelBonus(u));
  }

  /** Golpes impressos (Polymorph troca por +3/+3 neste turno). */
  baseAtk(u: Unit): number[] {
    return u.temp.poly ? [3, 3] : def(u.id).atk;
  }

  /** "Não pode atacar" (May not attack) impresso: sem a ordem Atacar; só golpeia por uma ordem da própria carta. */
  cannotAttack(u: Unit): boolean {
    // Zarra: "Não pode fazer ataques corpo a corpo"
    if (u.id === 'ZARRA') return true;
    return /(^|\. )(May not attack|Não pode atacar)[.,]/i.test(def(u.id).text);
  }

  /** O que conta como magia no descarte: as ações mágicas e a Baracuuda ("também é uma magia de mago de nível 1"). */
  isDiscardSpell(id: string): boolean {
    return this.isSpell(id) || id === 'FEL21';
  }

  /** Magia (303.6): toda ação de Clérigo ou Mago. */
  isSpell(id: string): boolean {
    const d = def(id);
    // Avatar of Magic também é uma magia de mago de nível 1.
    return id === 'X012' || (d.type === 'action' && (d.classes.includes('cleric') || d.classes.includes('wizard')));
  }

  /** Escriba guarda magias; Varson Yscar guarda também ações de ladino. */
  canScribe(u: Unit, id: string): boolean {
    return this.isSpell(id) || (u.id === 'X205' && def(id).type === 'action' && def(id).classes.includes('rogue'));
  }

  /** Teste de resistência (vontade, reflexos, fortitude): d20 + perícia contra a CD; 1 falha e 20 passa. */
  /** Por quanto o último teste falhou (Dragon Turtle). */
  saveShort = 0;

  async save(x: Unit, dc: number, label: string): Promise<boolean> {
    dc += await NV.saveDc(this, x, label);
    if (this.dcBonus.n && this.isFoe(x.owner, this.dcBonus.owner)) dc += this.dcBonus.n;
    // Fire Immunity (X419): vantagem em testes contra ações de fogo
    const fireDice = await NV.fireImmunitySaveDice(this, x, label);
    const n = fireDice ?? (await NV.saveDice(this, x)) ?? (FX.saveAdv(this, x) || FX4.takeAdv(this, x) ? Math.max(this.d20(), this.d20()) : this.d20());
    const b = this.skill(x) + (/magia/i.test(label) ? NV.magicSaveBonus(x) : 0);
    const ok = n !== 1 && (n === 20 || n + b >= dc);
    this.saveShort = ok ? 0 : dc - (n + b);
    await this.emit({ t: 'roll', unit: x.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: dc, label, ok });
    return ok;
  }

  faction(u: Unit) {
    return def(u.id).faction;
  }

  hasClass(u: Unit, k: string): boolean {
    return (def(u.id).classes as string[]).includes(k) || SN.extraClasses(u).includes(k);
  }

  hp(u: Unit): number {
    let v = (u.temp.poly ? 2 : def(u.id).hp) + u.temp.hp + (u.permHp ?? 0);
    for (const it of u.items) v += def(it.id).hpBonus ?? 0;
    if (this.temple(u.owner) && (u.perm ?? []).includes('temple') && this.level(u) >= 4) v++;
    v += NV.hpBonus(this, u);
    if (this.faction(u) === 'forges') v += this.adjacent(u).filter((x) => x.id === '047').length;
    return v;
  }

  ac(u: Unit, rangedTarget = false): number {
    let v = (u.temp.poly ? 13 : def(u.id).ac) + u.temp.ac;
    for (const it of u.items) v += def(it.id).ac;
    const { r } = this.pos(u);
    const row = r >= 0 ? this.s.players[u.owner].ranks[r] : [];
    if (u.wounds > 0 && this.faction(u) === 'forges') v += 3 * row.filter((x) => x.id === '030').length;
    // Scale Mail: +2 de CA enquanto for alvo de golpe à distância.
    if (rangedTarget && u.items.some((i) => i.id === '292')) v += 2;
    // Taumar: guerreiros Deveren na fileira da frente dele ganham +2 de CA.
    v += 2 * this.taumarCount(u);
    // Terak: seus outros personagens bons na mesma fileira dele ganham +2 de CA.
    if (r >= 0 && def(u.id).align === 'good' && row.some((x) => x !== u && x.id === 'A854')) v += 2;
    // Balian: Mercenários adjacentes ganham +2 de CA.
    if (this.faction(u) === 'mercenary') v += 2 * this.adjacent(u).filter((x) => x.id === '100').length;
    // Balian's Helm: os personagens adjacentes a quem o usa ganham +2 de CA.
    v += 2 * this.adjacent(u).filter((x) => x.items.some((i) => i.id === '265')).length;
    // Deck do Terak: Goodwife's Parry (−2 para sempre), Novice Ruth (+1 por personagem na fileira),
    // Aroch Mail (+3 nos outros da fileira de um clérigo/Paladino), Squire Orban (+2 com Warlord guerreiro).
    v -= u.permAc ?? 0;
    if (u.id === 'TK02') v += row.length;
    v += 3 * this.arochCount(u);
    if (u.id === 'TK07' && this.warlordFighter(u.owner)) v += 2;
    // Glaciate (X412) anexada: -2 CA.
    if ((u.attached ?? []).some((c) => c.id === 'X412')) v -= 2;
    return v + this.sharedBonus(u) + NV.acBonus(this, u);
  }

  /** Aroch Mail: quantos clérigos/Paladinos da fileira (fora ele) usam a armadura. */
  arochCount(u: Unit): number {
    const { r } = this.pos(u);
    if (r < 0) return 0;
    const al = def(u.id).align;
    // Só quem tem o mesmo alinhamento de quem veste a armadura (alinhamento não registrado vale como igual).
    return this.s.players[u.owner].ranks[r].filter((x) => x !== u && x.items.some((i) => i.id === 'TK09') && (this.hasClass(x, 'cleric') || def(x.id).traits.includes('Paladin')) && (!al || !def(x.id).align || def(x.id).align === al)).length;
  }

  warlordFighter(p: number): boolean {
    return this.units(p).some((x) => x.warlord && this.hasClass(x, 'fighter'));
  }

  /** Bônus de fileira do deck do Terak que valem para ATK e CA: Brother Dominy (+3, não soma),
   *  Close Combat de Paladino e Code of Chivalry (+3 cada, acompanham quem usou). */
  rankAura(u: Unit): number {
    const { r } = this.pos(u);
    if (r < 0) return 0;
    const row = this.s.players[u.owner].ranks[r];
    let v = 0;
    if (row.some((x) => x.id === 'TK05') && row.some((x) => this.hasClass(x, 'fighter'))) v += 3;
    for (const x of row) v += 3 * x.limited.filter((k) => k === 'aura-cc' || k === 'aura-chiv').length;
    return v;
  }

  /** Stanley: maior nível de um personagem dos Reinos Livres adjacente. */
  stanley(u: Unit): number {
    if (u.id !== 'TK08') return 0;
    return Math.max(0, ...this.adjacent(u).filter((x) => this.faction(x) === 'freekingdoms').map((x) => this.level(x)));
  }

  /** Commanding Presence: quantos adjacentes de nível menor recebem o +3 de ATK deste guerreiro. */
  presenceCount(u: Unit): number {
    if (!u.items.some((i) => i.id === 'TK11')) return 0;
    return this.adjacent(u).filter((x) => this.level(x) < this.level(u)).length;
  }

  /** Bônus que valem igual para ATK e CA (Ambitious Squire, Ghed Bane, Breastplate of Power). */
  sharedBonus(u: Unit): number {
    let v = 0;
    if (u.id === '002') v += 2 * this.adjacent(u).filter((x) => this.faction(x) === 'deverenian' && this.level(x) > this.level(u)).length;
    v -= 2 * this.foeUnits(u.owner).filter((b) => b.id === '011' && this.level(u) < this.level(b) && this.dist(b, u) <= 1).length;
    const { r } = this.pos(u);
    if (r >= 0) v += 2 * this.s.players[u.owner].ranks[r].filter((x) => x !== u && x.items.some((i) => i.id === '281')).length;
    return v + this.rankAura(u) + this.stanley(u) + this.presenceCount(u) + this.rageBonus(u) + this.templeBonus(u);
  }

  /** De onde vem cada bônus/penalidade do personagem agora (para o painel da carta ampliada). */
  modifiers(u: Unit): string[] {
    const out: string[] = [];
    const sgn = (n: number) => (n >= 0 ? '+' : '') + n;
    const adj = this.adjacent(u);
    const { r } = this.pos(u);
    const row = r >= 0 ? this.s.players[u.owner].ranks[r] : [];
    for (const it of u.items) {
      const d = def(it.id);
      const parts = [d.atk[0] ? `${sgn(d.atk[0])} ATK` : '', d.ac ? `${sgn(d.ac)} CA` : '', d.hpBonus ? `${sgn(d.hpBonus)} PV` : ''].filter(Boolean);
      if (parts.length) out.push(`${parts.join(', ')}: ${d.name} equipado`);
    }
    const n047 = this.faction(u) === 'forges' ? adj.filter((x) => x.id === '047').length : 0;
    if (n047) out.push(`+${n047} PV: Tunnel Vanguard ao lado`);
    const n030 = u.wounds > 0 && this.faction(u) === 'forges' ? row.filter((x) => x.id === '030').length : 0;
    if (n030) out.push(`+${3 * n030} CA: Dress na fileira (ferido)`);
    const n141 = this.faction(u) === 'nothrog' ? adj.filter((x) => x.id === '141').length : 0;
    if (n141) out.push(`+${2 * n141} ATK: Joleg ao lado`);
    const n035 = u.wounds > 0 ? (u.id === '035' ? 1 : 0) + adj.filter((x) => x.id === '035').length : 0;
    if (n035) out.push(`+${5 * n035} ATK: Hazahk of Shadow (ferido)`);
    if (u.id === '002') {
      const n = adj.filter((x) => this.faction(x) === 'deverenian' && this.level(x) > this.level(u)).length;
      if (n) out.push(`+${2 * n} ATK e CA: Deveren de nível maior ao lado`);
    }
    const nb = this.foeUnits(u.owner).filter((b) => b.id === '011' && this.level(u) < this.level(b) && this.dist(b, u) <= 1).length;
    if (nb) out.push(`−${2 * nb} ATK e CA: Ghed Bane inimigo perto`);
    const nbp = row.filter((x) => x !== u && x.items.some((i) => i.id === '281')).length;
    if (nbp) out.push(`+${2 * nbp} ATK e CA: Breastplate of Power na fileira`);
    const nt = this.taumarCount(u);
    if (nt) out.push(`+${2 * nt} CA: Taumar atrás`);
    const n100 = this.faction(u) === 'mercenary' ? adj.filter((x) => x.id === '100').length : 0;
    if (n100) out.push(`+${2 * n100} CA: Balian ao lado`);
    const nhelm = adj.filter((x) => x.items.some((i) => i.id === '265')).length;
    if (nhelm) out.push(`+${2 * nhelm} CA: Balian's Helm ao lado`);
    if (u.items.some((i) => i.id === '274')) out.push(`+${Math.ceil(this.skill(u) / 2)} ATK: Shillelagh (metade da perícia)`);
    const nsg = def(u.id).traits.includes('Siege') ? adj.filter((x) => x.id === '145').length : 0;
    if (nsg) out.push(`+${2 * nsg} na rolagem: Makusog ao lado`);
    const t = u.temp;
    const tp = [t.atk ? `${sgn(t.atk)} ATK` : '', t.ac ? `${sgn(t.ac)} CA` : '', t.hp ? `${sgn(t.hp)} PV` : '', t.extraWounds ? `+${t.extraWounds} ferimento` : '', t.trueStrike ? 'Golpe Certeiro' : '', t.ward ? 'Proteção' : '', t.stealth ? `Furtividade +${t.stealth}` : '', t.level ? `${sgn(t.level)} nível` : ''].filter(Boolean);
    if (tp.length) out.push(`${tp.join(', ')}: até o fim do turno`);
    if (u.limited.includes('nomelee')) out.push('Sem golpes corpo a corpo neste turno (Dupe)');
    // Deck do Terak
    const ra = this.rankAura(u);
    if (ra) out.push(`+${ra} ATK e CA: Brother Dominy / Close Combat / Code of Chivalry na fileira`);
    const st = this.stanley(u);
    if (st) out.push(`+${st} ATK, CA e perícia: Stanley (nível do vizinho dos Reinos Livres)`);
    const pc = this.presenceCount(u);
    if (pc) out.push(`+${pc} ATK, CA e perícia: Commanding Presence`);
    const pres = adj.filter((x) => x.items.some((i) => i.id === 'TK11') && this.level(u) < this.level(x)).length;
    if (pres) out.push(`+${3 * pres} ATK: Commanding Presence ao lado`);
    if (u.id === 'TK02') out.push(`+${row.length} CA: Novice Ruth (personagens na fileira)`);
    const ruth = adj.filter((x) => x.id === 'TK02').length;
    if (ruth) out.push(`+${ruth * row.length} ATK: Novice Ruth ao lado`);
    const ar = this.arochCount(u);
    if (ar) out.push(`+${ar} ATK e +${3 * ar} CA: Aroch Mail na fileira`);
    if (u.id === 'TK07' && this.warlordFighter(u.owner)) out.push('+3 ATK e +2 CA: Warlord guerreiro');
    if (u.permAc && u.permAc > 0) out.push(`−${u.permAc} CA para sempre`);
    const pg = [u.permLevel ? `+${u.permLevel} nível` : '', u.permAtk ? `${sgn(u.permAtk)} ATK` : '', u.permAc && u.permAc < 0 ? `+${-u.permAc} CA` : '', u.permSkill ? `+${u.permSkill} perícia` : '', u.permHp ? `+${u.permHp} PV` : '',
      ...Object.entries(u.permFeat ?? {}).map(([k, n]) => `${k === 'charisma' ? 'Carisma' : k === 'stealth' ? 'Furtividade' : 'Contra-ataque'} +${n}`)].filter(Boolean);
    if (pg.length) out.push(`${pg.join(', ')}: para sempre${(u.perm ?? []).includes('jautya') ? ' (Warlord por Jautya Syne)' : ''}${u.heroi ? ' (herói: mínimo da classe e Rank)' : ''}`);
    if ((u.attached ?? []).some((c) => c.id === 'TK17')) out.push('Lay Hands anexada: reduz em um os ferimentos de outro da fileira (uma vez por turno)');
    if (u.limited.includes('rey')) out.push('Golpe extra +1 ao atacar neste turno (Adept Rey)');
    return out;
  }

  taumarCount(u: Unit): number {
    if (this.faction(u) !== 'deverenian' || !this.hasClass(u, 'fighter')) return 0;
    const { r } = this.pos(u);
    return (this.s.players[u.owner].ranks[r + 1] ?? []).filter((x) => x.id === '023').length;
  }

  skill(u: Unit): number {
    let v = (u.temp.poly ? 3 : def(u.id).skill) + 2 * this.taumarCount(u);
    // Itens com perícia impressa (Blade of Antiquity +5, Ardian Greathawk +3).
    for (const it of u.items) v += def(it.id).skill;
    // Glaciate (X412) anexada: -2 perícia.
    if ((u.attached ?? []).some((c) => c.id === 'X412')) v -= 2;
    return v + this.stanley(u) + this.presenceCount(u) + (u.permSkill ?? 0) + this.templeBonus(u) + NV.skillBonus(this, u) + SN.skillBonus(this, u);
  }

  /** Ward/Proteção: não pode ser alvo de ações inimigas que não produzam golpe. */
  warded(t: Unit, by: number): boolean {
    return this.isFoe(t.owner, by) && (!!def(t.id).ward || t.temp.ward || NV.untargetable(t, by));
  }

  dualWield(u: Unit, adding?: string): boolean {
    return !!def(u.id).dualWield || SN.dualWield(this, u) || adding === '309' || u.items.some((i) => i.id === '309');
  }

  /** Soma do ATK que as Armas equipadas dão (Golden Dragon Shield ignora). */
  weaponAtk(u: Unit): number {
    return u.items.filter((x) => def(x.id).traits.includes('Weapon')).reduce((v, x) => v + (def(x.id).atk[0] ?? 0) + (x.id === '274' ? Math.ceil(this.skill(u) / 2) : 0), 0);
  }

  weapons(u: Unit): number {
    return u.items.filter((x) => def(x.id).traits.includes('Weapon')).length;
  }

  /** Viajar (Journey): avançar ou recuar uma fileira, à escolha. */
  async journey(u: Unit, chooser: number, who = 'Viajar'): Promise<boolean> {
    if (!this.inPlay(u)) return false;
    const r = this.pos(u).r;
    const opts = r > 0 ? ['Avançar uma fileira', 'Recuar uma fileira'] : ['Recuar uma fileira'];
    const c = opts.length > 1 ? await this.pickOption(chooser, `${who}: ${this.name(u)}`, opts, false, 'journey') : 0;
    return this.moveUnit(u, opts[Math.max(0, c)].startsWith('Avan') ? -1 : 1, chooser);
  }

  /** "Perform an Order": o mesmo personagem dá mais uma ordem agora. */
  async extraOrder(p: number, u: Unit): Promise<void> {
    if (!this.inPlay(u)) return;
    const orders = this.legalOrders(p).filter((o) => o.unitUid === u.uid && o.kind !== 'play');
    if (!orders.length) return;
    await this.say(`${this.name(u)} pode dar mais uma ordem.`, p);
    const a = await this.ask({ kind: 'order', player: p, orders });
    if (typeof a === 'number' && a >= 0 && orders[a]) await this.exec(p, orders[a]);
  }

  /** Bônus de ATK que vale para todos os golpes corpo a corpo. */
  atkBonus(u: Unit): number {
    let v = u.temp.atk + (u.permAtk ?? 0);
    for (const it of u.items) v += def(it.id).atk[0] ?? 0;
    const adj = this.adjacent(u);
    if (this.faction(u) === 'nothrog') v += 2 * adj.filter((x) => x.id === '141').length;
    if (u.wounds > 0) v += 5 * ((u.id === '035' ? 1 : 0) + adj.filter((x) => x.id === '035').length);
    // Terak: seus personagens bons adjacentes a ele ganham +3 de ATK.
    if (def(u.id).align === 'good') v += 3 * adj.filter((x) => x.id === 'A854').length;
    // Shillelagh: bônus de ATK igual à metade da perícia, arredondada para cima.
    if (u.items.some((i) => i.id === '274')) v += Math.ceil(this.skill(u) / 2);
    // Deck do Terak: Commanding Presence (+3 em adjacentes de nível menor), Novice Ruth (+1 por personagem
    // na fileira dela, nos adjacentes), Aroch Mail (+1 nos outros da fileira), Squire Orban (+3).
    v += 3 * adj.filter((x) => x.items.some((i) => i.id === 'TK11') && this.level(u) < this.level(x)).length;
    const { r } = this.pos(u);
    if (r >= 0) v += adj.filter((x) => x.id === 'TK02').length * this.s.players[u.owner].ranks[r].length;
    v += this.arochCount(u);
    if (u.id === 'TK07' && this.warlordFighter(u.owner)) v += 3;
    // Glaciate (X412) anexada: -2 ATK.
    if ((u.attached ?? []).some((c) => c.id === 'X412')) v -= 2;
    return v + this.sharedBonus(u) + NV.atkBonus(this, u);
  }

  strikeRollBonus(u: Unit): number {
    let v = u.temp.strikeRoll;
    if (def(u.id).traits.includes('Siege')) v += 2 * this.adjacent(u).filter((x) => x.id === '145').length;
    return v;
  }

  meleeBonus(u: Unit, k = 0, base?: number): number {
    const atk = this.baseAtk(u);
    const n = Math.max(1, atk.length);
    const b = base ?? (k >= n ? (this.extraStrikes(u)[k - n] ?? 0) : (atk[k] ?? atk[0] ?? 0));
    return b + this.atkBonus(u) + this.strikeRollBonus(u) + (u.limited.includes('final-rage') ? 5 : 0);
  }

  /** Bases dos golpes extras ao atacar: Leonora (+0, depois da ordem dela), Blade of Antiquity (+5). */
  extraStrikes(u: Unit): number[] {
    const out: number[] = [];
    if (u.limited.includes('leonora')) out.push(0);
    if (u.limited.includes('gorthos')) out.push(0);
    // Adept Rey: no turno em que entra, um golpe extra de base +1.
    if (u.limited.includes('rey')) out.push(1);
    for (const it of u.items) if (it.id === '280') out.push(5);
    // Spider Form: golpe extra de base +2.
    if (u.items.some((i) => i.id === 'LF06')) out.push(2);
    // Jethro (depois da ordem dele), Maddock ao lado de um clérigo, Lost Yscarite dentro da formação inimiga.
    if (u.perm?.includes('jethro')) out.push(2);
    if (u.id === 'X211' && this.adjacent(u).some((x) => def(x.id).classes.includes('cleric'))) out.push(2);
    // Quazlan Rivet Sobrecarregado: um golpe extra de base +0.
    if (FX3.extraStrike(u)) out.push(0);
    if (u.id === 'X210' && u.perm?.includes('infil')) out.push(5);
    // Kardak-Vash: Monstro ferido por ele ganha um golpe extra de base +0 neste turno.
    if (u.limited.includes('kardak-x') && this.hasTrait(u, 'Monster')) out.push(0);
    // Suicidal Charge: um golpe extra de base +1.
    if (u.limited.includes('suicidal-x')) out.push(1);
    return out;
  }

  strikes(u: Unit): number {
    return Math.max(1, Math.max(1, this.baseAtk(u).length) + this.extraStrikes(u).length - (u.limited.includes('sloth') ? 1 : 0));
  }

  meleeTargets(u: Unit, onlyLower = false, extraRange = false): Unit[] {
    // Dupe: quem falhou no teste de destreza não golpeia corpo a corpo neste turno.
    if (u.limited.includes('nomelee')) return [];
    const reach = (def(u.id).reach || extraRange ? 2 : 1) + D17.meleeReach(this, u);
    const base = this.foeUnits(u.owner).filter((t) => this.dist(u, t) <= reach && (!onlyLower || this.level(t) < this.level(u)) && !NV.untargetable(t, u.owner));
    // Longtusk's Arena: os campeões podem ser alvo de qualquer fileira.
    for (const t of MD.arenaTargets(this, u)) if (!base.includes(t) && !NV.untargetable(t, u.owner) && (!onlyLower || this.level(t) < this.level(u))) base.push(t);
    return base;
  }

  rangedTargets(u: Unit, extra = false): Unit[] {
    // Isle of Wind: depois do primeiro turno ninguém faz golpe à distância; no primeiro, mais uma fileira.
    const wind = MD.rangedRule(this);
    if (wind === 'none') return [];
    const far = 2 + (extra || FX.extraRanged(u) ? 1 : 0) + (wind === 'plus1' ? 1 : 0) + (this.reach?.uid === u.uid ? this.reach.bonus : 0);
    // Zarra: "Seus ataques à distância podem atingir inimigos a uma distância menor que 2 espaços"
    const minDist = u.id === 'ZARRA' ? 0 : 2;
    const base = this.foeUnits(u.owner).filter((t) => {
      const d = NV.rawDist(this, u, t);
      return d >= minDist && (d <= far || (d === far + 1 && BG.muertaReach(u, t))) && !NV.untargetable(t, u.owner);
    });
    for (const t of MD.arenaTargets(this, u)) if (!base.includes(t) && !NV.untargetable(t, u.owner)) base.push(t);
    return base;
  }

  /** Hearthsglow: o adjacente é "considerado preparado" para efeitos de carta, alvos e gatilhos de Reação (não vale para pagar custo de Gasto de verdade). */
  isReady(u: Unit): boolean {
    return u.orient === 'ready' || BG.hearthsShield(this, u);
  }

  canAct(u: Unit): boolean {
    // Hearthsglow: os personagens adjacentes fazem ações sem Gasto (e reagem) mesmo atordoados.
    return u.orient !== 'stunned' || BG.hearthsShield(this, u);
  }

  canEquip(u: Unit, itemId: string): boolean {
    const d = def(u.id);
    const it = def(itemId);
    if (d.unarmed || !this.canAct(u) || NV.cannotEquip(this, u, itemId)) return false;
    const tinker = u.id === '046';
    // Destin equipa os olhos como se fosse um Reaver três níveis acima.
    const destin = u.id === 'X173' && it.name.startsWith('Eyestalk');
    const classOk = tinker || it.classes.includes('classless') || it.classes.some((c) => this.hasClass(u, c)) || (u.id === '029' && it.classes.includes('fighter'));
    if (!classOk) return false;
    if (this.level(u) + (tinker ? 1 : 0) + (destin ? 3 : 0) + this.rankNo(u) + NV.equipBonus(this, u) + SN.equipBonus(u) + FX.equipBonus(u) + FX4.equipLevel(this, u, itemId) < NV.itemLevel(this, u, itemId)) return false;
    if (u.items.some((x) => x.id === itemId)) return false;
    // Amaldiçoado (602.2.1): quem tem um item Cursed não equipa outro no mesmo lugar de equipamento.
    if (u.items.some((x) => def(x.id).traits.includes('Cursed') && def(x.id).traits.some((t) => EQUIP_LOCATIONS.includes(t) && it.traits.includes(t)))) return false;
    // Itens do Terak: só Paladino (Avenger, Golden Dragon Shield, Dragon Plate) ou só o próprio Terak (Helix).
    if (!destin && !this.onlyOk(u, it)) return false;
    // Formas de Licantropo: quem usa uma só equipa outras Formas.
    if (!this.isForm(itemId) && u.items.some((x) => this.isForm(x.id))) return false;
    if (it.unique && this.units(u.owner).some((x) => x.items.some((y) => y.id === itemId))) return false;
    return true;
  }

  canPlayChar(p: number, id: string): boolean {
    const d = def(id);
    const free = NV.freeReaver(this, p, id);
    // Carta de Warlord na mão (Jautya Syne embaralhado no deck) não entra em jogo como personagem.
    // Warlord extra no deck é carta comum: pode ser jogado e entra sem a designação de Warlord (u.warlord = false).
    if (NV.blocksPlay(this, id)) return false;
    // Única: não pode jogar outra cópia se já houver uma sua em jogo.
    if (d.unique && !free && this.units(p).some((x) => x.id === id)) return false;
    return NV.entryOptions(this, p, id).some((o) => o.infil || this.rankOpen(p, o.r));
  }

  /** Jogar um personagem da mão: escolhe a fileira (quando há opção) e o lugar. */
  async playCharacter(p: number, card: Card, cancel = false): Promise<boolean> {
    const pl = this.s.players[p];
    const opts = NV.entryOptions(this, p, card.id).filter((o) => o.infil || this.rankOpen(p, o.r));
    if (!opts.length) return false;
    const k = opts.length > 1 ? await this.pickOption(p, `Onde ${this.name(card)} entra?`, opts.map((o) => o.label), cancel, 'enterRank') : 0;
    if (k < 0) return false;
    const o = opts[k];
    while (pl.ranks.length <= o.r) pl.ranks.push([]);
    const slot = await this.pickSlot(p, p, o.r, undefined, cancel);
    if (slot < 0) {
      this.trim(p);
      return false;
    }
    if (o.pay) await o.pay();
    const nu = await this.putIntoPlay(p, card, o.r, slot, false);
    if (o.infil && this.inPlay(nu)) {
      nu.perm = [...(nu.perm ?? []), 'infil'];
      await this.emit({ t: 'ability', unit: nu.uid, text: 'Na fileira inimiga!' });
    }
    return true;
  }

  canPerform(u: Unit, actId: string): boolean {
    if (u.limited.includes('gorthos')) return false; // Gorthos: só ataca ou manobra
    const d = def(u.id);
    const a = def(actId);
    if (!this.canAct(u) && !NV.stunnedMayPerform(actId)) return false;
    // Secrets of the Suns: gastar X guerreiros prontos do exército dá +X níveis para esta ação.
    const own = this.level(u);
    const lvl = actId === 'TK18' && this.hasClass(u, 'fighter') ? own + this.sunsFighters(u).length : own;
    // Shadow Breath lança a magia anexada como se fosse mago.
    if (u.limited.includes('shadowcast') && this.isSpell(actId)) return true;
    if (NV.performLevel(this, u, actId, lvl) + NV.performBonus(this, u, actId) < a.level) return false;
    const nv = NV.performOverride(this, u, actId);
    if (nv !== undefined) return nv && this.onlyOk(u, a);
    // Terak Justicebringer lança magias de clérigo de nível 1 e 2.
    if (u.id === 'A854' && a.classes.includes('cleric') && a.level <= 2) return true;
    // "Lycanthrope only", "Druid and Lycanthrope only": pelo traço, impresso ou ganho.
    if (!this.onlyOk(u, a)) return false;
    // The Temple of Lore não faz ações.
    if (u.id === 'YS09') return false;
    // Whizzwhir: ganha a classe da ação revelada neste turno.
    const extra = u.limited.includes('whizz') ? ((u.perm ?? []).find((k) => k.startsWith('whizzc:'))?.slice(7).split(',') ?? []) : [];
    return a.classes.includes('classless') || a.classes.some((c) => this.hasClass(u, c) || extra.includes(c));
  }

  /** Secrets of the Suns: guerreiros prontos do exército (fora quem faz a ação) que podem ser gastos. */
  sunsFighters(u: Unit): Unit[] {
    return this.units(u.owner).filter((x) => x !== u && x.orient === 'ready' && this.hasClass(x, 'fighter'));
  }

  // ------------------------------------------------------------------ comunicação

  /** Saunginel: efeitos de carta não compram nem buscam no deck. */
  noFetch(p: number): boolean {
    return SN.noEffectDraw(this, p);
  }

  async emit(ev: Fx): Promise<void> {
    await this.io.fx(ev, this.s);
  }

  log(t: string): void {
    this.s.log.push(t);
    if (this.s.log.length > 120) this.s.log.shift();
  }

  async say(t: string, player?: number): Promise<void> {
    this.log(t);
    await this.emit({ t: 'msg', text: t, player });
  }

  async ask(req: Parameters<IO['ask']>[0]): Promise<Answer> {
    // Quem já saiu (X4/2x2) não responde mais: o efeito em andamento segue sem a escolha.
    if (this.s.players[req.player].out || this.dropped.has(req.player)) return req.kind === 'discard' ? [] : -1;
    return this.io.ask(req);
  }

  async pickUnit(player: number, cands: Unit[], prompt: string, purpose: Purpose, o: { cancel?: boolean; skip?: string; actor?: number; auto?: boolean } = {}): Promise<Unit | null> {
    const lim = this.spellTargetLimit;
    if (lim && player === lim.by) cands = cands.filter((x) => x.owner === lim.by || lim.ok.has(x.uid));
    if (!cands.length) return null;
    if (cands.length === 1 && o.auto) return this.actionTarget(player, cands[0], cands);
    const a = await this.ask({ kind: 'unit', player, prompt, uids: cands.map((u) => u.uid), cancel: o.cancel, skip: o.skip, purpose, actor: o.actor });
    if (typeof a !== 'number' || a < 0) return null;
    const x = cands.find((u) => u.uid === a);
    return x ? this.actionTarget(player, x, cands) : null;
  }

  /** Ação em andamento: quem a usa e se já mirou um personagem oponente (Ravenwild e Green Hag). */
  actionCtx: { by: Unit; foe: boolean } | null = null;

  async actionTarget(player: number, x: Unit, cands: Unit[]): Promise<Unit> {
    const ctx = this.actionCtx;
    if (ctx && player === ctx.by.owner && x.owner === ctx.by.owner && this.casting === ctx.by.uid) {
      // High Acolyte Hellene: depois de mirar um personagem seu com uma magia.
      this.actionCtx = null;
      try {
        await FX.ownSpellTarget(this, ctx.by, x);
      } finally {
        this.actionCtx = ctx;
      }
      return x;
    }
    if (!ctx || player !== ctx.by.owner || x.owner === ctx.by.owner) return x;
    ctx.foe = true;
    this.actionCtx = null; // as escolhas da própria reação não contam como alvo da ação
    try {
      return await NV.actionTargeted(this, ctx.by, x, cands);
    } finally {
      this.actionCtx = ctx;
    }
  }

  async pickOption(player: number, prompt: string, options: string[], cancel = false, purpose?: string): Promise<number> {
    const a = await this.ask({ kind: 'option', player, prompt, options, cancel, purpose });
    return typeof a === 'number' ? a : -1;
  }

  async askReact(player: number, prompt: string, options: ReactOpt[]): Promise<number> {
    if (!options.length || this.noReacts) return -1;
    // quem "não pode fazer ações" (Dancing Lights) também não reage
    const vivas = options.map((o, i) => ({ o, i })).filter((x) => x.o.unitUid === undefined || !this.unit(x.o.unitUid)?.limited.includes('noact'));
    if (!vivas.length) return -1;
    const a = await this.ask({ kind: 'react', player, prompt, options: vivas.map((x) => x.o) });
    return typeof a === 'number' && vivas[a] ? vivas[a].i : -1;
  }

  /** Com cancel, devolve -1 se o jogador desistir (nada acontece). */
  async pickSlot(player: number, owner: number, rank: number, moving?: number, cancel = false): Promise<number> {
    const count = this.s.players[owner].ranks[rank]?.length ?? 0;
    if (count === 0) return 0;
    const a = await this.ask({ kind: 'slot', player, owner, rank, count, prompt: 'Escolha o lugar na fileira ' + (rank + 1), moving, cancel });
    if (cancel && a === -1) return -1;
    return typeof a === 'number' ? Math.max(0, Math.min(count, a)) : count;
  }

  // ------------------------------------------------------------------ partida

  async run(): Promise<number> {
    try {
      await this.emit({ t: 'sync' });
      if (this.s.turn === 0) await this.afterArmiesRevealed();
      for (;;) {
        this.s.turn++;
        if (this.s.turn > this.maxTurns) throw new GameOver(-1);
        await this.readyPhase();
        await this.drawPhase();
        await this.initiativePhase();
        await this.orderPhase();
        await this.endPhase();
      }
    } catch (e) {
      if (e instanceof GameOver) {
        this.s.winner = e.winner;
        this.s.phase = 'over';
        await this.emit({ t: 'gameover', winner: e.winner });
        return e.winner;
      }
      throw e;
    }
  }

  /** "Depois que os exércitos iniciais forem revelados" (antes do primeiro turno): Jautya Syne e Sir Lucian. */
  async afterArmiesRevealed(): Promise<void> {
    await NV.afterArmies(this);
    await SN.afterArmies(this);
    for (const p of this.seats()) {
      const pl = this.s.players[p];
      // Jautya Syne: um personagem do deck de nível menor e de uma classe entra na fileira 3 como Warlord; Jautya vai para o deck.
      const jau = this.units(p).find((x) => x.id === 'W03' && x.warlord);
      if (jau) {
        // A mão inicial ainda não existia nesse momento (os exércitos são revelados antes): a busca vale para deck e mão.
        const pool = [...pl.deck, ...pl.hand].filter((c) => {
          const d = def(c.id);
          return d.type === 'character' && !d.warlord && d.level < def('W03').level && d.classes.length === 1;
        });
        const seen = new Set<string>();
        const opts = pool.filter((c) => !seen.has(c.id) && !!seen.add(c.id));
        const at = this.pos(jau);
        pl.ranks[at.r].splice(at.i, 1);
        pl.deck.push({ uid: jau.uid, id: jau.id });
        if (opts.length) {
          const k = opts.length > 1 ? await this.pickOption(p, 'Jautya Syne: qual personagem vira o seu Warlord na fileira 3?', opts.map((c) => `${this.name(c)} (nível ${def(c.id).level})`), false, 'jautya') : 0;
          const card = opts[Math.max(0, k)];
          const fromHand = pl.hand.includes(card);
          if (fromHand) pl.hand.splice(pl.hand.indexOf(card), 1);
          else pl.deck.splice(pl.deck.indexOf(card), 1);
          const nu = this.mkUnit(card, p);
          nu.warlord = true;
          nu.permHp = 1;
          nu.perm = ['jautya'];
          pl.ranks[at.r].splice(at.i, 0, nu);
          this.shuffle(pl.deck);
          if (fromHand && pl.deck.length) pl.hand.push(pl.deck.pop()!);
          await this.say(`Jautya Syne volta ao deck: ${this.name(nu)} é agora o Warlord de ${pl.name}.`, p);
        } else {
          this.shuffle(pl.deck);
          await this.say('Jautya Syne não achou personagem para pôr em jogo.', p);
        }
        await this.emit({ t: 'sync' });
      }
      // Sir Lucian: pode trocar de lugar com outro personagem seu.
      const luc = this.units(p).find((x) => x.id === 'W02');
      if (luc) {
        const others = this.units(p).filter((x) => x !== luc);
        const t = others.length ? await this.pickUnit(p, others, 'Sir Lucian: trocar de lugar com quem? (opcional)', 'move', { skip: 'Não trocar', actor: luc.uid }) : null;
        if (t) {
          const a = this.pos(luc);
          const b = this.pos(t);
          pl.ranks[a.r][a.i] = t;
          pl.ranks[b.r][b.i] = luc;
          await this.say(`Sir Lucian troca de lugar com ${this.name(t)}.`, p);
          await this.emit({ t: 'sync' });
        }
      }
    }
  }

  /** Quem desiste perde. */
  /** Vitória imediata por efeito de carta (masmorras). */
  win(p: number): never {
    throw new GameOver(p);
  }

  /** X4/2x2: quem caiu da sala; sai da partida antes da próxima ordem. */
  dropped = new Set<number>();

  async concede(player: number): Promise<void> {
    await this.eliminate(player);
  }

  async readyPhase(): Promise<void> {
    this.s.phase = 'ready';
    await this.emit({ t: 'phase', phase: 'ready', turn: this.s.turn });
    const dgReady = await MD.readyPlan(this);
    for (const u of this.units()) {
      if (!(await NV.keepsSpent(this, u))) u.orient = await MD.readyState(this, u, u.orient, dgReady);
      for (const it of u.items) it.orient = it.orient === 'stunned' ? 'spent' : 'ready';
    }
    await NV.kilisCheck(this);
    await NV.afterReady(this);
    await this.emit({ t: 'sync' });
  }

  async drawPhase(): Promise<void> {
    this.s.phase = 'draw';
    await this.emit({ t: 'phase', phase: 'draw', turn: this.s.turn });
    for (const p of this.seats()) {
      const pl = this.s.players[p];
      let kept = false; // Cear: guardou alguma carta ao descartar
      if (this.s.turn > 1 && pl.hand.length && pl.deck.length) {
        const a = await this.ask({ kind: 'discard', player: p, prompt: 'Fase de compra: escolha cartas para descartar (opcional) e compre até ficar com 5.' });
        if (Array.isArray(a) && a.length) {
          const set = new Set(a);
          const out = pl.hand.filter((c) => set.has(c.uid));
          pl.hand = pl.hand.filter((c) => !set.has(c.uid));
          pl.discard.push(...out);
          this.log(`${pl.name} descarta ${out.length} carta(s).`);
          await NV.afterHandDiscard(this, p, out);
          await NV.afterCardEntersDiscard(this, p, out);
        }
        kept = pl.hand.length > 0;
      }
      const drawn: number[] = [];
      while (pl.hand.length < 5 + MD.handBonus(this) + SN.handBonus(this, p) + HB.handBonus(this, p, kept) && pl.deck.length) {
        const c = pl.deck.pop()!;
        pl.hand.push(c);
        drawn.push(c.uid);
      }
      if (drawn.length) {
        await this.emit({ t: 'draw', player: p, uids: drawn });
        if (this.s.turn > 1) await NV.afterDraw(this, p, drawn.length);
      }
    }
    await MD.afterDraw(this);
    await this.emit({ t: 'sync' });
  }

  async initiativePhase(): Promise<void> {
    this.s.phase = 'initiative';
    await this.emit({ t: 'phase', phase: 'initiative', turn: this.s.turn });
    const rounds: number[][] = [];
    let winner = -1;
    while (winner < 0) {
      const roll = this.s.players.map((pl, i) => (pl.out ? 0 : this.d20() + (this.initBonus[i] ?? 0)));
      rounds.push(roll);
      const best = Math.max(...roll);
      if (roll.filter((v) => v === best).length > 1) continue;
      winner = roll.indexOf(best);
    }
    this.s.initiative = winner;
    this.initRolls = [...rounds[rounds.length - 1]];
    this.log(`Iniciativa: ${this.s.players[winner].name} começa.`);
    await this.emit({ t: 'initiative', rolls: rounds, winner, ...(this.initBonus.some(Boolean) ? { bonus: this.initBonus } : {}) });
    await NV.afterInitiative(this);
    await SN.afterInitiative(this);
    MD.afterInitiative(this);
  }

  /** Passes seguidos na fase de ordens (2 encerram a fase). */
  passes = 0;

  /** `continuar`: retoma a fase no ponto em que ela está (usado pela busca da IA). */
  async orderPhase(continuar = false): Promise<void> {
    if (!continuar) {
      this.s.phase = 'order';
      await this.emit({ t: 'phase', phase: 'order', turn: this.s.turn });
      this.s.active = this.s.initiative;
      this.passes = 0;
    }
    let guard = 0;
    let cancelled: OrderOpt[] = [];
    while (this.passes < this.seats().length) {
      if (++guard > 400) break;
      for (const q of this.dropped) await this.eliminate(q);
      if (this.s.players[this.s.active].out) this.s.active = this.nextSeat(this.s.active);
      const p = this.s.active;
      await this.emit({ t: 'sync' });
      // Grave Robbing: a Ordem deste jogador é pulada e o morto é desenterrado.
      if (await NV.pendingOrder(this, p)) {
        this.passes = 0;
        this.s.active = this.nextSeat(p);
        continue;
      }
      const orders = this.legalOrders(p);
      let done = false;
      if (orders.length) {
        const a = await this.ask({ kind: 'order', player: p, orders, cancelled });
        if (typeof a === 'number' && a >= 0 && orders[a]) {
          done = await this.exec(p, orders[a]);
          if (!done) {
            cancelled.push(orders[a]);
            continue; // cancelou antes de pagar: escolhe de novo
          }
        }
      }
      cancelled = [];
      if (done) this.passes = 0;
      else {
        this.passes++;
        this.log(`${this.s.players[p].name} passa.`);
        await this.emit({ t: 'msg', text: 'Passou', player: p });
        await MD.afterPass(this, p);
      }
      this.s.active = this.nextSeat(p);
    }
    await NV.afterDecree(this);
  }

  /** Copia o que não está em `s` e vale entre ordens (para a simulação da IA). */
  copyFrom(e: Engine): void {
    this.nextUid = e.nextUid;
    this.initRolls = [...e.initRolls];
    this.dgGrant = e.dgGrant;
    this.passes = e.passes;
  }

  /** Simulação: o jogador `p` dá a ordem `o` (null = passa) e o jogo segue por mais `turnos` turnos.
   *  Devolve o vencedor se a partida acabar, ou null. */
  async playOut(p: number, o: OrderOpt | null, afterPass: (e: Engine) => Promise<unknown>, turnos = 1): Promise<number | null> {
    try {
      this.s.active = p;
      const done = o ? await this.exec(p, o) : false;
      if (done) this.passes = 0;
      else {
        this.passes++;
        await afterPass(this);
      }
      this.s.active = this.nextSeat(p);
      await this.orderPhase(true);
      await this.endPhase();
      for (let t = 0; t < turnos; t++) {
        this.s.turn++;
        await this.readyPhase();
        await this.drawPhase();
        await this.initiativePhase();
        await this.orderPhase();
        await this.endPhase();
      }
      return null;
    } catch (err) {
      if (err instanceof GameOver) return err.winner;
      throw err;
    }
  }

  async endPhase(): Promise<void> {
    this.s.phase = 'end';
    await this.emit({ t: 'phase', phase: 'end', turn: this.s.turn });
    for (const u of this.units()) {
      if (u.id === '133' && !u.woundedFoe && this.inPlay(u)) {
        await this.say(`Ac'Vuk não feriu ninguém e morre.`, u.owner);
        await this.kill(u);
      }
    }
    await this.fixIllegal();
    await NV.endTurn(this);
    await MD.endTurn(this);
    // Yscar's Rage: no fim de cada turno, +1 Carga; com 5 ou mais, tira todas.
    for (const u of this.units())
      for (const i of u.items)
        if (i.id === 'LF08') {
          i.charges = (i.charges ?? 0) + 1;
          if (i.charges >= 5) i.charges = 0;
          this.log(`Yscar's Rage fica com ${i.charges} Carga(s).`);
        }
    for (const u of this.units()) {
      u.temp = zeroTemp();
      u.limited = [];
      u.woundedFoe = false;
    }
    this.s.actionZone = null;
    await this.checkDeaths();
    await this.emit({ t: 'sync' });
  }

  // ------------------------------------------------------------------ ordens possíveis

  legalOrders(p: number): OrderOpt[] {
    const out: OrderOpt[] = [];
    const pl = this.s.players[p];
    const mine = this.units(p);

    for (const c of pl.hand) {
      const d = def(c.id);
      if (d.type === 'character') {
        if (this.canPlayChar(p, c.id)) {
          out.push({ key: 'play', kind: 'play', cardUid: c.uid, label: `Jogar ${d.name} na fileira ${d.level}` });
        }
      } else if (d.type === 'dungeon') {
        const o = MD.playOrder(this, p, c);
        if (o) out.push(o);
      } else if (d.type === 'item') {
        for (const u of mine)
          if (this.canEquip(u, c.id)) out.push({ key: 'equip', kind: 'equip', cardUid: c.uid, unitUid: u.uid, label: `Equipar ${d.name} em ${this.name(u)}` });
      } else {
        for (const u of mine)
          if (this.canPerform(u, c.id) && this.actionUsable(u, c.id))
            out.push({ key: 'action', kind: 'action', cardUid: c.uid, unitUid: u.uid, label: `${d.name} (por ${this.name(u)})` });
      }
    }

    for (const u of mine) {
      if (!this.canAct(u)) continue;
      // The Temple of Lore não faz ações (nem ataca nem manobra).
      if (u.id === 'YS09') continue;
      const ready = u.orient === 'ready';
      const { r } = this.pos(u);
      const row = pl.ranks[r];
      const held = u.limited.includes('noattack');
      if (ready && !held && !this.cannotAttack(u) && this.meleeTargets(u).length) out.push({ key: 'attack', kind: 'attack', unitUid: u.uid, label: `Atacar com ${this.name(u)}` });
      if (ready && !held && u.id !== 'TKFB') out.push({ key: 'maneuver', kind: 'maneuver', unitUid: u.uid, label: `Manobrar ${this.name(u)}` });
      const lim = (k: string) => u.limited.includes(k);
      const ab = (key: string, label: string) => out.push({ key, kind: 'ability', unitUid: u.uid, label: `${this.name(u)}: ${label}` });
      switch (u.id) {
        case '038':
          if (!lim('memoriam') && mine.some((x) => this.faction(x) === 'forges' && x.orient !== 'stunned' && this.pos(x).r === 0)) ab('memoriam', 'curar e preparar');
          break;
        case '036':
          if (!lim('hrun') && this.meleeTargets(u).some((x) => this.canAct(x))) ab('hrun', 'provocar');
          break;
        case '045':
          if (ready && this.sunforgeTargets(u).length) ab('sunforge', 'ajudar ferido');
          break;
        case '143':
          if (this.adjacent(u).some((x) => x.orient === 'ready') && this.rangedTargets(u).length) ab('kraigdem', 'golpe à distância +4');
          break;
        case '149':
          if (ready && this.rangedTargets(u).length) ab('pyro', 'golpe à distância +2');
          break;
        case '135':
          if (ready && this.rangedTargets(u, true).length) ab('catapult', 'golpe à distância +5');
          break;
        case '145':
          if (!lim('makusog') && mine.some((x) => def(x.id).traits.includes('Siege') && this.pos(x).r > 0)) ab('makusog', 'Cerco avança');
          break;
        case '154':
          if (!lim('vactus') && r > 0) ab('vactus', 'avançar');
          break;
        case '153':
          if (!lim('mugg') && this.adjacent(u).some((x) => this.level(x) <= this.level(u))) ab('mugg', 'arremessar aliado');
          break;
        case '006':
          if (!lim('tancred') && this.tancredTargets(p).length) ab('tancred', 'golpe da Igreja');
          break;
        case '011':
          if (!lim('bane') && r > 0) ab('bane', 'avançar');
          break;
        case '018':
          if (!lim('kiren') && this.kirenTargets(u).length) ab('kiren', 'fazer viajar');
          break;
        case '020':
          if (!lim('fendric') && r > 0 && row.some((x) => x.orient === 'ready')) ab('fendric', 'avançar');
          break;
        case '005':
          if (ready && this.aurelianeTargets(u).length) ab('aureliane', 'curar');
          break;
        case '103':
          if (ready && this.meleeTargets(u, false, true).length) ab('blitzer', 'golpe de longe');
          break;
        case '075':
          if (!lim('annetta') && this.annettaTargets(p).length) ab('annetta', '+3 ATK e golpe');
          break;
        case '088':
          if (!lim('leonora')) ab('leonora', 'golpe extra ao atacar');
          break;
        case '080':
          if (ready && this.rangedTargets(u).length) ab('strategist', 'golpe à distância (nível do topo do deck inimigo)');
          break;
        case '091':
          if (!lim('sangui') && r > 0) ab('sangui', 'avançar');
          break;
        case '079':
          if (!lim('bw-journey')) ab('bw-journey', 'viajar');
          if (!lim('bw-heal')) ab('bw-heal', 'curar e fazer viajar');
          break;
        case '106':
          if (!lim('retsov') && this.retsovCands(u).length) ab('retsov', 'pôr personagem ao lado');
          break;
        case '115':
          if (ready && pl.hand.length) ab('oracle', 'descartar, vistoriar e comprar');
          break;
        case 'TK01':
          if (ready && mine.length > 1) ab('baqbou', 'trocar de lugar com um personagem seu');
          break;
        case 'RD01':
          if (ready && this.bladeDancerTargets(u).length) ab('bladedancer', 'matar um personagem atordoado a até duas fileiras');
          break;
        case 'W01':
          if (!lim('ablung')) ab('ablung', 'ganhar um bônus para sempre');
          break;
      }
      NV.orders(this, p, u, ab);
      SN.orders(this, p, u, ab);
      HR.ordens(this, u, ab);
      // ---------- Yscar the Elder e o deck dele ----------
      if (u.id === 'YS01') {
        if (!lim('yscar-get') && pl.deck.some((c) => this.isForm(c.id))) ab('yscar-get', 'buscar uma Forma de Licantropo no deck');
        if (!lim('yscar-drop') && u.items.some((i) => this.isForm(i.id))) ab('yscar-drop', 'descartar uma Forma equipada');
      }
      if (u.id === 'YS02' && ready && pl.discard.some((c) => def(c.id).type === 'character') && this.units().some((x) => !this.hasTrait(x, 'Monster')))
        ab('gilbert', 'dar o traço Monstro, +1 ATK e +1 CA para sempre');
      if (u.id === 'YS03' && r === 0 && this.fireFiendTargets(p).length) ab('firefiends', 'descartar-se e matar um inimigo de nível 1 ou 2 da primeira fileira');
      if (u.id === 'YS06' && !lim('ivaas') && pl.deck.length) ab('ivaas', 'olhar as cinco cartas do topo do deck');
      if (u.id === 'YS07' && !lim('kardak')) ab('kardak', 'ferir um personagem: +5 ATK (Monstro: golpe extra)');
      if (u.id === 'YS10' && !lim('toren') && pl.hand.length && pl.deck.length) ab('toren', 'descartar e olhar as cinco do topo');
      // Medicina (603.6), impressa ou de item (Chameleon Form).
      if (!lim('medicine') && this.medicineBonus(u) > 0 && this.medicineTargets(u).length) ab('medicine', `Medicina +${this.medicineBonus(u)}: curar`);
      // Assault on Mourn anexada a um inimigo: seus Licantropos ganham "Ordem, uma vez por turno: avance ou recue".
      if (!lim('mourn') && this.hasTrait(u, 'Lycanthrope') && this.foeUnits(p).some((x) => (x.attached ?? []).some((c) => c.id === 'LF11' && c.owner === p)))
        ab('mourn', 'avançar ou recuar uma fileira (Assault on Mourn)');
      // Jautya Syne: o personagem que virou Warlord se prepara mostrando Jautya da mão (Jautya volta ao deck).
      if ((u.perm ?? []).includes('jautya') && u.orient === 'spent' && pl.hand.some((c) => c.id === 'W03')) ab('jautya', 'mostrar Jautya Syne da mão e preparar-se');
      // Kringle's Sleigh no exército: toda Rena sua ganha "Ordem, uma vez por turno: avance ou recue uma fileira".
      if (def(u.id).traits.includes('Reindeer') && !lim('sleigh-rd') && mine.some((x) => x.items.some((i) => i.id === 'TK12'))) ab('sleigh-rd', "avançar ou recuar uma fileira (Kringle's Sleigh)");
      // Dragões com "Ordem Limitada: viaje".
      if (['014', '029', '050', '107', '125'].includes(u.id) && !lim('d-journey')) ab('d-journey', 'viajar');
      if (u.id === '014' && !lim('ks-enc') && this.units().some((x) => x.items.length >= 3 && this.dist(u, x) <= 1)) ab('ks-enc', 'gastar ou preparar Sobrecarregado');
      if (u.id === '029' && !lim('dw-item') && mine.some((x) => x.items.some((i) => i.orient === 'spent'))) ab('dw-item', 'preparar um item');
      if (u.id === '050' && !lim('ash-mark')) ab('ash-mark', 'marcar um personagem');
      if (u.id === '125' && !lim('sc-put') && this.swiftCands(p).length) ab('sc-put', 'pôr personagem em jogo sem lealdade');
      // Ramos Élficos de Lord Barrow
      if (u.id === '057' && ready && this.rangedTargets(u).length) ab('librarian', 'golpe à distância +3 (bane quem morrer)');
      if (u.id === '068' && ready && this.rangedTargets(u).length) ab('tresven', 'golpe à distância +1');
      if ((u.id === '066' || u.items.some((i) => i.id === 'X373')) && !lim('sleight') && this.sleightTargets(u).length) ab('sleight', 'Prestidigitação +5: tomar ou destruir um item');
      // Escriba (603.10): guardar uma magia da mão que ele possa lançar.
      if ((def(u.id).scribe !== undefined || HB.itemScribe(u)) && !lim('scribe') && pl.hand.some((c) => this.canScribe(u, c.id) && this.canPerform(u, c.id))) ab('scribe', `Escriba ${this.fmt(def(u.id).scribe ?? 0)}: guardar uma magia da mão`);
      for (const c of u.scribed ?? [])
        if (this.canPerform(u, c.id) && this.actionUsable(u, c.id)) out.push({ key: 'cast-scribe:' + c.uid, kind: 'ability', unitUid: u.uid, label: `${this.name(u)}: lançar ${this.name(c)} (escrita)` });
      // Lord Barrow: uma vez por turno, magia de mago nível 1 ou 2 do descarte (depois é banida).
      if (u.id === '061' && !lim('barrow')) {
        const seen = new Set<string>();
        for (const c of pl.discard) {
          const d = def(c.id);
          if (seen.has(c.id) || d.type !== 'action' || !d.classes.includes('wizard') || d.level > 2) continue;
          if (!this.canPerform(u, c.id) || !this.actionUsable(u, c.id)) continue;
          seen.add(c.id);
          out.push({ key: 'cast-discard:' + c.uid, kind: 'ability', unitUid: u.uid, label: `${this.name(u)}: lançar ${this.name(c)} do descarte (é banida)` });
        }
      }
      for (const it of u.items) {
        if (it.orient === 'stunned') continue;
        const ir = it.orient === 'ready';
        const io = (key: string, label: string) =>
          out.push({ key, kind: 'item', unitUid: u.uid, itemUid: it.uid, label: `${this.name(it)}: ${label}` });
        NV.itemOrders(this, p, u, it, io);
        switch (it.id) {
          case '299':
            if (ir && r > 0) io('horse-move', 'avançar');
            if (ir) io('horse-atk', '+2 de ATK');
            break;
          case '346':
            if (ir && r > 0 && this.adjacent(u).length) io('staff', 'adjacente avança');
            break;
          case '351':
            io('stout', 'beber (destrói)');
            break;
          case '269':
            if (ir && ready && this.hodTargets(u, 'spent').length) io('hod-ready', 'preparar aliado');
            if (ir && this.hodTargets(u, 'stunned').length) io('hod-unstun', 'tirar atordoamento');
            break;
          case '288':
            if (ir && !lim('griffon')) io('griffon', 'voar uma fileira');
            break;
          case '290':
            if (ir && !lim('mare') && this.meleeTargets(u, true).length) io('mare-strike', 'golpe +3');
            if (ir && r > 0) io('mare-move', 'avançar');
            break;
          case '349':
            if (ir && r > 0) io('ride', 'avançar');
            break;
          case '303':
            if (pl.hand.length) io('cloud-discard', 'descartar e viajar');
            if (ir) io('cloud-spend', 'viajar');
            break;
          case '305':
            if (ir && this.rangedTargets(u).length) io('fatebow', 'golpe à distância (nível do topo do deck inimigo)');
            break;
          case '347':
            if (!lim('medkit') && row.some((x) => x.wounds > 0)) io('medkit', 'Medicina +5 (curar alguém desta fileira)');
            break;
          case '350':
            io('shard', 'preparar seus Warlords e comprar (bane o item)');
            break;
          case 'A458':
            if (ir && r === 0 && this.meleeTargets(u).length) io('gds-strike', 'golpe corpo a corpo base +3 (sem bônus de Armas)');
            break;
          case 'A2074':
            if (ir) io('helix-journey', 'voar: avançar ou recuar uma fileira');
            break;
          case '319':
            if (ir) io('blood-journey', 'viajar');
            if (pl.ranks.length > 1) io('blood-move', 'ir para qualquer fileira sua (destrói)');
            break;
          case '327':
            if (ir) io('uni-journey', 'viajar');
            if (ir && u.wounds > 0 && pl.discard.filter((c) => def(c.id).type === 'action').length >= 2) io('uni-heal', 'curar (bane 2 ações do descarte)');
            break;
          case 'TK10':
            if (!lim('medallion') && (ready || u.warlord) && this.medallionTargets(u).length) io('medallion', u.warlord ? 'preparar um personagem seu de nível 1 ou 2' : 'gastar: preparar um personagem seu de nível 1 ou 2');
            break;
          case 'TK12':
            if (!lim('sleigh')) io('sleigh', 'avançar ou recuar uma fileira');
            break;
          case 'LF05':
            if (u.limited.filter((k) => k === 'roc').length < 2) io('roc', 'voar: avançar ou recuar uma fileira');
            break;
        }
      }
      void row;
    }
    // Gorthos: quem recebeu a fúria só ataca ou manobra.
    // Dancing Lights: "não pode fazer ações" tira as ordens da carta e dos itens (ataque e manobra já saem por 'noattack')
    const semAcoes = (o: OrderOpt) => (o.kind === 'ability' || o.kind === 'item' || o.kind === 'action') && !!this.unit(o.unitUid!)?.limited.includes('noact');
    return out.filter((o) => o.unitUid === undefined || (!semAcoes(o) && (o.kind === 'attack' || o.kind === 'maneuver' || !this.unit(o.unitUid)?.limited.includes('gorthos'))));
  }

  fireFiendTargets(p: number): Unit[] {
    return this.foes(p).flatMap((q) => this.s.players[q].ranks[0] ?? []).filter((x) => this.level(x) <= 2);
  }

  /** Medicina: impressa no personagem mais a dos itens (Chameleon Form +5). */
  medicineBonus(u: Unit): number {
    return (def(u.id).medicine ?? 0) + u.items.reduce((v, i) => v + (def(i.id).medicine ?? 0), 0);
  }

  /** Quem pode ser curado com Medicina: feridos desta fileira; Kardak-Vash só Monstros, mas a até uma fileira. */
  medicineTargets(u: Unit): Unit[] {
    if (u.id === 'YS07') return this.friendUnits(u.owner).filter((x) => x.wounds > 0 && this.hasTrait(x, 'Monster') && this.dist(u, x) <= 1);
    const row = this.s.players[u.owner].ranks[this.pos(u).r] ?? [];
    return row.filter((x) => x.wounds > 0);
  }

  /** Ivaas: depois de olhar cartas do seu deck, gaste-o e descarte uma carta: compre uma ou embaralhe o deck. */
  async lookedAtDeck(p: number): Promise<void> {
    const pl = this.s.players[p];
    const iv = this.units(p).find((x) => x.id === 'YS06' && this.isReady(x) && this.canAct(x));
    if (!iv || !pl.hand.length) return;
    const c = await this.askReact(p, 'Você olhou cartas do seu deck. Reagir?', [{ label: 'Ivaas (fica gasto): descartar uma carta e comprar uma ou embaralhar o deck', unitUid: iv.uid }]);
    if (c !== 0) return;
    const k = await this.pickOption(p, 'Ivaas: qual carta descartar?', pl.hand.map((x) => this.name(x)), false, 'cloudDiscard');
    if (k < 0 || !pl.hand[k]) return;
    iv.orient = 'spent';
    await this.emit({ t: 'orient', unit: iv.uid });
    pl.discard.push(...pl.hand.splice(k, 1));
    const m = await this.pickOption(p, 'Ivaas: comprar ou embaralhar?', ['Comprar uma carta', 'Embaralhar o deck'], false, 'ivaas');
    if (m === 1) {
      this.shuffle(pl.deck);
      this.log('Ivaas: o deck é embaralhado.');
    } else await this.drawCards(p, 1);
    await this.emit({ t: 'sync' });
  }

  sunforgeTargets(u: Unit): Unit[] {
    return this.friendUnits(u.owner).filter((x) => this.faction(x) === 'forges' && x.wounds > 0 && (x.orient === 'stunned' || (this.canAct(x) && this.meleeTargets(x).length > 0)));
  }

  tancredTargets(p: number): Unit[] {
    return this.units(p).filter((x) => this.canAct(x) && this.meleeTargets(x).length > 0);
  }

  kirenTargets(u: Unit): Unit[] {
    return this.units(u.owner).filter((x) => this.faction(x) === 'deverenian' && this.level(x) > this.level(u));
  }

  aurelianeTargets(u: Unit): Unit[] {
    return this.adjacent(u).filter((x) => this.faction(x) === 'deverenian' && this.level(x) > this.level(u) && x.wounds > 0);
  }

  /** Annetta: personagem seu que pode golpear corpo a corpo agora. */
  annettaTargets(p: number): Unit[] {
    return this.units(p).filter((x) => this.canAct(x) && this.meleeTargets(x).length > 0);
  }

  /** Dissolve: inimigos a até duas fileiras com item de nível menor que o de quem usa +5 (fichas não contam). */
  dissolveTargets(u: Unit): Unit[] {
    const lim = this.level(u) + 5;
    return this.foeUnits(u.owner).filter((x) => this.dist(u, x) <= 2 && x.items.some((i) => def(i.id).level < lim));
  }

  /** Prestidigitação (603.11): itens de inimigos a até uma fileira. */
  sleightTargets(u: Unit): Unit[] {
    return this.foeUnits(u.owner).filter((x) => this.dist(u, x) <= 1 && x.items.some((i) => !def(i.id).token));
  }

  /** Blade Dancer: personagens atordoados a até duas fileiras. */
  bladeDancerTargets(u: Unit): Unit[] {
    return this.units().filter((x) => x !== u && x.orient === 'stunned' && this.dist(u, x) <= 2 && !this.warded(x, u.owner));
  }

  /** Blazing Medallion: personagens seus de nível 1 ou 2, gastos (não atordoados). */
  medallionTargets(u: Unit): Unit[] {
    return this.friendUnits(u.owner).filter((x) => x !== u && x.orient === 'spent' && this.level(x) <= 2);
  }

  hodTargets(u: Unit, want: 'spent' | 'stunned'): Unit[] {
    return this.friendUnits(u.owner).filter((x) => x !== u && this.level(x) < this.level(u) && this.faction(x) === this.faction(u) && x.orient === want);
  }

  actionUsable(u: Unit, id: string): boolean {
    if (!this.reach && NV.impReady(this, u, id)) {
      this.reach = { uid: u.uid, bonus: 2 };
      try {
        return this.actionUsable(u, id);
      } finally {
        this.reach = null;
      }
    }
    const mine = this.units(u.owner);
    switch (id) {
      case '165':
        return mine.some((x) => x !== u);
      case '170':
      case '171':
        return true;
      case '263':
        return u.orient === 'ready' && this.s.players[u.owner].deck.length > 0;
      case '190':
        return this.meleeTargets(u).length > 0;
      case '194':
        return true;
      case '195':
        return true;
      case '240':
        return (this.hasClass(u, 'wizard') && this.units().some((x) => this.pos(x).r > 0)) || (this.hasClass(u, 'fighter') && this.meleeTargets(u).length > 0);
      case '247':
        return this.pos(u).r > 0;
      case '251':
        return this.meleeTargets(u).length > 0 || this.foeUnits(u.owner).some((x) => this.canAct(x) && this.meleeTargets(x).length > 0);
      case '252':
      case '210':
      case '214':
        return true;
      case '201':
        return this.rangedTargets(u).length > 0;
      case '212':
        return this.meleeTargets(u).some((t) => t.orient === 'spent');
      case '250':
        return this.meleeTargets(u).length > 0;
      case '181':
        return mine.some((x) => this.canEquip(x, 'T01'));
      case '243':
        return u.orient === 'ready' && this.dissolveTargets(u).length > 0;
      case '242':
        return u.orient === 'ready' && this.s.players[u.owner].deck.length > 0;
      case '246':
      case '255':
        return true;
      case '216':
      case '224':
        return this.rangedTargets(u).length > 0;
      case '219':
        return u.orient === 'ready' && this.darkTargets(u).length > 0;
      case '227':
      case '230':
        return u.orient === 'ready' && this.rangedTargets(u).length > 0;
      case '232':
        return mine.some((x) => !x.temp.poly);
      // Deck do Terak
      case 'TK14':
        return this.pos(u).r > 0 || def(u.id).traits.includes('Paladin') || (def(u.id).traits.includes('Barbarian') && this.meleeTargets(u).length > 0) || (def(u.id).traits.includes('Ranger') && mine.some((x) => x !== u && this.pos(x).r > 0));
      case 'TK15':
        return true;
      case 'TK17':
        return def(u.id).traits.includes('Paladin') && !(u.attached ?? []).some((c) => c.id === 'TK17');
      case 'TK18':
        return this.foeUnits(u.owner).some((x) => this.dist(u, x) <= 2) && (def(u.id).level >= 9 || this.sunsFighters(u).length >= 9 - def(u.id).level);
      // Deck do Yscar the Elder
      case 'LF09':
        return mine.some((x) => x.items.some((i) => this.isForm(i.id) && !(i.attached ?? []).some((c) => c.id === 'LF09')));
      case 'YS13':
        return mine.length > 0;
      case 'YS15':
        return this.pos(u).r === 0;
      case 'YS16':
        return u.orient === 'ready' && this.foeUnits(u.owner).some((x) => this.dist(u, x) <= 2 && !this.warded(x, u.owner));
      default:
        return NV.ACTS[id]?.usable(this, u) ?? false; // reações (177, 186, 187, 191, 198, 204, TK13, TK16, TK19, LF10, LF11, YS12, YS14) não são ordens
    }
  }

  // ------------------------------------------------------------------ execução das ordens

  /** Loki usando a ação de um item agora (+2 nos golpes à distância). */
  lokiItem = -1;

  async exec(p: number, o: OrderOpt): Promise<boolean> {
    const who = o.unitUid !== undefined ? this.unit(o.unitUid) : undefined;
    const wasReady = who?.orient === 'ready';
    const before = NV.snapshot(this);
    // Ações de itens: Dusty Shelves (+2 no golpe e na CD) e Terror of Ithan Spire (CD +5).
    const shelf = o.kind === 'item' && who ? who.items.find((i) => i.id === 'X048') : undefined;
    const dcb = who && (o.kind === 'item' || o.kind === 'ability') ? NV.dcFrom(who) + (shelf ? 2 : 0) : 0;
    this.dcBonus = { owner: p, n: dcb };
    if (shelf && who) who.temp.strikeRoll += 2;
    const loki = o.kind === 'item' && who?.id === SN.S.loki ? who : undefined;
    if (loki) {
      this.lokiItem = loki.uid;
      this.dcBonus.n += 2;
    }
    // Staff of the Storm: as magias escritas do mago Deverenian ganham +2 de CD e +2 no golpe.
    const staff = who && o.key.startsWith('cast-scribe:') && HB.staffBoost(this, who) ? who : undefined;
    if (staff) {
      this.dcBonus.n += 2;
      staff.temp.strikeRoll += 2;
    }
    let done = false;
    const prevCtx = this.actionCtx;
    const ctx = who && (o.kind === 'ability' || o.kind === 'item') ? { by: who, foe: false } : null;
    if (ctx) this.actionCtx = ctx;
    try {
      done = await this.execOrder(p, o);
      this.actionCtx = prevCtx;
      if (done && ctx?.foe) await NV.orderTargeted(this, ctx.by);
    } finally {
      this.actionCtx = prevCtx;
      this.dcBonus = { owner: -1, n: 0 };
      if (shelf && who) who.temp.strikeRoll -= 2;
      if (staff) staff.temp.strikeRoll -= 2;
      this.lokiItem = -1;
    }
    // Dusty Shelves: depois de uma Ordem de Gasto de item, gaste-o para preparar o mago.
    if (done && shelf && who && wasReady && this.inPlay(who) && who.orient === 'spent' && shelf.orient === 'ready' && who.items.includes(shelf)) {
      const c = await this.askReact(p, `${this.name(who)} usou um item. Reagir?`, [{ label: 'Dusty Shelves: preparar o mago', unitUid: who.uid }]);
      if (c === 0) {
        shelf.orient = 'spent';
        who.orient = 'ready';
        await this.emit({ t: 'orient', unit: who.uid });
      }
    }
    if (done) await NV.watch(this, before, p);
    await FX4.afterOrder(this); // Trinket of Malice: item que acabou de ir ao descarte
    // Wyvern's Flames: depois de uma ação de quem recebeu o efeito, teste de magia ou ferimento.
    if (done && who && ['attack', 'maneuver', 'equip', 'ability', 'action', 'item'].includes(o.kind)) await NV.afterOrder(this, who);
    // Sister Amanda: depois de uma Ordem de Gastar de um personagem dos Reinos Livres, prepara ele.
    if (done && who && wasReady && this.inPlay(who) && who.orient === 'spent' && ['attack', 'maneuver', 'ability', 'action'].includes(o.kind)) await this.amandaReact(who);
    return done;
  }

  async amandaReact(x: Unit): Promise<void> {
    if (this.faction(x) !== 'freekingdoms') return;
    const am = this.units(x.owner).find((a) => a.id === '093' && a !== x && a.orient === 'ready' && !a.limited.includes('amanda'));
    if (!am) return;
    const c = await this.askReact(x.owner, `${this.name(x)} fez uma Ordem de Gastar. Reagir?`, [{ label: `Sister Amanda (fica gasta): preparar ${this.name(x)}`, unitUid: am.uid }]);
    if (c !== 0) return;
    am.limited.push('amanda');
    am.orient = 'spent';
    await this.emit({ t: 'orient', unit: am.uid });
    x.orient = 'ready';
    await this.emit({ t: 'ability', unit: x.uid, text: 'Preparado!' });
    await this.emit({ t: 'orient', unit: x.uid });
  }

  async execOrder(p: number, o: OrderOpt): Promise<boolean> {
    const pl = this.s.players[p];
    const card = o.cardUid !== undefined ? pl.hand.find((c) => c.uid === o.cardUid) : undefined;
    const u = o.unitUid !== undefined ? this.unit(o.unitUid) : undefined;
    switch (o.kind) {
      case 'play':
        if (!card) return false;
        return this.playCharacter(p, card, true);
      case 'equip': {
        if (!card || !u) return false;
        pl.hand.splice(pl.hand.indexOf(card), 1);
        await NV.payEquip(this, u, card.id, def(u.id).level + (u.permLevel ?? 0) + (u.id === '046' ? 1 : 0) + (u.id === 'X173' && def(card.id).name.startsWith('Eyestalk') ? 3 : 0) + FX.equipBonus(u) + this.rankNo(u));
        if (!this.inPlay(u)) return true;
        await this.doEquip(u, card);
        return true;
      }
      case 'action':
        if (!card || !u) return false;
        if (def(card.id).type === 'dungeon') return MD.play(this, p, u, card);
        return this.doAction(p, u, card);
      case 'attack':
        if (!u) return false;
        u.orient = 'spent';
        this.log(`${this.name(u)} ataca.`);
        await this.emit({ t: 'ability', unit: u.uid, text: 'Ataque!' });
        for (let k = 0; k < this.strikes(u); k++) {
          if (!this.inPlay(u) || !this.canAct(u) || !this.meleeTargets(u).length) break;
          if (k > 0) {
            const c = await this.pickOption(p, `${this.name(u)} tem mais um golpe (ATK ${this.fmt(this.meleeBonus(u, k))}).`, ['Fazer o próximo golpe', 'Parar'], false, 'nextStrike');
            if (c !== 0) break;
          }
          await this.strike(u, { k });
        }
        await this.daucetReact(u);
        await NV.afterAttack(this, u);
        return true;
      case 'maneuver': {
        if (!u) return false;
        const { r } = this.pos(u);
        const opts: string[] = [];
        const acts: (() => Promise<boolean>)[] = [];
        // A unidade só é gasta depois que o lugar foi confirmado: cancelar na vaga não gasta nada.
        const spend = async () => {
          u.orient = 'spent';
          await this.emit({ t: 'orient', unit: u.uid });
        };
        if (r > 0) {
          opts.push('Avançar uma fileira');
          acts.push(() => this.moveUnit(u, -1, p, { cancel: true, beforePlace: spend }));
        }
        // Regra 507.5.2: se a fileira de onde ele sai ficar menor que a de trás, alguém cai
        // para a frente na hora (e quem estava gasto fica atordoado). Avisa no botão.
        const leftHere = pl.ranks[r].length - 1;
        const behind = (pl.ranks[r + 1]?.length ?? 0) + 1;
        opts.push(behind > leftHere ? 'Recuar uma fileira (fileira fica ilegal: alguém cai para a frente)' : 'Recuar uma fileira');
        acts.push(() => this.moveUnit(u, 1, p, { cancel: true, beforePlace: spend }));
        if (pl.ranks[r].length > 1) {
          opts.push('Mudar de lugar na fileira');
          acts.push(() => this.moveUnit(u, 0, p, { cancel: true, beforePlace: spend }));
        }
        const c = await this.pickOption(p, `Manobrar ${this.name(u)}`, opts, true, 'maneuver');
        if (c < 0) return false;
        return acts[c]();
      }
      case 'ability':
        if (!u) return false;
        return this.doAbility(p, u, o.key);
      case 'item': {
        if (!u) return false;
        const it = u.items.find((x) => x.uid === o.itemUid);
        if (!it) return false;
        return this.doItem(p, u, it, o.key);
      }
    }
    return false;
  }

  /** Põe um personagem da mão em jogo (jogar, Retsov, Swiftcloud): lealdade (507.1.9) e Reação de Entrada. */
  async putIntoPlay(p: number, card: Card, r: number, slot: number, noLoyalty: boolean): Promise<Unit> {
    const pl = this.s.players[p];
    const d = def(card.id);
    if (pl.hand.includes(card)) pl.hand.splice(pl.hand.indexOf(card), 1);
    else if (pl.discard.includes(card)) pl.discard.splice(pl.discard.indexOf(card), 1);
    while (pl.ranks.length <= r) pl.ranks.push([]);
    const nu = this.mkUnit(card, p);
    // The Temple of Lore só beneficia quem entra em jogo depois dele (decisão do usuário, 15/12/2026).
    if (this.temple(p)) (nu.perm ??= []).push('temple');
    pl.ranks[r].splice(slot, 0, nu);
    this.log(`${pl.name} põe ${d.name} em jogo.`);
    // 507.1.9: personagem de outra facção que a do Warlord entra atordoado (Mercenários nunca).
    // Commander Retsov: os Dragões dele não sofrem a penalidade.
    const wf = def(deckByKey(pl.deckKey).warlord);
    const retsov = this.units(p).some((x) => x.id === '106' && x.warlord) && d.traits.includes('Dragon');
    if (!noLoyalty && !retsov && !NV.noLoyalty(this, p, card.id) && !SN.noLoyalty(deckByKey(pl.deckKey).warlord, card.id) && !sharesFaction(d, wf) && !isFaction(d, 'mercenary')) {
      nu.orient = 'stunned';
      this.log(`${d.name} é de outra facção e entra atordoado (lealdade).`);
    }
    await this.emit({ t: 'play', player: p, uid: nu.uid, id: nu.id });
    // Albrecht Novice, Reação de Entrada: adjacentes ganham +2 de ATK e CA neste turno.
    if (nu.id === '074' && this.canAct(nu)) {
      for (const x of this.adjacent(nu)) {
        x.temp.atk += 2;
        x.temp.ac += 2;
        await this.emit({ t: 'ability', unit: x.uid, text: '+2 ATK e CA' });
      }
    }
    // Adept Rey, Reação de Entrada: golpe extra (base +1) ao atacar neste turno.
    if (nu.id === 'TK04' && this.canAct(nu)) {
      nu.limited.push('rey');
      await this.emit({ t: 'ability', unit: nu.uid, text: 'Golpe extra +1 neste turno' });
    }
    // Tresven, Reação de Entrada: golpe à distância de +4 só contra personagem gasto.
    if (nu.id === '068' && this.canAct(nu) && this.rangedTargets(nu).some((x) => x.orient === 'spent')) {
      const c = await this.askReact(p, `${d.name} entrou. Reagir?`, [{ label: 'Tresven: golpe à distância +4 num personagem gasto', unitUid: nu.uid }]);
      if (c === 0) await this.strike(nu, { ranged: true, base: 4, filter: (x) => x.orient === 'spent' });
    }
    // Veera and Bones, Reação de Entrada: cada oponente descarta uma carta.
    if (nu.id === '071' && this.canAct(nu) && this.foes(p).some((q) => this.s.players[q].hand.length)) {
      await this.emit({ t: 'ability', unit: nu.uid, text: 'Oponente descarta' });
      await this.opponentDiscards(p, 'Veera and Bones', true);
    }
    await NV.onEnter(this, nu);
    if (this.inPlay(nu)) await SN.onEnter(this, nu);
    await this.checkDeaths();
    await MD.afterEnter(this, nu);
    return nu;
  }

  /** Retsov: personagens da mão de nível até o dele que cabem ao lado dele (fileira continua legal). */
  retsovCands(u: Unit): Card[] {
    const pl = this.s.players[u.owner];
    const { r } = this.pos(u);
    if (r > 0 && pl.ranks[r].length + 1 > pl.ranks[r - 1].length) return [];
    if (pl.hand.length < 2) return [];
    return pl.hand.filter((c) => {
      const d = def(c.id);
      return d.type === 'character' && d.level <= this.level(u) && !(d.unique && this.units(u.owner).some((x) => x.id === c.id));
    });
  }

  /** Swiftcloud: personagens da mão que podem entrar (Mercenário pode entrar uma fileira à frente). */
  swiftCands(p: number): Card[] {
    return this.s.players[p].hand.filter((c) => {
      const d = def(c.id);
      if (d.type !== 'character') return false;
      if (this.canPlayChar(p, c.id)) return true;
      return d.faction === 'mercenary' && this.rankOpen(p, Math.max(0, (d.entersAs ?? d.level) - 2)) && !(d.unique && this.units(p).some((x) => x.id === c.id));
    });
  }

  /** Cabe mais um personagem na fileira r sem deixá-la ilegal? */
  rankOpen(p: number, r: number): boolean {
    if (r === 0) return true;
    const ranks = this.s.players[p].ranks;
    return (ranks[r]?.length ?? 0) + 1 <= (ranks[r - 1]?.length ?? 0);
  }

  fmt(n: number): string {
    return (n >= 0 ? '+' : '') + n;
  }

  async doEquip(u: Unit, card: Card): Promise<void> {
    const pl = this.s.players[u.owner];
    const it = def(card.id);
    const locs = it.traits.filter((t) => EQUIP_LOCATIONS.includes(t));
    for (const ex of [...u.items]) {
      const exLocs = def(ex.id).traits.filter((t) => EQUIP_LOCATIONS.includes(t));
      if (!exLocs.some((l) => locs.includes(l))) continue;
      const weapons = u.items.filter((x) => def(x.id).traits.includes('Weapon')).length;
      const shield = u.items.some((x) => def(x.id).traits.includes('Shield'));
      if (this.dualWield(u, card.id) && locs.includes('Weapon') && !locs.includes('Shield') && exLocs.includes('Weapon') && !exLocs.includes('Shield') && weapons === 1 && !shield) continue;
      u.items.splice(u.items.indexOf(ex), 1);
      this.discardItem(u.owner, ex);
      this.log(`${this.name(ex)} é destruído (mesmo lugar de equipamento).`);
    }
    const ni: Item = { uid: card.uid, id: card.id, orient: 'ready' };
    if (it.charges) ni.charges = it.charges;
    u.items.push(ni);
    this.log(`${this.name(u)} equipa ${it.name}.`);
    await this.emit({ t: 'equip', player: u.owner, uid: card.uid, id: card.id, unit: u.uid });
    if (this.isForm(card.id)) {
      // Forma de Licantropo: descarta todos os outros itens. Heart of the Beast guarda as Formas que já estavam.
      let keepForms = false;
      const hb = pl.hand.find((c) => c.id === 'LF10');
      if (hb && this.canPerform(u, 'LF10') && u.items.some((x) => x !== ni && this.isForm(x.id))) {
        const c = await this.askReact(u.owner, `${this.name(u)} equipou ${it.name}. Reagir?`, [{ label: 'Heart of the Beast: não descartar a Forma atual', cardUid: hb.uid, unitUid: u.uid }]);
        if (c === 0) {
          keepForms = true;
          await this.withActionCard(u.owner, u, hb, async () => {
            await this.emit({ t: 'ability', unit: u.uid, text: 'Coração da Fera' });
          });
        }
      }
      for (const ex of [...u.items]) {
        if (ex === ni || (keepForms && this.isForm(ex.id))) continue;
        u.items.splice(u.items.indexOf(ex), 1);
        this.discardItem(u.owner, ex);
        this.log(`${this.name(ex)} é descartado (Forma de Licantropo).`);
      }
      await this.emit({ t: 'sync' });
    }
    await this.checkDeaths();
    await FX3.afterEquip(this, u);
  }

  /** Coloca a carta de ação na zona de ação, executa e descarta. */
  async withActionCard(p: number, u: Unit, card: Card, body: () => Promise<void>): Promise<void> {
    const pl = this.s.players[p];
    // De onde vem a carta: da mão (normal), escrita no personagem (Escriba) ou do descarte (Lord Barrow: depois é banida).
    const from = this.castFrom;
    this.castFrom = 'hand';
    this.spellCanceled = false;
    const i = pl.hand.indexOf(card);
    if (i >= 0) pl.hand.splice(i, 1);
    if (u.scribed?.includes(card)) u.scribed.splice(u.scribed.indexOf(card), 1);
    const j = pl.discard.indexOf(card);
    if (j >= 0) pl.discard.splice(j, 1);
    const fromScribe = i < 0 && j < 0;
    await NV.payPerform(this, u, card.id, def(u.id).level + (u.permLevel ?? 0));
    this.s.actionZone = { owner: p, id: card.id, uid: card.uid, by: u.uid };
    this.log(`${this.name(u)} usa ${this.name(card)}.`);
    await this.emit({ t: 'action', player: p, uid: card.uid, id: card.id, by: u.uid });
    const snap = this.blessingSnap(u);
    try {
      // Counterspell, Thwarted e Exhaustion do oponente podem cancelar a ação.
      if (!(p === this.s.active && (await NV.counterAction(this, p, u, card)))) {
        // Aura of Protection (X379, X380, X422) e Retribution (X420): reação a ações que miram personagens.
        // Verifica personagens dos oponentes que poderiam ser alvo.
        let canceled = false;
        for (const q of this.foes(p)) {
          const protectedUnits = NV.hasAuraOfProtection(this, q);
          for (const target of protectedUnits) {
            if (await NV.auraOfProtection(this, target, card, u)) {
              canceled = true;
              break;
            }
          }
          if (canceled) break;
        }
        if (!canceled) await body();
      }
      await this.blessingReact(p, u, snap);
    } finally {
      // Cartas que devem ser banidas após o uso (não vão para o descarte)
      const banishAfterUse = ['X097']; // Mana Shield: "Remove Mana Shield from the game after you play it"
      const isBanishCard = banishAfterUse.includes(card.id);
      if (from === 'discard') {
        // Cartas que vêm do descarte (ex.: Lord Barrow) são banidas imediatamente
        this.removeCard(p, card);
      } else if (isBanishCard) {
        // Cartas que devem ser banidas após o uso (ex.: Mana Shield) vão para o descarte primeiro
        // A remoção real acontece após afterSpell para permitir scribe
        pl.discard.push(card);
        card.banishAfterUse = true;
      } else {
        pl.discard.push(card);
        await NV.afterCardEntersDiscard(this, p, [card]);
      }
      this.s.actionZone = null;
      await this.emit({ t: 'actionDone', player: p, uid: card.uid });
    }
    if (this.isSpell(card.id) && this.inPlay(u)) {
      await this.afterCast(u);
      if (this.inPlay(u)) await NV.afterSpell(this, u, card, fromScribe || from === 'discard');
      // Banir após afterSpell para permitir scribe (ex.: Avatar of Magic)
      if (card.banishAfterUse) {
        this.removeCard(p, card);
        card.banishAfterUse = false;
      }
    }
    await this.ghostBog(u);
  }

  /** The Cardinals' Blessing: bônus de ATK/CA dos outros antes da ação. */
  blessingSnap(u: Unit): Map<number, [number, number, number]> | null {
    if (!u.items.some((i) => i.id === 'YS11' && (i.charges ?? 0) > 0)) return null;
    return new Map(this.units().filter((x) => x !== u).map((x) => [x.uid, [x.temp.atk, x.temp.ac, x.temp.chosen ?? 0]]));
  }

  /** The Cardinals' Blessing: a ação deu bônus a outro personagem: tire uma Carga e aumente o bônus em +5. */
  async blessingReact(p: number, u: Unit, snap: Map<number, [number, number, number]> | null): Promise<void> {
    const it = u.items.find((i) => i.id === 'YS11' && (i.charges ?? 0) > 0);
    if (!snap || !it || !this.inPlay(u)) return;
    const got = this.units().filter((x) => { const b = snap.get(x.uid); return x !== u && b && (x.temp.atk > b[0] || x.temp.ac > b[1] || (x.temp.chosen ?? 0) > b[2]); });
    if (!got.length) return;
    const c = await this.askReact(p, `${this.name(u)} deu um bônus. Reagir?`, [{ label: `The Cardinals' Blessing (${it.charges} carga(s)): +5 no bônus`, unitUid: u.uid }]);
    if (c !== 0) return;
    it.charges = (it.charges ?? 1) - 1;
    for (const x of got) {
      const b = snap.get(x.uid)!;
      if (x.temp.atk > b[0]) x.temp.atk += 5;
      if (x.temp.ac > b[1]) x.temp.ac += 5;
      if ((x.temp.chosen ?? 0) > b[2]) x.temp.chosen! += 5;
      await this.emit({ t: 'ability', unit: x.uid, text: 'Bênção: +5' });
    }
  }

  /** Ghost Bog, Reação de Gastar: depois que um personagem inimigo fizer uma ação, gaste esse personagem. */
  async ghostBog(u: Unit): Promise<void> {
    if (!this.inPlay(u) || u.orient !== 'ready') return;
    const gb = this.foeUnits(u.owner).find((x) => x.id === 'YS04' && this.isReady(x) && this.canAct(x));
    if (!gb) return;
    const c = await this.askReact(gb.owner, `${this.name(u)} fez uma ação. Reagir?`, [{ label: `Ghost Bog (fica gasto): gastar ${this.name(u)}`, unitUid: gb.uid }]);
    if (c !== 0) return;
    gb.orient = 'spent';
    u.orient = 'spent';
    await this.emit({ t: 'orient', unit: gb.uid });
    await this.emit({ t: 'orient', unit: u.uid });
  }

  /** Reações depois que um personagem lança uma magia: Lord Barrow, Kaballite Regalia, Lord's Assailant. */
  async afterCast(u: Unit): Promise<void> {
    const p = u.owner;
    if (u.id === '061' && this.canAct(u) && this.rangedTargets(u).length) {
      const c = await this.askReact(p, `${this.name(u)} lançou uma magia. Reagir?`, [{ label: 'Lord Barrow: golpe à distância de +0', unitUid: u.uid }]);
      if (c === 0) await this.strike(u, { ranged: true, base: 0 });
    }
    const reg = u.items.find((i) => i.id === '325' && i.orient === 'ready');
    if (reg && this.inPlay(u) && this.canAct(u)) {
      const cands = this.foeUnits(p).filter((x) => this.dist(u, x) <= 2 && !this.warded(x, p));
      if (cands.length) {
        const c = await this.askReact(p, `${this.name(u)} lançou uma magia. Reagir?`, [{ label: `Kaballite Regalia: teste de vontade CD ${5 + this.skill(u)} ou o alvo fica gasto e sofre um ferimento`, unitUid: u.uid }]);
        if (c === 0) {
          const t = await this.pickUnit(p, cands, 'Kaballite Regalia: escolha o alvo', 'strike', { auto: true });
          if (t) {
            reg.orient = 'spent';
            await this.emit({ t: 'orient', unit: u.uid });
            if (!(await this.avenger(t)) && !(await this.save(t, 5 + this.skill(u), 'Teste de vontade (Kaballite Regalia)')) && this.inPlay(t)) {
              t.orient = t.orient === 'stunned' ? 'stunned' : 'spent';
              await this.emit({ t: 'orient', unit: t.uid });
              await this.applyWounds(t, 1, u);
            }
          }
        }
      }
    }
    if (this.inPlay(u) && this.hasClass(u, 'wizard')) {
      for (const x of this.units(p).filter((y) => y.id === '062' && this.canAct(y))) {
        if (!this.inPlay(x)) continue;
        const c = await this.askReact(p, `Um mago seu lançou uma magia. Reagir?`, [{ label: `${this.name(x)}: viajar`, unitUid: x.uid }]);
        if (c === 0) await this.journey(x, p, "Lord's Assailant");
      }
    }
  }

  /** Avenger, Reação: alvo de magia rola um dado; par cancela a magia. */
  /** Resistência a Magia (603.4), Reação Limitada: depois de ser alvo de uma magia, teste CD 20 (d20 + perícia + bônus do feat) cancela a magia. */
  async magicResistance(t: Unit): Promise<boolean> {
    const b = NV.mrBonus(t);
    if (b === null || !this.inPlay(t) || !this.canAct(t) || t.limited.includes('mr')) return false;
    const c = await this.askReact(t.owner, `${this.name(t)} é alvo de uma magia. Reagir?`, [{ label: `Resistência a Magia +${b}: teste CD 20 para cancelar a magia`, unitUid: t.uid }]);
    if (c !== 0) return false;
    t.limited.push('mr');
    const n = this.d20();
    const bonus = this.skill(t) + b;
    const ok = n !== 1 && (n === 20 || n + bonus >= 20);
    await this.emit({ t: 'roll', unit: t.uid, dice: [n], kept: n, bonus, total: n + bonus, vs: 20, label: 'Teste de Resistência a Magia', ok });
    if (ok) {
      this.spellCanceled = true;
      await this.say(`${this.name(t)} resiste e cancela a magia.`, t.owner);
    }
    return ok;
  }

  async avenger(t: Unit): Promise<boolean> {
    if (await this.magicResistance(t)) return true;
    if (!this.inPlay(t) || !this.canAct(t) || !t.items.some((i) => i.id === 'A2040')) return false;
    const c = await this.askReact(t.owner, `${this.name(t)} é alvo de uma magia. Reagir?`, [{ label: 'Avenger: rolar um dado (par cancela a magia)', unitUid: t.uid }]);
    if (c !== 0) return false;
    const n = this.d20();
    const ok = n % 2 === 0;
    await this.emit({ t: 'roll', unit: t.uid, dice: [n], kept: n, bonus: 0, total: n, vs: null, label: 'Avenger: par cancela a magia', ok });
    if (ok) {
      this.spellCanceled = true;
      await this.say(`Avenger cancela a magia contra ${this.name(t)}.`, t.owner);
    }
    return ok;
  }

  /** Aura of Protection, Reação: o clérigo alvo de uma ação inimiga que não produz golpe cancela a ação. */
  async auraOfProtection(t: Unit, by: number, actor?: Unit, strikeAction = false): Promise<boolean> {
    const q = t.owner;
    if (q === by || !this.inPlay(t)) return false;
    if (!strikeAction && (await NV.onTargetedByAction(this, t, by, actor))) {
      this.spellCanceled = true;
      return true;
    }
    // Resistência a Magia: só vale contra magia (ação em curso de quem está lançando uma).
    if (!strikeAction && actor && this.casting === actor.uid && (await this.magicResistance(t))) return true;
    // Prey on the Hunter: ladino alvo de uma ação que não produz golpe cancela a ação
    // (a parte de "fazer a ação cancelada" não está no jogo).
    const prey = this.s.players[q].hand.find((c) => c.id === 'YS14');
    if (prey && !strikeAction && this.hasClass(t, 'rogue') && this.canPerform(t, 'YS14')) {
      const c = await this.askReact(q, `${this.name(t)} é alvo de uma ação. Reagir?`, [{ label: 'Prey on the Hunter: cancelar a ação', cardUid: prey.uid, unitUid: t.uid }]);
      if (c === 0) {
        await this.withActionCard(q, t, prey, async () => {
          await this.emit({ t: 'ability', unit: t.uid, text: 'Ação cancelada' });
        });
        this.spellCanceled = true;
        return true;
      }
    }
    // Anticipate: depois de ser alvo de uma ação, golpe corpo a corpo em quem fez.
    if (actor) await this.anticipate(t, actor);
    if (!this.inPlay(t) || !this.hasClass(t, 'cleric')) return false;
    const card = this.s.players[q].hand.find((c) => c.id === 'TK13');
    if (!card || !this.canPerform(t, 'TK13')) return false;
    const c = await this.askReact(q, `${this.name(t)} é alvo de uma ação. Reagir?`, [{ label: 'Aura of Protection: cancelar a ação', cardUid: card.uid, unitUid: t.uid }]);
    if (c !== 0) return false;
    await this.withActionCard(q, t, card, async () => {
      await this.emit({ t: 'ability', unit: t.uid, text: 'Ação cancelada' });
    });
    this.spellCanceled = true;
    return true;
  }

  /** Anticipate: o ladino alvo de um golpe ou ação de um personagem faz um golpe corpo a corpo contra ele. */
  async anticipate(t: Unit, a: Unit): Promise<void> {
    const q = t.owner;
    if (q === a.owner || !this.inPlay(t) || !this.inPlay(a) || !this.hasClass(t, 'rogue') || this.dist(t, a) > 1) return;
    const card = this.s.players[q].hand.find((c) => c.id === 'YS12');
    if (!card || !this.canPerform(t, 'YS12')) return;
    const c = await this.askReact(q, `${this.name(a)} mira ${this.name(t)}. Reagir?`, [{ label: `Anticipate: golpear ${this.name(a)} antes`, cardUid: card.uid, unitUid: t.uid }]);
    if (c !== 0) return;
    await this.withActionCard(q, t, card, async () => {
      await this.strike(t, { target: a, noRedirect: true });
    });
  }

  /** Magia que Lord Barrow pode lançar do descarte (mago, nível 1 ou 2). */
  barrowCastable(id: string): boolean {
    const d = def(id);
    return d.type === 'action' && d.classes.includes('wizard') && d.level <= 2;
  }

  /** Callow Rowan: personagens da mão e a fileira onde podem entrar (a de sempre ou uma à frente). */
  callowCands(p: number): { card: Card; r: number }[] {
    const out: { card: Card; r: number }[] = [];
    const seen = new Set<string>();
    for (const c of this.s.players[p].hand) {
      const d = def(c.id);
      if (d.type !== 'character' || d.warlord || (d.unique && this.units(p).some((x) => x.id === c.id))) continue;
      const r0 = (d.entersAs ?? d.level) - 1;
      for (const r of [r0, r0 - 1]) {
        if (r < 0 || !this.rankOpen(p, r) || seen.has(c.id + ':' + r)) continue;
        seen.add(c.id + ':' + r);
        out.push({ card: c, r });
      }
    }
    return out;
  }

  /** Darkflame Bolts: inimigos a até duas fileiras. */
  darkTargets(u: Unit): Unit[] {
    return this.foeUnits(u.owner).filter((x) => this.dist(u, x) <= 2 && !this.warded(x, u.owner));
  }

  /** Cada oponente descarta uma carta da mão, à escolha dele (Veera and Bones). */
  async opponentDiscards(p: number, who: string, each = false): Promise<void> {
    const targets = each ? this.foes(p) : [await this.chooseFoe(p, `${who}: qual oponente descarta?`, (q) => this.s.players[q].hand.length > 0)];
    for (const q of targets) {
    if (q < 0) continue;
    const pl = this.s.players[q];
    if (!pl.hand.length) continue;
    const k = pl.hand.length > 1 ? await this.pickOption(q, `${who}: escolha uma carta para descartar`, pl.hand.map((c) => this.name(c)), false, 'forcedDiscard') : 0;
    const [c] = pl.hand.splice(Math.max(0, Math.min(pl.hand.length - 1, k)), 1);
    pl.discard.push(c);
    this.log(`${pl.name} descarta ${this.name(c)}.`);
    await this.emit({ t: 'sync' });
    await NV.afterHandDiscard(this, q, [c], true);
    }
  }

  /** Personagens do descarte que podem entrar em jogo agora (Grave Exchange). */
  discardChars(p: number): Card[] {
    const seen = new Set<string>();
    return this.s.players[p].discard.filter((c) => {
      const d = def(c.id);
      if (d.type !== 'character' || d.warlord || seen.has(c.id) || !this.canPlayChar(p, c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }

  /** Põe em jogo um personagem do descarte, na fileira de entrada dele. */
  async putFromDiscard(p: number, who: string): Promise<void> {
    const cs = this.discardChars(p);
    if (!cs.length) return;
    const k = cs.length > 1 ? await this.pickOption(p, `${who}: qual personagem do descarte entra em jogo?`, cs.map((c) => `${this.name(c)} (nível ${def(c.id).level})`), false, 'fromDiscard') : 0;
    const c = cs[Math.max(0, k)];
    const d = def(c.id);
    const r = (d.entersAs ?? d.level) - 1;
    while (this.s.players[p].ranks.length <= r) this.s.players[p].ranks.push([]);
    const slot = await this.pickSlot(p, p, r);
    await this.putIntoPlay(p, c, r, Math.max(0, slot), false);
  }

  async doAction(p: number, u: Unit, card: Card): Promise<boolean> {
    const bonus = await NV.beforeCast(this, u, card.id);
    const was = { casting: this.casting, reach: this.reach, castId: this.castId };
    this.casting = this.isSpell(card.id) ? u.uid : this.casting;
    if (this.isSpell(card.id)) this.castId = card.id;
    if (bonus) this.reach = { uid: u.uid, bonus };
    const prev = this.actionCtx;
    const ctx = { by: u, foe: false };
    this.actionCtx = ctx;
    // Yavlo the Kindled: +3 nos golpes e nas CDs das magias de Fogo.
    const yav = HB.yavloBoost(this, u, card.id);
    const wasReady = u.orient === 'ready';
    if (yav) {
      if (this.dcBonus.owner < 0) this.dcBonus.owner = p;
      this.dcBonus.n += 3;
      u.temp.strikeRoll += 3;
    }
    try {
      let ok: boolean;
      try {
        ok = await this.resolveAction(p, u, card);
      } finally {
        if (yav) {
          this.dcBonus.n -= 3;
          u.temp.strikeRoll -= 3;
        }
      }
      await HB.afterFireCost(this, u, card.id, wasReady);
      this.actionCtx = prev;
      if (ok) await NV.afterAction(this, card, u, ctx.foe);
      return ok;
    } finally {
      this.actionCtx = prev;
      this.casting = was.casting;
      this.castId = was.castId;
      this.reach = was.reach;
    }
  }

  async resolveAction(p: number, u: Unit, card: Card): Promise<boolean> {
    const id = card.id;
    if (NV.ACTS[id]) return NV.ACTS[id].run(this, p, u, card);
    const lvl = this.level(u);
    switch (id) {
      // ---------- deck do Yscar the Elder ----------
      case 'LF09': {
        // Rabid Bite, Ordem: anexar a uma Forma de Licantropo.
        const hosts = this.friendUnits(p).filter((x) => x.items.some((i) => this.isForm(i.id) && !(i.attached ?? []).some((c) => c.id === 'LF09')));
        const h = await this.pickUnit(p, hosts, 'Rabid Bite: anexar à Forma de quem?', 'buff', { cancel: true, actor: u.uid });
        if (!h) return false;
        const form = h.items.find((i) => this.isForm(i.id) && !(i.attached ?? []).some((c) => c.id === 'LF09'))!;
        await this.withActionCard(p, u, card, async () => {
          await this.emit({ t: 'ability', unit: h.uid, text: `Rabid Bite anexada à ${this.name(form)}` });
        });
        const pl = this.s.players[p];
        const k = pl.discard.indexOf(card);
        if (k >= 0 && h.items.includes(form)) {
          pl.discard.splice(k, 1);
          (form.attached ??= []).push({ uid: card.uid, id: card.id, owner: p });
          await this.emit({ t: 'sync' });
        }
        return true;
      }
      case 'YS13': {
        const t = await this.pickUnit(p, this.friendUnits(p), 'Chosen: quem ganha +4 de ATK e +1 ferimento contra o alinhamento oposto?', 'buff', { cancel: true, actor: u.uid });
        if (!t) return false;
        await this.withActionCard(p, u, card, async () => {
          t.temp.chosen = (t.temp.chosen ?? 0) + 4;
          const al = def(u.id).align;
          if (al) t.temp.chosenAlign = al;
          await this.emit({ t: 'ability', unit: t.uid, text: 'Escolhido: +4 ATK' });
        });
        return true;
      }
      case 'YS15':
        // Reconnaissance: entrar na primeira fileira inimiga não existe neste jogo; fica a Furtividade +3.
        await this.withActionCard(p, u, card, async () => {
          u.temp.stealth += 3;
          await this.emit({ t: 'ability', unit: u.uid, text: 'Furtividade +3' });
        });
        return true;
      case 'YS16': {
        const cands = this.foeUnits(p).filter((x) => this.dist(u, x) <= 2 && !this.warded(x, p));
        const t = await this.pickUnit(p, cands, 'Threaten: quem é ameaçado?', 'strike', { cancel: true, actor: u.uid });
        if (!t) return false;
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        await this.withActionCard(p, u, card, async () => {
          if (!this.inPlay(t) || (await this.auraOfProtection(t, p, u))) return;
          const ok = await this.save(t, 20, 'Teste de destreza (Threaten)');
          if (!ok && !SN.firm(t) && this.inPlay(t) && t.orient === 'ready') {
            t.orient = 'spent';
            await this.emit({ t: 'orient', unit: t.uid });
          }
          if (!this.inPlay(u)) return;
          const n = this.d20();
          const b = this.skill(u) + u.temp.stealth + (def(u.id).stealth ?? 0) + (u.permFeat?.stealth ?? 0) + u.items.reduce((v, i) => v + (def(i.id).stealth ?? 0), 0);
          const sok = n !== 1 && (n === 20 || n + b >= 20);
          await this.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: 20, label: 'Teste de Furtividade (Threaten)', ok: sok });
          if (sok && u.orient === 'spent') {
            u.orient = 'ready';
            await this.emit({ t: 'orient', unit: u.uid });
          }
        });
        return true;
      }
      // ---------- deck do Terak ----------
      case 'TK14': {
        const pal = def(u.id).traits.includes('Paladin');
        const barb = def(u.id).traits.includes('Barbarian');
        const ranger = def(u.id).traits.includes('Ranger');
        await this.withActionCard(p, u, card, async () => {
          if (this.pos(u).r > 0) await this.moveUnit(u, -1, p);
          if (!this.inPlay(u)) return;
          if (pal) {
            u.limited.push('aura-cc');
            await this.emit({ t: 'ability', unit: u.uid, text: 'Fileira +3 ATK e CA' });
          }
          if (barb && this.meleeTargets(u).length) {
            const c = await this.pickOption(p, 'Close Combat: fazer um golpe corpo a corpo de +4?', ['Golpear', 'Não'], false, 'closeCombat');
            if (c === 0) await this.strike(u, { base: 4 });
          }
          // Patrulheiro (Ranger): pode fazer outro personagem do exército avançar uma fileira.
          if (ranger && this.inPlay(u)) {
            const others = this.units(p).filter((x) => x !== u && this.pos(x).r > 0);
            const t = others.length ? await this.pickUnit(p, others, 'Close Combat (Patrulheiro): quem avança uma fileira?', 'move', { skip: 'Ninguém', actor: u.uid }) : null;
            if (t) await this.moveUnit(t, -1, p);
          }
        });
        return true;
      }
      case 'TK15': {
        const pal = def(u.id).traits.includes('Paladin');
        const foes = this.foeUnits(p).filter((x) => this.dist(u, x) <= 1 && !this.warded(x, p));
        const opts = ['+3 de ATK e CA para a fileira dele até o fim do turno'];
        if (pal && foes.length) opts.push('Marcar um inimigo a até uma fileira: seus golpes corpo a corpo contra ele causam +1 ferimento');
        const c = opts.length > 1 ? await this.pickOption(p, 'Code of Chivalry: qual ordem?', opts, true, 'chivalry') : 0;
        if (c < 0) return false;
        let t: Unit | null = null;
        if (c === 1) {
          t = await this.pickUnit(p, foes, 'Code of Chivalry: escolha o inimigo', 'strike', { cancel: true, actor: u.uid });
          if (!t) return false;
        }
        await this.withActionCard(p, u, card, async () => {
          if (c === 0) {
            u.limited.push('aura-chiv');
            await this.emit({ t: 'ability', unit: u.uid, text: 'Fileira +3 ATK e CA' });
          } else if (t && this.inPlay(t) && !(await this.auraOfProtection(t, p))) {
            t.limited.push('chiv' + p);
            await this.emit({ t: 'ability', unit: t.uid, text: '+1 ferimento contra ele' });
          }
        });
        return true;
      }
      case 'TK17': {
        await this.withActionCard(p, u, card, async () => {
          await this.emit({ t: 'ability', unit: u.uid, text: 'Lay Hands anexada' });
        });
        // A carta fica anexada ao Paladino em vez de ir para o descarte.
        const pl = this.s.players[p];
        const k = pl.discard.indexOf(card);
        if (k >= 0 && this.inPlay(u)) {
          pl.discard.splice(k, 1);
          (u.attached ??= []).push(card);
          await this.emit({ t: 'sync' });
        }
        return true;
      }
      case 'TK18': {
        const need = Math.max(0, 9 - def(u.id).level);
        const pool = this.sunsFighters(u);
        if (pool.length < need) return false;
        const spent: Unit[] = [];
        for (let k = 0; k < need; k++) {
          const left = pool.filter((x) => !spent.includes(x));
          const x = await this.pickUnit(p, left, `Secrets of the Suns: gaste um guerreiro (${k + 1} de ${need})`, 'spendCost', { cancel: k === 0, auto: left.length === need - k });
          if (!x) return false;
          spent.push(x);
        }
        for (const x of spent.filter((y) => !SN.firm(y))) {
          x.orient = 'spent';
          await this.emit({ t: 'orient', unit: x.uid });
        }
        await this.withActionCard(p, u, card, async () => {
          for (const t of this.foeUnits(p).filter((x) => this.dist(u, x) <= 2)) {
            if (!this.inPlay(u) || !this.canAct(u)) break;
            if (this.inPlay(t)) await this.strike(u, { target: t, base: 6 });
          }
        });
        return true;
      }
      case '165': {
        const t = await this.pickUnit(p, this.friendUnits(p).filter((x) => x !== u), 'Divine Respite: escolha outro personagem seu', 'ready', { cancel: true });
        if (!t) return false;
        await this.withActionCard(p, u, card, async () => {
          const n = this.d20();
          await this.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: 0, total: n, vs: null, label: 'Rolagem de Divine Respite', ok: null });
          if (!this.inPlay(t)) return;
          if (n <= 9) {
            if (t.orient === 'stunned') t.orient = 'spent';
          } else {
            t.orient = 'ready';
            if (n === 20) {
              t.temp.atk += 4;
              t.temp.ac += 4;
            }
          }
          await this.emit({ t: 'orient', unit: t.uid });
        });
        return true;
      }
      case '170': {
        const t = await this.pickUnit(p, this.units().filter((x) => !this.warded(x, p)), `Gift From Above: quem ganha +${lvl} de ATK e CA?`, 'buff', { cancel: true });
        if (!t) return false;
        await this.withActionCard(p, u, card, async () => {
          t.temp.atk += lvl;
          t.temp.ac += lvl;
          await this.emit({ t: 'ability', unit: t.uid, text: `+${lvl} ATK e CA` });
        });
        return true;
      }
      case '171': {
        const t = await this.pickUnit(p, this.units().filter((x) => !this.warded(x, p)), 'Holy Might: escolha um personagem', 'heal', { cancel: true });
        if (!t) return false;
        const c = await this.pickOption(p, 'Holy Might: o que ele ganha?', ['+3 de ATK', '+3 de CA'], true, 'holy');
        if (c < 0) return false;
        await this.withActionCard(p, u, card, async () => {
          if (c === 0) t.temp.atk += 3;
          else t.temp.ac += 3;
          await this.heal(t);
          await this.emit({ t: 'ability', unit: t.uid, text: c === 0 ? '+3 ATK' : '+3 CA' });
        });
        return true;
      }
      case '263': {
        if (u.orient !== 'ready') return false;
        await this.withActionCard(p, u, card, async () => {
          u.orient = 'spent';
          await this.emit({ t: 'orient', unit: u.uid });
          if (await this.curseOfGreed(u)) return;
          await this.wellSupplied(p);
        });
        return true;
      }
      case '190':
        await this.withActionCard(p, u, card, () => this.strike(u, { vsHigher: true }));
        return true;
      case '194':
        await this.withActionCard(p, u, card, async () => {
          const n = this.d20();
          await this.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: 0, total: n, vs: null, label: 'Rolagem de Prime Positioning', ok: null });
          if (n >= 10) u.temp.atk += 5;
          await this.moveUnit(u, -1, p);
          if (n === 20 && this.inPlay(u)) await this.strike(u, { base: 15 });
        });
        return true;
      case '195':
        await this.withActionCard(p, u, card, async () => {
          u.temp.atk += 2;
          u.temp.trueStrike = true;
          await this.emit({ t: 'ability', unit: u.uid, text: '+2 ATK, Golpe Certeiro' });
        });
        return true;
      case '240': {
        const wiz = this.hasClass(u, 'wizard');
        const fig = this.hasClass(u, 'fighter');
        let t: Unit | null = null;
        if (wiz) {
          const cands = this.units().filter((x) => this.pos(x).r > 0 && !this.warded(x, p));
          t = await this.pickUnit(p, cands, 'Arcane Approach: quem avança uma fileira?', 'move', { cancel: !fig, skip: fig ? 'Não mover ninguém' : undefined });
          if (!t && !fig) return false;
        }
        await this.withActionCard(p, u, card, async () => {
          if (t && this.inPlay(t)) await this.moveUnit(t, -1, p);
          if (fig && this.inPlay(u)) await this.strike(u, { base: 3 });
        });
        return true;
      }
      case '247':
        await this.withActionCard(p, u, card, () => this.moveUnit(u, -1, p).then(() => undefined));
        return true;
      case '251':
        await this.withActionCard(p, u, card, async () => {
          for (const q of this.foes(p)) {
          const cands = this.units(q).filter((x) => this.canAct(x) && this.meleeTargets(x).length > 0);
          const t = await this.pickUnit(q, cands, 'Another Tavern Brawl: escolha um personagem seu para golpear', 'generic', { auto: true });
          if (t) await this.strike(t, { chooser: q });
          }
          if (this.inPlay(u)) await this.strike(u, {});
        });
        return true;
      case '252':
        await this.withActionCard(p, u, card, async () => {
          const n = this.foeUnits(p).filter((x) => this.dist(u, x) <= 1).length;
          u.temp.atk += n;
          u.temp.ac += n;
          if (n >= 5) u.temp.ward = true;
          await this.emit({ t: 'ability', unit: u.uid, text: `+${n} ATK e CA${n >= 5 ? ', Proteção' : ''}` });
        });
        return true;
      case '201':
        await this.withActionCard(p, u, card, () =>
          this.strike(u, {
            ranged: true,
            base: 4,
            noWounds: true,
            onHit: async (t) => {
              t.orient = t.orient === 'stunned' ? 'stunned' : 'spent';
              await this.emit({ t: 'orient', unit: t.uid });
              if (this.pos(t).r > 0) await this.moveUnit(t, -1, p);
            },
          }),
        );
        return true;
      case '210':
        await this.withActionCard(p, u, card, async () => {
          const n = this.d20();
          await this.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: 0, total: n, vs: null, label: 'Rolagem de Rapid Dash', ok: null });
          if (n === 20) {
            // Simplificação: vai para a sua primeira fileira (entrar na formação inimiga não está no jogo).
            const r = this.pos(u).r;
            if (r > 0) await this.moveUnit(u, -r, p);
            if (this.inPlay(u)) {
              u.temp.stealth = 10;
              await this.emit({ t: 'ability', unit: u.uid, text: 'Furtividade +10' });
            }
            return;
          }
          await this.journey(u, p, 'Rapid Dash');
          if (n >= 10) await this.extraOrder(p, u);
        });
        return true;
      case '212':
        await this.withActionCard(p, u, card, () => this.strike(u, { base: 4, filter: (t) => t.orient === 'spent' }));
        return true;
      case '214':
        await this.withActionCard(p, u, card, () => this.journey(u, p, 'Swift').then(() => undefined));
        return true;
      case '250':
        await this.withActionCard(p, u, card, () =>
          this.strike(u, {
            noWounds: true,
            onHit: async (t) => {
              t.temp.level -= 3;
              await this.emit({ t: 'ability', unit: t.uid, text: '−3 níveis' });
              this.log(`${this.name(t)} sofre −3 níveis (nível ${this.level(t)}).`);
              await this.checkDeaths();
            },
          }),
        );
        return true;
      case '181': {
        const t = await this.pickUnit(p, this.friendUnits(p).filter((x) => this.canEquip(x, 'T01')), 'Shield Rune: quem recebe o Escudo Simples?', 'equip', { cancel: true });
        if (!t) return false;
        await this.withActionCard(p, u, card, () => this.doEquip(t, { uid: this.nextUid++, id: 'T01' }));
        return true;
      }
      case '243': {
        const t = await this.pickUnit(p, this.dissolveTargets(u), 'Dissolve: de quem é o item?', 'enemyItem', { cancel: true });
        if (!t) return false;
        const its = t.items.filter((i) => def(i.id).level < this.level(u) + 5);
        const k = its.length > 1 ? await this.pickOption(p, `Dissolve: qual item de ${this.name(t)} destruir?`, its.map((i) => this.name(i)), true, 'crush') : 0;
        if (k < 0) return false;
        await this.withActionCard(p, u, card, async () => {
          u.orient = 'spent';
          await this.emit({ t: 'orient', unit: u.uid });
          const it = its[k];
          if (!this.inPlay(t) || !t.items.includes(it)) return;
          t.items.splice(t.items.indexOf(it), 1);
          this.discardItem(t.owner, it);
          this.log(`Dissolve destrói ${this.name(it)}.`);
          await this.emit({ t: 'ability', unit: t.uid, text: `${this.name(it)} destruído` });
          await this.checkDeaths();
        });
        return true;
      }
      case '246': {
        const mode = await this.pickOption(p, 'Lights of Revealing Sword', ['Revelar 10 cartas e pegar uma Arma', '+5 de ATK num personagem seu'], true, 'lights');
        if (mode < 0) return false;
        let t: Unit | null = null;
        if (mode === 1) {
          t = await this.pickUnit(p, this.friendUnits(p), 'Lights of Revealing Sword: quem ganha +5 de ATK?', 'buff', { cancel: true });
          if (!t) return false;
        }
        await this.withActionCard(p, u, card, async () => {
          if (t) {
            t.temp.atk += 5;
            await this.emit({ t: 'ability', unit: t.uid, text: '+5 ATK' });
            return;
          }
          if (await this.curseOfGreed(u, true)) return;
          const pl = this.s.players[p];
          const revealed = pl.deck.splice(this.noFetch(p) ? pl.deck.length : Math.max(0, pl.deck.length - 10));
          await this.say(`Revelou: ${revealed.map((c) => this.name(c)).join(', ')}.`, p);
          const weapons = revealed.filter((c) => def(c.id).traits.includes('Weapon'));
          if (weapons.length) {
            const k = weapons.length > 1 ? await this.pickOption(p, 'Qual Arma vai para a mão?', weapons.map((c) => this.name(c)), false, 'lightsWeapon') : 0;
            const w = weapons[Math.max(0, k)];
            revealed.splice(revealed.indexOf(w), 1);
            pl.hand.push(w);
            await this.emit({ t: 'draw', player: p, uids: [w.uid] });
          }
          pl.deck.push(...revealed);
          this.shuffle(pl.deck);
        });
        return true;
      }
      case '255':
        await this.withActionCard(p, u, card, async () => {
          if (await this.curseOfGreed(u)) return;
          for (const q of this.foes(p)) if (this.s.players[q].deck.length) {
            const c = await this.pickOption(q, 'Meet at the Inn!: você pode comprar uma carta.', ['Comprar', 'Não comprar'], false, 'inn');
            if (c === 0) await this.drawCards(q, 1);
          }
          await this.drawCards(p, 2);
        });
        return true;
      case '242':
        await this.withActionCard(p, u, card, async () => {
          u.orient = 'spent';
          await this.emit({ t: 'orient', unit: u.uid });
          await this.applyWounds(u, 1, null);
          await this.drawCards(p, 1);
        });
        return true;
      case '216':
        await this.withActionCard(p, u, card, () => this.strike(u, { ranged: true, base: 3, spell: true }));
        return true;
      case '224': {
        let mode = 0;
        if (u.orient === 'ready') {
          mode = await this.pickOption(p, 'Flamelance: qual ordem?', ['Ordem: golpe à distância +5', 'Ordem de Gastar: golpe à distância +5 com um ferimento a mais'], true, 'flamelance');
          if (mode < 0) return false;
        }
        await this.withActionCard(p, u, card, async () => {
          if (mode === 1) {
            u.orient = 'spent';
            await this.emit({ t: 'orient', unit: u.uid });
          }
          await this.strike(u, { ranged: true, base: 5, spell: true, noReduce: true, extra: mode === 1 ? 1 : 0 });
        });
        return true;
      }
      case '219': {
        const cands = this.darkTargets(u);
        const t1 = await this.pickUnit(p, cands, 'Darkflame Bolts: primeiro alvo', 'strike', { cancel: true, actor: u.uid });
        if (!t1) return false;
        const rest = cands.filter((x) => x !== t1);
        const t2 = rest.length ? await this.pickUnit(p, rest, 'Darkflame Bolts: segundo alvo', 'strike', { auto: true, actor: u.uid }) : null;
        await this.withActionCard(p, u, card, async () => {
          u.orient = 'spent';
          await this.emit({ t: 'orient', unit: u.uid });
          const dc = 8 + this.skill(u);
          for (const t of [t1, t2]) if (t && ((await this.auraOfProtection(t, p)) || (await this.avenger(t)))) return;
          for (const t of [t1, t2]) {
            if (!t || !this.inPlay(t)) continue;
            if (await this.save(t, dc, 'Teste de reflexos (Darkflame Bolts)')) continue;
            await this.applyWounds(t, 1 + (u.id === '066' && t.orient === 'spent' ? 1 : 0), u);
          }
        });
        return true;
      }
      case '227':
        await this.withActionCard(p, u, card, async () => {
          u.orient = 'spent';
          await this.emit({ t: 'orient', unit: u.uid });
          for (let k = 0; k < 2; k++) {
            if (!this.inPlay(u) || !this.rangedTargets(u).length || this.spellCanceled) break;
            await this.strike(u, { ranged: true, base: 5, spell: true, banish: true, onKill: () => this.putFromDiscard(p, 'Grave Exchange') });
          }
        });
        return true;
      case '230':
        await this.withActionCard(p, u, card, async () => {
          u.orient = 'spent';
          await this.emit({ t: 'orient', unit: u.uid });
          const n = this.level(u);
          for (let k = 0; k < n; k++) {
            if (!this.inPlay(u) || !this.rangedTargets(u).length || this.spellCanceled) break;
            await this.strike(u, { ranged: true, base: 0, spell: true, noBonus: true });
          }
        });
        return true;
      case '232': {
        const t = await this.pickUnit(p, this.friendUnits(p).filter((x) => !x.temp.poly), 'Polymorph: qual personagem seu vira monstro neste turno?', 'buff', { cancel: true });
        if (!t) return false;
        await this.withActionCard(p, u, card, async () => {
          t.temp.poly = true;
          this.log(`${this.name(t)} vira um monstro: nível 2, +3/+3, CA 13, perícia +3, 2 PV.`);
          await this.emit({ t: 'ability', unit: t.uid, text: 'Polimorfia!' });
          await this.checkDeaths();
        });
        return true;
      }
    }
    return false;
  }

  /** Tira a carta do jogo: vai para a zona `removed`, que nenhum efeito de descarte, deck ou mão enxerga. */
  removeCard(owner: number, c: Card): void {
    const pl = this.s.players[owner];
    (pl.removed ??= []).push({ uid: c.uid, id: c.id });
    this.log(`${this.name(c)} saiu do jogo.`);
  }

  /** Item que sai de jogo: vai para o descarte, a não ser que seja ficha (703.5). */
  discardItem(owner: number, it: Item): void {
    if (it.banish) this.removeCard(owner, { uid: it.uid, id: it.id });
    else if (!def(it.id).token) this.s.players[owner].discard.push({ uid: it.uid, id: it.id });
    for (const k of it.attached ?? []) this.s.players[k.owner ?? owner].discard.push({ uid: k.uid, id: k.id });
    it.attached = [];
  }

  async drawCards(p: number, n: number): Promise<number> {
    const pl = this.s.players[p];
    if (SN.noEffectDraw(this, p)) return 0; // Saunginel: sem comprar por efeito de carta
    // Burn the Inn!: o oponente reduz em dois a compra feita por uma ação e compra uma.
    for (const q of this.foes(p)) {
    const burn = this.s.phase === 'order' && p === this.s.active ? this.s.players[q].hand.find((c) => c.id === 'X204') : undefined;
    const who = burn && n > 0 ? this.units(q).find((x) => this.canPerform(x, 'X204')) : undefined;
    if (burn && who) {
      const c = await this.askReact(q, `O oponente vai comprar ${n}. Reagir?`, [{ label: 'Burn the Inn!: ele compra duas a menos e você compra uma', cardUid: burn.uid, unitUid: who.uid }]);
      if (c === 0) {
        n = Math.max(0, n - 2);
        await this.withActionCard(q, who, burn, async () => {
          await this.drawCards(q, 1);
        });
      }
    }
    }
    const uids: number[] = [];
    for (let k = 0; k < n && pl.deck.length; k++) {
      const c = pl.deck.pop()!;
      pl.hand.push(c);
      uids.push(c.uid);
    }
    if (uids.length) {
      await this.emit({ t: 'draw', player: p, uids });
      if (this.s.phase === 'order') await NV.afterDraw(this, p, uids.length);
    }
    return uids.length;
  }

  /** Curse of Greed (da mão do oponente): depois que x pagar uma ação para comprar ou pegar carta do deck, cancela e fere. */
  async curseOfGreed(x: Unit, retrieve = false): Promise<boolean> {
    // Staff of Secrets (Taoth): cancela ações de comprar/buscar carta (a trava da Ordem só vale para comprar).
    if (await NV.staffOfSecrets(this, x, retrieve)) return true;
    for (const q of this.foes(x.owner)) {
    const card = this.s.players[q].hand.find((c) => c.id === '242');
    if (!card || !this.inPlay(x)) continue;
    const perfs = this.units(q).filter((y) => this.canPerform(y, '242'));
    const c = await this.askReact(q, `${this.name(x)} vai pegar cartas do deck. Reagir?`, perfs.map((y) => ({ label: `Curse of Greed (por ${this.name(y)}): cancelar e ferir ${this.name(x)}`, cardUid: card.uid, unitUid: y.uid })));
    if (c < 0) continue;
    await this.withActionCard(q, perfs[c], card, async () => {
      await this.emit({ t: 'ability', unit: x.uid, text: 'Cancelado!' });
      await this.applyWounds(x, 1, perfs[c]);
    });
    return true;
    }
    return false;
  }

  /** Vistoriar (602.17): olha as 2 do topo e põe cada uma no topo ou no fundo. */
  async survey(p: number): Promise<void> {
    const pl = this.s.players[p];
    const top = pl.deck.splice(Math.max(0, pl.deck.length - 2)).reverse(); // [topo, segunda]
    if (!top.length) return;
    const keep: Card[] = [];
    const bottom: Card[] = [];
    for (const c of top) {
      const k = await this.pickOption(p, `Vistoriar: ${this.name(c)} (nível ${def(c.id).level}) fica onde?`, ['No topo do deck', 'No fundo do deck'], false, 'survey');
      (k === 1 ? bottom : keep).push(c);
    }
    // keep[0] fica por cima: o topo é o fim do array.
    pl.deck.push(...keep.reverse());
    pl.deck.unshift(...bottom);
    this.log(`${pl.name} vistoria o deck (${keep.length} no topo, ${bottom.length} no fundo).`);
  }

  /** Strategist e Fatestring Bow: descarta o topo do deck inimigo e golpeia à distância com bônus igual ao nível dela. */
  async fateShot(p: number, u: Unit): Promise<void> {
    const q = await this.chooseFoe(p, 'Descartar o topo do deck de qual oponente?', (x) => this.s.players[x].deck.length > 0);
    const op = this.s.players[q < 0 ? this.foes(p)[0] : q];
    const top = op.deck.pop();
    let lvl = 0;
    if (top) {
      op.discard.push(top);
      lvl = def(top.id).level;
      await this.say(`Descartou ${this.name(top)} (nível ${lvl}) do topo do deck de ${op.name}.`, p);
      await this.emit({ t: 'sync' });
    }
    await this.strike(u, { ranged: true, base: lvl });
  }

  async wellSupplied(p: number): Promise<void> {
    const pl = this.s.players[p];
    const revealed = pl.deck.splice(this.noFetch(p) ? pl.deck.length : Math.max(0, pl.deck.length - 10));
    await this.say(`Revelou: ${revealed.map((c) => this.name(c)).join(', ')}.`, p);
    const used = new Set<number>();
    for (;;) {
      const avail = revealed.filter((c) => def(c.id).type === 'item' && this.units(p).some((x) => !used.has(x.uid) && this.canEquip(x, c.id)));
      if (!avail.length) break;
      const i = await this.pickOption(p, 'Well Supplied: escolha um item revelado para equipar', [...avail.map((c) => this.name(c)), 'Terminar'], false, 'well');
      if (i < 0 || i >= avail.length) break;
      const c = avail[i];
      const who = await this.pickUnit(p, this.units(p).filter((x) => !used.has(x.uid) && this.canEquip(x, c.id)), `Quem equipa ${this.name(c)}?`, 'equip', { skip: 'Voltar' });
      if (!who) continue;
      revealed.splice(revealed.indexOf(c), 1);
      used.add(who.uid);
      await this.doEquip(who, c);
    }
    pl.deck.push(...revealed);
    this.shuffle(pl.deck);
  }

  async doAbility(p: number, u: Unit, key: string): Promise<boolean> {
    if (key.startsWith('heroi-')) return HR.ordem(this, p, u, key);
    if (key.startsWith('n-w-')) return (await SN.ability(this, p, u, key)) ?? false;
    if (key.startsWith('n-')) return (await NV.ability(this, p, u, key)) ?? false;
    if (key.startsWith('cast-scribe:') || key.startsWith('cast-discard:')) {
      const uid = Number(key.split(':')[1]);
      const fromDiscard = key.startsWith('cast-discard:');
      const card = fromDiscard ? this.s.players[p].discard.find((c) => c.uid === uid) : u.scribed?.find((c) => c.uid === uid);
      if (!card) return false;
      this.castFrom = fromDiscard ? 'discard' : 'scribe';
      const ok = await this.doAction(p, u, card);
      this.castFrom = 'hand';
      if (ok && fromDiscard) u.limited.push('barrow');
      return ok;
    }
    switch (key) {
      case 'librarian':
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        await this.strike(u, { ranged: true, base: 3, banish: true });
        return true;
      case 'tresven':
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        await this.strike(u, { ranged: true, base: 1 });
        return true;
      case 'scribe': {
        const pl = this.s.players[p];
        const spells = pl.hand.filter((c) => this.canScribe(u, c.id) && this.canPerform(u, c.id));
        if (!spells.length) return false;
        const k = await this.pickOption(p, `Escriba: qual magia ${this.name(u)} guarda?`, spells.map((c) => this.name(c)), true, 'scribe');
        if (k < 0) return false;
        const c = spells[k];
        u.limited.push('scribe');
        await this.say(`${this.name(u)} revela ${this.name(c)} para escrever.`, p);
        const b = this.skill(u) + NV.scribeBonus(u);
        const n = this.d20();
        const ok = n !== 1 && (n === 20 || n + b >= 20);
        await this.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: 20, label: 'Teste de Escriba', ok });
        pl.hand.splice(pl.hand.indexOf(c), 1);
        if (ok) {
          (u.scribed ??= []).push(c);
          this.log(`${this.name(u)} escreve ${this.name(c)}.`);
          await this.emit({ t: 'ability', unit: u.uid, text: `Escreveu ${this.name(c)}` });
        } else {
          pl.discard.push(c);
          this.log(`${this.name(c)} é descartada (falhou no Escriba).`);
        }
        await this.emit({ t: 'sync' });
        return true;
      }
      case 'sleight': {
        const t = await this.pickUnit(p, this.sleightTargets(u), 'Prestidigitação: de quem é o item?', 'enemyItem', { cancel: true });
        if (!t) return false;
        const its = t.items.filter((i) => !def(i.id).token);
        const k = its.length > 1 ? await this.pickOption(p, 'Prestidigitação: qual item?', its.map((i) => this.name(i)), true, 'sleight') : 0;
        if (k < 0) return false;
        const it = its[k];
        u.limited.push('sleight');
        const b = this.skill(u) + 5;
        const n = this.d20();
        const ok = n !== 1 && (n === 20 || n + b >= 20);
        await this.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: 20, label: 'Teste de Prestidigitação', ok });
        if (!ok || !this.inPlay(t) || !t.items.includes(it)) return true;
        t.items.splice(t.items.indexOf(it), 1);
        if (this.canEquip(u, it.id) && (await this.pickOption(p, `Prestidigitação: ${this.name(u)} pode equipar ${this.name(it)}.`, ['Tomar e equipar', 'Destruir'], false, 'sleightTake')) === 0) {
          await this.doEquip(u, { uid: it.uid, id: it.id });
        } else {
          this.discardItem(t.owner, it);
          this.log(`${this.name(it)} é destruído.`);
          await this.emit({ t: 'sync' });
          await this.checkDeaths();
        }
        return true;
      }
      case 'memoriam': {
        const t = await this.pickUnit(p, this.friendUnits(p).filter((x) => this.faction(x) === 'forges' && x.orient !== 'stunned' && this.pos(x).r === 0), 'Memoriam: quem será curado e preparado?', 'heal', { cancel: true });
        if (!t) return false;
        u.limited.push('memoriam');
        await this.emit({ t: 'ability', unit: u.uid, text: 'Cura e prepara' });
        await this.heal(t);
        t.orient = 'ready';
        await this.emit({ t: 'orient', unit: t.uid });
        return true;
      }
      case 'hrun': {
        const t = await this.pickUnit(p, this.meleeTargets(u).filter((x) => this.canAct(x)), 'Hrun: escolha o inimigo provocado', 'strike', { cancel: true, actor: u.uid });
        if (!t) return false;
        u.limited.push('hrun');
        await this.emit({ t: 'ability', unit: u.uid, text: 'Provoca!' });
        await this.strike(t, { chooser: t.owner });
        if (this.inPlay(u)) await this.strike(u, { adv: true });
        return true;
      }
      case 'sunforge': {
        const t = await this.pickUnit(p, this.sunforgeTargets(u), 'Sunforge Smith: escolha um personagem ferido', 'unstun', { cancel: true });
        if (!t) return false;
        const opts: string[] = [];
        if (t.orient === 'stunned') opts.push('Tirar o atordoamento');
        if (this.canAct(t) && this.meleeTargets(t).length) opts.push('Golpe corpo a corpo de +2');
        const c = opts.length > 1 ? await this.pickOption(p, `Sunforge Smith em ${this.name(t)}`, opts, true, 'sunforge') : 0;
        if (c < 0) return false;
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        if (opts[c].startsWith('Tirar') && !SN.firm(t)) {
          t.orient = 'spent';
          await this.emit({ t: 'orient', unit: t.uid });
        } else await this.strike(t, { base: 2 });
        return true;
      }
      case 'kraigdem': {
        const cost = await this.pickUnit(p, this.adjacent(u).filter((x) => x.orient === 'ready'), "Kraig'dem: qual vizinho será gasto?", 'spendCost', { cancel: true });
        if (!cost) return false;
        cost.orient = 'spent';
        await this.emit({ t: 'orient', unit: cost.uid });
        await this.strike(u, { ranged: true, base: 4 });
        return true;
      }
      case 'pyro':
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        await this.strike(u, { ranged: true, base: 2 });
        return true;
      case 'catapult':
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        await this.strike(u, { ranged: true, base: 5, extraRange: true });
        return true;
      case 'makusog': {
        const t = await this.pickUnit(p, this.friendUnits(p).filter((x) => def(x.id).traits.includes('Siege') && this.pos(x).r > 0), 'Makusog: qual Cerco avança?', 'move', { cancel: true });
        if (!t) return false;
        u.limited.push('makusog');
        await this.moveUnit(t, -1, p);
        return true;
      }
      case 'vactus':
        u.limited.push('vactus');
        await this.emit({ t: 'ability', unit: u.uid, text: 'Avança!' });
        await this.moveUnit(u, -1, p);
        return true;
      case 'mugg': {
        const t = await this.pickUnit(p, this.adjacent(u).filter((x) => this.level(x) <= this.level(u)), 'Mighty Mugg: quem será arremessado?', 'mugg', { cancel: true });
        if (!t) return false;
        const r = this.pos(t).r;
        let n = 0;
        if (r >= 2) {
          const c = await this.pickOption(p, 'Avançar quantas fileiras?', ['Duas fileiras', 'Uma fileira'], true, 'mugg');
          if (c < 0) return false;
          n = c === 0 ? 2 : 1;
        } else n = r;
        u.limited.push('mugg');
        await this.emit({ t: 'ability', unit: u.uid, text: 'Arremessa!' });
        if (n > 0) await this.moveUnit(t, -n, p);
        if (!this.inPlay(t)) return true;
        await this.applyWounds(t, 1, null);
        if (this.inPlay(t) && this.canAct(t) && this.meleeTargets(t).length) {
          const c = await this.pickOption(p, `${this.name(t)} pode fazer um golpe corpo a corpo.`, ['Golpear', 'Não golpear'], false, 'muggStrike');
          if (c === 0) await this.strike(t, {});
        }
        return true;
      }
      case 'tancred': {
        const t = await this.pickUnit(p, this.tancredTargets(p), 'Tancred: qual personagem seu golpeia?', 'buff', { cancel: true });
        if (!t) return false;
        u.limited.push('tancred');
        await this.emit({ t: 'ability', unit: u.uid, text: 'Pela Igreja!' });
        await this.strike(t, { extraVsLowerEq: true });
        return true;
      }
      case 'bane':
        u.limited.push('bane');
        await this.emit({ t: 'ability', unit: u.uid, text: 'Avança!' });
        await this.moveUnit(u, -1, p);
        return true;
      case 'kiren': {
        const t = await this.pickUnit(p, this.kirenTargets(u), 'Sister Kiren: quem viaja?', 'move', { cancel: true });
        if (!t) return false;
        u.limited.push('kiren');
        await this.journey(t, p, 'Sister Kiren');
        return true;
      }
      case 'fendric': {
        const row = this.s.players[p].ranks[this.pos(u).r];
        const cost = await this.pickUnit(p, row.filter((x) => x.orient === 'ready'), 'Squire Fendric: qual personagem desta fileira será gasto?', 'spendCost', { cancel: true });
        if (!cost) return false;
        u.limited.push('fendric');
        cost.orient = 'spent';
        await this.emit({ t: 'orient', unit: cost.uid });
        const moved = await this.moveUnit(u, -1, p);
        if (moved && this.inPlay(u) && this.canAct(u) && this.meleeTargets(u).length) {
          const c = await this.pickOption(p, 'Squire Fendric pode fazer um golpe corpo a corpo.', ['Golpear', 'Não golpear'], false, 'muggStrike');
          if (c === 0) await this.strike(u, {});
        }
        return true;
      }
      case 'aureliane': {
        const t = await this.pickUnit(p, this.aurelianeTargets(u), 'Auréliane: quem será curado?', 'heal', { cancel: true });
        if (!t) return false;
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        await this.heal(t);
        return true;
      }
      case 'blitzer':
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        await this.strike(u, { extraRange: true });
        return true;
      case 'annetta': {
        const t = await this.pickUnit(p, this.annettaTargets(p), 'Annetta Yscar: quem ganha +3 de ATK e golpeia?', 'buff', { cancel: true });
        if (!t) return false;
        u.limited.push('annetta');
        t.temp.atk += 3;
        if (!t.limited.includes('trait:Lycanthrope')) t.limited.push('trait:Lycanthrope');
        await this.emit({ t: 'ability', unit: t.uid, text: '+3 ATK, Licantropo!' });
        this.log(`${this.name(t)} ganha +3 de ATK e o traço Licantropo neste turno.`);
        await this.strike(t, {});
        return true;
      }
      case 'yscar-get': {
        const pl = this.s.players[p];
        const forms = this.noFetch(p) ? [] : pl.deck.filter((c) => this.isForm(c.id));
        const names = [...new Set(forms.map((c) => c.id))];
        if (!names.length) return false;
        const k = names.length > 1 ? await this.pickOption(p, 'Yscar the Elder: qual Forma buscar?', names.map((id) => def(id).name), true, 'yscarForm') : 0;
        if (k < 0) return false;
        u.limited.push('yscar-get');
        const card = forms.find((c) => c.id === names[k])!;
        pl.deck.splice(pl.deck.indexOf(card), 1);
        pl.hand.push(card);
        this.shuffle(pl.deck);
        await this.say(`Yscar the Elder busca ${this.name(card)} (mostrada ao oponente).`, p);
        await this.emit({ t: 'sync' });
        await this.lookedAtDeck(p);
        return true;
      }
      case 'yscar-drop': {
        const forms = u.items.filter((i) => this.isForm(i.id));
        const k = forms.length > 1 ? await this.pickOption(p, 'Yscar the Elder: qual Forma descartar?', forms.map((i) => this.name(i)), true, 'yscarDrop') : 0;
        if (k < 0 || !forms[k]) return false;
        u.limited.push('yscar-drop');
        u.items.splice(u.items.indexOf(forms[k]), 1);
        this.discardItem(p, forms[k]);
        this.log(`Yscar the Elder deixa a ${this.name(forms[k])}.`);
        await this.emit({ t: 'sync' });
        await this.checkDeaths();
        return true;
      }
      case 'gilbert': {
        const pl = this.s.players[p];
        const chars = pl.discard.filter((c) => def(c.id).type === 'character');
        const k = await this.pickOption(p, 'Gilbert Basc: qual personagem do descarte remover do jogo?', chars.map((c) => this.name(c)), true, 'gilbertCost');
        if (k < 0 || !chars[k]) return false;
        const t = await this.pickUnit(p, this.units().filter((x) => !this.hasTrait(x, 'Monster')), 'Gilbert Basc: quem vira Monstro (+1 ATK e +1 CA para sempre)?', 'buff', { cancel: true, actor: u.uid });
        if (!t) return false;
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        pl.discard.splice(pl.discard.indexOf(chars[k]), 1);
        this.removeCard(p, chars[k]);
        (t.perm ??= []).push('trait:Monster');
        t.permAtk = (t.permAtk ?? 0) + 1;
        t.permAc = (t.permAc ?? 0) - 1;
        await this.emit({ t: 'ability', unit: t.uid, text: 'Monstro! +1 ATK e +1 CA' });
        return true;
      }
      case 'firefiends': {
        const t = await this.pickUnit(p, this.fireFiendTargets(p), 'Fire Fiends: quem morre?', 'strike', { cancel: true, actor: u.uid });
        if (!t) return false;
        const pl = this.s.players[p];
        const at = this.pos(u);
        pl.ranks[at.r].splice(at.i, 1);
        pl.discard.push({ uid: u.uid, id: u.id });
        this.trim(p);
        this.log('Os Fire Fiends se descartam.');
        await this.emit({ t: 'death', unit: u.uid, id: u.id, owner: p });
        await this.emit({ t: 'ability', unit: t.uid, text: 'Queimado!' });
        await this.kill(t, u);
        await this.fixIllegal();
        await this.checkDeaths();
        return true;
      }
      case 'ivaas': {
        u.limited.push('ivaas');
        const top = this.s.players[p].deck.slice(-5).reverse();
        await this.say(`Ivaas olha o topo do deck: ${top.map((c) => this.name(c)).join(', ')}.`, p);
        await this.lookedAtDeck(p);
        return true;
      }
      case 'kardak': {
        const t = await this.pickUnit(p, this.units(), 'Kardak-Vash: ferir quem (ganha +5 de ATK neste turno)?', 'buff', { cancel: true, actor: u.uid });
        if (!t) return false;
        u.limited.push('kardak');
        await this.applyWounds(t, 1, u);
        if (this.inPlay(t)) {
          t.temp.atk += 5;
          if (!t.limited.includes('kardak-x')) t.limited.push('kardak-x');
          await this.emit({ t: 'ability', unit: t.uid, text: this.hasTrait(t, 'Monster') ? '+5 ATK e golpe extra' : '+5 ATK' });
        }
        return true;
      }
      case 'toren': {
        const pl = this.s.players[p];
        const k = await this.pickOption(p, 'Toren Yscar: qual carta descartar?', pl.hand.map((c) => this.name(c)), true, 'cloudDiscard');
        if (k < 0 || !pl.hand[k]) return false;
        u.limited.push('toren');
        pl.discard.push(...pl.hand.splice(k, 1));
        // Ação para pegar carta do deck: Staff of Secrets e Curse of Greed podem cancelar (o descarte já foi pago).
        if (await this.curseOfGreed(u, true)) return true;
        const top = this.noFetch(p) ? [] : pl.deck.slice(-5).reverse();
        const m = await this.pickOption(p, 'Toren Yscar: qual carta pôr na mão? (as outras voltam ao topo na mesma ordem)', [...top.map((c) => this.name(c)), 'Nenhuma'], false, 'toren');
        let got = false;
        if (m >= 0 && top[m]) {
          pl.deck.splice(pl.deck.indexOf(top[m]), 1);
          pl.hand.push(top[m]);
          got = true;
        }
        await this.emit({ t: 'sync' });
        if (got) await NV.afterRetrieve(this, p);
        await this.lookedAtDeck(p);
        return true;
      }
      case 'medicine': {
        const t = await this.pickUnit(p, this.medicineTargets(u), `${this.name(u)}: quem será tratado?`, 'heal', { cancel: true, actor: u.uid });
        if (!t) return false;
        u.limited.push('medicine');
        const n = this.d20();
        const b = this.skill(u) + this.medicineBonus(u);
        const ok = n !== 1 && (n === 20 || n + b >= 20);
        await this.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: 20, label: 'Teste de Medicina', ok });
        if (ok) await this.heal(t);
        return true;
      }
      case 'mourn':
        u.limited.push('mourn');
        await this.journey(u, p, 'Assault on Mourn');
        return true;
      case 'leonora':
        u.limited.push('leonora');
        await this.emit({ t: 'ability', unit: u.uid, text: 'Golpe extra ao atacar' });
        return true;
      case 'ablung': {
        const opts = ['+4 de ATK', '+4 de CA', '+6 de perícia', '+1 PV', '+1 nível', 'Carisma +1', 'Furtividade +1', 'Contra-ataque +1'];
        const c = await this.pickOption(p, 'Ablung the Maker: o que ele ganha para sempre?', opts, true, 'ablung');
        if (c < 0) return false;
        u.limited.push('ablung');
        if (c === 0) u.permAtk = (u.permAtk ?? 0) + 4;
        else if (c === 1) u.permAc = (u.permAc ?? 0) - 4;
        else if (c === 2) u.permSkill = (u.permSkill ?? 0) + 6;
        else if (c === 3) u.permHp = (u.permHp ?? 0) + 1;
        else if (c === 4) u.permLevel = (u.permLevel ?? 0) + 1;
        else {
          const k = ['charisma', 'stealth', 'riposte'][c - 5];
          u.permFeat = { ...(u.permFeat ?? {}), [k]: (u.permFeat?.[k] ?? 0) + 1 };
        }
        this.log(`Ablung the Maker ganha ${opts[c]} para sempre.`);
        await this.emit({ t: 'ability', unit: u.uid, text: `${opts[c]} para sempre` });
        return true;
      }
      case 'jautya': {
        const pl = this.s.players[p];
        const card = pl.hand.find((c) => c.id === 'W03');
        if (!card) return false;
        pl.hand.splice(pl.hand.indexOf(card), 1);
        pl.deck.push(card);
        this.shuffle(pl.deck);
        await this.say(`${pl.name} mostra Jautya Syne e o embaralha no deck: ${this.name(u)} se prepara.`, p);
        u.orient = 'ready';
        await this.emit({ t: 'orient', unit: u.uid });
        await this.emit({ t: 'sync' });
        return true;
      }
      case 'sleigh-rd':
        u.limited.push('sleigh-rd');
        await this.journey(u, p, "Kringle's Sleigh");
        return true;
      case 'bladedancer': {
        const t = await this.pickUnit(p, this.bladeDancerTargets(u), 'Blade Dancer: quem morre?', 'strike', { cancel: true, actor: u.uid });
        if (!t) return false;
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        await this.emit({ t: 'ability', unit: t.uid, text: 'Morto pela Blade Dancer' });
        this.log(`Blade Dancer mata ${this.name(t)}.`);
        await this.kill(t, u);
        await this.fixIllegal();
        return true;
      }
      case 'baqbou': {
        // Baqbou Umbala: troca de lugar com um personagem do seu exército (as fileiras continuam do mesmo tamanho).
        const t = await this.pickUnit(p, this.units(p).filter((x) => x !== u), 'Baqbou Umbala: trocar de lugar com quem?', 'move', { cancel: true, actor: u.uid });
        if (!t) return false;
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        const a = this.pos(u);
        const b = this.pos(t);
        const ranks = this.s.players[p].ranks;
        ranks[a.r][a.i] = t;
        ranks[b.r][b.i] = u;
        this.log(`${this.name(u)} troca de lugar com ${this.name(t)}.`);
        await this.emit({ t: 'ability', unit: u.uid, text: 'Troca de lugar' });
        await this.emit({ t: 'sync' });
        return true;
      }
      case 'strategist':
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        await this.fateShot(p, u);
        return true;
      case 'sangui':
        u.limited.push('sangui');
        await this.emit({ t: 'ability', unit: u.uid, text: 'Avança!' });
        await this.moveUnit(u, -1, p);
        return true;
      case 'bw-journey':
        u.limited.push('bw-journey');
        await this.journey(u, p, 'Brightwing');
        return true;
      case 'retsov': {
        const cands = this.retsovCands(u).sort((x, y) => def(y.id).level - def(x.id).level);
        const k = await this.pickOption(p, 'Commander Retsov: quem entra ao lado dele?', cands.map((c) => `${this.name(c)} (nível ${def(c.id).level})`), true, 'retsov');
        if (k < 0) return false;
        const chosen = cands[k];
        const pl = this.s.players[p];
        const rest = pl.hand.filter((c) => c !== chosen).sort((x, y) => def(x.id).level - def(y.id).level);
        const j = await this.pickOption(p, 'Commander Retsov: qual carta descartar?', rest.map((c) => this.name(c)), true, 'retsovDiscard');
        if (j < 0) return false;
        u.limited.push('retsov');
        pl.hand.splice(pl.hand.indexOf(rest[j]), 1);
        pl.discard.push(rest[j]);
        await this.emit({ t: 'sync' });
        const { r, i } = this.pos(u);
        const side = await this.pickOption(p, `${this.name(chosen)} entra de que lado?`, ['À esquerda do Retsov', 'À direita do Retsov'], false, 'side');
        await this.emit({ t: 'ability', unit: u.uid, text: 'Ao meu lado!' });
        await this.putIntoPlay(p, chosen, r, side === 1 ? i + 1 : i, false);
        return true;
      }
      case 'd-journey':
        u.limited.push('d-journey');
        await this.journey(u, p, this.name(u));
        return true;
      case 'ks-enc': {
        const t = await this.pickUnit(p, this.units().filter((x) => x.items.length >= 3 && this.dist(u, x) <= 1), 'Kingslayer: qual Sobrecarregado?', 'generic', { cancel: true });
        if (!t) return false;
        u.limited.push('ks-enc');
        t.orient = t.orient === 'ready' ? 'spent' : t.orient === 'spent' ? 'ready' : t.orient;
        await this.emit({ t: 'orient', unit: t.uid });
        return true;
      }
      case 'dw-item': {
        const owners = this.units(p).filter((x) => x.items.some((i) => i.orient === 'spent'));
        const t = await this.pickUnit(p, owners, 'Darkwatcher: de quem é o item?', 'ready', { cancel: true });
        if (!t) return false;
        const its = t.items.filter((i) => i.orient === 'spent');
        const k = its.length > 1 ? await this.pickOption(p, 'Darkwatcher: qual item preparar?', its.map((i) => this.name(i)), true, 'dwItem') : 0;
        if (k < 0) return false;
        u.limited.push('dw-item');
        its[k].orient = 'ready';
        await this.emit({ t: 'ability', unit: t.uid, text: `${this.name(its[k])} pronto` });
        await this.emit({ t: 'orient', unit: t.uid });
        return true;
      }
      case 'ash-mark': {
        const t = await this.pickUnit(p, this.friendUnits(p).filter((x) => !(x.perm ?? []).includes('ashveil')), 'Ashveil: quem ganha "Reação de Morte: prepare Ashveil"?', 'buff', { cancel: true });
        if (!t) return false;
        u.limited.push('ash-mark');
        t.perm = [...(t.perm ?? []), 'ashveil'];
        await this.emit({ t: 'ability', unit: t.uid, text: 'Marca de Ashveil' });
        return true;
      }
      case 'sc-put': {
        const cands = this.swiftCands(p).sort((x, y) => def(y.id).level - def(x.id).level);
        const k = await this.pickOption(p, 'Swiftcloud: quem entra em jogo (sem lealdade)?', cands.map((c) => `${this.name(c)} (nível ${def(c.id).level})`), true, 'retsov');
        if (k < 0) return false;
        const c = cands[k];
        const d = def(c.id);
        const base = (d.entersAs ?? d.level) - 1;
        const fwd = d.faction === 'mercenary' && base > 0 && this.rankOpen(p, base - 1);
        let r = base;
        if (fwd) {
          const ok = this.canPlayChar(p, c.id);
          const w = ok ? await this.pickOption(p, `${this.name(c)} é Mercenário: entrar uma fileira à frente?`, [`Fileira ${base}`, `Fileira ${base + 1}`], false, 'swiftRank') : 0;
          r = w === 0 ? base - 1 : base;
        }
        u.limited.push('sc-put');
        await this.emit({ t: 'ability', unit: u.uid, text: 'Chamado!' });
        const slot = await this.pickSlot(p, p, r);
        await this.putIntoPlay(p, c, r, Math.max(0, slot), true);
        return true;
      }
      case 'oracle': {
        const pl = this.s.players[p];
        const k = await this.pickOption(p, 'Oracle of Kavara: qual carta descartar?', pl.hand.map((c) => this.name(c)), true, 'retsovDiscard');
        if (k < 0) return false;
        u.orient = 'spent';
        await this.emit({ t: 'orient', unit: u.uid });
        pl.discard.push(...pl.hand.splice(k, 1));
        await this.emit({ t: 'sync' });
        if (await this.curseOfGreed(u)) return true;
        await this.survey(p);
        await this.drawCards(p, 1);
        return true;
      }
      case 'bw-heal': {
        const t = await this.pickUnit(p, this.friendUnits(p), 'Brightwing: quem será curado?', 'heal', { cancel: true });
        if (!t) return false;
        u.limited.push('bw-heal');
        await this.emit({ t: 'ability', unit: u.uid, text: 'Cura' });
        await this.heal(t);
        const c = await this.pickOption(p, `${this.name(t)} pode viajar.`, ['Viajar', 'Ficar'], false, 'bwJourney');
        if (c === 0) await this.journey(t, p, 'Brightwing');
        return true;
      }
    }
    return false;
  }

  async doItem(p: number, u: Unit, it: Item, key: string): Promise<boolean> {
    if (key.startsWith('n-')) return (await NV.item(this, p, u, it, key)) ?? false;
    const spendItem = async () => {
      it.orient = 'spent';
      await this.emit({ t: 'orient', unit: u.uid });
    };
    switch (key) {
      case 'horse-move':
        await spendItem();
        await this.moveUnit(u, -1, p);
        return true;
      case 'horse-atk':
        await spendItem();
        u.temp.atk += 2;
        await this.emit({ t: 'ability', unit: u.uid, text: '+2 ATK' });
        return true;
      case 'staff': {
        const t = await this.pickUnit(p, this.adjacent(u), 'Hunting Staff: qual vizinho avança?', 'move', { cancel: true });
        if (!t) return false;
        await spendItem();
        await this.moveUnit(t, -1, p);
        return true;
      }
      case 'stout': {
        u.items.splice(u.items.indexOf(it), 1);
        this.s.players[u.owner].discard.push({ uid: it.uid, id: it.id });
        if (await this.curseOfGreed(u)) return true;
        let n = 0;
        for (const q of this.seats()) {
          const pl = this.s.players[q];
          if (pl.deck.length && !(q === u.owner && this.noFetch(q))) {
            const c = pl.deck.pop()!;
            pl.hand.push(c);
            n++;
            await this.emit({ t: 'draw', player: q, uids: [c.uid] });
          }
        }
        u.temp.atk += 2 * n;
        u.temp.hp += n;
        await this.emit({ t: 'ability', unit: u.uid, text: `+${2 * n} ATK, +${n} PV` });
        return true;
      }
      case 'hod-ready': {
        const t = await this.pickUnit(p, this.hodTargets(u, 'spent'), "Hod's Legacy: quem será preparado?", 'ready', { cancel: true });
        if (!t) return false;
        u.orient = 'spent';
        await spendItem();
        t.orient = 'ready';
        await this.emit({ t: 'orient', unit: t.uid });
        return true;
      }
      case 'hod-unstun': {
        const t = await this.pickUnit(p, this.hodTargets(u, 'stunned'), "Hod's Legacy: tirar o atordoamento de quem?", 'unstun', { cancel: true });
        if (!t) return false;
        await spendItem();
        t.orient = 'spent';
        await this.emit({ t: 'orient', unit: t.uid });
        return true;
      }
      case 'griffon': {
        const r = this.pos(u).r;
        const opts = r > 0 ? ['Avançar uma fileira', 'Recuar uma fileira'] : ['Recuar uma fileira'];
        const c = await this.pickOption(p, 'Griffon of Andover', opts, true, 'griffon');
        if (c < 0) return false;
        u.limited.push('griffon');
        await spendItem();
        await this.moveUnit(u, opts[c].startsWith('Avan') ? -1 : 1, p, { noReact: true });
        return true;
      }
      case 'mare-strike':
        u.limited.push('mare');
        await spendItem();
        await this.strike(u, { base: 3, onlyLower: true });
        return true;
      case 'mare-move':
      case 'ride':
        await spendItem();
        await this.moveUnit(u, -1, p);
        return true;
      case 'fatebow':
        await spendItem();
        await this.fateShot(p, u);
        return true;
      case 'medkit': {
        const row = this.s.players[p].ranks[this.pos(u).r] ?? [];
        const t = await this.pickUnit(p, row.filter((x) => x.wounds > 0), 'Medical Kit: quem será tratado?', 'heal', { cancel: true });
        if (!t) return false;
        u.limited.push('medkit');
        const n = this.d20();
        const b = this.skill(u) + 5;
        const ok = n !== 1 && (n === 20 || n + b >= 20);
        await this.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: 20, label: 'Teste de Medicina', ok });
        if (ok) await this.heal(t);
        return true;
      }
      case 'shard': {
        // Ninguém pode reagir: prepara os Warlords, compra um por Warlord preparado, bane o item.
        u.items.splice(u.items.indexOf(it), 1);
        this.removeCard(p, { uid: it.uid, id: it.id });
        let n = 0;
        for (const w of this.units(p).filter((x) => x.warlord && x.orient !== 'ready')) {
          w.orient = 'ready';
          n++;
          await this.emit({ t: 'orient', unit: w.uid });
        }
        await this.emit({ t: 'ability', unit: u.uid, text: n ? 'Warlord pronto!' : 'Storm Shard' });
        const pl = this.s.players[p];
        const uids: number[] = [];
        for (let k = 0; k < n && pl.deck.length && !this.noFetch(p); k++) {
          const c = pl.deck.pop()!;
          pl.hand.push(c);
          uids.push(c.uid);
        }
        if (uids.length) await this.emit({ t: 'draw', player: p, uids });
        await this.emit({ t: 'sync' });
        return true;
      }
      case 'cloud-spend':
        await spendItem();
        await this.journey(u, p, 'Cloudracer');
        return true;
      case 'gds-strike':
        await spendItem();
        await this.strike(u, { base: 3 - this.weaponAtk(u) });
        return true;
      case 'helix-journey':
        await spendItem();
        await this.journey(u, p, 'Helix');
        return true;
      case 'blood-journey':
        await spendItem();
        await this.journey(u, p, 'Bloodsteed');
        return true;
      case 'blood-move': {
        const n = this.s.players[p].ranks.length;
        const r = this.pos(u).r;
        const ranks = [...Array(n).keys()].filter((k) => k !== r);
        const c = await this.pickOption(p, 'Bloodsteed: para qual fileira?', ranks.map((k) => `Fileira ${k + 1}`), true, 'bloodMove');
        if (c < 0) return false;
        u.items.splice(u.items.indexOf(it), 1);
        this.discardItem(u.owner, it);
        await this.emit({ t: 'sync' });
        await this.moveUnit(u, ranks[c] - r, p);
        return true;
      }
      case 'uni-journey':
        await spendItem();
        await this.journey(u, p, 'Unicorn of Thun');
        return true;
      case 'roc':
        u.limited.push('roc');
        await this.journey(u, p, 'Roc Form');
        return true;
      case 'sleigh':
        // Kringle's Sleigh: Ordem (sem gastar), uma vez por turno.
        u.limited.push('sleigh');
        await this.journey(u, p, "Kringle's Sleigh");
        return true;
      case 'medallion': {
        // Blazing Medallion: Ordem de Gastar (o Warlord não gasta), uma vez por turno.
        const t = await this.pickUnit(p, this.medallionTargets(u), 'Blazing Medallion: preparar quem?', 'ready', { cancel: true, actor: u.uid });
        if (!t) return false;
        u.limited.push('medallion');
        if (!u.warlord) {
          u.orient = 'spent';
          await this.emit({ t: 'orient', unit: u.uid });
        }
        t.orient = 'ready';
        await this.emit({ t: 'ability', unit: t.uid, text: 'Preparado!' });
        await this.emit({ t: 'orient', unit: t.uid });
        return true;
      }
      case 'uni-heal': {
        const pl = this.s.players[p];
        // bane primeiro as ações que Lord Barrow não pode relançar (não-magias ou nível 3+)
        const acts = pl.discard.filter((c) => def(c.id).type === 'action').sort((a, b) => Number(this.barrowCastable(b.id)) - Number(this.barrowCastable(a.id)));
        acts.reverse();
        if (acts.length < 2) return false;
        await spendItem();
        for (const c of acts.slice(0, 2)) pl.discard.splice(pl.discard.indexOf(c), 1);
        this.log(`Unicorn of Thun bane ${this.name(acts[0])} e ${this.name(acts[1])}.`);
        await this.heal(u);
        await this.emit({ t: 'sync' });
        return true;
      }
      case 'cloud-discard': {
        const pl = this.s.players[p];
        const k = await this.pickOption(p, 'Cloudracer: qual carta descartar?', pl.hand.map((c) => this.name(c)), true, 'cloudDiscard');
        if (k < 0 || !pl.hand[k]) return false;
        pl.discard.push(...pl.hand.splice(k, 1));
        await this.emit({ t: 'sync' });
        await this.journey(u, p, 'Cloudracer');
        return true;
      }
    }
    return false;
  }

  // ------------------------------------------------------------------ golpes, ferimentos, morte

  /** Final Rage vale só para o próximo golpe corpo a corpo: a marca sai depois dele. */
  async strike(a: Unit, o: StrikeOpts): Promise<void> {
    const fr = !o.ranged && a.limited.includes('final-rage') && this.canAct(a);
    if (!a.limited.includes('golpeou')) a.limited.push('golpeou'); // Kurak olha quem já golpeou no turno
    try {
      await this.strikeInner(a, o);
      await NV.afterStrike(this, a);
    } finally {
      if (fr) {
        const i = a.limited.indexOf('final-rage');
        if (i >= 0) a.limited.splice(i, 1);
      }
    }
  }

  async strikeInner(a: Unit, o: StrikeOpts): Promise<void> {
    if (!this.inPlay(a)) return;
    // 107.4.3: personagem atordoado não faz nenhuma ação, nem golpe mandado por outra carta.
    if (!this.canAct(a)) {
      this.log(`${this.name(a)} está atordoado e não golpeia.`);
      return;
    }
    if (FX.trueStrike(a)) a.temp.trueStrike = true;
    const chooser = o.chooser ?? a.owner;
    // Sir'kan (Reação da mão): antes de um Nothrog mirar, entra em jogo; o golpe não pode ser cancelado nem desviado.
    const sure = !o.noRedirect && (await NV.sirkanReact(this, a));
    if (!this.inPlay(a)) return;
    // Marksmanship (603.5): Reação Limitada antes de mirar um golpe à distância que não é magia.
    const mk = { atk: 0, extra: 0, range: false };
    if (o.ranged && (!o.spell || o.mark !== undefined) && !sure) {
      await this.marksmanship(a, o, mk);
      mk.atk += await HR.pontaria(this, a);
    }
    if (!sure) await FX4.beforeTarget(this, a); // Silversteel Gauntlets: Golpe Certeiro
    if (!this.inPlay(a)) return;
    let t = o.target;
    if (!t) {
      let cands = o.ranged ? this.rangedTargets(a, o.extraRange || mk.range) : this.meleeTargets(a, o.onlyLower, o.extraRange);
      if (o.filter) cands = cands.filter(o.filter);
      if (!cands.length) {
        await this.say(`${this.name(a)} não tem alvo ao alcance.`, a.owner);
        return;
      }
      t = (await this.pickUnit(chooser, cands, `Alvo do golpe de ${this.name(a)}`, 'strike', { actor: a.uid, auto: true })) ?? cands[0];
    }
    if (!this.inPlay(t)) return;
    // Pious Rebuke: antes do golpe corpo a corpo, teste de vontade ou ele golpeia o próprio exército.
    if (!o.ranged && !o.noRedirect && !sure && (await this.piousRebuke(a))) return;
    if (!this.inPlay(a) || !this.inPlay(t)) return;
    // Sir'kan: o golpe não pode ser cancelado nem desviado, mas ainda permite bônus de CA e falha crítica.
    // Chamamos afterTargeted com sure=true para pular redirecionamento/cancelamento, mas manter bônus de CA/falha crítica.
    const after = await this.afterTargeted(a, t, !!o.ranged, sure);
    if (after.cancel || !after.t) return;
    // Amon Dythanus: este golpe é uma Falha Crítica.
    if (a.limited.includes('critfail')) {
      a.limited.splice(a.limited.indexOf('critfail'), 1);
      after.autoMiss = true;
    }
    t = after.t;
    this.lastStrikeTarget = t;
    if (o.spell && !sure && (await this.avenger(t))) return;
    if ((await NV.beforeStrike(this, a, t, !!o.ranged)) && !sure) return;
    if (!this.inPlay(a) || !this.inPlay(t)) return;
    const local = { extra: mk.extra, atk: mk.atk, adv: false, crush: false, improvisedWeapon: false, strikeRoll: 0, dis: false };
    await this.beforeStrikeRoll(a, t, !!o.ranged, local);
    if (!this.inPlay(a) || !this.inPlay(t)) return;
    // Ciane, Reação: +5 de ATK e um ferimento a mais no golpe corpo a corpo; depois ele se fere.
    let cianeHurt = false;
    if (a.id === '053' && !o.ranged && this.canAct(a)) {
      const c = await this.askReact(a.owner, `${this.name(a)} vai rolar o golpe. Reagir?`, [{ label: 'Ciane: +5 de ATK e um ferimento a mais; depois ele sofre um ferimento', unitUid: a.uid }]);
      if (c === 0) {
        local.atk += 5;
        local.extra += 1;
        cianeHurt = true;
        await this.emit({ t: 'ability', unit: a.uid, text: '+5 ATK, +1 ferimento' });
      }
    }
    const cha = await this.charisma(a, !!(o.adv || local.adv));
    if (!this.inPlay(a) || !this.inPlay(t)) return;

    let bonus = o.noBonus ? (o.base ?? 0) : (o.ranged ? (o.base ?? 0) + this.strikeRollBonus(a) : this.meleeBonus(a, o.k ?? 0, o.base)) + local.atk;
      // Improvised Weapon (X404): conta como Arma equipada neste golpe (+2 ATK de Arma básica).
      if (local.improvisedWeapon && !o.ranged) bonus += 2;
    if (o.ranged && !o.noBonus) {
      bonus += NV.rangedAtkBonus(this, a);
    }
    // Zarra: itens e reações que aumentam o ATK dela também valem nos ataques à distância (strikeRollBonus já entrou na base).
    if (o.ranged && !o.noBonus && a.id === 'ZARRA') bonus += this.atkBonus(a);
    if (o.ranged && !o.noBonus) bonus -= NV.rangedPenalty(a);
    // Chosen: +ATK contra personagens de alinhamento oposto ao do clérigo.
    const chosenOn = !!a.temp.chosen && this.oppositeAlign(a.temp.chosenAlign, t);
    if (chosenOn) bonus += a.temp.chosen!;
    bonus += NV.strikeVs(this, a, t, !!o.ranged);
    // Gapfinder: +5 de ATK em golpes corpo a corpo contra personagens gastos.
    // (Zarra: os bônus dos itens valem também nos golpes à distância dela.)
    if ((!o.ranged || (a.id === 'ZARRA' && !o.noBonus && !o.spell)) && t.orient === 'spent' && a.items.some((i) => i.id === '306')) bonus += 5;
    // Helix: o primeiro golpe corpo a corpo de Terak no turno causa um ferimento a mais se acertar.
    const helixFirst = !o.ranged && a.items.some((i) => i.id === 'A2074') && !a.limited.includes('helix');
    if (helixFirst) a.limited.push('helix');
    const adv = !!(o.adv || local.adv || cha > 0 || FX3.nextMeleeAdv(a, !!o.ranged) || FX4.takeAdv(this, a) || FX4.strikeAdv(this, a, t, !!o.ranged));
    const dis = cha < 0 || FX.strikeDis(this, a, t, !!o.spell) || FX4.strikeDis(a) || NV.fireImmunityStrikeDis(this, a, t, !!o.spell);
    // vantagem e desvantagem juntas se anulam: um dado só
    const dice = adv !== dis ? [this.d20(), this.d20()] : [this.d20()];
    // Coreos Bodach: o próximo golpe corpo a corpo do jogador é um Sucesso Crítico (a rolagem vira 20 e acerta).
    const critH = !o.ranged && !after.autoMiss ? NV.critHolder(this, a.owner) : undefined;
    if (critH) critH.limited.splice(critH.limited.indexOf('crit-next'), 1);
    // Planar: rolagem natural ímpar (Etéreo) ou par (Astral) contra ele erra (602.5).
    // Kun Iacob ignora Astral/Etéreo (Planar) nos golpes corpo a corpo.
    // Fire Immunity (X419): ignora Planar.
    const parity = NV.fireImmunityMissParity(this, t);
    const planarOn = !critH && !o.spell && parity !== null && !(a.id === 'TK06' && !o.ranged);
    let kept = after.autoMiss ? 1 : critH ? 20 : dis && !adv ? Math.min(...dice) : Math.max(...dice);
    if (planarOn && !after.autoMiss && dice.length === 2 && (t.id === 'FEL08' || FX4.planarKeep(a))) {
      // Só para a carta HB The Moon and the Sea (FEL08); os Planar antigos seguem sem isso. 105.2.3: com vantagem contra Planar, fica a maior rolagem que não erra (se houver); com desvantagem, a menor que erra.
      const hits = dice.filter((d) => d % 2 !== parity);
      const misses = dice.filter((d) => d % 2 === parity);
      if (adv && hits.length) kept = Math.max(...hits);
      else if (dis && misses.length) kept = Math.min(...misses);
    }
    const vs = this.ac(t, !!o.ranged) + NV.strikeAc(t);
    // Ginerva of the Moon: troca a rolagem por um dos d20 guardados.
    if (!after.autoMiss && !critH) kept = await D17.rollReact(this, a, t, kept, (k) => !(planarOn && k % 2 === parity) && (k === 20 || (k !== 1 && k + bonus >= vs)));
    NV.endStrike(a, t);
    const planarMiss = planarOn && kept % 2 === parity;
    const hit = !after.autoMiss && !planarMiss && (kept === 20 || (kept !== 1 && kept + bonus >= vs));
    const helix = hit && helixFirst;
    o.onRoll?.(hit);
    this.log(`${this.name(a)} → ${this.name(t)}: ${kept}${this.fmt(bonus)} = ${kept + bonus} contra CA ${vs}: ${hit ? 'acertou' : 'errou'}${planarMiss ? ' (Planar: ímpar erra)' : ''}.`);
    await this.emit({ t: 'roll', unit: a.uid, dice: after.autoMiss ? [1] : critH ? [20] : dice, kept, bonus, total: kept + bonus, vs, label: (o.ranged ? 'Golpe à distância' : 'Golpe corpo a corpo') + (planarMiss ? ' (Planar)' : ''), ok: hit });
    await this.emit({ t: 'strike', attacker: a.uid, target: t.uid, ranged: !!o.ranged, hit, fire: !!def(a.id).fire });
    if (kept === 1 && !o.ranged && !after.autoMiss) await NV.afterCritFail(this, a);
    if (!hit) {
      if (!o.ranged) await this.afterMiss(a);
    } else if (o.noWounds) {
      if (o.onHit && this.inPlay(t)) await o.onHit(t);
    } else {
      let w = 1 + (o.extra ?? 0) + local.extra;
      if (!o.ranged) {
        if (a.id === '144' || a.id === '103') w++;
        // Sanguicorn: rolagem ímpar causa um ferimento a mais.
        if (a.id === '091' && kept % 2 === 1) w++;
        if (a.items.some((i) => i.id === '309') && this.weapons(a) >= 2) w++;
        w += a.temp.extraWounds;
        if (a.limited.includes('final-rage')) w++; // Final Rage: o próximo golpe corpo a corpo fere a mais
        // Code of Chivalry: inimigo marcado sofre um ferimento a mais dos golpes corpo a corpo de quem marcou.
        if (t.limited.includes('chiv' + a.owner)) w++;
      }
      if (o.vsHigher && this.level(t) > this.level(a)) w++;
      if (o.extraVsLowerEq && this.level(t) <= this.level(a)) w++;
      if (o.spell && a.id === '066' && t.orient === 'spent') w++;
      if (helix) w++;
      if (chosenOn) w++;
      if (!o.ranged) w += await this.rabidBite(a, t);
      w = await NV.strikeWounds(this, a, t, !!o.ranged, w);
      if (!this.inPlay(t)) return;
      // R'Veeka: golpes que causariam mais de 1 ferimento causam só 1 nela.
      if (t.id === 'YS08' && w > 1) w = 1;
      let noReduce = !!o.noReduce || NV.noReduce(this, a, !!o.ranged) || HB.noReduce(this, a, !!o.ranged) || FX3.noReduce(a, !!o.ranged);
      if (!noReduce) noReduce = await this.heresk(a, t);
      if (local.crush) await this.crushItem(a, t);
      if (o.banish) t.banish = true;
      const watchers = NV.deathWatchers(this, t);
      const killedLevel = this.level(t);
      const killedAt = this.pos(t);
      const killedOrient = t.orient;
      this.lastStrikeAdj = this.adjacent(t);
      this.fromStrike = true;
      const wasMelee = this.meleeStrike;
      this.meleeStrike = !o.ranged;
      try {
        await this.applyWounds(t, w, a, noReduce);
      } finally {
        this.fromStrike = false;
        this.meleeStrike = wasMelee;
      }
      if (this.inPlay(t)) t.banish = false;
      else {
        await NV.afterStrikeKill(this, watchers);
        await NV.afterKillBy(this, a, killedLevel);
        await NV.afterStrikeKilled(this, a, t, killedAt, killedOrient);
        if (o.onKill) await o.onKill(t);
      }
    }
    if (cianeHurt && this.inPlay(a)) await this.applyWounds(a, 1, null);
    if (!o.ranged && this.inPlay(t) && this.inPlay(a)) await this.shieldReact(t, a);
    if (hit && o.ranged) await FX4.afterRangedHit(this, a, t);
    if (hit && !o.ranged) {
      await this.afterMeleeHit(a, t);
      await NV.afterMeleeHit(this, a, t);
    }
    if (!o.ranged && this.inPlay(t) && this.inPlay(a)) await this.riposte(t, a);
    if (!o.ranged && this.inPlay(t) && this.inPlay(a)) await HR.contraAtaque(this, t, a);
    if (!o.ranged) await NV.afterMeleeStrike(this, a, t);
  }

  /** Contra-ataque (603.9): depois de sofrer um golpe corpo a corpo, teste CD 20 para golpear de volta. */
  /** Bônus de Carisma do personagem, ou null se ele não tem esse feat (impresso ou por item). */
  /** Bônus de Marksmanship (traço "Marksmanship +N"), ou null se o personagem não tem o talento. */
  marksBonus(x: Unit): number | null {
    // Skeletal Archer (X134): Marksmanship +8 enquanto houver uma masmorra em jogo.
    const dg = x.id === 'X134' && this.s.dungeon ? 8 : 0;
    const shroud = FX4.marksBonus(x);
    const v = NV.traitValue(x, 'Marksmanship') + (x.permFeat?.marksmanship ?? 0) + dg + shroud;
    const has = dg > 0 || shroud > 0 || def(x.id).traits.some((t) => t.startsWith('Marksmanship')) || (x.permFeat?.marksmanship ?? null) !== null;
    return has || v !== 0 ? v : null;
  }

  /** Marksmanship (603.5), Reação Limitada: antes de mirar um golpe à distância (que não é magia), teste CD 20;
   *  se passar, escolha: mirar uma fileira a mais, +5 na rolagem ou um ferimento a mais. */
  async marksmanship(a: Unit, o: StrikeOpts, mk: { atk: number; extra: number; range: boolean }): Promise<void> {
    const own = this.marksBonus(a);
    const b = o.mark === undefined ? own : (own ?? 0) + o.mark;
    if (b === null || !this.canAct(a) || a.limited.includes('marksmanship')) return;
    const c = await this.askReact(a.owner, `${this.name(a)} vai fazer um golpe à distância. Reagir?`, [{ label: `Marksmanship ${this.fmt(b)}: teste CD 20 para melhorar o golpe`, unitUid: a.uid }]);
    if (c !== 0) return;
    a.limited.push('marksmanship');
    // Xcalam Coatl (X365): advantage on the next roll also applies to Marksmanship
    const marksmanshipAdv = FX4.takeAdv(this, a);
    const n = marksmanshipAdv ? Math.max(this.d20(), this.d20()) : this.d20();
    const bonus = this.skill(a) + b;
    const ok = n !== 1 && (n === 20 || n + bonus >= 20);
    await this.emit({ t: 'roll', unit: a.uid, dice: marksmanshipAdv ? [n, n] : [n], kept: n, bonus, total: n + bonus, vs: 20, label: 'Teste de Marksmanship', ok });
    if (!ok) return;
    const opts = ['Um ferimento a mais se acertar', '+5 na rolagem do golpe'];
    if (!o.target) opts.push('Mirar uma fileira a mais de distância');
    const k = await this.pickOption(a.owner, `Marksmanship de ${this.name(a)}: escolha o efeito`, opts, false, 'marksmanship');
    if (k === 1) mk.atk += 5;
    else if (k === 2) mk.range = true;
    else mk.extra += 1;
    await this.emit({ t: 'ability', unit: a.uid, text: `Marksmanship: ${opts[Math.max(0, k)]}` });
  }

  charismaBonus(x: Unit): number | null {
    const pc = x.permFeat?.charisma;
    const own = def(x.id).charisma !== undefined || pc !== undefined ? (def(x.id).charisma ?? 0) + (pc ?? 0) : undefined;
    const fromItems = x.items.filter((i) => def(i.id).charisma !== undefined);
    const brace = NV.charismaExtra(x);
    if (own === undefined && !fromItems.length && brace === null) return null;
    return (own ?? 0) + (brace ?? 0) + fromItems.reduce((s, i) => s + (def(i.id).charisma ?? 0), 0);
  }

  /** Carisma (603.2): antes de um personagem a até duas fileiras rolar o golpe, teste CD 20 dá
   *  vantagem (se for aliado) ou desvantagem (se for inimigo). Devolve 1, -1 ou 0. */
  async charisma(a: Unit, hasAdv: boolean): Promise<number> {
    for (const p of [...this.foes(a.owner), ...this.allies(a.owner)]) {
      const friendly = !this.isFoe(p, a.owner);
      if (friendly && hasAdv) continue;
      const cands = this.units(p).filter((x) => this.charismaBonus(x) !== null && this.canAct(x) && !x.limited.includes('charisma') && this.dist(x, a) <= 2);
      if (!cands.length) continue;
      const c = await this.askReact(
        p,
        `${this.name(a)} vai rolar o golpe. Reagir?`,
        cands.map((x) => ({ label: `Carisma ${this.fmt(this.charismaBonus(x)!)} (${this.name(x)}): teste CD 20 para dar ${friendly ? 'vantagem' : 'desvantagem'}`, unitUid: x.uid })),
      );
      if (c < 0) continue;
      const x = cands[c];
      x.limited.push('charisma');
      // Xcalam Coatl (X365): advantage on the next roll also applies to Charisma
      const charismaAdv = FX4.takeAdv(this, x);
      const n = charismaAdv ? Math.max(this.d20(), this.d20()) : this.d20();
      const b = this.skill(x) + this.charismaBonus(x)!;
      const ok = n !== 1 && (n === 20 || n + b >= 20);
      await this.emit({ t: 'roll', unit: x.uid, dice: charismaAdv ? [n, n] : [n], kept: n, bonus: b, total: n + b, vs: 20, label: 'Teste de Carisma', ok });
      if (ok) {
        this.log(`${this.name(x)} usa Carisma: ${this.name(a)} rola com ${friendly ? 'vantagem' : 'desvantagem'}.`);
        return friendly ? 1 : -1;
      }
    }
    return 0;
  }

  async riposte(x: Unit, a: Unit): Promise<void> {
    const bonus = (def(x.id).riposte ?? 0) + (x.permFeat?.riposte ?? 0) + (x.limited.includes('rabinus') ? 5 : 0) + HB.riposteBonus(this, x);
    if (!bonus || x.owner === a.owner || !this.canAct(x) || x.limited.includes('riposte')) return;
    const c = await this.askReact(x.owner, `${this.name(a)} golpeou ${this.name(x)}. Reagir?`, [{ label: `Contra-ataque +${bonus}: teste CD 20 para golpear ${this.name(a)}`, unitUid: x.uid }]);
    if (c !== 0) return;
    x.limited.push('riposte');
    const n = this.d20();
    const b = this.skill(x) + bonus;
    const ok = n !== 1 && (n === 20 || n + b >= 20);
    await this.emit({ t: 'roll', unit: x.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: 20, label: 'Teste de Contra-ataque', ok });
    if (ok && this.inPlay(a)) await this.strike(x, { target: a, noRedirect: true });
  }

  /** Pious Rebuke (da mão do oponente de a). Devolve true se o golpe foi cancelado. */
  async piousRebuke(a: Unit): Promise<boolean> {
    for (const q of this.foes(a.owner)) {
    const card = this.s.players[q].hand.find((c) => c.id === '175');
    if (!card) continue;
    const perfs = this.units(q).filter((x) => x.orient === 'ready' && this.canPerform(x, '175'));
    const c = await this.askReact(q, `${this.name(a)} vai golpear. Reagir?`, perfs.map((x) => ({ label: `Pious Rebuke (por ${this.name(x)}, fica gasto): teste de vontade CD ${10 + this.skill(x)}`, cardUid: card.uid, unitUid: x.uid })));
    if (c < 0) continue;
    const perf = perfs[c];
    let failed = false;
    await this.withActionCard(q, perf, card, async () => {
      perf.orient = 'spent';
      await this.emit({ t: 'orient', unit: perf.uid });
      const dc = 10 + this.skill(perf);
      const n = this.d20();
      const ok = n !== 1 && (n === 20 || n + this.skill(a) >= dc);
      await this.emit({ t: 'roll', unit: a.uid, dice: [n], kept: n, bonus: this.skill(a), total: n + this.skill(a), vs: dc, label: 'Teste de vontade (Pious Rebuke)', ok });
      failed = !ok;
    });
    if (!failed || !this.inPlay(a)) return false;
    await this.say(`${this.name(a)} falhou: o golpe é cancelado e ele golpeia o próprio exército.`, q);
    const own = this.units(a.owner).filter((x) => x !== a);
    if (!own.length) return true;
    const t = await this.pickUnit(a.owner, own, `${this.name(a)} golpeia quem do próprio exército?`, 'selfStrike', { auto: true });
    if (t) await this.strike(a, { target: t, noRedirect: true });
    return true;
    }
    return false;
  }

  /** Reações depois que um personagem vira alvo de um golpe.
   * @param sure Se true, pula redirecionamento/cancelamento (Sir'kan), mas mantém bônus de CA/falha crítica. */
  async afterTargeted(a: Unit, t: Unit, ranged: boolean, noRedirect = false, sure = false): Promise<{ t: Unit | null; cancel?: boolean; autoMiss?: boolean }> {
    const q = t.owner;
    const pl = this.s.players[q];
    // I Have Your Back: outro personagem da fileira puxa o golpe para si (Golpe Certeiro não deixa).
    const ihb = pl.hand.find((c) => c.id === '191');
    if (ihb && !a.temp.trueStrike && !noRedirect && q !== a.owner && !sure) {
      const row = this.s.players[q].ranks[this.pos(t).r] ?? [];
      const perfs = row.filter((x) => x !== t && this.canPerform(x, '191'));
      const c = await this.askReact(q, `${this.name(a)} mira ${this.name(t)}. Reagir?`, perfs.map((x) => ({ label: `I Have Your Back: ${this.name(x)} recebe o golpe`, cardUid: ihb.uid, unitUid: x.uid })));
      if (c >= 0) {
        const perf = perfs[c];
        await this.withActionCard(q, perf, ihb, async () => {
          await this.emit({ t: 'ability', unit: perf.uid, text: 'Eu te protejo!' });
        });
        t = perf;
      }
    }
    // Storm Dasher, Reação uma vez por turno: golpe (corpo a corpo ou à distância) contra uma Rena sua é cancelado.
    if (!sure && q !== a.owner && def(t.id).traits.includes('Reindeer')) {
      const sd = this.units(q).filter((x) => x.id === 'RD03' && this.canAct(x) && !x.limited.includes('dasher'));
      const c = sd.length ? await this.askReact(q, `${this.name(a)} mira ${this.name(t)}. Reagir?`, sd.map((x) => ({ label: 'Storm Dasher: cancelar o golpe contra a Rena', unitUid: x.uid }))) : -1;
      if (c >= 0) {
        sd[c].limited.push('dasher');
        await this.emit({ t: 'ability', unit: t.uid, text: 'Golpe cancelado' });
        return { t, cancel: true };
      }
    }
    // Defender (603.3): um personagem adjacente ao alvo, com Defender, testa CD 20 e recebe o golpe.
    if (!noRedirect && q !== a.owner && !sure) {
      const getDefend = (x: Unit) => (def(x.id).defend ?? 0) + (x.limited.includes('guardduty') ? 10 : 0);
      const dfs = [...this.adjacent(t), ...SN.defenders(this, t)].filter((x) => getDefend(x) > 0 && this.canAct(x) && x.limited.filter((k) => k === 'defend').length < SN.defendLimit(x));
      const c = dfs.length ? await this.askReact(q, `${this.name(a)} mira ${this.name(t)}. Reagir?`, dfs.map((x) => ({ label: `Defender +${getDefend(x)} (${this.name(x)}): teste CD 20 para receber o golpe`, unitUid: x.uid }))) : -1;
      if (c >= 0) {
        const x = dfs[c];
        x.limited.push('defend');
        // Xcalam Coatl (X365): advantage on the next roll also applies to Defender
        const defenderAdv = FX4.takeAdv(this, x);
        const n = defenderAdv ? Math.max(this.d20(), this.d20()) : this.d20();
        const b = this.skill(x) + getDefend(x);
        const ok = n !== 1 && (n === 20 || n + b >= 20);
        await this.emit({ t: 'roll', unit: x.uid, dice: defenderAdv ? [n, n] : [n], kept: n, bonus: b, total: n + b, vs: 20, label: 'Teste de Defender', ok });
        if (ok) {
          t = x;
          await this.emit({ t: 'ability', unit: x.uid, text: 'Defende!' });
        }
      }
    }
    // Anticipate: o ladino alvo golpeia primeiro quem o mirou.
    await this.anticipate(t, a);
    if (!this.inPlay(a) || !this.inPlay(t)) return { t, cancel: true };
    // Confound (Baralho do Felipe): redireciona ou cancela o golpe.
    if (!sure) {
      const cf = await NV.confound(this, a, t, ranged, noRedirect);
      if (cf.cancel) return { t, cancel: true };
      t = cf.t;
      if (!this.inPlay(a) || !this.inPlay(t)) return { t, cancel: true };
    }
    // Baralho do Felipe (Duke Richter, Abd al-Rahiim, ficha de Armadilha).
    {
      const fx = await FX.afterTargeted(this, a, t, noRedirect);
      if (fx.cancel) return { t: fx.t, cancel: true };
      t = fx.t;
      if (!this.inPlay(a) || !this.inPlay(t)) return { t, cancel: true };
    }
    let plateMiss = false;
    // Itens da Expansão 2026 (Swampbook, Teufeltiger's Shroud redirecionam; Sunforge Aspis e Shocksaber dão CA no golpe; Ablung's Plate falha crítica).
    {
      const q4 = await FX4.afterTargeted(this, a, t, ranged, noRedirect, sure);
      if (q4.cancel) return { t: q4.t, cancel: true };
      t = q4.t;
      plateMiss = q4.autoMiss === true;
    }
    // Zaina (X342): reage a um golpe à distância com um golpe corpo a corpo.
    await FX3.afterTargeted(this, a, t, ranged);
    if (!this.inPlay(a) || !this.inPlay(t)) return { t, cancel: true };
    // Squire Orban: o golpe corpo a corpo contra o seu Warlord guerreiro adjacente vai para Orban.
    if (!sure && !ranged && !noRedirect && q !== a.owner && t.warlord && this.hasClass(t, 'fighter')) {
      const orb = this.adjacent(t).filter((x) => x.id === 'TK07' && this.canAct(x));
      const c = orb.length ? await this.askReact(q, `${this.name(a)} mira ${this.name(t)}. Reagir?`, orb.map((x) => ({ label: 'Squire Orban: receber o golpe no lugar do Warlord', unitUid: x.uid }))) : -1;
      if (c >= 0) {
        t = orb[c];
        await this.emit({ t: 'ability', unit: t.uid, text: 'Pelo meu senhor!' });
      }
    }
    // Sudden Reversal: um guerreiro seu avança (ou muda de lugar) e, se ficar ao lado do alvo da primeira fileira, recebe o golpe.
    const srv = pl.hand.find((c) => c.id === 'TK19');
    if (srv && !sure && !ranged && !noRedirect && q !== a.owner && this.pos(t).r === 0) {
      const perfs = this.units(q).filter((x) => x !== t && this.canPerform(x, 'TK19') && this.hasClass(x, 'fighter'));
      const c = await this.askReact(q, `${this.name(a)} mira ${this.name(t)}. Reagir?`, perfs.map((x) => ({ label: `Sudden Reversal: ${this.name(x)} ${this.pos(x).r > 0 ? 'avança' : 'muda de lugar'} e pode receber o golpe`, cardUid: srv.uid, unitUid: x.uid })));
      if (c >= 0) {
        const perf = perfs[c];
        const tt = t;
        let redirect = false;
        await this.withActionCard(q, perf, srv, async () => {
          await this.moveUnit(perf, this.pos(perf).r > 0 ? -1 : 0, q);
          redirect = this.inPlay(perf) && this.adjacent(tt).includes(perf);
        });
        if (redirect) {
          t = perf;
          await this.emit({ t: 'ability', unit: perf.uid, text: 'Recebe o golpe!' });
        }
      }
    }
    // Dupe: só contra golpe corpo a corpo, precisa de outro lugar na fileira.
    const dupe = pl.hand.find((c) => c.id === '204');
    if (dupe && !ranged && this.canPerform(t, '204') && (this.s.players[q].ranks[this.pos(t).r]?.length ?? 0) > 1) {
      const c = await this.askReact(q, `${this.name(a)} vai golpear ${this.name(t)}. Reagir?`, [{ label: `Dupe: ${this.name(t)} troca de lugar e o golpe falha`, cardUid: dupe.uid, unitUid: t.uid }]);
      if (c === 0) {
        const tt = t;
        await this.withActionCard(q, tt, dupe, async () => {
          await this.moveUnit(tt, 0, q);
          const dc = 8 + this.skill(tt);
          const n = this.d20();
          const ok = n !== 1 && (n === 20 || n + this.skill(a) >= dc);
          await this.emit({ t: 'roll', unit: a.uid, dice: [n], kept: n, bonus: this.skill(a), total: n + this.skill(a), vs: dc, label: 'Teste de destreza (Dupe)', ok });
          if (!ok && this.inPlay(a)) {
            a.limited.push('nomelee');
            await this.emit({ t: 'ability', unit: a.uid, text: 'Sem golpes corpo a corpo neste turno' });
          }
        });
        return { t, autoMiss: true };
      }
    }
    // Shield Rune, Reação de Gastar: depois que um personagem for alvo de golpe à distância, cancela.
    const sr = pl.hand.find((c) => c.id === '181');
    if (sr && ranged && q !== a.owner) {
      const perfs = this.units(q).filter((x) => x.orient === 'ready' && this.canPerform(x, '181'));
      const c = await this.askReact(q, `${this.name(a)} mira ${this.name(t)} à distância. Reagir?`, perfs.map((x) => ({ label: `Shield Rune (por ${this.name(x)}, fica gasto): cancelar o golpe`, cardUid: sr.uid, unitUid: x.uid })));
      if (c >= 0) {
        const perf = perfs[c];
        await this.withActionCard(q, perf, sr, async () => {
          perf.orient = 'spent';
          await this.emit({ t: 'orient', unit: perf.uid });
          await this.emit({ t: 'ability', unit: t.uid, text: 'Golpe cancelado' });
        });
        return { t, cancel: true };
      }
    }
    // Furtividade (Keen Eared Sentry +9, Rapid Dash 20, traço Stealth +X): teste de Furtividade CD 20 cancela o golpe, uma vez.
    const stealth = t.temp.stealth + (def(t.id).stealth ?? 0) + (t.permFeat?.stealth ?? 0) + NV.traitValue(t, 'Stealth') + t.items.reduce((v, i) => v + (def(i.id).stealth ?? 0), 0);
    if ((stealth > 0 || def(t.id).traits.includes('Stealth +0')) && this.canAct(t) && !t.limited.includes('stealth')) {
      const c = await this.askReact(q, `${this.name(a)} mira ${this.name(t)}. Reagir?`, [{ label: `Furtividade: tentar cancelar o golpe (CD 20)`, unitUid: t.uid }]);
      if (c === 0) {
        t.limited.push('stealth');
        const n = this.d20();
        const b = this.skill(t) + stealth;
        const ok = n !== 1 && (n === 20 || n + b >= 20);
        await this.emit({ t: 'roll', unit: t.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: 20, label: 'Teste de Furtividade', ok });
        if (ok) {
          await this.say(`${this.name(t)} some nas sombras: golpe cancelado.`, q);
          return { t, cancel: true };
        }
      }
    }
    if (!sure && (await HR.furtividade(this, t, a))) return { t, cancel: true };
    // Quick Shielding: alguém a até duas fileiras dá ao alvo CA igual ao próprio nível.
    const qsh = pl.hand.find((c) => c.id === '176');
    if (qsh) {
      const perfs = this.units(q).filter((x) => this.canPerform(x, '176') && this.dist(x, t) <= 2).sort((x, y) => this.level(y) - this.level(x)).slice(0, 3);
      const c = await this.askReact(q, `${this.name(a)} mira ${this.name(t)}. Reagir?`, perfs.map((x) => ({ label: `Quick Shielding (por ${this.name(x)}): +${this.level(x)} de CA`, cardUid: qsh.uid, unitUid: x.uid })));
      if (c >= 0) {
        const perf = perfs[c];
        await this.withActionCard(q, perf, qsh, async () => {
          t.temp.ac += this.level(perf);
          await this.emit({ t: 'ability', unit: t.uid, text: `+${this.level(perf)} CA` });
        });
      }
    }
    // 2x2: o parceiro também pode reagir por quem está sendo atacado (Quick Shielding: bônus de CA no aliado)
    for (const q2 of this.allies(q).filter((z) => z !== q)) {
      const h = this.s.players[q2].hand.find((c) => c.id === '176');
      if (!h || this.s.players[q2].out) continue;
      const perfs = this.units(q2).filter((x) => this.canPerform(x, '176') && Math.abs(this.rankNo(x) - this.rankNo(t)) <= 2).sort((x, y) => this.level(y) - this.level(x)).slice(0, 3);
      if (!perfs.length) continue;
      const c = await this.askReact(q2, `${this.name(a)} mira ${this.name(t)}, do seu aliado. Reagir?`, perfs.map((x) => ({ label: `Quick Shielding (por ${this.name(x)}): +${this.level(x)} de CA no aliado`, cardUid: h.uid, unitUid: x.uid })));
      if (c >= 0) {
        const perf = perfs[c];
        await this.withActionCard(q2, perf, h, async () => {
          t.temp.ac += this.level(perf);
          await this.emit({ t: 'ability', unit: t.uid, text: `+${this.level(perf)} CA` });
        });
      }
    }
    return plateMiss ? { t, autoMiss: true } : { t };
  }

  /** Janela de reações antes de rolar um golpe (Quick Strength, Cleave, Crush, Assassin's Strike). */
  async beforeStrikeRoll(a: Unit, t: Unit, ranged: boolean, local: { extra: number; atk: number; adv: boolean; crush: boolean; improvisedWeapon: boolean; strikeRoll: number; dis: boolean }): Promise<void> {
    const p = a.owner;
    const pl = this.s.players[p];
    for (let guard = 0; guard < 6; guard++) {
      const opts: ReactOpt[] = [];
      const acts: (() => Promise<void>)[] = [];
      const qs = pl.hand.find((c) => c.id === '177');
      if (qs && !ranged) {
        for (const perf of this.units(p).filter((x) => this.canPerform(x, '177') && this.dist(x, a) <= 2)) {
          opts.push({ label: `Quick Strength (por ${this.name(perf)}): +${this.level(perf)} ATK`, cardUid: qs.uid, unitUid: perf.uid });
          acts.push(() =>
            this.withActionCard(p, perf, qs, async () => {
              a.temp.atk += this.level(perf);
              await this.emit({ t: 'ability', unit: a.uid, text: `+${this.level(perf)} ATK` });
            }),
          );
        }
      }
      const cl = pl.hand.find((c) => c.id === '186');
      if (cl && !ranged && this.canPerform(a, '186')) {
        opts.push({ label: 'Cleave: este golpe causa +1 ferimento', cardUid: cl.uid, unitUid: a.uid });
        acts.push(() =>
          this.withActionCard(p, a, cl, async () => {
            local.extra++;
            await this.emit({ t: 'ability', unit: a.uid, text: '+1 ferimento' });
          }),
        );
      }
      const cr = pl.hand.find((c) => c.id === '187');
      if (cr && !ranged && !local.crush && this.canPerform(a, '187')) {
        opts.push({ label: 'Crush: +5 ATK e, se acertar, destrói um item do alvo', cardUid: cr.uid, unitUid: a.uid });
        acts.push(() =>
          this.withActionCard(p, a, cr, async () => {
            local.atk += 5;
            local.crush = true;
            await this.emit({ t: 'ability', unit: a.uid, text: '+5 ATK' });
          }),
        );
      }
      const as = pl.hand.find((c) => c.id === '198');
      if (as && !local.adv && t.orient === 'spent' && this.canPerform(a, '198')) {
        opts.push({ label: "Assassin's Strike: vantagem e +1 ferimento contra o gasto", cardUid: as.uid, unitUid: a.uid });
        acts.push(() =>
          this.withActionCard(p, a, as, async () => {
            local.adv = true;
            local.extra++;
            await this.emit({ t: 'ability', unit: a.uid, text: 'Vantagem, +1 ferimento' });
          }),
        );
      }
      const rock = a.items.find((i) => i.id === '338' && i.orient === 'ready');
      if (rock && !ranged && this.canAct(a)) {
        opts.push({ label: 'Rockarm: este golpe causa +1 ferimento (gasta o Rockarm)', unitUid: a.uid });
        acts.push(async () => {
          rock.orient = 'spent';
          local.extra++;
          await this.emit({ t: 'ability', unit: a.uid, text: '+1 ferimento' });
        });
      }
      // Punitive Strike (X392): Reação - antes deste personagem fazer uma rolagem de golpe corpo a corpo: o golpe ganha +3 de ATK.
      const ps = pl.hand.find((c) => c.id === 'X392' && this.canPerform(a, 'X392'));
      if (ps && !ranged && this.canAct(a)) {
        opts.push({ label: 'Punitive Strike: +3 ATK neste golpe', cardUid: ps.uid, unitUid: a.uid });
        acts.push(() => this.withActionCard(p, a, ps, async () => {
          local.atk += 3;
          await this.emit({ t: 'ability', unit: a.uid, text: '+3 ATK (Punitive Strike)' });
        }));
      }
      // Improvised Weapon (X404): Reação - antes de rolagem de golpe corpo a corpo: +3 ATK e conta como tendo Arma equipada.
      const iw = pl.hand.find((c) => c.id === 'X404' && this.canPerform(a, 'X404'));
      if (iw && !ranged && this.canAct(a)) {
        opts.push({ label: 'Improvised Weapon: +3 ATK e conta como Arma equipada', cardUid: iw.uid, unitUid: a.uid });
        acts.push(() => this.withActionCard(p, a, iw, async () => {
          local.atk += 3;
          local.improvisedWeapon = true; // marca que conta como Arma equipada neste golpe
          await this.emit({ t: 'ability', unit: a.uid, text: '+3 ATK, Arma equipada (Improvised Weapon)' });
        }));
      }
      // Blackoak Arrows (X405): Reação - antes de rolagem de golpe à distância: +3 na rolagem.
      const ba = pl.hand.find((c) => c.id === 'X405' && this.canPerform(a, 'X405'));
      if (ba && ranged && this.canAct(a)) {
        opts.push({ label: 'Blackoak Arrows: +3 na rolagem do dado', cardUid: ba.uid, unitUid: a.uid });
        acts.push(() => this.withActionCard(p, a, ba, async () => {
          local.strikeRoll += 3;
          await this.emit({ t: 'ability', unit: a.uid, text: '+3 na rolagem (Blackoak Arrows)' });
        }));
      }
      // Crypt Wine (X406): Reação - antes de rolagem de golpe à distância: o golpe causa um ferimento a mais.
      const cw = pl.hand.find((c) => c.id === 'X406' && this.canPerform(a, 'X406'));
      if (cw && ranged && this.canAct(a)) {
        opts.push({ label: 'Crypt Wine: +1 ferimento neste golpe à distância', cardUid: cw.uid, unitUid: a.uid });
        acts.push(() => this.withActionCard(p, a, cw, async () => {
          local.extra++;
          await this.emit({ t: 'ability', unit: a.uid, text: '+1 ferimento (Crypt Wine)' });
        }));
      }
      // Dizzying Footwork (X408): se o atacante foi marcado com 'dizzying', aplica desvantagem.
      if (a.limited.includes('dizzying')) {
        local.dis = true;
        a.limited = a.limited.filter((k) => k !== 'dizzying');
        await this.emit({ t: 'ability', unit: a.uid, text: 'Desvantagem (Dizzying Footwork)' });
      }
      // o talento da própria carta (Dragon Turtle), o ganho para sempre (permFeat) e o dos itens
      const pa = a.items.reduce((sum, i) => sum + (def(i.id).powerattack ?? 0), (def(a.id).powerattack ?? 0) + (a.permFeat?.powerattack ?? 0)) + (a.limited.includes('rabinus') ? 5 : 0) + FX3.powerattack(this, a);
      if (pa && !ranged && this.canAct(a) && a.limited.filter((k) => k === 'powerattack').length < (a.items.some((i) => i.id === NV.N.belt) && this.hasTrait(a, 'Barbarian') ? 2 : 1)) {
        opts.push({ label: `Ataque Poderoso +${pa}: teste CD 20 para +1 ferimento`, unitUid: a.uid });
        acts.push(async () => {
          a.limited.push('powerattack');
          const n = this.d20();
          const b = this.skill(a) + pa;
          const ok = n !== 1 && (n === 20 || n + b >= 20);
          await this.emit({ t: 'roll', unit: a.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: 20, label: 'Teste de Ataque Poderoso', ok });
          if (ok) local.extra++;
        });
      }
      if (!ranged && HR.pode(this, a, 'powerattack')) {
        opts.push({ label: 'Ataque Poderoso: teste CD 20 para +1 ferimento', unitUid: a.uid });
        acts.push(async () => {
          if (await HR.teste(this, a)) local.extra++;
        });
      }
      if (!opts.length) return;
      const c = await this.askReact(p, `${this.name(a)} vai rolar um golpe. Reagir?`, opts);
      if (c < 0) return;
      await acts[c]();
    }
  }

  async crushItem(a: Unit, t: Unit): Promise<void> {
    if (!t.items.length) return;
    const k = t.items.length > 1 ? await this.pickOption(a.owner, `Crush: qual item de ${this.name(t)} destruir?`, t.items.map((i) => this.name(i)), false, 'crush') : 0;
    const it = t.items[Math.max(0, k)];
    t.items.splice(t.items.indexOf(it), 1);
    this.discardItem(t.owner, it);
    this.log(`Crush destrói ${this.name(it)}.`);
    await this.emit({ t: 'ability', unit: t.uid, text: `${this.name(it)} destruído` });
  }

  /** Alinhamento oposto (203.3). Carta sem alinhamento registrado conta como oposta, para Chosen funcionar contra os decks antigos. */
  oppositeAlign(al: 'good' | 'evil' | undefined, t: Unit): boolean {
    const ta = def(t.id).align;
    return !al || !ta || al !== ta;
  }

  /** Heresk: uma vez por turno, os ferimentos do golpe de um personagem seu não podem ser reduzidos. */
  async heresk(a: Unit, t: Unit): Promise<boolean> {
    const h = this.units(a.owner).find((x) => x.id === 'YS05' && this.canAct(x) && !x.limited.includes('heresk'));
    if (!h || !this.inPlay(t)) return false;
    const c = await this.askReact(a.owner, `${this.name(a)} acertou ${this.name(t)}. Reagir?`, [{ label: 'Heresk: os ferimentos deste golpe não podem ser reduzidos', unitUid: h.uid }]);
    if (c !== 0) return false;
    h.limited.push('heresk');
    await this.emit({ t: 'ability', unit: h.uid, text: 'Sem redução!' });
    return true;
  }

  /** Rabid Bite (da mão ou anexada à Forma): antes dos ferimentos corpo a corpo, Fortitude CD 15 ou +1 ferimento. */
  async rabidBite(a: Unit, t: Unit): Promise<number> {
    const pl = this.s.players[a.owner];
    const hand = pl.hand.find((c) => c.id === 'LF09');
    const fromHand = !!hand && this.canPerform(a, 'LF09');
    const att = !a.limited.includes('rabid') && a.items.some((i) => (i.attached ?? []).some((c) => c.id === 'LF09')) && this.canAct(a);
    if (!fromHand && !att) return 0;
    const opts: ReactOpt[] = [];
    if (att) opts.push({ label: 'Rabid Bite (anexada à Forma): Fortitude CD 15 ou +1 ferimento', unitUid: a.uid });
    if (fromHand) opts.push({ label: 'Rabid Bite (da mão): Fortitude CD 15 ou +1 ferimento', cardUid: hand!.uid, unitUid: a.uid });
    const c = await this.askReact(a.owner, `${this.name(a)} vai ferir ${this.name(t)}. Reagir?`, opts);
    if (c < 0) return 0;
    let extra = 0;
    const roll = async () => {
      const ok = await this.save(t, 15, 'Teste de Fortitude (Rabid Bite)');
      if (!ok) extra = 1;
      await this.emit({ t: 'ability', unit: t.uid, text: ok ? 'Resistiu à mordida' : 'Mordida raivosa: +1 ferimento' });
    };
    if (att && c === 0) {
      a.limited.push('rabid');
      await roll();
    } else await this.withActionCard(a.owner, a, hand!, roll);
    return extra;
  }

  /** Reações depois de um golpe corpo a corpo que acertou (Stirges, Tunnel Worm). */
  async afterMeleeHit(a: Unit, t: Unit): Promise<void> {
    // Assault on Mourn: o Licantropo que acertou um inimigo anexa a carta a ele.
    const am = this.s.players[a.owner].hand.find((c) => c.id === 'LF11');
    if (am && this.isFoe(t.owner, a.owner) && this.inPlay(a) && this.inPlay(t) && this.canPerform(a, 'LF11')) {
      const c = await this.askReact(a.owner, `${this.name(a)} acertou ${this.name(t)}. Reagir?`, [{ label: 'Assault on Mourn: anexar a ele (seus Licantropos ganham a ordem de mover)', cardUid: am.uid, unitUid: a.uid }]);
      if (c === 0) {
        await this.withActionCard(a.owner, a, am, async () => {
          await this.emit({ t: 'ability', unit: t.uid, text: 'Assault on Mourn' });
        });
        const pl = this.s.players[a.owner];
        const k = pl.discard.indexOf(am);
        if (k >= 0 && this.inPlay(t)) {
          pl.discard.splice(k, 1);
          (t.attached ??= []).push({ uid: am.uid, id: am.id, owner: a.owner });
          await this.emit({ t: 'sync' });
        }
      }
    }
    if (a.id === '107' && this.inPlay(a) && this.canAct(a) && this.inPlay(t)) {
      const c = await this.askReact(a.owner, 'Dreadfang acertou. Reagir?', [{ label: `Dreadfang: ${this.name(t)} faz teste de veneno CD 16 ou sofre um ferimento`, unitUid: a.uid }]);
      if (c === 0) {
        const n = this.d20();
        const ok = n !== 1 && (n === 20 || n + this.skill(t) >= 16);
        await this.emit({ t: 'roll', unit: t.uid, dice: [n], kept: n, bonus: this.skill(t), total: n + this.skill(t), vs: 16, label: 'Teste de veneno (Dreadfang)', ok });
        if (!ok) await this.applyWounds(t, 1, a);
        if (!this.inPlay(t)) return;
      }
    }
    if (a.id === '122' && this.inPlay(a) && this.canAct(a) && !a.limited.includes('stirges') && this.meleeTargets(a).length) {
      const c = await this.askReact(a.owner, 'Stirges acertou. Reagir?', [{ label: 'Stirges: fazer outro golpe corpo a corpo', unitUid: a.uid }]);
      if (c === 0) {
        a.limited.push('stirges');
        await this.strike(a, {});
      }
    }
    if (a.id === '129' && !this.inPlay(t) && this.inPlay(a)) {
      const row = this.s.players[a.owner].ranks[this.pos(a).r] ?? [];
      if (row.length > 1) {
        const c = await this.askReact(a.owner, 'Tunnel Worm matou. Reagir?', [{ label: 'Tunnel Worm: mudar um personagem de lugar nesta fileira', unitUid: a.uid }]);
        if (c === 0) {
          const m = await this.pickUnit(a.owner, row, 'Quem muda de lugar?', 'move', { auto: true });
          if (m) await this.moveUnit(m, 0, a.owner);
        }
      }
    }
  }

  /** Ghed Daucet: depois que um personagem a até uma fileira atacar com ATK menor que 4, atordoa. */
  async daucetReact(x: Unit): Promise<void> {
    if (!this.inPlay(x) || x.orient === 'stunned' || this.foes(x.owner).every((q) => this.warded(x, q))) return;
    const atk = (def(x.id).atk[0] ?? 0) + this.atkBonus(x);
    for (const d of this.foeUnits(x.owner)) {
      if (d.id !== '012' || !this.canAct(d) || d.limited.includes('daucet') || this.dist(d, x) > 1 || atk >= this.level(d)) continue;
      const c = await this.askReact(d.owner, `${this.name(x)} atacou com ATK ${this.fmt(atk)}.`, [{ label: `Ghed Daucet: atordoar ${this.name(x)}`, unitUid: d.uid }]);
      if (c < 0) continue;
      d.limited.push('daucet');
      if (SN.firm(x)) continue;
      x.orient = 'stunned';
      await this.emit({ t: 'ability', unit: d.uid, text: 'Atordoa!' });
      await this.emit({ t: 'orient', unit: x.uid });
      return;
    }
  }

  async afterMiss(a: Unit): Promise<void> {
    for (const q of this.foes(a.owner)) {
    if (!this.inPlay(a)) return;
    const pl = this.s.players[q];
    // Pounce (247)
    const pc = pl.hand.find((c) => c.id === '247');
    // Vex'ahlia (VEX01), Reação Gasta: depois que um personagem erra um golpe corpo a corpo, ele sofre um ferimento.
    const vex = this.units(q).find((x) => x.id === 'VEX01' && this.isReady(x) && this.canAct(x));
    if (!pc && !vex) continue;
    const pounceOpts: { label: string; cardUid: number; unitUid: number }[] = [];
    if (pc) {
      const perfs = this.units(q).filter((x) => x.orient === 'ready' && this.canPerform(x, '247'));
      for (const x of perfs) pounceOpts.push({ label: `Pounce (por ${this.name(x)}): ferir ${this.name(a)}`, cardUid: pc.uid, unitUid: x.uid });
    }
    const vexOpts: { label: string; unitUid: number }[] = vex ? [{ label: `Vex'ahlia (fica gasta): ${this.name(a)} sofre um ferimento`, unitUid: vex.uid }] : [];
    const allOpts = [...pounceOpts, ...vexOpts];
    if (!allOpts.length) continue;
    const c = await this.askReact(q, `${this.name(a)} errou o golpe. Reagir?`, allOpts);
    if (c < 0) continue;
    const isPounce = c < pounceOpts.length;
    if (isPounce) {
      const pc2 = pl.hand.find((c) => c.id === '247');
      if (!pc2) continue;
      const perf = this.units(q).find((x) => x.uid === pounceOpts[c].unitUid);
      if (!perf) continue;
      await this.withActionCard(q, perf, pc2, async () => {
        perf.orient = 'spent';
        await this.emit({ t: 'orient', unit: perf.uid });
        await this.applyWounds(a, 1, perf);
      });
    } else {
      const perf = this.units(q).find((x) => x.uid === vexOpts[c - pounceOpts.length].unitUid);
      if (!perf) continue;
      perf.orient = 'spent';
      await this.emit({ t: 'orient', unit: perf.uid });
      await this.applyWounds(a, 1, perf);
    }
    }
  }

  async shieldReact(x: Unit, a: Unit): Promise<void> {
    const sh = x.items.find((i) => i.id === '339' && i.orient === 'ready');
    if (!sh || !this.canAct(x)) return;
    const c = await this.askReact(x.owner, `${this.name(a)} golpeou ${this.name(x)}. Usar o Shield of Spurning?`, [
      { label: `Shield of Spurning: ${this.name(a)} recua uma fileira`, unitUid: x.uid },
    ]);
    if (c < 0) return;
    sh.orient = 'spent';
    await this.emit({ t: 'ability', unit: x.uid, text: 'Repele!' });
    await this.moveUnit(a, 1, x.owner);
  }

  async heal(u: Unit): Promise<void> {
    if (u.wounds > 0 && !SN.woundsLocked(u)) {
      u.wounds--;
      await this.emit({ t: 'heal', unit: u.uid });
    }
  }

  async applyWounds(t: Unit, n: number, src: Unit | null, noReduce = false): Promise<void> {
    const strikeWounds = this.fromStrike;
    this.fromStrike = false;
    if (!this.inPlay(t)) return;
    if (SN.woundsLocked(t)) noReduce = true;
    if (t.id === '136' && this.canAct(t) && !t.limited.includes('doorun') && this.meleeTargets(t).length) {
      const c = await this.askReact(t.owner, `Doo'run vai sofrer ferimento. Reagir?`, [{ label: `Doo'run: golpe corpo a corpo antes`, unitUid: t.uid }]);
      if (c === 0) {
        t.limited.push('doorun');
        await this.emit({ t: 'ability', unit: t.uid, text: 'Revida!' });
        await this.strike(t, {});
        if (!this.inPlay(t)) return;
      }
    }
    // Tyren Ruskin: gasta e se fere para reduzir em um os ferimentos de outro da fileira.
    const tr = t.owner;
    const tyrens = this.units(tr).filter((x) => x.id === '130' && x !== t && x.orient === 'ready' && this.pos(x).r === this.pos(t).r);
    if (n > 0 && tyrens.length && !noReduce) {
      const c = await this.askReact(tr, `${this.name(t)} vai sofrer ${n} ferimento(s). Reagir?`, tyrens.map((x) => ({ label: `Tyren Ruskin: sofrer 1 no lugar (fica gasto)`, unitUid: x.uid })));
      if (c >= 0) {
        const ty = tyrens[c];
        ty.orient = 'spent';
        await this.emit({ t: 'orient', unit: ty.uid });
        n--;
        await this.applyWounds(ty, 1, null);
        if (!this.inPlay(t) || n <= 0) return;
      }
    }
    if (n > 0) await FX3.beforeWounds(this, t, n); // Quicksilver Gargoyle: reação, não é redução
    if (!noReduce) n = await this.beforeWounds(t, n, strikeWounds);
    if (!noReduce && n > 0) n = await NV.beforeWounds(this, t, n, src);
    if (!noReduce && n > 0) n = await SN.beforeWounds(this, t, n);
    if (n <= 0 || !this.inPlay(t)) return;
    const adjBefore = this.adjacent(t);
    const victimLvl = this.level(t);
    const victimOwner = t.owner;
    t.wounds += n;
    if (src && this.isFoe(src.owner, t.owner)) {
      src.woundedFoe = true;
      // Princess Alizeh precisa saber que foi um personagem inimigo que matou.
      if (t.wounds >= this.hp(t)) t.limited.push('foekill');
    }
    if (src?.id === '119') t.banish = true;
    this.log(`${this.name(t)} sofre ${n} ferimento(s).`);
    await this.emit({ t: 'wound', unit: t.uid, n });
    await SN.woundReact(this, t, src);
    await this.checkDeaths();
    if (this.inPlay(t)) t.banish = false;
    if (src && !this.inPlay(t)) {
      await this.killReacts(src, adjBefore, victimLvl, victimOwner);
      await NV.afterKill(this, src, victimOwner, victimLvl);
    }
    if (this.inPlay(t)) await NV.afterWounded(this, t);
    if (this.inPlay(t)) await SN.afterWounded(this, t);
    if (this.inPlay(t) && t.id === '031' && this.canAct(t)) {
      t.temp.atk += 6;
      t.temp.extraWounds += 1;
      await this.emit({ t: 'ability', unit: t.uid, text: 'Fúria! +6 ATK' });
    }
  }

  /** Reações do dono antes de sofrer ferimentos: Escudo Simples, Fateshift, Final Blessing. Devolve quantos ferimentos sobram. */
  async beforeWounds(t: Unit, n: number, strikeWounds = false): Promise<number> {
    const q = t.owner;
    const pl = this.s.players[q];
    // R'Veeka, Reação Limitada: descarte uma carta: o golpe só causa 1 ferimento (com Warlord Mercenário, ou reduz em 1).
    const rv = this.units(q).find((x) => x.id === 'YS08' && this.canAct(x) && !x.limited.includes('rveeka'));
    const mercWl = this.units(q).some((x) => x.warlord && this.faction(x) === 'mercenary');
    if (rv && strikeWounds && pl.hand.length && (n > 1 || (mercWl && n > 0))) {
      const opts: ReactOpt[] = [];
      if (n > 1) opts.push({ label: `R'Veeka (descarta uma carta): o golpe só causa 1 ferimento`, unitUid: rv.uid });
      if (mercWl) opts.push({ label: `R'Veeka (descarta uma carta): reduzir em 1`, unitUid: rv.uid });
      const c = await this.askReact(q, `${this.name(t)} vai sofrer ${n} ferimento(s) de um golpe. Reagir?`, opts);
      if (c >= 0) {
        const k = await this.pickOption(q, "R'Veeka: qual carta descartar?", pl.hand.map((x) => this.name(x)), false, 'cloudDiscard');
        if (k >= 0 && pl.hand[k]) {
          rv.limited.push('rveeka');
          pl.discard.push(...pl.hand.splice(k, 1));
          n = opts[c].label.includes('reduzir') ? n - 1 : 1;
          await this.emit({ t: 'ability', unit: t.uid, text: `R'Veeka: ${n} ferimento(s)` });
        }
      }
    }
    // Goodwife's Parry: antes de este guerreiro sofrer ferimentos de um golpe, atordoa um Escudo dele
    // ou (na primeira fileira) −2 de CA para sempre: os ferimentos viram zero.
    const gp = pl.hand.find((c) => c.id === 'TK16');
    if (n > 0 && gp && strikeWounds && this.canPerform(t, 'TK16')) {
      const shield = t.items.find((i) => def(i.id).traits.includes('Shield') && i.orient !== 'stunned');
      const opts: ReactOpt[] = [];
      if (shield) opts.push({ label: `Goodwife's Parry: atordoar ${this.name(shield)} e não sofrer ferimentos`, cardUid: gp.uid, unitUid: t.uid });
      if (this.pos(t).r === 0) opts.push({ label: "Goodwife's Parry: −2 de CA para sempre e não sofrer ferimentos (a carta sai do jogo)", cardUid: gp.uid, unitUid: t.uid });
      const c = opts.length ? await this.askReact(q, `${this.name(t)} vai sofrer ${n} ferimento(s) de um golpe. Reagir?`, opts) : -1;
      if (c >= 0) {
        const useShield = !!shield && c === 0;
        await this.withActionCard(q, t, gp, async () => {
          if (useShield) shield!.orient = 'stunned';
          else t.permAc = (t.permAc ?? 0) + 2;
          await this.emit({ t: 'ability', unit: t.uid, text: useShield ? 'Escudo apara o golpe' : 'Apara! −2 CA para sempre' });
        });
        if (!useShield) {
          const k = pl.discard.indexOf(gp);
          if (k >= 0) pl.discard.splice(k, 1);
          this.removeCard(q, gp);
        }
        await this.emit({ t: 'sync' });
        return 0;
      }
    }
    // Lay Hands anexada: uma vez por turno, outro personagem da fileira do Paladino sofre um ferimento a menos.
    if (n > 0) {
      const { r } = this.pos(t);
      const lh = (this.s.players[q].ranks[r] ?? []).filter((x) => x !== t && this.canAct(x) && !x.limited.includes('layhands') && (x.attached ?? []).some((c) => c.id === 'TK17'));
      if (lh.length) {
        const c = await this.askReact(q, `${this.name(t)} vai sofrer ${n} ferimento(s). Reagir?`, lh.map((x) => ({ label: `Lay Hands (${this.name(x)}): um ferimento a menos`, unitUid: x.uid })));
        if (c >= 0) {
          lh[c].limited.push('layhands');
          n--;
          await this.emit({ t: 'ability', unit: t.uid, text: '−1 ferimento' });
        }
      }
    }
    const tok = t.items.find((i) => i.id === 'T01');
    if (n > 0 && tok && this.canAct(t)) {
      const c = await this.askReact(q, `${this.name(t)} vai sofrer ${n} ferimento(s). Reagir?`, [{ label: 'Escudo Simples: destruir a ficha e sofrer um a menos', unitUid: t.uid }]);
      if (c === 0) {
        t.items.splice(t.items.indexOf(tok), 1);
        n--;
        await this.emit({ t: 'ability', unit: t.uid, text: 'Escudo absorve!' });
        await this.emit({ t: 'sync' });
      }
    }
    const fs = pl.hand.find((c) => c.id === '168');
    if (n > 0 && fs && pl.deck.length) {
      const perfs = this.units(q).filter((x) => x.orient === 'ready' && this.canPerform(x, '168'));
      const c = await this.askReact(q, `${this.name(t)} vai sofrer ${n} ferimento(s). Reagir?`, perfs.map((x) => ({ label: `Fateshift (por ${this.name(x)}, fica gasto): um ferimento a menos e CA`, cardUid: fs.uid, unitUid: x.uid })));
      if (c >= 0) {
        const perf = perfs[c];
        await this.withActionCard(q, perf, fs, async () => {
          perf.orient = 'spent';
          await this.emit({ t: 'orient', unit: perf.uid });
          const top = pl.deck[pl.deck.length - 1];
          const lvl = top ? def(top.id).level : 0;
          if (top) await this.say(`Fateshift revela ${this.name(top)} (nível ${lvl}).`, q);
          n--;
          t.temp.ac += lvl;
          await this.emit({ t: 'ability', unit: t.uid, text: `−1 ferimento, +${lvl} CA` });
        });
      }
    }
    // Sacrifice: outro personagem seu sofre um ferimento para reduzir em um (só quem sobrevive a ele).
    const sac = pl.hand.find((c) => c.id === '180');
    if (n > 0 && sac) {
      const perfs = this.units(q).filter((x) => x !== t && this.canPerform(x, '180') && this.hp(x) - x.wounds > 1);
      const c = await this.askReact(q, `${this.name(t)} vai sofrer ${n} ferimento(s). Reagir?`, perfs.map((x) => ({ label: `Sacrifice: ${this.name(x)} sofre um ferimento no lugar`, cardUid: sac.uid, unitUid: x.uid })));
      if (c >= 0) {
        const perf = perfs[c];
        await this.withActionCard(q, perf, sac, async () => {
          await this.applyWounds(perf, 1, null);
          n--;
          await this.emit({ t: 'ability', unit: t.uid, text: '−1 ferimento' });
        });
      }
    }
    // Final Blessing: só é oferecido quando os ferimentos matariam (o +1 PV não muda nada nos outros casos).
    const fb = pl.hand.find((c) => c.id === '169');
    if (n > 0 && fb && t.wounds + n >= this.hp(t)) {
      const perfs = this.units(q).filter((x) => this.canPerform(x, '169'));
      const c = await this.askReact(q, `${this.name(t)} vai morrer. Reagir?`, perfs.map((x) => ({ label: `Final Blessing (por ${this.name(x)}): +1 PV neste turno`, cardUid: fb.uid, unitUid: x.uid })));
      if (c >= 0) {
        await this.withActionCard(q, perfs[c], fb, async () => {
          t.temp.hp += 1;
          await this.emit({ t: 'ability', unit: t.uid, text: '+1 PV' });
        });
      }
    }
    return n;
  }

  /** Reações de Matar (508.6.2), depois que o morto foi para o descarte: Thunic Yeti, Steelforge Regalia. */
  async killReacts(k: Unit, adj: Unit[], victimLvl = 0, victimOwner = -1): Promise<void> {
    if (!this.inPlay(k) || !this.canAct(k)) return;
    // Sir Lucian, Reação Limitada: seu personagem dos Reinos Livres matou um inimigo de nível igual ou maior que o dele.
    const luc = this.units(k.owner).find((x) => x.id === 'W02' && this.canAct(x) && !x.limited.includes('lucian'));
    if (luc && victimOwner >= 0 && this.isFoe(victimOwner, k.owner) && this.faction(k) === 'freekingdoms' && victimLvl >= this.level(k)) {
      const c = await this.askReact(k.owner, `${this.name(k)} matou um personagem de nível ${victimLvl}. Reagir?`, [{ label: `Sir Lucian: ${this.name(k)} ganha para sempre +1 nível, +3 ATK, +3 CA, +2 perícia e +1 PV`, unitUid: luc.uid }]);
      if (c === 0) {
        luc.limited.push('lucian');
        k.permLevel = (k.permLevel ?? 0) + 1;
        k.permAtk = (k.permAtk ?? 0) + 3;
        k.permAc = (k.permAc ?? 0) - 3;
        k.permSkill = (k.permSkill ?? 0) + 2;
        k.permHp = (k.permHp ?? 0) + 1;
        await this.emit({ t: 'ability', unit: k.uid, text: '+1 nível, +3 ATK e CA, +2 perícia, +1 PV' });
      }
    }
    // Comet, Reação uma vez por turno: depois de matar, o oponente descarta uma carta da mão.
    if (k.id === 'RD02' && !k.limited.includes('comet') && this.foes(k.owner).some((q) => this.s.players[q].hand.length)) {
      const c = await this.askReact(k.owner, 'Comet matou. Reagir?', [{ label: 'Comet: o oponente descarta uma carta da mão', unitUid: k.uid }]);
      if (c === 0) {
        k.limited.push('comet');
        await this.emit({ t: 'ability', unit: k.uid, text: 'Oponente descarta' });
        await this.opponentDiscards(k.owner, 'Comet');
      }
    }
    if (k.id === '127') {
      const alive = adj.filter((x) => this.inPlay(x) && x.orient === 'ready');
      const c = alive.length ? await this.askReact(k.owner, 'Thunic Yeti matou. Reagir?', [{ label: 'Thunic Yeti: vizinhos do morto fazem fortitude CD 18 ou ficam gastos', unitUid: k.uid }]) : -1;
      if (c === 0) {
        await this.emit({ t: 'ability', unit: k.uid, text: 'Rugido!' });
        for (const x of alive) {
          const n = this.d20();
          const ok = n !== 1 && (n === 20 || n + this.skill(x) >= 18);
          await this.emit({ t: 'roll', unit: x.uid, dice: [n], kept: n, bonus: this.skill(x), total: n + this.skill(x), vs: 18, label: 'Teste de fortitude (Thunic Yeti)', ok });
          if (!ok && !SN.firm(x) && this.inPlay(x) && x.orient === 'ready') {
            x.orient = 'spent';
            await this.emit({ t: 'orient', unit: x.uid });
          }
        }
      }
    }
    const used = k.limited.filter((x) => x === 'regalia').length;
    if (this.inPlay(k) && this.canAct(k) && used < 2 && k.items.some((i) => i.id === '295') && this.meleeTargets(k).length) {
      const c = await this.askReact(k.owner, `${this.name(k)} matou. Reagir?`, [{ label: `Steelforge Regalia: fazer um golpe corpo a corpo (${2 - used} por turno)`, unitUid: k.uid }]);
      if (c === 0) {
        k.limited.push('regalia');
        await this.strike(k, {});
      }
    }
  }

  async checkDeaths(): Promise<void> {
    let any = false;
    for (let guard = 0; guard < 40; guard++) {
      // 'reagindo': quem está resolvendo as próprias reações de morte (Alizeh) só sai depois delas.
      const dying = this.units().find((u) => !u.limited.includes('reagindo') && (u.wounds >= this.hp(u) || this.level(u) <= 0));
      if (!dying) break;
      any = true;
      await this.kill(dying);
    }
    if (any) await this.fixIllegal();
  }

  /** `por`: o personagem que mata direto, sem ferimentos (Blade Dancer, Vengeance, Fire Fiends). */
  async kill(u: Unit, por?: Unit): Promise<void> {
    if (!this.inPlay(u)) return;
    if (por && this.isFoe(por.owner, u.owner)) u.limited.push('foekill');
    const pl = this.s.players[u.owner];
    // Callow Rowan, Reação Limitada: antes de um personagem seu morrer, põe um personagem da mão em jogo.
    const callow = this.units(u.owner).find((x) => x.id === '052' && this.canAct(x) && !x.limited.includes('callow'));
    if (callow && this.callowCands(u.owner).length) {
      const c = await this.askReact(u.owner, `${this.name(u)} vai morrer. Reagir?`, [{ label: 'Callow Rowan: pôr um personagem da mão em jogo', unitUid: callow.uid }]);
      if (c === 0) {
        callow.limited.push('callow');
        await this.emit({ t: 'ability', unit: callow.uid, text: 'Invoca!' });
        const cs = this.callowCands(u.owner);
        const k = cs.length > 1 ? await this.pickOption(u.owner, 'Callow Rowan: quem entra em jogo?', cs.map((x) => `${this.name(x.card)} (fileira ${x.r + 1})`), false, 'callow') : 0;
        const pick = cs[Math.max(0, k)];
        while (pl.ranks.length <= pick.r) pl.ranks.push([]);
        const slot = await this.pickSlot(u.owner, u.owner, pick.r);
        await this.putIntoPlay(u.owner, pick.card, pick.r, Math.max(0, slot), false);
        if (!this.inPlay(u)) return;
      }
    }
    // Reações de Morte que olham a mesa de antes: Corpse Crowd (vizinhos com o mesmo nome).
    const crowd = u.id === '054' ? this.adjacent(u).filter((x) => x.id === '054') : [];
    if (u.id === '071') u.banish = true;
    await NV.beforeDeath(this, u);
    // Kyros Calix (e Redu Tam com Alizeh): o alvo não morre (os ferimentos já foram tirados).
    if (u.limited.includes('survive')) {
      u.limited = u.limited.filter((k) => k !== 'survive' && k !== 'foekill' && k !== 'alizeh');
      await this.emit({ t: 'sync' });
      return;
    }
    // Marca de Ashveil, Reação de Morte: prepara Ashveil.
    if ((u.perm ?? []).includes('ashveil')) {
      const ash = this.units(u.owner).find((x) => x.id === '050' && x !== u && x.orient !== 'ready');
      if (ash) {
        const c = await this.askReact(u.owner, `${this.name(u)} vai morrer. Reagir?`, [{ label: 'Marca de Ashveil: preparar Ashveil', unitUid: u.uid }]);
        if (c === 0) {
          ash.orient = 'ready';
          await this.emit({ t: 'ability', unit: ash.uid, text: 'Pronto!' });
          await this.emit({ t: 'orient', unit: ash.uid });
        }
      }
    }
    // Salvage: antes de um personagem das Forjas morrer, salvar uma Armadura, Escudo ou Arma.
    const saveable = u.items.filter((i) => ['Armor', 'Shield', 'Weapon'].some((t) => def(i.id).traits.includes(t)));
    if (this.faction(u) === 'forges' && saveable.length) {
      const salv = this.units(u.owner).filter((x) => x.id === '042' && x !== u && this.canAct(x) && !x.limited.includes('salvage'));
      if (salv.length) {
        const c = await this.askReact(u.owner, `${this.name(u)} vai morrer. Salvar um item?`, salv.map((x) => ({ label: `Salvage: devolver um item de ${this.name(u)} à mão`, unitUid: x.uid })));
        if (c >= 0) {
          salv[c].limited.push('salvage');
          const k = saveable.length > 1 ? await this.pickOption(u.owner, 'Qual item volta para a mão?', saveable.map((i) => this.name(i)), false, 'salvage') : 0;
          const it = saveable[Math.max(0, k)];
          u.items.splice(u.items.indexOf(it), 1);
          pl.hand.push({ uid: it.uid, id: it.id });
          await this.emit({ t: 'ability', unit: salv[c].uid, text: `Salvou ${this.name(it)}` });
        }
      }
    }
    if (!this.inPlay(u)) return;
    // Llyr Militia, Reação de Gastar: antes de morrer, volta embaralhado ao deck e busca um Reinos Livres de nível 1.
    if (u.id === 'TK03' && this.isReady(u) && this.canAct(u)) {
      const c = await this.askReact(u.owner, `${this.name(u)} vai morrer. Reagir?`, [{ label: 'Llyr Militia: voltar ao deck e buscar um personagem dos Reinos Livres de nível 1', unitUid: u.uid }]);
      if (c === 0 && this.inPlay(u)) {
        const at = this.pos(u);
        pl.ranks[at.r].splice(at.i, 1);
        for (const it of u.items) this.discardItem(u.owner, it);
        u.items = [];
        for (const k of [...(u.scribed ?? []), ...(u.attached ?? [])]) this.s.players[k.owner ?? u.owner].discard.push(k);
        pl.deck.push({ uid: u.uid, id: u.id });
        this.shuffle(pl.deck);
        const found = this.noFetch(u.owner) ? undefined : pl.deck.find((k) => { const d = def(k.id); return d.type === 'character' && k.id !== 'TK03' && d.faction === 'freekingdoms' && d.level === 1 && !d.warlord; });
        if (found) {
          pl.deck.splice(pl.deck.indexOf(found), 1);
          pl.hand.push(found);
          await this.say(`Llyr Militia volta ao deck e busca ${this.name(found)} (mostrado ao oponente).`, u.owner);
        } else await this.say('Llyr Militia volta ao deck (nenhum personagem de nível 1 dos Reinos Livres para buscar).', u.owner);
        this.trim(u.owner);
        await this.emit({ t: 'death', unit: u.uid, id: u.id, owner: u.owner });
        await this.emit({ t: 'sync' });
        return;
      }
      if (!this.inPlay(u)) return;
    }
    const { r, i } = this.pos(u);
    pl.ranks[r].splice(i, 1);
    for (const it of u.items) this.discardItem(u.owner, it);
    u.items = [];
    for (const k of u.attached ?? []) this.s.players[k.owner ?? u.owner].discard.push(k);
    u.attached = [];
    for (const c of u.scribed ?? []) pl.discard.push(c);
    u.scribed = [];
    if (u.banish) this.removeCard(u.owner, { uid: u.uid, id: NV.realId(u) });
    else pl.discard.push({ uid: u.uid, id: NV.realId(u) });
    this.trim(u.owner);
    this.log(`${this.name(u)} morreu.`);
    await this.emit({ t: 'death', unit: u.uid, id: u.id, owner: u.owner, banish: !!u.banish });
    if (u.warlord) {
      await this.eliminate(u.owner);
      return;
    }
    await NV.afterDeath(this, u, r, i, u.orient === 'stunned');
    for (const x of crowd) {
      if (!this.inPlay(x)) continue;
      x.permAtk = (x.permAtk ?? 0) + 3;
      x.permHp = (x.permHp ?? 0) + 1;
      await this.emit({ t: 'ability', unit: x.uid, text: '+3 ATK, +1 PV' });
    }
    if (u.id === '071' && this.foes(u.owner).some((q) => this.s.players[q].hand.length)) {
      await this.say('Veera and Bones: o oponente descarta uma carta.', u.owner);
      await this.opponentDiscards(u.owner, 'Veera and Bones', true);
    }
    // Veera and Bones: "Before Veera and Bones dies, remove them from the game."
    if (u.id === '071') u.banish = true;
    // Skitterleap, Reação: depois que um personagem seu morrer, gasta um personagem de nível menor a até duas fileiras.
    for (const sk of this.units(u.owner).filter((x) => x.id === '066' && this.canAct(x))) {
      const ts = this.foeUnits(u.owner).filter((x) => this.isReady(x) && this.level(x) < this.level(sk) && this.dist(sk, x) <= 2 && !this.warded(x, sk.owner));
      if (!ts.length) continue;
      const c = await this.askReact(u.owner, `${this.name(u)} morreu. Reagir?`, [{ label: 'Skitterleap: gastar um personagem de nível menor a até duas fileiras', unitUid: sk.uid }]);
      if (c !== 0) continue;
      const t = await this.pickUnit(u.owner, ts, 'Skitterleap: quem fica gasto?', 'strike', { auto: true });
      if (t && !SN.firm(t) && this.inPlay(t) && t.orient === 'ready') {
        t.orient = 'spent';
        await this.emit({ t: 'orient', unit: t.uid });
      }
    }
  }

  trim(p: number): void {
    const ranks = this.s.players[p].ranks;
    while (ranks.length && ranks[ranks.length - 1].length === 0) ranks.pop();
  }

  // ------------------------------------------------------------------ movimento e fileiras

  /** delta < 0 avança, > 0 recua, 0 muda de lugar na mesma fileira. */
  async moveUnit(u: Unit, delta: number, chooser: number, o: { noReact?: boolean; cancel?: boolean; beforePlace?: () => Promise<void> } = {}): Promise<boolean> {
    if (!this.inPlay(u)) return false;
    // Pin Down (X378): impede movimento voluntário, exceto cair para a frente (fixIllegal usa 'fell').
    if (delta !== 0 && u.limited.includes('pindown') && !u.limited.includes('fell')) {
      return false;
    }
    const pl = this.s.players[u.owner];
    const { r, i } = this.pos(u);
    const nr = Math.max(0, r + delta);
    if (delta !== 0 && nr === r) return false;
    const before = this.ssikeSnapshot(u);
    if (delta !== 0) await NV.beforeMove(this, u, r);
    pl.ranks[r].splice(i, 1);
    while (pl.ranks.length <= nr) pl.ranks.push([]);
    const slot = await this.pickSlot(chooser, u.owner, nr, u.uid, !!o.cancel);
    if (slot < 0) {
      // desistiu: volta para onde estava
      pl.ranks[r].splice(i, 0, u);
      this.trim(u.owner);
      return false;
    }
    if (o.beforePlace) await o.beforePlace();
    pl.ranks[nr].splice(slot, 0, u);
    this.trim(u.owner);
    await this.emit({ t: 'move', unit: u.uid });
    FX3.markMoved(u);
    await this.fixIllegal();
    if (!o.noReact) await this.ssikeReact(u, before);
    if (!o.noReact) await this.tigerReact(u, before);
    await this.checkDeaths();
    await this.afterOwnMove(u);
    // Griffon of Andover: o oponente não pode reagir à viagem (Greathawk, Behemoth, Forest of Bone...).
    if (!o.noReact) await this.afterEnemyMove(u);
    if (delta !== 0 && !o.noReact) await NV.afterMove(this, u, chooser);
    return true;
  }

  /** Ardian Greathawk: depois que um inimigo se mover, gaste o Greathawk: viaje. */
  async afterEnemyMove(u: Unit): Promise<void> {
    for (const x of this.foeUnits(u.owner)) {
      const hk = x.items.find((i) => i.id === '344' && i.orient === 'ready');
      if (!hk || !this.canAct(x) || !this.inPlay(x)) continue;
      const c = await this.askReact(x.owner, `${this.name(u)} se moveu. Reagir?`, [{ label: `Ardian Greathawk: ${this.name(x)} viaja (gasta o falcão)`, unitUid: x.uid }]);
      if (c !== 0) continue;
      hk.orient = 'spent';
      await this.journey(x, x.owner, 'Ardian Greathawk');
      return;
    }
  }

  /** Reações do dono depois que um personagem se move (Alrayn Gaunt, Starbinder). */
  async afterOwnMove(u: Unit): Promise<void> {
    if (!this.inPlay(u)) return;
    const q = u.owner;
    for (const sb of this.units(q).filter((x) => x.id === '121' && this.canAct(x) && !x.limited.includes('starbinder'))) {
      const c = await this.askReact(q, `${this.name(u)} se moveu. Reagir?`, [{ label: `Starbinder: ${this.name(u)} ganha +3 de ATK ou CA`, unitUid: sb.uid }]);
      if (c < 0) continue;
      sb.limited.push('starbinder');
      const k = await this.pickOption(q, `Starbinder: o que ${this.name(u)} ganha?`, ['+3 de ATK', '+3 de CA'], false, 'holy');
      if (k === 1) u.temp.ac += 3;
      else u.temp.atk += 3;
      await this.emit({ t: 'ability', unit: u.uid, text: k === 1 ? '+3 CA' : '+3 ATK' });
      break;
    }
    // Master Dresden: depois que um personagem seu se mover, um inimigo faz vontade CD 15 ou fica gasto.
    const mercWl = this.units(q).some((x) => x.warlord && this.faction(x) === 'mercenary');
    for (const dr of this.units(q).filter((x) => x.id === '113' && this.canAct(x))) {
      if (dr.limited.filter((k) => k === 'dresden').length >= (mercWl ? 2 : 1)) continue;
      const foes = this.foeUnits(q).filter((x) => this.isReady(x));
      if (!foes.length) break;
      const c = await this.askReact(q, `${this.name(u)} se moveu. Reagir?`, [{ label: 'Master Dresden: um inimigo faz vontade CD 15 ou fica gasto', unitUid: dr.uid }]);
      if (c !== 0) continue;
      dr.limited.push('dresden');
      const t = await this.pickUnit(q, foes, 'Master Dresden: qual inimigo?', 'strike', { auto: true });
      if (!t) continue;
      const n = this.d20();
      const ok = n !== 1 && (n === 20 || n + this.skill(t) >= 15);
      await this.emit({ t: 'roll', unit: t.uid, dice: [n], kept: n, bonus: this.skill(t), total: n + this.skill(t), vs: 15, label: 'Teste de vontade (Master Dresden)', ok });
      if (!ok && !SN.firm(t) && this.inPlay(t) && t.orient === 'ready') {
        t.orient = 'spent';
        await this.emit({ t: 'orient', unit: t.uid });
      }
      break;
    }
    if (u.id === '098' && this.inPlay(u) && this.canAct(u) && this.meleeTargets(u).length) {
      const c = await this.askReact(q, 'Alrayn Gaunt se moveu. Reagir?', [{ label: 'Alrayn Gaunt: fazer um golpe corpo a corpo', unitUid: u.uid }]);
      if (c === 0) {
        await this.emit({ t: 'ability', unit: u.uid, text: 'Golpe!' });
        await this.strike(u, {});
      }
    }
  }

  ssikeSnapshot(u: Unit): Map<number, number> {
    const m = new Map<number, number>();
    for (const b of this.foeUnits(u.owner)) if (b.items.some((i) => i.id === '291' || i.id === 'LF03')) m.set(b.uid, this.dist(b, u));
    return m;
  }

  /** Tiger Form, Reação: depois que um personagem pronto entrar numa fileira adjacente, golpe corpo a corpo nele. */
  async tigerReact(moved: Unit, before: Map<number, number>): Promise<void> {
    for (const [uid, d0] of before) {
      const b = this.unit(uid);
      if (!b || !this.inPlay(b) || !this.inPlay(moved) || !this.canAct(b) || moved.orient !== 'ready') continue;
      if (!b.items.some((i) => i.id === 'LF03') || d0 <= 1 || this.dist(b, moved) > 1) continue;
      const c = await this.askReact(b.owner, `${this.name(moved)} chegou perto de ${this.name(b)}.`, [{ label: `Tiger Form: golpear ${this.name(moved)}`, unitUid: b.uid }]);
      if (c < 0) continue;
      await this.strike(b, { target: moved });
    }
  }

  async ssikeReact(moved: Unit, before: Map<number, number>): Promise<void> {
    for (const [uid, d0] of before) {
      const b = this.unit(uid);
      if (!b || !this.inPlay(moved) || !this.canAct(b)) continue;
      const it = b.items.find((i) => i.id === '291' && i.orient === 'ready');
      if (!it || d0 <= 1 || this.dist(b, moved) > 1) continue;
      const c = await this.askReact(b.owner, `${this.name(moved)} chegou perto de ${this.name(b)}.`, [{ label: `Nothrog S'sike: golpear ${this.name(moved)}`, unitUid: b.uid }]);
      if (c < 0) continue;
      it.orient = 'spent';
      await this.strike(b, { target: moved });
    }
  }

  async fixIllegal(): Promise<void> {
    for (const p of this.seatsFrom(this.s.initiative)) {
      const pl = this.s.players[p];
      for (let guard = 0; guard < 30; guard++) {
        this.trim(p);
        const R = pl.ranks;
        let r = -1;
        const size = (row: Unit[]) => row.reduce((s, x) => s + NV.weight(x), 0);
        for (let k = 1; k < R.length; k++)
          if (size(R[k]) > size(R[k - 1])) {
            r = k;
            break;
          }
        if (r < 0) break;
        const cands = R[r];
        const forced = cands.length > 1 ? await NV.chooseFaller(this, p, cands) : null;
        const u = forced && cands.includes(forced) ? forced : cands.length > 1 ? ((await this.pickUnit(p, cands, `Sua ${r + 1}ª fileira ficou maior que a ${r}ª: escolha quem cai para a frente`, 'fall')) ?? cands[0]) : cands[0];
        if (!this.inPlay(u)) continue;
        u.orient = u.orient === 'ready' ? 'spent' : 'stunned';
        u.limited.push('fell');
        R[r].splice(R[r].indexOf(u), 1);
        R[r - 1].push(u);
        this.log(`${this.name(u)} cai para a frente.`);
        await this.emit({ t: 'move', unit: u.uid, fall: true });
      }
    }
  }
}

export function sanitizeFor(s: State, viewer: number): State {
  const c: State = JSON.parse(JSON.stringify(s));
  for (const [i, pl] of c.players.entries()) {
    pl.deckCount = pl.deck.length;
    pl.deck = [];
    if (i === viewer) continue;
    pl.handCount = pl.hand.length;
    // Nexus of Secrets: mãos rereveladas
    if (!(s.dungeon && s.dungeon.id === 'DG13')) pl.hand = pl.hand.map(() => ({ uid: -1, id: '' }));
  }
  return c;
}
