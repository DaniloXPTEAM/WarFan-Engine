// Efeitos das cartas do Baralho HB do Felipe (FEL01–FEL22). Omnipath (FEL18) e Alghollthu (FEL20) usam o código da Green Hag e do Ravenwild (resto.ts).
// Regra oficial (Comprehensive Rules 2.0.9, "Historical Action Traits"): "Water" = "Frost" (nome antigo).
// Por isso "ação de Água" e "ação de Gelo" são a mesma coisa aqui.

import * as SN from './senhores.ts';
import { CARDS, isFaction } from './cards.ts';
import * as MD from './masmorras.ts';
import type { CardDef } from './cards.ts';
import type { Card, Item, Unit } from './types.ts';
import type { Engine } from './engine.ts';

const def = (id: string): CardDef => CARDS[id];

export const F = {
  turtle: 'FEL01', pearl: 'FEL02', cloak: 'FEL03', confound: 'FEL04', lights: 'FEL05', hoarfrost: 'FEL06', tidal: 'FEL07',
  moon: 'FEL08', bake: 'FEL09', calio: 'FEL10', andros: 'FEL11', seloch: 'FEL12', thalaasa: 'FEL13', aboleth: 'FEL15',
  fulth: 'FEL16', vidi: 'FEL17', uldra: 'FEL19', bara: 'FEL21', dragonTurtle: 'FEL22',
};

const has = (u: Unit, k: string) => u.limited.includes(k);
const count = (u: Unit, k: string) => u.limited.filter((x) => x === k).length;

/** Quem está executando uma ação de Água/Gelo agora (ações e ordens desta carta). */
let waterUid = 0;
export async function asWater<T>(u: Unit, fn: () => Promise<T>): Promise<T> {
  const was = waterUid;
  waterUid = u.uid;
  try {
    return await fn();
  } finally {
    waterUid = was;
  }
}

async function spend(e: Engine, u: Unit): Promise<void> {
  if (u.orient === 'ready') {
    u.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
  }
}

const zoneCard = (e: Engine, a: Unit): CardDef | null => (e.s.actionZone && e.s.actionZone.by === a.uid ? def(e.s.actionZone.id) : null);
/** Thalaasa (FEL13): as magias dela são ações de Água/Gelo. */
const isThalaasa = (u: Unit) => u.id === F.thalaasa;
const isFrostTrait = (d: CardDef | null) => !!d && (d.traits.includes('Frost') || d.traits.includes('Water'));

/** A ação em curso de `a` é de Água/Gelo? */
export function isWater(e: Engine, a: Unit): boolean {
  if (waterUid === a.uid || a.id === F.moon) return true;
  if (isThalaasa(a) && e.casting === a.uid) return true;
  return isFrostTrait(zoneCard(e, a));
}
const isFire = (e: Engine, a: Unit) => !!zoneCard(e, a)?.traits.includes('Fire') || !!def(a.id).fire;
const isSpellNow = (e: Engine, a: Unit) => e.casting === a.uid;
const tidal = (u: Unit) => ((u.attached ?? []).some((c) => c.id === F.tidal) ? 1 : 0); // "uma ou mais": não acumula
const isElf = (e: Engine, x: Unit) => e.hasTrait(x, 'Elf') || isFaction(def(x.id), 'elves');
const andros = (e: Engine, p: number) => e.units(p).some((x) => x.id === F.andros);
const turtleNear = (e: Engine, t: Unit) => [t, ...e.adjacent(t)].some((x) => x.items.some((i) => i.id === F.turtle));
const cloak = (u: Unit) => u.items.find((i) => i.id === F.cloak);
const cloakN = (u: Unit) => {
  const c = cloak(u);
  return c ? c.charges ?? 1 : 0; // "1 Charge" impresso (602.9): entra em jogo com 1
};

