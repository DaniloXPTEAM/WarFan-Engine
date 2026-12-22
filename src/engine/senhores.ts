// Efeitos dos 16 Warlords que entraram em 16/12/2026 (X271–X286).
import { CARDS } from './cards.ts';
import type { Card, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as D17 from './deck17.ts';

export const S = {
  rabinus: 'X271', eladric: 'X272', alera: 'X273', loki: 'X274', parak: 'X275', seeker: 'X276', kurak: 'X277', myrina: 'X278',
  gorthos: 'X279', sklot: 'X280', kazkah: 'X281', shastra: 'X282', behlial: 'X283', winter: 'X284', ichaerus: 'X285', saunginel: 'X286',
} as const;

type Ab = (key: string, label: string) => void;

const has = (u: Unit, k: string) => u.limited.includes(k);
const count = (u: Unit, k: string) => u.limited.filter((x) => x === k).length;
/** O Warlord `id` do jogador p, se estiver em jogo. */
const lord = (e: Engine, p: number, id: string) => e.units(p).find((x) => x.id === id);
const isDwarfFaction = (u: Unit) => CARDS[u.id].faction === 'forges';

const orient = async (e: Engine, u: Unit, o: Unit['orient']) => {
  u.orient = o;
  await e.emit({ t: 'orient', unit: u.uid });
};

/** Classe ganha para sempre (Seeker, Myrina, Kazkah). */
export const extraClasses = (u: Unit): string[] => (u.perm ?? []).filter((k) => k.startsWith('class:')).map((k) => k.slice(6));

// ------------------------------------------------------------------ bônus

export function atkBonus(e: Engine, u: Unit): number {
  let v = 2 * count(u, 'parak') + 3 * count(u, 'kazkah-atk') + 5 * count(u, 'gorthos');
  if (e.hasTrait(u, 'Lycanthrope') && lord(e, u.owner, S.eladric)) v += 2;
  const loki = lord(e, u.owner, S.loki);
  if (loki && e.hasTrait(u, 'Construct')) v += loki.items.length;
  return v;
}

export const acBonus = (e: Engine, u: Unit): number =>
  2 * count(u, 'parak') + (e.hasTrait(u, 'Lycanthrope') && lord(e, u.owner, S.eladric) ? 2 : 0);

export const skillBonus = (e: Engine, u: Unit): number => (e.hasTrait(u, 'Lycanthrope') && lord(e, u.owner, S.eladric) ? 2 : 0);

export const hpBonus = (u: Unit): number => count(u, 'seeker-hp') + 2 * count(u, 'gorthos');

export const levelBonus = (u: Unit): number => count(u, 'myrina-lv');

/** Parak: efeitos do oponente não baixam o nível dele se houver outro Anão na fileira. */
export function levelFloor(e: Engine, u: Unit, level: number): number {
  if (u.id !== S.parak) return level;
  const { r } = e.pos(u);
  const other = r >= 0 && e.s.players[u.owner].ranks[r].some((x) => x !== u && (isDwarfFaction(x) || e.hasTrait(x, 'Dwarf')));
  return other ? Math.max(level, CARDS[u.id].level) : level;
}

export function performLevel(e: Engine, u: Unit, actId: string): number {
  if (u.id === S.rabinus && CARDS[actId].traits.some((t) => t === 'Frost' || t === 'Water')) return 1;
  if (u.id === S.loki && e.isSpell(actId)) return -1;
  return 0;
}

export const equipBonus = (u: Unit): number => (u.id === S.loki ? 1 : 0);

/** Captain Alera: seus Patrulheiros podem usar duas Armas. */
export const dualWield = (e: Engine, u: Unit): boolean => e.hasTrait(u, 'Ranger') && !!lord(e, u.owner, S.alera);

/** Stalwart (Gorthos, 602.18): não é gasto nem atordoado por efeitos de cartas do oponente. */
export const firm = (u: Unit): boolean => u.id === S.gorthos;

/** Lord Winter: ferimentos não são reduzidos nem removidos. */
export const woundsLocked = (u: Unit): boolean => u.id === S.winter;

export const handBonus = (e: Engine, p: number): number => (lord(e, p, S.saunginel) ? 1 : 0);

/** Saunginel: personagens do exército dele não compram por efeito de carta. */
export const noEffectDraw = (e: Engine, p: number): boolean => !!lord(e, p, S.saunginel);

export const noLoyalty = (wl: string, id: string): boolean => wl === S.behlial && CARDS[id].classes.includes('cleric');

/** Kurak: conta como adjacente aos seus Anões para Defender, e pode Defender duas vezes por turno. */
export function defenders(e: Engine, t: Unit): Unit[] {
  const k = lord(e, t.owner, S.kurak);
  return k && k !== t && isDwarfFaction(t) && !e.adjacent(t).includes(k) ? [k] : [];
}
export const defendLimit = (u: Unit): number => (u.id === S.kurak ? 2 : 1);

// ------------------------------------------------------------------ início da partida

const CLASSES = [['fighter', 'Guerreiro'], ['rogue', 'Ladino'], ['cleric', 'Clérigo'], ['wizard', 'Mago']] as const;

export async function afterArmies(e: Engine): Promise<void> {
  for (const p of e.seats()) {
    for (const u of e.units(p).filter((x) => x.warlord && (x.id === S.seeker || x.id === S.myrina || x.id === S.kazkah))) {
      const k = await e.pickOption(p, `${e.name(u)}: escolha uma classe (ganha para sempre)`, CLASSES.map((c) => c[1]), false, 'class');
      const c = CLASSES[Math.max(0, k)];
      (u.perm ??= []).push('class:' + c[0]);
      await e.say(`${e.name(u)} agora também é ${c[1]}.`, p);
      await e.emit({ t: 'sync' });
    }
  }
}

// ------------------------------------------------------------------ reações

export async function afterInitiative(e: Engine): Promise<void> {
  await D17.afterInitiative(e);
  for (const p of e.seatsFrom(e.s.initiative)) {
    const rab = lord(e, p, S.rabinus);
    if (!rab || !e.canAct(rab)) continue;
    const t = await e.pickUnit(p, e.friendUnits(p).filter((x) => CARDS[x.id].faction === 'freekingdoms'), 'Rabinus: quem ganha Ataque Poderoso +5 e Contra-ataque +5?', 'buff', { skip: 'Não usar', actor: rab.uid });
    if (!t) continue;
    t.limited.push('rabinus');
    await e.emit({ t: 'ability', unit: t.uid, text: 'Poderoso e Contra-ataque +5!' });
  }
}

/** Antes de um personagem sofrer ferimentos: Rabinus passa um para outro e reduz em 1. */
export async function beforeWounds(e: Engine, t: Unit, n: number): Promise<number> {
  const rab = lord(e, t.owner, S.rabinus);
  if (n <= 0 || !rab || !e.canAct(rab) || has(rab, 'rabinus-r')) return n;
  const others = e.units().filter((x) => x !== t);
  if (!others.length) return n;
  const c = await e.askReact(rab.owner, `${e.name(t)} vai sofrer ${n} ferimento(s). Reagir?`, [{ label: 'Rabinus: ferir outro personagem e reduzir 1 ferimento', unitUid: rab.uid }]);
  if (c !== 0) return n;
  const o = await e.pickUnit(rab.owner, others, 'Rabinus: quem sofre o ferimento?', 'strike', { cancel: true, actor: rab.uid });
  if (!o) return n;
  rab.limited.push('rabinus-r');
  await e.applyWounds(o, 1, rab);
  return n - 1;
}

export async function afterWounded(e: Engine, t: Unit): Promise<void> {
  if (t.id === S.winter && t.orient === 'spent' && e.inPlay(t)) {
    await e.emit({ t: 'ability', unit: t.uid, text: 'Preparado!' });
    await orient(e, t, 'ready');
  }
}

/** Eladric reage depois do ferimento e antes de se decidir se o Licantropo morre (errata da carta). */
export async function woundReact(e: Engine, t: Unit, src: Unit | null): Promise<void> {
  await D17.woundReact(e, t);
  const el = lord(e, t.owner, S.eladric);
  if (el && src && e.isFoe(src.owner, t.owner) && e.inPlay(src) && e.hasTrait(t, 'Lycanthrope') && e.canAct(el) && !has(el, 'eladric')) {
    const c = await e.askReact(el.owner, `${e.name(t)} foi ferido por ${e.name(src)}. Reagir?`, [{ label: 'Eladric: teste de magia (CD 18) ou fica atordoado', unitUid: el.uid }]);
    if (c !== 0) return;
    el.limited.push('eladric');
    if (!(await e.save(src, 18, 'Teste de magia (Eladric)')) && e.inPlay(src) && !firm(src)) await orient(e, src, 'stunned');
  }
}

/** Captain Alera: depois que um oponente entra em jogo, põe um personagem em jogo. */
export async function onEnter(e: Engine, nu: Unit): Promise<void> {
  for (const p of e.foes(nu.owner)) {
  const al = lord(e, p, S.alera);
  if (!al || !e.canAct(al)) continue;
  const seen = new Set<string>();
  const cards = e.s.players[p].hand.filter((c) => CARDS[c.id].type === 'character' && e.canPlayChar(p, c.id) && !seen.has(c.id) && !!seen.add(c.id));
  if (!cards.length) continue;
  const c = await e.askReact(p, `${e.name(nu)} entrou em jogo. Reagir?`, cards.map((x) => ({ label: `Captain Alera: pôr ${e.name(x)} em jogo`, cardUid: x.uid, unitUid: al.uid })));
  if (c < 0) continue;
  const card: Card = cards[c];
  if (!(await e.playCharacter(p, card, true))) continue;
  const put = e.unit(card.uid);
  if (put && e.inPlay(put) && e.hasTrait(put, 'Lycanthrope')) {
    const m = await e.pickOption(p, `${e.name(put)} é Licantropo: manobrar?`, ['Manobrar', 'Ficar'], false, 'maneuver');
    if (m === 0) await e.journey(put, p, 'Manobrar');
  }
  }
}

// ------------------------------------------------------------------ ordens

const parakItems = (e: Engine, p: number) => e.s.players[p].hand.filter((c) => CARDS[c.id].type === 'item');
const others = (e: Engine, u: Unit, f: (x: Unit) => boolean) => e.friendUnits(u.owner).filter((x) => x !== u && f(x));

export function orders(e: Engine, p: number, u: Unit, ab: Ab): void {
  const once = (k: string) => !has(u, k);
  switch (u.id) {
    case S.alera:
      if (once('n-w-alera') && e.rangedTargets(u).length) ab('n-w-alera', 'golpe à distância +3');
      break;
    case S.parak:
      if (count(u, 'parak') < 3) ab('n-w-parak', '+2 ATK e +2 CA neste turno');
      if (once('n-w-parakr') && u.orient !== 'ready' && e.pos(u).r === 0 && parakItems(e, p).length >= 2) ab('n-w-parakr', 'descartar dois itens: preparar Parak');
      break;
    case S.seeker:
      if (once('n-w-seeker') && others(e, u, isDwarfFaction).length) ab('n-w-seeker', 'outro Anão seu ganha +1 PV neste turno');
      break;
    case S.myrina:
      if (once('n-w-myrina') && others(e, u, (x) => CARDS[x.id].faction === 'deverenian').length) ab('n-w-myrina', 'outro personagem de Deveren ganha +1 nível neste turno');
      break;
    case S.kazkah:
      if (once('n-w-kazkah') && others(e, u, (x) => CARDS[x.id].faction === 'nothrog').length) ab('n-w-kazkah', 'outro Nothrog seu ganha +3 ATK neste turno');
      break;
    case S.kurak:
      if (once('n-w-kurak') && e.meleeTargets(u).length) ab('n-w-kurak', 'golpe corpo a corpo (+1 ferimento se o alvo já golpeou neste turno)');
      break;
    case S.gorthos:
      if (once('n-w-gorthos') && e.units(p).some((x) => e.hasTrait(x, 'Barbarian'))) ab('n-w-gorthos', 'um Bárbaro: +5 ATK, +2 PV e um golpe a mais; só ataca ou manobra');
      break;
    case S.sklot:
      if (count(u, 'sklot') < 2 && u.items.length && e.rangedTargets(u).length) ab('n-w-sklot', 'destruir um item dele: golpe à distância +6 e estilhaços');
      break;
    case S.shastra:
      if (once('n-w-shastra') && e.s.players[p].hand.length && e.foeUnits(p).some((x) => e.dist(u, x) <= 3 && !e.warded(x, p))) ab('n-w-shastra', 'descartar uma carta: dois alvos fazem teste de vontade (CD 15) ou ficam gastos');
      break;
    case S.behlial:
      if (once('n-w-behlial') && e.s.players[p].deck.length) ab('n-w-behlial', 'olhar as 5 cartas do topo e comprar uma');
      break;
    case S.ichaerus:
      if (once('n-w-ichaerus') && u.items.some((i) => i.orient !== 'ready')) ab('n-w-ichaerus', 'preparar um item dele');
      break;
  }
}

export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  if (!key.startsWith('n-w-')) return undefined;
  const pl = e.s.players[p];
  const say = (text: string, x: Unit = u) => e.emit({ t: 'ability', unit: x.uid, text });
  /** "Limited Order: seu outro personagem alvo ganha..." */
  const gift = async (f: (x: Unit) => boolean, mark: string, text: string) => {
    const t = await e.pickUnit(p, others(e, u, f), `${e.name(u)}: quem recebe ${text}?`, 'buff', { cancel: true, actor: u.uid });
    if (!t) return false;
    u.limited.push(key);
    t.limited.push(mark);
    await say(text, t);
    await e.emit({ t: 'sync' });
    return true;
  };
  switch (key) {
    case 'n-w-alera':
      u.limited.push(key);
      await e.strike(u, { ranged: true, base: 3 });
      return true;
    case 'n-w-parak':
      u.limited.push('parak');
      await say('+2 ATK e CA');
      await e.emit({ t: 'sync' });
      return true;
    case 'n-w-parakr': {
      for (let i = 0; i < 2; i++) {
        const items = parakItems(e, p);
        const k = items.length > 1 ? await e.pickOption(p, `Parak: descarte um item (${i + 1} de 2)`, items.map((c) => e.name(c)), false, 'discard') : 0;
        const [c] = pl.hand.splice(pl.hand.indexOf(items[Math.max(0, k)]), 1);
        pl.discard.push(c);
      }
      u.limited.push(key);
      await say('Preparado!');
      await orient(e, u, 'ready');
      return true;
    }
    case 'n-w-seeker': return gift(isDwarfFaction, 'seeker-hp', '+1 PV');
    case 'n-w-myrina': return gift((x) => CARDS[x.id].faction === 'deverenian', 'myrina-lv', '+1 nível');
    case 'n-w-kazkah': return gift((x) => CARDS[x.id].faction === 'nothrog', 'kazkah-atk', '+3 ATK');
    case 'n-w-kurak': {
      const t = await e.pickUnit(p, e.meleeTargets(u), 'Kurak: golpear quem?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push(key);
      await e.strike(u, { target: t, extra: has(t, 'golpeou') ? 1 : 0 });
      return true;
    }
    case 'n-w-gorthos': {
      const t = await e.pickUnit(p, e.friendUnits(p).filter((x) => e.hasTrait(x, 'Barbarian')), 'Gorthos: qual Bárbaro entra em fúria?', 'buff', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push(key);
      t.limited.push('gorthos');
      await say('Fúria!', t);
      await e.emit({ t: 'sync' });
      return true;
    }
    case 'n-w-sklot': {
      const k = u.items.length > 1 ? await e.pickOption(p, 'Sklot: destruir qual item dele?', u.items.map((i) => e.name(i)), true, 'discard') : 0;
      if (k < 0) return false;
      const t = await e.pickUnit(p, e.rangedTargets(u), 'Sklot: atirar em quem?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push('sklot');
      const [it] = u.items.splice(k, 1);
      e.discardItem(u.owner, it);
      const near = e.adjacent(t);
      await e.strike(u, { ranged: true, base: 6, target: t });
      for (const a of near) {
        if (!e.inPlay(a) || (await e.save(a, 12, 'Teste de reflexos (Sklot)'))) continue;
        await e.applyWounds(a, 1, u);
        if (e.inPlay(a) && a.orient === 'ready' && !(firm(a) && e.isFoe(a.owner, u.owner))) await orient(e, a, 'spent');
      }
      return true;
    }
    case 'n-w-shastra': {
      // "dois personagens": oponentes primeiro, mas os seus também valem
      const foes = () => [...e.foeUnits(p), ...e.units(p)].filter((x) => x !== u && e.dist(u, x) <= 3 && !e.warded(x, p));
      const targets: Unit[] = [];
      for (let i = 0; i < 2; i++) {
        const c = foes().filter((x) => !targets.includes(x));
        if (!c.length) break;
        const t = await e.pickUnit(p, c, `Shastra: alvo ${i + 1} de 2`, 'strike', i ? { skip: 'Só um alvo', actor: u.uid } : { cancel: true, actor: u.uid });
        if (!t) break;
        targets.push(t);
      }
      if (!targets.length) return false;
      const k = pl.hand.length > 1 ? await e.pickOption(p, 'Shastra: descarte uma carta', pl.hand.map((c) => e.name(c)), false, 'discard') : 0;
      pl.discard.push(...pl.hand.splice(Math.max(0, k), 1));
      u.limited.push(key);
      for (const t of targets) {
        if (!e.inPlay(t) || (await e.save(t, 15, 'Teste de vontade (Shastra)'))) continue;
        if (t.orient === 'ready' && !(firm(t) && e.isFoe(t.owner, p))) await orient(e, t, 'spent');
      }
      return true;
    }
    case 'n-w-behlial': {
      u.limited.push(key);
      const top = pl.deck.slice(-5).reverse();
      const k = await e.pickOption(p, `Topo do seu deck: ${top.map((c) => e.name(c)).join(', ')}`, ['Manter nesta ordem', 'Embaralhar'], false, 'behlial');
      if (k === 1) e.shuffle(pl.deck);
      await e.drawCards(p, 1);
      await e.lookedAtDeck(p);
      return true;
    }
    case 'n-w-ichaerus': {
      const spent = u.items.filter((i) => i.orient !== 'ready');
      const k = spent.length > 1 ? await e.pickOption(p, 'Ichaerus: preparar qual item?', spent.map((i) => e.name(i)), true, 'item') : 0;
      if (k < 0) return false;
      u.limited.push(key);
      spent[k].orient = 'ready';
      await say('Item preparado');
      await e.emit({ t: 'sync' });
      return true;
    }
  }
  return undefined;
}

export function aiAbility(key: string): number | undefined {
  const v: Record<string, number> = {
    'n-w-alera': 3, 'n-w-parak': 1.2, 'n-w-parakr': 2, 'n-w-seeker': 0.6, 'n-w-myrina': 0.6, 'n-w-kazkah': 1.4, 'n-w-kurak': 2.5,
    'n-w-gorthos': 1.6, 'n-w-sklot': 1.8, 'n-w-shastra': 2.2, 'n-w-behlial': 1.5, 'n-w-ichaerus': 0.8,
  };
  return v[key];
}
