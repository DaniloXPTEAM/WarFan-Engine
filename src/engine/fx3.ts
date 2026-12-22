// Cartas X339-X350 (Expansão 2026: Deverenianos, Forjas Anãs e Nothrog). Chaves de ordem: 'n-x3-...'.
// Ligações (todas pequenas): novas.ts (orders, ability, aiAbility, beforeDeath, atkBonus), engine.ts (moveUnit, strikeInner,
// extraStrikes, applyWounds, afterTargeted, doEquip, noReduce, powerattack) e fx.ts (equipBonus).
import { CARDS, isFaction } from './cards.ts';
import type { Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as NV from './novas.ts';
import * as SN from './senhores.ts';
import { legalMove } from './fx.ts';

export const X3 = {
  initiate: 'X339', parthus: 'X340', attendant: 'X341', zaina: 'X342', dirge: 'X343', gargoyle: 'X344', quazlan: 'X345',
  slayer: 'X346', valdimar: 'X347', rrok: 'X348', wasan: 'X349', azhkal: 'X350',
} as const;

/** Ficha de Animal (cards.ts): Mercenário nível 2, +2 ATK, CA 8, 1 PV. */
export const ANIMAL = 'TKAN';

type Ab = (key: string, label: string) => void;
const def = (id: string) => CARDS[id];
const has = (u: Unit, k: string) => u.limited.includes(k);
const say = (e: Engine, u: Unit, text: string) => e.emit({ t: 'ability', unit: u.uid, text });
const orient = async (e: Engine, u: Unit, o: Unit['orient']) => {
  u.orient = o;
  await e.emit({ t: 'orient', unit: u.uid });
};
const encumbered = (x: Unit): boolean => x.items.length >= 3;
/** Alvo legal de uma ordem/reação: do próprio jogador, ou inimigo que Proteção/invisibilidade não protege. */
const targetable = (e: Engine, x: Unit, p: number): boolean => !NV.untargetable(x, p) && (x.owner === p || !e.warded(x, p));
/** "Moveu neste turno": manobra, viagem, mudança de lugar ou queda para a frente (401.6.4). */
const MOVED = 'x3-moved';
export const movedThisTurn = (u: Unit): boolean => u.limited.includes(MOVED) || u.limited.includes('fell');

// ------------------------------------------------------------------ passivas

/** Quazlan Rivet, Sobrecarregado: +5 de ATK. */
export const atkBonus = (u: Unit): number => (u.id === X3.quazlan && encumbered(u) ? 5 : 0);
/** Quazlan Rivet, Sobrecarregado: um golpe corpo a corpo adicional (base +0) ao atacar. */
export const extraStrike = (u: Unit): boolean => u.id === X3.quazlan && encumbered(u);
/** Rrok: os ferimentos dos golpes corpo a corpo dele não podem ser reduzidos. */
export const noReduce = (a: Unit, ranged: boolean): boolean => a.id === X3.rrok && !ranged;
/** Warboss Azh'kal: os guerreiros do dono que se moveram neste turno ganham Ataque Poderoso +5. */
export const powerattack = (e: Engine, a: Unit): number =>
  movedThisTurn(a) && e.hasClass(a, 'fighter') && e.units(a.owner).some((x) => x.id === X3.azhkal) ? 5 : 0;
/** Azh'kal: "vantagem no próximo golpe corpo a corpo neste turno" (gasta a marca ao rolar). */
export function nextMeleeAdv(a: Unit, ranged: boolean): boolean {
  if (ranged) return false;
  const k = a.limited.indexOf('x3-adv');
  if (k < 0) return false;
  a.limited.splice(k, 1);
  return true;
}
/** Quartermaster Dirge: níveis para equipar itens neste turno (+1 / -1 por efeito). Somado em FX.equipBonus. */
export const equipLevel = (u: Unit): number => u.limited.filter((k) => k === 'x3-eq+').length - u.limited.filter((k) => k === 'x3-eq-').length;

// ------------------------------------------------------------------ fichas

/** A ficha de Animal cabe na fileira (não deixa a fileira maior que a da frente)? */
const rowFits = (e: Engine, p: number, r: number): boolean => {
  if (r === 0) return true;
  const w = (row: Unit[]) => row.reduce((s, x) => s + NV.weight(x), 0);
  const ranks = e.s.players[p].ranks;
  return w(ranks[r] ?? []) + 1 <= w(ranks[r - 1] ?? []);
};

/** Põe uma ficha de Animal em jogo na fileira `r`, na posição `slot` (some do jogo quando morre). */
export async function putAnimal(e: Engine, p: number, r: number, slot: number): Promise<Unit> {
  const pl = e.s.players[p];
  while (pl.ranks.length <= r) pl.ranks.push([]);
  const nu = e.mkUnit({ uid: e.newUid(), id: ANIMAL }, p);
  nu.perm = ['banishdeath'];
  pl.ranks[r].splice(Math.min(slot, pl.ranks[r].length), 0, nu);
  await e.emit({ t: 'play', player: p, uid: nu.uid, id: nu.id });
  // Reações de entrada e de "personagem entra em jogo", como qualquer personagem.
  await NV.onEnter(e, nu);
  if (e.inPlay(nu)) await SN.onEnter(e, nu);
  return nu;
}

// ------------------------------------------------------------------ ordens

const fighters = (e: Engine, p: number): Unit[] => e.units(p).filter((x) => e.hasClass(x, 'fighter'));
const azhOptions = (e: Engine, t: Unit): { id: number; label: string }[] => {
  const out: { id: number; label: string }[] = [];
  if (e.pos(t).r > 0 && legalMove(e, t, -1)) out.push({ id: 0, label: 'Avança uma fileira' });
  out.push({ id: 1, label: 'Ganha +5 de ATK neste turno' });
  out.push({ id: 2, label: 'Ganha vantagem no próximo golpe corpo a corpo neste turno' });
  if (e.canAct(t)) out.push({ id: 3, label: 'Faz um golpe corpo a corpo' });
  return out;
};

export function orders(e: Engine, p: number, u: Unit, ab: Ab): void {
  const pl = e.s.players[p];
  switch (u.id) {
    case X3.parthus:
      if (u.orient === 'ready' && e.meleeTargets(u).length) ab('n-x3-parthus', `gastar: ${e.level(u)} golpe(s) corpo a corpo (um por nível)`);
      break;
    case X3.attendant:
      if (!has(u, 'n-x3-att') && pl.deck.length && e.adjacent(u).some((x) => e.level(x) > e.level(u))) ab('n-x3-att', 'adjacente a um personagem de nível maior: vistoriar o deck');
      break;
    case X3.rrok:
      if (!has(u, 'n-x3-rrok') && e.pos(u).r > 0 && legalMove(e, u, -1)) ab('n-x3-rrok', 'avançar uma fileira');
      break;
    case X3.wasan:
      if (!has(u, 'n-x3-wr') && e.rangedTargets(u).length) ab('n-x3-wr', 'golpe à distância +4');
      if (!has(u, 'n-x3-wa') && rowFits(e, p, e.pos(u).r)) ab('n-x3-wa', 'pôr uma ficha de Animal em jogo adjacente a ele');
      break;
    case X3.azhkal:
      if (!has(u, 'n-x3-azh') && fighters(e, p).length) ab('n-x3-azh', 'escolher um guerreiro seu e dois efeitos (avançar, +5 ATK, vantagem, golpe)');
      break;
  }
}

export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  if (!key.startsWith('n-x3-')) return undefined;
  const pl = e.s.players[p];
  switch (key) {
    case 'n-x3-parthus': {
      if (u.orient !== 'ready' || !e.meleeTargets(u).length) return false;
      await orient(e, u, 'spent');
      const n = e.level(u);
      for (let i = 0; i < n && e.inPlay(u) && e.canAct(u) && e.meleeTargets(u).length; i++) await e.strike(u, {});
      return true;
    }
    case 'n-x3-att': {
      if (!e.adjacent(u).some((x) => e.level(x) > e.level(u))) return false;
      u.limited.push(key);
      await e.survey(p);
      return true;
    }
    case 'n-x3-rrok': {
      if (e.pos(u).r <= 0 || !legalMove(e, u, -1)) return false;
      u.limited.push(key);
      await e.moveUnit(u, -1, p);
      return true;
    }
    case 'n-x3-wr': {
      if (!e.rangedTargets(u).length) return false;
      u.limited.push(key);
      await e.strike(u, { ranged: true, base: 4 });
      return true;
    }
    case 'n-x3-wa': {
      const { r, i } = e.pos(u);
      if (r < 0 || !rowFits(e, p, r)) return false;
      const k = await e.pickOption(p, 'Wa\'San: onde fica a ficha de Animal?', ['À esquerda de Wa\'San', 'À direita de Wa\'San'], true, 'generic');
      if (k < 0) return false;
      u.limited.push(key);
      await putAnimal(e, p, r, k === 0 ? i : i + 1);
      await say(e, u, 'Animal!');
      return true;
    }
    case 'n-x3-azh': {
      const t = await e.pickUnit(p, fighters(e, p), 'Warboss Azh\'kal: qual guerreiro seu?', 'buff', { cancel: true, actor: u.uid });
      if (!t) return false;
      const opts = azhOptions(e, t);
      const a = await e.pickOption(p, `Azh'kal (${e.name(t)}): 1º efeito`, opts.map((o) => o.label), true, 'x3azh');
      if (a < 0) return false;
      const rest = opts.filter((_, k) => k !== a);
      const b = await e.pickOption(p, `Azh'kal (${e.name(t)}): 2º efeito`, rest.map((o) => o.label), true, 'x3azh');
      if (b < 0) return false;
      u.limited.push(key);
      const chosen = [opts[a].id, rest[b].id];
      // Resolve na ordem impressa: avançar, +5 ATK, vantagem, golpe.
      if (chosen.includes(0) && e.inPlay(t) && e.pos(t).r > 0 && legalMove(e, t, -1)) await e.moveUnit(t, -1, p);
      if (chosen.includes(1) && e.inPlay(t)) {
        t.temp.atk += 5;
        await say(e, t, '+5 ATK');
      }
      if (chosen.includes(2) && e.inPlay(t)) {
        t.limited.push('x3-adv');
        await say(e, t, 'Vantagem no próximo golpe');
      }
      if (chosen.includes(3) && e.inPlay(t) && e.canAct(t) && e.meleeTargets(t).length) await e.strike(t, {});
      return true;
    }
  }
  return undefined;
}