/** Bônus (ou penalidade) comum a jogadas de golpe e CD de teste de `a` contra `x`. */
function common(e: Engine, a: Unit, x: Unit, ranged: boolean, isSave: boolean): number {
  let v = 0;
  const spell = isSpellNow(e, a);
  if (isWater(e, a)) {
    if (isElf(e, a) && andros(e, a.owner)) v += 1;
    if (turtleNear(e, x)) v -= 2;
    if (spell && (ranged || isSave)) v += 3 * tidal(a);
  }
  if (isFire(e, a) && isElf(e, x) && andros(e, x.owner)) v -= 1;
  if (spell && (ranged || isSave)) v += cloakN(a);
  if (a.id === F.calio && spell && e.hasTrait(x, 'Poison')) v += 2;
  return v;
}

/** Soma à jogada de golpe de `a` contra `t`. */
export function strikeVs(e: Engine, a: Unit, t: Unit, ranged: boolean): number {
  return common(e, a, t, ranged, false);
}

/** Soma à CD do teste de `x` quando vem de uma ação em curso do inimigo. */
export function saveDc(e: Engine, x: Unit): number {
  const who = e.casting ?? (waterUid || null) ?? (e.s.actionZone?.by ?? null);
  const a = who ? e.units().find((u) => u.uid === who) : undefined;
  if (!a || a.owner === x.owner) return 0;
  return common(e, a, x, false, true);
}

/** Níveis a mais para lançar magias de Água (Seloch, Tidal Mastery). */
export function performLevel(e: Engine, u: Unit, actId: string): number {
  const d = def(actId);
  if (!e.isSpell(actId) || !(d.traits.includes('Water') || d.traits.includes('Frost') || isThalaasa(u))) return 0;
  return (u.id === F.seloch ? 1 : 0) + tidal(u);
}

export function extraTrait(u: Unit, t: string): boolean {
  return t === 'Poison' && (u.perm ?? []).includes('fel-poison');
}

const foesWithin = (e: Engine, u: Unit, n: number) => e.foeUnits(u.owner).filter((x) => e.dist(u, x) <= n && !e.warded(x, u.owner));

// ------------------------------------------------------------------ alvos das cartas novas

/** Baracuuda: golpe à distância que também alcança a 1 fileira. */
function baraTargets(e: Engine, u: Unit): Unit[] {
  const out = e.rangedTargets(u);
  if (MD.rangedRule(e) !== 'none') for (const x of e.foeUnits(u.owner)) if (e.dist(u, x) === 1 && !out.includes(x) && !e.warded(x, u.owner)) out.push(x);
  return out;
}

/** Fileiras adjacentes à do personagem (do próprio exército ou do inimigo), com quem pode ser alvo. */
function adjacentRanks(e: Engine, u: Unit): { units: Unit[]; foe: boolean; r: number }[] {
  const out = new Map<string, { units: Unit[]; foe: boolean; r: number }>();
  const mine = e.pos(u).r;
  for (const x of e.units()) {
    const r = e.pos(x).r;
    if (e.dist(u, x) !== 1 || (x.owner === u.owner && r === mine) || (e.isFoe(x.owner, u.owner) && e.warded(x, u.owner))) continue;
    const k = `${x.owner}:${r}`;
    if (!out.has(k)) out.set(k, { units: [], foe: e.isFoe(x.owner, u.owner), r });
    out.get(k)!.units.push(x);
  }
  return [...out.values()].sort((a, b) => Number(b.foe) - Number(a.foe) || b.units.length - a.units.length);
}

async function spendTarget(e: Engine, t: Unit): Promise<void> {
  if (e.inPlay(t) && !SN.firm(t)) await spend(e, t);
}

// ------------------------------------------------------------------ ordens de personagem

type Ab = (key: string, label: string) => void;

