// Cartas do set BGC (Baraxton: The Guilds Conspire), 17/12/2026: X295-X306.
// Mecânicas novas por palavra-chave/traço: Support, Trade, Consume N, contador de recompensa (bounty).
import { CARDS } from './cards.ts';
import type { Card, Item, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as NV from './novas.ts';

export const B = {
  annetta: 'X295', barrow: 'X296', muerta: 'X297', automaton: 'X298', hearths: 'X299', privateer: 'X300',
  companion: 'X301', steed: 'X302', abscond: 'X303', worthy: 'X304', xbow: 'X305', axe: 'X306',
} as const;

type Ab = (key: string, label: string) => void;
const has = (u: Unit, k: string) => u.limited.includes(k);
const lord = (e: Engine, p: number, id: string) => e.units(p).find((x) => x.id === id);
const isBounty = (u: Unit) => (u.perm ?? []).includes('bounty');
const orient = async (e: Engine, u: Unit, o: Unit['orient']) => {
  u.orient = o;
  await e.emit({ t: 'orient', unit: u.uid });
};

// ------------------------------------------------------------------ Support (+2 ATK, CA e perícia aos adjacentes)

/** O personagem tem Support: impresso (Hearthsglow) ou dado pela Annetta aos Licantropos do dono. */
export function hasSupport(e: Engine, u: Unit): boolean {
  if (CARDS[u.id].support) return true;
  return e.hasTrait(u, 'Lycanthrope') && !!lord(e, u.owner, B.annetta);
}
/** Quantos personagens com Support estão adjacentes a `u` (os dois lados, mesma fileira, mesmo dono). */
const supporters = (e: Engine, u: Unit): number => e.adjacent(u).filter((x) => hasSupport(e, x)).length;

// ------------------------------------------------------------------ bônus fixos

/** Guild Automaton: classes entre os seus personagens a até uma fileira. */
const classesNear = (e: Engine, u: Unit): Set<string> => {
  const out = new Set<string>();
  for (const x of e.units(u.owner)) if (x !== u && e.dist(u, x) <= 1) for (const k of ['cleric', 'fighter', 'rogue', 'wizard']) if (e.hasClass(x, k)) out.add(k);
  return out;
};

export function atkBonus(e: Engine, u: Unit): number {
  return 2 * supporters(e, u) + (u.id === B.automaton && classesNear(e, u).has('fighter') ? 3 : 0);
}
export function acBonus(e: Engine, u: Unit): number {
  return 2 * supporters(e, u) + (u.id === B.automaton && classesNear(e, u).has('rogue') ? 3 : 0);
}
export function skillBonus(e: Engine, u: Unit): number {
  return 2 * supporters(e, u) + (u.id === B.automaton && classesNear(e, u).has('wizard') ? 3 : 0);
}
export function hpBonus(e: Engine, u: Unit): number {
  return u.id === B.automaton && classesNear(e, u).has('cleric') ? 1 : 0;
}

/** Hearthsglow: um personagem atordoado adjacente a ela ainda faz ações sem Gasto e reage ("considerado preparado"). */
export const hearthsShield = (e: Engine, u: Unit): boolean => e.adjacent(u).some((x) => x.id === B.hearths);

/** Muerta: golpes à distância dela alcançam uma fileira a mais contra personagens com contador de recompensa. */
export const muertaReach = (a: Unit, t: Unit): boolean => a.id === B.muerta && isBounty(t);

// ------------------------------------------------------------------ Trade e Consume

/** Trade: compre uma carta, depois descarte uma carta. Devolve a carta descartada. */
export async function trade(e: Engine, p: number): Promise<Card | null> {
  const pl = e.s.players[p];
  await e.drawCards(p, 1);
  if (!pl.hand.length) return null;
  const k = pl.hand.length > 1 ? await e.pickOption(p, 'Trade: descarte uma carta', pl.hand.map((c) => e.name(c)), false, 'discard') : 0;
  const [c] = pl.hand.splice(Math.max(0, Math.min(pl.hand.length - 1, k)), 1);
  pl.discard.push(c);
  e.log(`${pl.name} faz Trade e descarta ${e.name(c)}.`);
  await e.emit({ t: 'sync' });
  await NV.afterHandDiscard(e, p, [c]);
  return c;
}

/** Consume N: tira N outras cartas do descarte do jogo. Devolve false se não houver cartas ou se o jogador desistir. */
async function consume(e: Engine, p: number, card: Card, n: number): Promise<boolean> {
  const pl = e.s.players[p];
  const rest = () => pl.discard.filter((c) => c !== card);
  if (rest().length < n) return false;
  for (let i = 0; i < n; i++) {
    const r = rest();
    const k = r.length > 1 ? await e.pickOption(p, `Consume ${n}: tire do jogo uma carta do descarte (${i + 1} de ${n})`, r.map((c) => e.name(c)), false, 'discard') : 0;
    const [c] = pl.discard.splice(pl.discard.indexOf(r[Math.max(0, Math.min(r.length - 1, k))]), 1);
    e.removeCard(p, c);
  }
  await e.emit({ t: 'sync' });
  return true;
}

// ------------------------------------------------------------------ ordens dos personagens

export function orders(e: Engine, p: number, u: Unit, ab: Ab): void {
  const pl = e.s.players[p];
  const ready = u.orient === 'ready';
  switch (u.id) {
    case B.annetta:
      if (!has(u, 'n-b-annetta') && e.units(p).some((x) => hasSupport(e, x) && e.pos(x).r > 0)) ab('n-b-annetta', 'um personagem com Support avança uma fileira');
      break;
    case B.barrow:
      if (!has(u, 'n-b-barrow') && e.rangedTargets(u).length && e.units(p).some((x) => x.orient === 'ready')) ab('n-b-barrow', 'gastar um personagem seu: golpe à distância +0 (+5 se mago; bane se clériga matar)');
      break;
    case B.muerta:
      if (!has(u, 'n-b-muerta') && e.rangedTargets(u).length && e.foeUnits(p).some((x) => e.pos(x).r === 0 && !e.warded(x, p))) ab('n-b-muerta', 'Whisper a Name: contador de recompensa num inimigo da 1ª fileira e golpe à distância +6');
      break;
  }
  // Lord Barrow of Logos: magias de nível 1 e 2 do seu descarte têm Consume 2.
  if (e.canAct(u) && lord(e, p, B.barrow)) {
    const seen = new Set<string>();
    for (const c of pl.discard) {
      if (seen.has(c.id) || !e.isDiscardSpell(c.id) || CARDS[c.id].level > 2 || pl.discard.length < 3) continue;
      if (!e.canPerform(u, c.id) || !e.actionUsable(u, c.id)) continue;
      seen.add(c.id);
      ab('n-b-cons:' + c.uid, `lançar ${e.name(c)} do descarte (Consume 2: tire 2 cartas do descarte do jogo)`);
    }
  }
  // Spectral Steed: Consume 3, equipada direto do descarte.
  if (ready || u.orient === 'spent') {
    const st = pl.discard.find((c) => c.id === B.steed);
    if (st && pl.discard.length >= 4 && e.canEquip(u, B.steed)) ab('n-b-steed:' + st.uid, 'equipar Spectral Steed do descarte (Consume 3: tire 3 cartas do descarte do jogo)');
  }
}

export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  if (!key.startsWith('n-b-')) return undefined;
  const pl = e.s.players[p];
  const say = (text: string, x: Unit = u) => e.emit({ t: 'ability', unit: x.uid, text });
  if (key === 'n-b-annetta') {
    const c = e.units(p).filter((x) => hasSupport(e, x) && e.pos(x).r > 0);
    const t = await e.pickUnit(p, c, 'Annetta: qual personagem com Support avança?', 'move', { cancel: true, actor: u.uid });
    if (!t) return false;
    u.limited.push(key);
    await e.moveUnit(t, -1, p);
    return true;
  }
  if (key === 'n-b-barrow') {
    const cands = e.units(p).filter((x) => x.orient === 'ready');
    const t = await e.pickUnit(p, cands, 'Lord Barrow: qual personagem seu será gasto?', 'spendCost', { cancel: true, actor: u.uid });
    if (!t) return false;
    const wiz = e.hasClass(t, 'wizard');
    const cle = e.hasClass(t, 'cleric');
    u.limited.push(key);
    await orient(e, t, 'spent');
    if (!e.rangedTargets(u).length) return true;
    await e.strike(u, { ranged: true, base: wiz ? 5 : 0, banish: cle });
    return true;
  }
  if (key === 'n-b-muerta') {
    const cands = e.foeUnits(p).filter((x) => e.pos(x).r === 0 && !e.warded(x, p));
    const t = await e.pickUnit(p, cands, 'Muerta: quem recebe o contador de recompensa?', 'strike', { cancel: true, actor: u.uid });
    if (!t) return false;
    u.limited.push(key);
    (t.perm ??= []).push('bounty');
    await say('Recompensa!', t);
    await e.emit({ t: 'sync' });
    if (e.inPlay(u)) {
      const alvo = e.rangedTargets(u);
      if (alvo.length) {
        const pick = alvo.includes(t) ? t : await e.pickUnit(p, alvo, 'Muerta: golpe à distância em quem?', 'strike', { actor: u.uid });
        if (pick) await e.strike(u, { ranged: true, base: 6, target: pick });
      }
    }
    return true;
  }
  if (key.startsWith('n-b-cons:')) {
    const card = pl.discard.find((c) => c.uid === Number(key.slice(9)));
    if (!card || !e.canPerform(u, card.id)) return false;
    if (!(await consume(e, p, card, 2))) return false;
    e.castFrom = 'discard';
    try {
      await e.doAction(p, u, card);
    } finally {
      e.castFrom = 'hand';
    }
    return true;
  }
  if (key.startsWith('n-b-steed:')) {
    const card = pl.discard.find((c) => c.uid === Number(key.slice(10)));
    if (!card || !e.canEquip(u, card.id)) return false;
    if (!(await consume(e, p, card, 3))) return false;
    pl.discard.splice(pl.discard.indexOf(card), 1);
    await e.doEquip(u, card);
    const it = u.items.find((i) => i.uid === card.uid);
    if (it) it.banish = true; // "a próxima vez que sair de jogo, é banido"
    await e.emit({ t: 'sync' });
    return true;
  }
  return undefined;
}