// ------------------------------------------------------------------ reações

/** Move-se de verdade: marca o personagem (chamado por Engine.moveUnit). */
export function markMoved(u: Unit): void {
  if (!u.limited.includes(MOVED)) u.limited.push(MOVED);
}

/** Zaina: depois que um oponente a mira com um golpe que não é corpo a corpo, faça um golpe corpo a corpo. */
export async function afterTargeted(e: Engine, a: Unit, t: Unit, ranged: boolean): Promise<void> {
  if (t.id !== X3.zaina || !ranged || !e.isFoe(a.owner, t.owner) || !e.inPlay(t) || !e.canAct(t) || !e.meleeTargets(t).length) return;
  const c = await e.askReact(t.owner, `${e.name(a)} mira Zaina com um golpe à distância. Reagir?`, [{ label: 'Zaina: fazer um golpe corpo a corpo', unitUid: t.uid }]);
  if (c === 0) await e.strike(t, {});
}

/** Quicksilver Gargoyle, Reação Limitada: antes de sofrer ferimentos, fica pronto (mesmo atordoado). */
export async function beforeWounds(e: Engine, t: Unit, n: number): Promise<void> {
  if (t.id !== X3.gargoyle || n <= 0 || !e.inPlay(t) || t.orient === 'ready' || has(t, 'x3-garg')) return;
  const c = await e.askReact(t.owner, `${e.name(t)} vai sofrer ${n} ferimento(s). Reagir?`, [{ label: 'Quicksilver Gargoyle: ficar pronto (vale atordoado)', unitUid: t.uid }]);
  if (c !== 0) return;
  t.limited.push('x3-garg');
  await orient(e, t, 'ready');
  await say(e, t, 'Pronto!');
}