export function orders(e: Engine, p: number, u: Unit, ab: Ab): void {
  const ready = u.orient === 'ready';
  switch (u.id) {
    case F.seloch:
      if (ready && e.rangedTargets(u).length) ab('n-f-seloch', 'golpe à distância +0 (ação de Água)');
      break;
    case F.bake:
      if (!has(u, 'n-f-bake') && e.s.players[p].deck.length && (e.meleeTargets(u).length || e.rangedTargets(u).length)) ab('n-f-bake', 'descartar o topo do deck: golpe corpo a corpo ou à distância +4 (Gelo, magia)');
      break;
    case F.aboleth:
      if (count(u, 'aboleth') < 2 && foesWithin(e, u, 2).length) ab('n-f-aboleth', 'o alvo faz teste de magia (CD 14) ou golpeia quem você escolher');
      break;
    case F.fulth:
      if (ready && e.units().some((x) => e.level(x) < e.level(u))) ab('n-f-fulth', 'um personagem de nível menor perde 1 nível para sempre');
      break;
    case F.uldra:
      if (ready && e.rangedTargets(u).length) ab('n-f-uldra', 'dois golpes à distância +3 que gastam em vez de ferir');
      break;
    case F.bara:
      if (ready && baraTargets(e, u).length) ab('n-f-bara', 'golpe à distância +1 que não fere: se acertar, gasta o alvo');
      break;
    case F.dragonTurtle:
      if (ready && adjacentRanks(e, u).length) ab('n-f-dturtle', 'uma fileira adjacente: teste de Constituição (CD 18) ou ferimentos (Água)');
      break;
  }
}