// ------------------------------------------------------------------ itens

/** Heavy Crossbow: alvos exatamente a três fileiras de distância. */
const xbowFar = (e: Engine, u: Unit): Unit[] => e.rangedTargets(u, true).filter((t) => NV.rawDist(e, u, t) === 3);

export function itemOrders(e: Engine, p: number, u: Unit, it: Item, io: (key: string, label: string) => void): void {
  if (it.id === B.companion && it.orient === 'ready' && (e.hasClass(u, 'cleric') || e.hasClass(u, 'wizard')) && e.friendUnits(p).some((x) => e.dist(u, x) <= 1)) {
    io('n-b-comp', 'gastar: um personagem seu a até uma fileira (clérigo: tira o atordoamento; mago: pode viajar)');
  }
  if (it.id === B.xbow && it.orient === 'ready' && e.canAct(u)) {
    if (e.rangedTargets(u).length) io('n-b-xbow4', 'gastar: golpe à distância +4');
    if (xbowFar(e, u).length) io('n-b-xbow2', 'gastar: golpe à distância +2 contra personagem a três fileiras');
  }
  if (it.id === B.steed && it.orient !== 'stunned' && e.canAct(u) && e.pos(u).r > 0) io('n-b-steedmove', 'destruir: avançar uma fileira');
}