/** Valdimar, Reação Limitada: depois que um personagem das Forjas adjacente equipa um item, prepare Valdimar. */
export async function afterEquip(e: Engine, u: Unit): Promise<void> {
  if (!isFaction(def(u.id), 'forges') || !e.inPlay(u)) return;
  for (const v of e.adjacent(u)) {
    if (v.id !== X3.valdimar || v.owner !== u.owner || v.orient !== 'spent' || !e.canAct(v) || has(v, 'x3-valdimar')) continue;
    const c = await e.askReact(v.owner, `${e.name(u)} equipou um item. Reagir?`, [{ label: 'Valdimar: ficar pronto', unitUid: v.uid }]);
    if (c !== 0) continue;
    v.limited.push('x3-valdimar');
    await orient(e, v, 'ready');
    await say(e, v, 'Pronto!');
  }
}

/** Quartermaster Dirge, Reação de Morte: um personagem das Forjas alvo ganha +1 nível para equipar itens neste turno e outro personagem alvo sofre -1. */
export async function beforeDeath(e: Engine, u: Unit): Promise<void> {
  if (u.id !== X3.dirge || !e.canAct(u) || has(u, 'x3-dying')) return;
  u.limited.push('x3-dying');
  const p = u.owner;
  const others = (x: Unit) => x !== u && e.inPlay(x) && targetable(e, x, p);
  const firsts = e.units().filter((x) => others(x) && isFaction(def(x.id), 'forges') && e.units().some((y) => y !== x && others(y)));
  if (!firsts.length) return;
  const c = await e.askReact(p, 'Quartermaster Dirge vai morrer. Reagir?', [{ label: 'Quartermaster Dirge: um personagem das Forjas ganha +1 nível para equipar itens e outro sofre -1 (neste turno)', unitUid: u.uid }]);
  if (c !== 0) return;
  const t1 = await e.pickUnit(p, firsts, 'Dirge: qual personagem das Forjas ganha +1 nível para equipar?', 'buff', { auto: true });
  if (!t1) return;
  const t2 = await e.pickUnit(p, e.units().filter((y) => y !== t1 && others(y)), 'Dirge: qual outro personagem sofre -1 nível para equipar?', 'enemyStrikeTarget', { auto: true });
  if (!t2) return;
  t1.limited.push('x3-eq+');
  t2.limited.push('x3-eq-');
  await say(e, t1, '+1 nível para equipar');
  await say(e, t2, '-1 nível para equipar');
}

// ------------------------------------------------------------------ IA

export function aiAbility(e: Engine, u: Unit, key: string): number | undefined {
  if (!key.startsWith('n-x3-')) return undefined;
  const p = u.owner;
  switch (key) {
    case 'n-x3-parthus':
      return 0.9 + 0.3 * e.level(u);
    case 'n-x3-att':
      return 0.5;
    case 'n-x3-rrok':
      return 1.2;
    case 'n-x3-wr':
      return 2.2;
    case 'n-x3-wa':
      return 1.3;
    case 'n-x3-azh':
      return fighters(e, p).some((x) => x.orient === 'ready' && e.canAct(x) && e.meleeTargets(x).length) ? 2.8 : 0.3;
  }
  return 0.5;
}