export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  switch (key) {
    case 'n-f-seloch':
      await spend(e, u);
      await asWater(u, () => e.strike(u, { ranged: true, base: 0 }));
      await frostReact(e);
      return true;
    case 'n-f-bake': {
      const pl = e.s.players[p];
      const modes = [...(e.meleeTargets(u).length ? ['Golpe corpo a corpo'] : []), ...(e.rangedTargets(u).length ? ['Golpe à distância +4'] : [])];
      const k = modes.length > 1 ? await e.pickOption(p, 'Bake-kujira: qual golpe?', modes, true, 'mode') : 0;
      if (k < 0) return false;
      u.limited.push('n-f-bake');
      const top = pl.deck.shift();
      if (top) pl.discard.push(top);
      await e.emit({ t: 'ability', unit: u.uid, text: 'Gelo!' });
      const was = e.casting;
      e.casting = u.uid; // é uma magia
      try {
        await asWater(u, async () => {
          if (modes[k].startsWith('Golpe corpo')) await e.strike(u, { spell: true });
          else await e.strike(u, { ranged: true, base: 4, spell: true });
        });
      } finally {
        e.casting = was;
      }
      await frostReact(e);
      return true;
    }
    case 'n-f-aboleth': {
      const t = await e.pickUnit(p, foesWithin(e, u, 2), `${e.name(u)}: quem é enfeitiçado?`, 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push('aboleth');
      await e.emit({ t: 'ability', unit: u.uid, text: 'Curve-se!' });
      if (await e.save(t, 14, `Teste de magia (${e.name(u)})`)) return true;
      if (!e.inPlay(t) || !e.canAct(t)) return true;
      const own = e.units(t.owner).filter((x) => x !== t && e.dist(t, x) <= 1);
      const x = await e.pickUnit(p, [...e.meleeTargets(t), ...own], `${e.name(t)} golpeia quem?`, 'strike', { actor: t.uid, auto: true });
      if (x) await e.strike(t, { target: x, chooser: p });
      return true;
    }
    case 'n-f-fulth': {
      const low = e.units().filter((x) => e.level(x) < e.level(u) && (x.owner === p || !e.warded(x, p))).sort((a, b) => Number(a.owner === p) - Number(b.owner === p));
      const t = await e.pickUnit(p, low, 'Fulthreth: quem perde 1 nível?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await spend(e, u);
      t.permLevel = (t.permLevel ?? 0) - 1;
      await e.emit({ t: 'ability', unit: t.uid, text: '-1 nível' });
      return true;
    }
    case 'n-f-uldra':
      await spend(e, u);
      for (let i = 0; i < 2 && e.inPlay(u); i++) await e.strike(u, { ranged: true, base: 3, noWounds: true, onHit: (t) => spendTarget(e, t) });
      return true;
    case 'n-f-bara': {
      const t = await e.pickUnit(p, baraTargets(e, u), 'Baracuuda: alvo do golpe', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await spend(e, u);
      await e.strike(u, { ranged: true, base: 1, noWounds: true, target: t, onHit: (x) => spendTarget(e, x) });
      return true;
    }
    case 'n-f-dturtle': {
      const rows = adjacentRanks(e, u);
      if (!rows.length) return false;
      const label = (g: { units: Unit[]; foe: boolean }) => `${g.foe ? 'Inimigos' : 'Seus'}: ${g.units.map((x) => e.name(x)).join(', ')}`;
      const k = rows.length > 1 ? await e.pickOption(p, 'Dragon Turtle: qual fileira?', rows.map(label), true, 'mode') : 0;
      if (k < 0 || !rows[k]) return false;
      await spend(e, u);
      await e.emit({ t: 'ability', unit: u.uid, text: 'Jato de água!' });
      await asWater(u, async () => {
        for (const t of rows[k].units) {
          if (!e.inPlay(t) || (await e.save(t, 18, 'Teste de Constituição (Dragon Turtle, CD 18)'))) continue;
          await e.applyWounds(t, e.saveShort >= 10 ? 2 : 1, u);
        }
      });
      await frostReact(e);
      return true;
    }
  }
  return undefined;
}

// ------------------------------------------------------------------ itens

export function itemOrders(e: Engine, p: number, u: Unit, it: Item, io: (key: string, label: string) => void): void {
  if (it.id === F.turtle && it.orient === 'ready' && e.pos(u).r > 0) io('n-f-turtle', 'mover este personagem e até dois adjacentes uma fileira à frente');
}

export async function item(e: Engine, p: number, u: Unit, it: Item, key: string): Promise<boolean | undefined> {
  if (key !== 'n-f-turtle') return undefined;
  const side = e.adjacent(u);
  const groups = side.length === 2 ? [side, [side[0]], [side[1]], []] : side.length ? [side, []] : [[]];
  const k = groups.length > 1 ? await e.pickOption(p, 'Giant Turtle: quem vai junto?', groups.map((g) => (g.length ? g.map((x) => e.name(x)).join(' e ') : 'Ninguém')), true, 'mode') : 0;
  if (k < 0 || !groups[k]) return false;
  const group = [u, ...groups[k]];
  it.orient = 'spent';
  await e.emit({ t: 'sync' });
  for (const x of group) if (e.inPlay(x) && e.pos(x).r > 0) await e.moveUnit(x, -1, p);
  return true;
}

// ------------------------------------------------------------------ ações

interface Act {
  usable: (e: Engine, u: Unit) => boolean;
  run: (e: Engine, p: number, u: Unit, card: Card) => Promise<boolean>;
  ai?: (e: Engine, u: Unit) => number;
}

function attach(e: Engine, p: number, card: Card, t: Unit): void {
  const pl = e.s.players[p];
  const k = pl.discard.indexOf(card);
  if (k >= 0 && e.inPlay(t)) {
    pl.discard.splice(k, 1);
    (t.attached ??= []).push({ uid: card.uid, id: card.id, owner: p });
  }
}

export const ACTS: Record<string, Act> = {
  [F.hoarfrost]: {
    usable: (e, u) => u.orient === 'ready' && e.foeUnits(u.owner).some((x) => e.dist(u, x) === 2 && !e.warded(x, u.owner)),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.foeUnits(p).filter((x) => e.dist(u, x) === 2 && !e.warded(x, p)), 'Hoarfrost: alvo a duas fileiras', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        await asWater(u, async () => {
          const extra = e.adjacent(t).filter((x) => !e.warded(x, p));
          await e.strike(u, { ranged: true, base: 7, spell: true, target: t });
          const dc = 5 + e.skill(u);
          for (const x of [t, ...extra]) {
            if (!e.inPlay(x) || (x !== t && (await e.auraOfProtection(x, p, u)))) continue;
            if (await e.save(x, dc, `Teste de magia (Hoarfrost, CD ${dc})`)) continue;
            if (x.orient === 'spent' && !SN.firm(x)) {
              x.orient = 'stunned';
              await e.emit({ t: 'orient', unit: x.uid });
            } else await (SN.firm(x) ? null : spend(e, x));
          }
        });
      });
      return true;
    },
    ai: () => 1.8,
  },
  [F.tidal]: {
    usable: (e, u) => u.orient !== 'stunned',
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {});
      attach(e, p, card, u);
      await e.emit({ t: 'ability', unit: u.uid, text: 'Tidal Mastery anexada' });
      return true;
    },
    ai: () => 0.9,
  },
  [F.lights]: {
    usable: (e, u) => e.foeUnits(u.owner).some((x) => !x.warlord && e.level(x) < e.level(u) && e.dist(u, x) <= 2 && !e.warded(x, u.owner)),
    run: async (e, p, u, card) => {
      const cands = e.foeUnits(p).filter((x) => !x.warlord && e.level(x) < e.level(u) && e.dist(u, x) <= 2 && !e.warded(x, p));
      const t = await e.pickUnit(p, cands, 'Dancing Lights: quem fica sem agir?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        const dc = 5 + e.skill(u) + (e.hasTrait(u, 'Illusionist') ? 5 : 0);
        if (await e.auraOfProtection(t, p, u)) return;
        if (await e.save(t, dc, `Teste de magia (Dancing Lights, CD ${dc})`)) return;
        t.limited.push('noattack', 'noact'); // 'tomb' também daria +5 de CA
        await e.emit({ t: 'ability', unit: t.uid, text: 'Sem ações neste turno' });
      });
      return true;
    },
    ai: () => 1.2,
  },
  // Confound é uma reação (ver confound abaixo); como ação solta não faz nada.
  [F.confound]: { usable: () => false, run: async () => false },
};