export async function item(e: Engine, p: number, u: Unit, it: Item, key: string): Promise<boolean | undefined> {
  if (key === 'n-b-comp') {
    const t = await e.pickUnit(p, e.friendUnits(p).filter((x) => e.dist(u, x) <= 1), 'Logos Companion: qual personagem seu?', 'buff', { cancel: true, actor: u.uid });
    if (!t) return false;
    it.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
    if (e.hasClass(u, 'cleric') && t.orient === 'stunned') {
      await orient(e, t, 'spent');
      await e.emit({ t: 'ability', unit: t.uid, text: 'Sem atordoamento' });
    }
    if (e.hasClass(u, 'wizard') && e.inPlay(t)) {
      const k = await e.pickOption(p, `Logos Companion: ${e.name(t)} viaja?`, ['Viajar', 'Ficar'], false, 'journey');
      if (k === 0) await e.journey(t, p, 'Logos Companion');
    }
    return true;
  }
  if (key === 'n-b-xbow4' || key === 'n-b-xbow2') {
    const far = key === 'n-b-xbow2';
    if (!(far ? xbowFar(e, u).length : e.rangedTargets(u).length)) return false;
    it.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
    await e.strike(u, far ? { ranged: true, base: 2, extraRange: true, filter: (t) => NV.rawDist(e, u, t) === 3 } : { ranged: true, base: 4 });
    return true;
  }
  if (key === 'n-b-steedmove') {
    const i = u.items.indexOf(it);
    if (i < 0) return false;
    u.items.splice(i, 1);
    e.discardItem(u.owner, it);
    await e.emit({ t: 'sync' });
    await e.moveUnit(u, -1, p);
    return true;
  }
  return undefined;
}

// ------------------------------------------------------------------ ações

interface Act {
  usable: (e: Engine, u: Unit) => boolean;
  run: (e: Engine, p: number, u: Unit, card: Card) => Promise<boolean>;
  ai?: (e: Engine, u: Unit) => number;
}

const markable = (e: Engine, u: Unit) => e.units().filter((x) => x !== u && e.dist(u, x) <= 1 && !(e.isFoe(u.owner, x.owner) && e.warded(x, u.owner)));