// ------------------------------------------------------------------ reações

/** Bake-kujira: depois de uma ação de Gelo/Água, avança uma fileira (uma vez por turno). */
export async function frostReact(e: Engine): Promise<void> {
  for (const b of e.units().filter((x) => x.id === F.bake && e.canAct(x) && !has(x, 'bake-r') && e.pos(x).r > 0)) {
    const c = await e.askReact(b.owner, 'Houve uma ação de Gelo. Reagir?', [{ label: 'Bake-kujira: avançar uma fileira', unitUid: b.uid }]);
    if (c !== 0) continue;
    b.limited.push('bake-r');
    await e.moveUnit(b, -1, b.owner);
  }
}

/** Chamada depois de uma ação de Gelo feita por carta de outro lado (Tsunami etc.). */
export async function afterAction(e: Engine, card: Card, by?: Unit): Promise<void> {
  if (isFrostTrait(def(card.id)) || (by && isThalaasa(by) && e.isSpell(card.id))) await frostReact(e);
}

/** Depois de um golpe: as ações de The Moon and the Sea que produzem golpes são ações de Água (Bake-kujira reage). */
export async function afterStrike(e: Engine, a: Unit): Promise<void> {
  if (a.id === F.moon && e.inPlay(a)) await frostReact(e);
}

/** Confound: depois que um personagem escolhe o alvo de um golpe, redireciona (ou cancela, se Ilusionista). */
export async function confound(e: Engine, a: Unit, t: Unit, ranged: boolean): Promise<{ t: Unit; cancel: boolean }> {
  for (const q of [t.owner, a.owner]) {
    const pl = e.s.players[q];
    const cf = pl.hand.find((c) => c.id === F.confound);
    if (!cf) continue;
    const perfs = e.units(q).filter((x) => x.orient === 'ready' && e.canPerform(x, F.confound));
    if (!perfs.length) continue;
    const modos = perfs.flatMap((x) => [...(e.hasTrait(x, 'Illusionist') ? [{ x, cancela: true }] : []), { x, cancela: false }]);
    const c = await e.askReact(q, `${e.name(a)} mira ${e.name(t)}. Reagir?`, modos.map((m) => ({ label: `Confound (${e.name(m.x)}): ${m.cancela ? 'cancelar' : 'redirecionar'} o golpe`, cardUid: cf.uid, unitUid: m.x.uid })));
    if (c < 0) continue;
    const { x: perf, cancela } = modos[c];
    const others = (ranged ? e.rangedTargets(a) : e.meleeTargets(a)).filter((x) => x !== t);
    let out = { t, cancel: false };
    await e.withActionCard(q, perf, cf, async () => {
      await spend(e, perf);
      if (cancela) {
        out = { t, cancel: true };
        return;
      }
      const nt = await e.pickUnit(q, others, 'Confound: para quem vai o golpe?', 'strike', { cancel: true, actor: perf.uid });
      if (nt) out = { t: nt, cancel: false };
    });
    return out;
  }
  return { t, cancel: false };
}

/** Antes de um golpe: Caliopea envenena quem ela mira. */
const calioSeen = new WeakMap<object, Set<number>>();
export async function beforeStrike(e: Engine, a: Unit, t: Unit): Promise<void> {
  if (a.id !== F.calio || t.owner === a.owner || !e.canAct(a) || e.hasTrait(t, 'Poison')) return;
  const acao = e.s.actionZone;
  if (acao) {
    const vistos = calioSeen.get(acao) ?? new Set<number>();
    calioSeen.set(acao, vistos);
    if (vistos.has(t.uid)) return; // a mesma magia mira e depois golpeia: um só teste
    vistos.add(t.uid);
  }
  const c = await e.askReact(a.owner, `Caliopea mira ${e.name(t)}. Reagir?`, [{ label: 'Caliopea: teste de magia (CD 15) ou o alvo ganha Veneno para sempre', unitUid: a.uid }]);
  if (c !== 0) return;
  if (!(await e.save(t, 15, 'Teste de magia (Caliopea)'))) {
    (t.perm ??= []).push('fel-poison');
    await e.emit({ t: 'ability', unit: t.uid, text: 'Envenenado' });
  }
}

/** The Moon and the Sea: depois de acertar um golpe corpo a corpo, o alvo teste CD 16 ou golpeia quem você escolher. */
export async function afterMeleeHit(e: Engine, a: Unit, t: Unit): Promise<void> {
  if (a.id !== F.moon || !e.inPlay(t) || !e.canAct(a) || t.owner === a.owner) return;
  const c = await e.askReact(a.owner, `${e.name(t)} foi atingido. Reagir?`, [{ label: 'The Moon and the Sea: teste de magia (CD 16) ou o alvo golpeia quem você escolher', unitUid: a.uid }]);
  if (c !== 0) return;
  if (await e.save(t, 16, 'Teste de magia (The Moon and the Sea)')) return;
  if (!e.inPlay(t) || !e.canAct(t)) return;
  const own = e.units(t.owner).filter((x) => x !== t && e.dist(t, x) <= 1);
  const x = await e.pickUnit(a.owner, [...e.meleeTargets(t), ...own], `${e.name(t)} golpeia quem?`, 'strike', { actor: t.uid, auto: true });
  if (x) await e.strike(t, { target: x, chooser: a.owner });
}