export const ACTS: Record<string, Act> = {
  // Abscond: Ordem: Journey. Reação: depois que este personagem se move, Trade (aqui, o próprio movimento da ordem).
  [B.abscond]: {
    usable: (e, u) => e.inPlay(u),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        if (await e.journey(u, p, 'Abscond')) await trade(e, p);
      });
      return true;
    },
    ai: () => 0.8,
  },
  // Worthy Foe: Hunter's Mark: contador de recompensa num personagem a até uma fileira e golpe +0 num com contador.
  [B.worthy]: {
    usable: (e, u) => u.orient === 'ready' || u.orient === 'spent' ? markable(e, u).length > 0 || e.meleeTargets(u).some(isBounty) : false,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, markable(e, u), 'Worthy Foe: quem recebe o contador de recompensa?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        (t.perm ??= []).push('bounty');
        await e.emit({ t: 'ability', unit: t.uid, text: 'Recompensa!' });
        const alvos = e.meleeTargets(u).filter(isBounty);
        if (!alvos.length || !e.canAct(u)) return;
        const a = alvos.includes(t) ? t : await e.pickUnit(p, alvos, 'Worthy Foe: golpear quem?', 'strike', { actor: u.uid });
        if (a) await e.strike(u, { target: a, base: 0 });
      });
      return true;
    },
    ai: (e, u) => (e.meleeTargets(u).length ? 1.6 : 0.2),
  },
};

// ------------------------------------------------------------------ Archon Privateer

export async function onEnter(e: Engine, nu: Unit): Promise<void> {
  if (nu.id !== B.privateer || !e.canAct(nu)) return;
  const p = nu.owner;
  const c = await e.askReact(p, 'Archon Privateer entrou. Reagir?', [{ label: 'Archon Privateer: Trade (compre uma carta e descarte uma)', unitUid: nu.uid }]);
  if (c !== 0) return;
  const d = await trade(e, p);
  if (!d) return;
  const dd = CARDS[d.id];
  if (dd.classes.includes('wizard')) {
    const t = await e.pickUnit(p, e.units(p), 'Archon Privateer: qual personagem seu viaja?', 'move', { skip: 'Ninguém', actor: nu.uid });
    if (t) await e.journey(t, p, 'Archon Privateer');
  }
  if (dd.classes.includes('fighter')) {
    const t = await e.pickUnit(p, e.units(p).filter((x) => e.inPlay(x) && e.canAct(x) && e.meleeTargets(x).length > 0), 'Archon Privateer: qual personagem seu faz um golpe corpo a corpo?', 'strike', { skip: 'Ninguém', actor: nu.uid });
    if (t) await e.strike(t, {});
  }
}

export function aiAbility(e: Engine, u: Unit, key: string): number | undefined {
  if (!key.startsWith('n-b-')) return undefined;
  if (key === 'n-b-muerta') return 2.6;
  if (key === 'n-b-barrow') return 1.8;
  if (key === 'n-b-annetta') return 0.8;
  if (key === 'n-b-comp') return 0.7;
  if (key === 'n-b-steedmove') return 0.3;
  if (key === 'n-b-xbow4') return 2.2;
  if (key === 'n-b-xbow2') return 1.8;
  if (key.startsWith('n-b-cons:')) {
    const card = e.s.players[u.owner].discard.find((c) => c.uid === Number(key.slice(9)));
    return (card ? NV.ACTS[card.id]?.ai?.(e, u) ?? 0.5 : 0) - 0.4;
  }
  if (key.startsWith('n-b-steed:')) return 0.9;
  return 0.5;
}

// ------------------------------------------------------------------ Deverenus' Axe

/** Reação: depois que o portador acerta um golpe corpo a corpo, o alvo e até um oponente adjacente a ele testam reflexos (CD 18) ou ficam gastos e sofrem um ferimento. */
export async function afterMeleeHit(e: Engine, a: Unit, t: Unit): Promise<void> {
  if (!e.inPlay(a) || !e.canAct(a) || !a.items.some((i) => i.id === B.axe)) return;
  const p = a.owner;
  const adj = (e.inPlay(t) ? e.adjacent(t) : e.lastStrikeAdj).filter((x) => x !== t && e.inPlay(x) && e.isFoe(p, x.owner));
  if (!e.inPlay(t) && !adj.length) return;
  const c = await e.askReact(p, `${e.name(a)} acertou um golpe corpo a corpo. Reagir?`, [{ label: "Deverenus' Axe: o alvo e um adjacente testam reflexos (CD 18) ou ficam gastos e sofrem um ferimento", unitUid: a.uid }]);
  if (c !== 0) return;
  const alvos: Unit[] = e.inPlay(t) ? [t] : [];
  if (adj.length) {
    const x = await e.pickUnit(p, adj, "Deverenus' Axe: um oponente adjacente também é atingido?", 'strike', { skip: 'Nenhum', actor: a.uid });
    if (x) alvos.push(x);
  }
  for (const x of alvos) {
    if (!e.inPlay(x) || (await e.save(x, 18, 'Teste de reflexos'))) continue;
    if (x.orient === 'ready') await orient(e, x, 'spent');
    await e.applyWounds(x, 1, a);
  }
}