/** Black Pearl: antes de o alvo morrer por magia do mago, destrói a pérola e um adjacente testa ou sofre um ferimento. */
export async function beforeWounds(e: Engine, t: Unit, n: number, src: Unit | null): Promise<void> {
  if (!src || n <= 0 || src.owner === t.owner || e.casting !== src.uid || t.wounds + n < e.hp(t)) return;
  const pearl = src.items.find((i) => i.id === F.pearl);
  if (!pearl) return;
  const adj = e.adjacent(t).filter((x) => !e.warded(x, src.owner));
  if (!adj.length) return;
  const c = await e.askReact(src.owner, `${e.name(t)} vai morrer pela magia. Reagir?`, [{ label: 'Black Pearl: destruir; um adjacente faz teste de magia ou sofre um ferimento', unitUid: src.uid }]);
  if (c !== 0) return;
  src.items.splice(src.items.indexOf(pearl), 1);
  e.s.players[src.owner].discard.push({ uid: pearl.uid, id: pearl.id });
  const x = await e.pickUnit(src.owner, adj, 'Black Pearl: quem testa?', 'strike', { actor: src.uid, auto: true });
  if (!x) return;
  const lvl = e.s.actionZone ? def(e.s.actionZone.id).level : 1;
  if (!(await e.save(x, 12 + lvl, 'Teste de magia (Black Pearl)'))) await e.applyWounds(x, 1, src);
}

/** Depois da fase de preparar: o Cloak of the Leech ganha uma carga. */
export async function afterReady(e: Engine): Promise<void> {
  for (const u of e.units()) {
    const c = cloak(u);
    if (c) c.charges = (c.charges ?? 1) + 1;
  }
}

/** Vidileths, Reação (uma vez por turno): golpe corpo a corpo mirou a fileira dele: cancela, e um dos seus da fileira golpeia. */
export async function vidileths(e: Engine, a: Unit, t: Unit): Promise<boolean> {
  if (a.owner === t.owner || !e.inPlay(t)) return false;
  const row = e.pos(t).r;
  const v = e.units(t.owner).find((x) => x.id === F.vidi && e.pos(x).r === row && e.canAct(x) && !has(x, 'vidi'));
  if (!v) return false;
  const c = await e.askReact(t.owner, `${e.name(a)} mira ${e.name(t)}. Reagir?`, [{ label: 'Vidileths: cancelar o golpe; um seu desta fileira golpeia', unitUid: v.uid }]);
  if (c !== 0) return false;
  v.limited.push('vidi');
  await e.emit({ t: 'ability', unit: v.uid, text: 'Golpe cancelado' });
  const who = e.units(t.owner).filter((x) => e.pos(x).r === row && e.canAct(x) && e.meleeTargets(x).length > 0);
  if (who.length) {
    const s = await e.pickUnit(t.owner, who, 'Vidileths: quem golpeia?', 'strike', { actor: v.uid, auto: true });
    if (s) await e.strike(s, {});
  }
  return true;
}

/** Fulthreth, Reação (uma vez por turno): matou alguém de nível igual ou maior. */
export async function afterKill(e: Engine, k: Unit, victimLvl: number): Promise<void> {
  if (k.id !== F.fulth || has(k, 'fulth') || !e.canAct(k) || victimLvl < e.level(k)) return;
  k.limited.push('fulth');
  k.permLevel = (k.permLevel ?? 0) + 1;
  k.permHp = (k.permHp ?? 0) + 1;
  (k.permFeat ??= {}).stealth = (k.permFeat?.stealth ?? 0) + 3;
  await e.emit({ t: 'ability', unit: k.uid, text: '+1 nível, +1 PV, Furtividade +3' });
}

/** Dragon Turtle: +4 de CA enquanto está pronta. */
export const acBonus = (u: Unit): number => (u.id === F.dragonTurtle && u.orient === 'ready' ? 4 : 0);

export function aiAbility(key: string): number {
  switch (key) {
    case 'n-f-fulth': return 0.7;
    case 'n-f-uldra': return 1.3;
    case 'n-f-bara': return 0.9;
    case 'n-f-dturtle': return 2;
    case 'n-f-seloch': return 1;
    case 'n-f-bake': return 1.4;
    case 'n-f-aboleth': return 1.6;
    case 'n-f-turtle': return 0.8;
  }
  return 0;
}
