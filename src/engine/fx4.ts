// Itens da Expansão 2026, X351-X374 (Into the Accordlands): bônus passivos, ordens de item, reações e cargas.
// Chaves de ordem de item: 'n-q-...'. Marcas temporárias ficam em `limited` (zeradas no fim do turno):
//   'q-ac:N' = +N de CA só durante o golpe em curso; 'q-adv' = próxima rolagem do jogador com vantagem (Xcalam Coatl);
//   'q-ts' = Golpe Certeiro dado pelas Silversteel Gauntlets (sai depois do golpe); 'q-trinket' = -2 de CA e perícia (Trinket of Malice).
import { CARDS } from './cards.ts';
import type { Item, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as NV from './novas.ts';
import * as SN from './senhores.ts';
import { legalMove } from './fx.ts';

export const Q = {
  pony: 'X351', shank: 'X352', tattered: 'X353', pendant: 'X354', gauntlets: 'X355', darts: 'X356', aspis: 'X357', goggles: 'X358',
  tshield: 'X359', woe: 'X360', rdagger: 'X361', tunic: 'X362', spellblocker: 'X363', swampbook: 'X364', xcalam: 'X365', scepter: 'X366',
  plate: 'X427', shocksaber: 'X367', tfaith: 'X368', tmight: 'X369', trinket: 'X370', venom: 'X371', shrapnel: 'X372', shroud: 'X373', well: 'X374',
} as const;

type Io = (key: string, label: string) => void;
const def = (id: string) => CARDS[id];
const has = (u: Unit, k: string) => u.limited.includes(k);
const wears = (u: Unit, id: string) => u.items.some((i) => i.id === id);
const readyItem = (u: Unit, id: string): Item | undefined => u.items.find((i) => i.id === id && i.orient === 'ready');
const say = (e: Engine, u: Unit, text: string) => e.emit({ t: 'ability', unit: u.uid, text });
const countMarks = (u: Unit, prefix: string) => u.limited.filter((k) => k.startsWith(prefix)).length;

async function spendItem(e: Engine, u: Unit, it: Item): Promise<void> {
  it.orient = 'spent';
  await e.emit({ t: 'orient', unit: u.uid });
}
/** Custo "Destruir": o item sai de jogo para o descarte. */
async function destroyItem(e: Engine, u: Unit, it: Item): Promise<boolean> {
  const k = u.items.indexOf(it);
  if (k < 0) return false;
  u.items.splice(k, 1);
  e.discardItem(u.owner, it);
  await e.emit({ t: 'sync' });
  return true;
}
async function spendUnit(e: Engine, x: Unit): Promise<void> {
  if (!e.inPlay(x) || x.orient !== 'ready' || SN.firm(x)) return;
  x.orient = 'spent';
  await e.emit({ t: 'orient', unit: x.uid });
}
/** Quantos itens `id` há nos personagens da mesma fileira de `u` (inclui o próprio). */
function rowItems(e: Engine, u: Unit, id: string): number {
  const { r } = e.pos(u);
  if (r < 0) return 0;
  return (e.s.players[u.owner].ranks[r] ?? []).reduce((s, x) => s + x.items.filter((i) => i.id === id).length, 0);
}
const canJourney = (e: Engine, u: Unit): boolean => (e.pos(u).r > 0 && legalMove(e, u, -1)) || legalMove(e, u, 1);

// ------------------------------------------------------------------ bônus passivos

/** Ritual Dagger (+2 ATK por personagem ferido em jogo) e Talisman of Might (guerreiros da fileira +1 ATK). */
export function atkBonus(e: Engine, u: Unit): number {
  let v = 0;
  const daggers = u.items.filter((i) => i.id === Q.rdagger).length;
  if (daggers) v += 2 * daggers * e.units().filter((x) => x.wounds > 0).length;
  if (e.hasClass(u, 'fighter')) v += rowItems(e, u, Q.tmight);
  return v;
}
/** Talisman of Faith (clérigos da fileira +1 CA) e Trinket of Malice (-2 CA neste turno). */
export function acBonus(e: Engine, u: Unit): number {
  let v = 0;
  if (e.hasClass(u, 'cleric')) v += rowItems(e, u, Q.tfaith);
  return v - 2 * countMarks(u, 'q-trinket');
}
export const skillBonus = (u: Unit): number => -2 * countMarks(u, 'q-trinket');

/** CA extra só durante o golpe (Sunforge Aspis +2, Shocksaber +10). */
export function strikeAc(t: Unit): number {
  let v = 0;
  for (const k of t.limited) if (k.startsWith('q-ac:')) v += Number(k.slice(5));
  return v;
}
export function endStrike(t: Unit): void {
  t.limited = t.limited.filter((k) => !k.startsWith('q-ac:'));
}

/** Woestone: desvantagem nas rolagens de golpe do portador. */
export const strikeDis = (a: Unit): boolean => wears(a, Q.woe);
/** Shocksaber: vantagem nos golpes corpo a corpo contra Planar. */
export const strikeAdv = (e: Engine, a: Unit, t: Unit, ranged: boolean): boolean => !ranged && (wears(a, Q.shocksaber) && NV.missParity(e, t) !== null || t.limited.includes('berserk'));
/** Com vantagem contra Planar, o Shocksaber fica com a maior rolagem par (105.2.3). */
export const planarKeep = (a: Unit): boolean => wears(a, Q.shocksaber);
/** Xcalam Coatl: a próxima rolagem do jogador ganha vantagem; a marca sai de todos os personagens dele. */
export function takeAdv(e: Engine, x: Unit): boolean {
  if (!has(x, 'q-adv')) return false;
  for (const y of e.units(x.owner)) y.limited = y.limited.filter((k) => k !== 'q-adv');
  return true;
}
/** Sutek Shank: golpes corpo a corpo causam um ferimento a mais contra atordoados. */
export const strikeWounds = (a: Unit, t: Unit, ranged: boolean): number => (!ranged && t.orient === 'stunned' && wears(a, Q.shank) ? 1 : 0);
/** Teufeltiger's Shroud: Pontaria +5 (Prestidigitação +5 vem do motor, ver engine.ts 'sleight'). */
export const marksBonus = (x: Unit): number => (wears(x, Q.shroud) ? 5 : 0);

// ------------------------------------------------------------------ reações de golpe

/** Antes de mirar: Silversteel Gauntlets dão Golpe Certeiro neste golpe. */
export async function beforeTarget(e: Engine, a: Unit): Promise<void> {
  const it = readyItem(a, Q.gauntlets);
  if (!it || !e.canAct(a) || a.temp.trueStrike) return;
  const c = await e.askReact(a.owner, `${e.name(a)} vai mirar um golpe. Reagir?`, [{ label: 'Silversteel Gauntlets (gasta): Golpe Certeiro neste golpe', unitUid: a.uid }]);
  if (c !== 0) return;
  await spendItem(e, a, it);
  a.temp.trueStrike = true;
  a.limited.push('q-ts');
  await say(e, a, 'Golpe Certeiro');
}
/** Depois do golpe: o Golpe Certeiro das Gauntlets acaba e qualquer CA de golpe que sobrou sai. */
export function afterStrike(e: Engine, a: Unit): void {
  const k = a.limited.indexOf('q-ts');
  if (k >= 0) {
    a.limited.splice(k, 1);
    a.temp.trueStrike = false;
  }
  for (const x of e.units()) endStrike(x);
}

/** Depois que `t` é alvo: Swampbook e Teufeltiger's Shroud redirecionam; Sunforge Aspis e Shocksaber dão CA; Ablung's Plate falha crítica. */
export async function afterTargeted(e: Engine, a: Unit, t: Unit, ranged: boolean, noRedirect: boolean, sure = false): Promise<{ t: Unit; cancel: boolean; autoMiss?: boolean }> {
  let autoMiss = false;
  const alt = (x: Unit) => e.adjacent(x).filter((y) => y !== a && !NV.untargetable(y, a.owner));
  if (!sure) {
    // Swampbook: depois que outro personagem a até uma fileira é alvo, gaste: o golpe vai para um adjacente ao alvo original.
    const orig = t;
    if (alt(orig).length) {
      for (const q of e.seatsFrom(orig.owner)) {
        const hs = e.units(q).filter((h) => h !== orig && readyItem(h, Q.swampbook) && e.canAct(h) && e.dist(h, orig) <= 1);
        if (!hs.length) continue;
        const c = await e.askReact(q, `${e.name(a)} mira ${e.name(orig)}. Reagir?`, hs.map((h) => ({ label: `Swampbook (${e.name(h)}): desviar o golpe para um personagem adjacente ao alvo`, unitUid: h.uid })));
        if (c < 0) continue;
        const h = hs[c];
        const nt = await e.pickUnit(q, alt(orig), 'Swampbook: para quem vai o golpe?', 'generic', { auto: true });
        if (!nt) continue;
        await spendItem(e, h, readyItem(h, Q.swampbook)!);
        await say(e, h, 'Desvia!');
        t = nt;
        break;
      }
    }
    // Teufeltiger's Shroud, Reação Limitada: depois de ser alvo, redirecione para um adjacente.
    if (wears(t, Q.shroud) && e.canAct(t) && !has(t, 'n-q-shroud') && alt(t).length) {
      const c = await e.askReact(t.owner, `${e.name(a)} mira ${e.name(t)}. Reagir?`, [{ label: "Teufeltiger's Shroud: desviar o golpe para um personagem adjacente", unitUid: t.uid }]);
      if (c === 0) {
        t.limited.push('n-q-shroud');
        const nt = await e.pickUnit(t.owner, alt(t), "Teufeltiger's Shroud: para quem vai o golpe?", 'generic', { auto: true });
        if (nt) {
          await say(e, t, 'Desvia!');
          t = nt;
        }
      }
    }
  }
  if (!e.inPlay(a) || !e.inPlay(t)) return { t, cancel: true };
  // CA durante o golpe: Sunforge Aspis (alvo adjacente ao portador) e Shocksaber (portador alvo de golpe à distância).
  for (let guard = 0; guard < 6; guard++) {
    const opts: { label: string; unitUid: number; run: () => Promise<void> }[] = [];
    const tg = t;
    for (const h of e.adjacent(tg)) {
      const it = readyItem(h, Q.aspis);
      if (it && e.canAct(h)) opts.push({ label: `Sunforge Aspis (${e.name(h)}): ${e.name(tg)} ganha +2 de CA neste golpe`, unitUid: h.uid, run: async () => {
        await spendItem(e, h, it);
        tg.limited.push('q-ac:2');
        await say(e, tg, '+2 CA');
      } });
    }
    const sb = readyItem(tg, Q.shocksaber);
    if (sb && ranged && e.canAct(tg)) opts.push({ label: 'Shocksaber (gasta): +10 de CA durante o golpe', unitUid: tg.uid, run: async () => {
      await spendItem(e, tg, sb);
      tg.limited.push('q-ac:10');
      await say(e, tg, '+10 CA');
    } });
    if (!opts.length) break;
    const c = await e.askReact(tg.owner, `${e.name(a)} mira ${e.name(tg)}. Reagir?`, opts.map(({ label, unitUid }) => ({ label, unitUid })));
    if (c < 0) break;
    await opts[c].run();
  }
  // Quick Dodge (X379): Reação - depois que este personagem for alvo de um golpe, ele ganha +5 de CA nesse golpe.
  const qd = e.s.players[t.owner].hand.find((c) => c.id === 'X379' && e.canPerform(t, 'X379'));
  if (qd && e.canAct(t)) {
    const c = await e.askReact(t.owner, `${e.name(a)} mira ${e.name(t)}. Reagir?`, [{ label: 'Quick Dodge: +5 de CA neste golpe (gasta a carta)', unitUid: t.uid }]);
    if (c === 0) {
      // Gasta a carta da mão
      const idx = e.s.players[t.owner].hand.indexOf(qd);
      if (idx >= 0) {
        e.s.players[t.owner].hand.splice(idx, 1);
        e.s.players[t.owner].discard.push(qd);
        await NV.afterHandDiscard(e, t.owner, [qd]);
      }
      t.limited.push('q-ac:5');
      await say(e, t, '+5 CA (Quick Dodge)');
    }
  }
  // Divine Barrier (X398): Reação - depois que alvo mirar este personagem com um golpe corpo a corpo: faça um golpe corpo a corpo contra o alvo.
  const db = e.s.players[t.owner].hand.find((c) => c.id === 'X398' && e.canPerform(t, 'X398'));
  if (db && !ranged && e.canAct(t)) {
    const c = await e.askReact(t.owner, `${e.name(a)} mira ${e.name(t)} com golpe corpo a corpo. Reagir?`, [{ label: 'Divine Barrier: golpe corpo a corpo de volta (gasta a carta)', unitUid: t.uid }]);
    if (c === 0) {
      // Gasta a carta da mão
      const idx = e.s.players[t.owner].hand.indexOf(db);
      if (idx >= 0) {
        e.s.players[t.owner].hand.splice(idx, 1);
        e.s.players[t.owner].discard.push(db);
        await NV.afterHandDiscard(e, t.owner, [db]);
      }
      await e.strike(t, { target: a, base: 0 });
    }
  }
  // Dizzying Footwork (X408): Reação - antes de personagem alvo fazer uma rolagem de golpe: o alvo sofre desvantagem nesse golpe.
  const df = e.s.players[t.owner].hand.find((c) => c.id === 'X408' && e.canPerform(t, 'X408'));
  if (df && e.canAct(t)) {
    const c = await e.askReact(t.owner, `${e.name(a)} mira ${e.name(t)}. Reagir?`, [{ label: 'Dizzying Footwork: o atacante sofre desvantagem (gasta a carta)', unitUid: t.uid }]);
    if (c === 0) {
      // Gasta a carta da mão
      const idx = e.s.players[t.owner].hand.indexOf(df);
      if (idx >= 0) {
        e.s.players[t.owner].hand.splice(idx, 1);
        e.s.players[t.owner].discard.push(df);
        await NV.afterHandDiscard(e, t.owner, [df]);
      }
      // Marca o atacante para sofrer desvantagem no beforeStrikeRoll
      a.limited.push('dizzying');
      await e.emit({ t: 'ability', unit: t.uid, text: 'Desvantagem no ataque (Dizzying Footwork)' });
    }
  }
  // Ablung's Plate, Reação: guerreiro alvo de golpe à distância gasta e atordoa uma Armadura, Manopla ou Escudo: o golpe é Falha Crítica.
  if (ranged && wears(t, Q.plate) && e.canAct(t) && e.hasClass(t, 'fighter')) {
    const pay = plateCost(t);
    if (pay.length) {
      const c = await e.askReact(t.owner, `${e.name(a)} mira ${e.name(t)} à distância. Reagir?`, [{ label: "Ablung's Plate: gastar e atordoar uma Armadura, Manopla ou Escudo equipado; o golpe é uma Falha Crítica", unitUid: t.uid }]);
      if (c === 0) {
        const k = pay.length > 1 ? await e.pickOption(t.owner, "Ablung's Plate: qual item é gasto e atordoado?", pay.map((i) => e.name(i)), false, 'generic') : 0;
        pay[Math.max(0, k)].orient = 'stunned';
        await e.emit({ t: 'orient', unit: t.uid });
        await say(e, t, 'Falha Crítica!');
        autoMiss = true;
      }
    }
  }
  return autoMiss ? { t, cancel: false, autoMiss } : { t, cancel: false };
}

/** Itens prontos (Armadura, Manopla, Escudo) que a Ablung's Plate pode gastar e atordoar. */
const plateCost = (t: Unit): Item[] => t.items.filter((i) => i.orient === 'ready' && ['Armor', 'Gauntlet', 'Shield'].some((k) => def(i.id).traits.includes(k)));
/** Ablung's Plate: Mercenários contam +1 nível para equipá-la. */
export const equipLevel = (e: Engine, u: Unit, itemId: string): number => (itemId === Q.plate && e.faction(u) === 'mercenary' ? 1 : 0);

/** Venomtipped Arrows: depois de acertar um golpe à distância, o alvo testa fortitude (CD 13) ou fica gasto. */
export async function afterRangedHit(e: Engine, a: Unit, t: Unit): Promise<void> {
  if (!wears(a, Q.venom) || !e.canAct(a) || !e.inPlay(a) || !e.inPlay(t)) return;
  const c = await e.askReact(a.owner, `${e.name(a)} acertou ${e.name(t)} à distância. Reagir?`, [{ label: 'Venomtipped Arrows: o alvo testa fortitude (CD 13) ou fica gasto', unitUid: a.uid }]);
  if (c !== 0) return;
  if (!(await e.save(t, 13, 'Teste de fortitude (Venomtipped Arrows)'))) await spendUnit(e, t);
}

// ------------------------------------------------------------------ morte: Well of Screams e Sutek Shank

/** O personagem sai de jogo banido, sem "morrer" (sem reações de morte). */
async function banishNow(e: Engine, u: Unit): Promise<void> {
  const pl = e.s.players[u.owner];
  const { r, i } = e.pos(u);
  if (r < 0) return;
  pl.ranks[r].splice(i, 1);
  for (const it of u.items) e.discardItem(u.owner, it);
  u.items = [];
  for (const k of u.attached ?? []) e.s.players[k.owner ?? u.owner].discard.push(k);
  u.attached = [];
  for (const c of u.scribed ?? []) pl.discard.push(c);
  u.scribed = [];
  u.perm = [];
  e.removeCard(u.owner, { uid: u.uid, id: NV.realId(u) });
  e.trim(u.owner);
  e.log(`${e.name(u)} é banido.`);
  await e.emit({ t: 'death', unit: u.uid, id: u.id, owner: u.owner, banish: true });
  if (u.warlord) await e.eliminate(u.owner);
}

/** Pode equipar o Shank ignorando só o requisito de nível. */
function shankFits(e: Engine, x: Unit): boolean {
  const old = x.temp.level;
  x.temp.level += 99;
  try {
    return e.canEquip(x, Q.shank);
  } finally {
    x.temp.level = old;
  }
}

/** Antes de um personagem morrer (chamada logo no começo de novas.beforeDeath). */
export async function beforeDeath(e: Engine, u: Unit): Promise<void> {
  // Well of Screams, Reação (duas vezes por turno, por Well): bane o alvo em vez de matar e põe uma carga.
  for (const q of e.seatsFrom(u.owner)) {
    const wells: { h: Unit; it: Item }[] = [];
    for (const h of e.units(q)) {
      if (!e.canAct(h)) continue;
      for (const it of h.items) if (it.id === Q.well && h.limited.filter((k) => k === 'q-well:' + it.uid).length < 2) wells.push({ h, it });
    }
    if (!wells.length) continue;
    const c = await e.askReact(q, `${e.name(u)} vai morrer. Reagir?`, wells.map(({ h }) => ({ label: `Well of Screams (${e.name(h)}): banir ${e.name(u)} em vez de matar e pôr uma carga no Well`, unitUid: h.uid })));
    if (c < 0) continue;
    const { h, it } = wells[c];
    h.limited.push('q-well:' + it.uid);
    it.charges = (it.charges ?? 0) + 1;
    await say(e, h, `Carga ${it.charges}`);
    await banishNow(e, u);
    return;
  }
  // Sutek Shank, Reação de Morte: o item vai para um Sutek adjacente, sem exigir o nível.
  const shank = u.items.find((i) => i.id === Q.shank);
  if (!shank || !e.canAct(u)) return;
  const cands = e.adjacent(u).filter((x) => e.hasTrait(x, 'Sutek') && shankFits(e, x));
  if (!cands.length) return;
  const c = await e.askReact(u.owner, `${e.name(u)} vai morrer. Reagir?`, [{ label: 'Sutek Shank: equipar num Sutek adjacente (ignora o nível)', unitUid: u.uid }]);
  if (c !== 0) return;
  const x = await e.pickUnit(u.owner, cands, 'Sutek Shank: qual Sutek recebe o item?', 'equip', { auto: true });
  if (!x) return;
  u.items.splice(u.items.indexOf(shank), 1);
  await e.doEquip(x, { uid: shank.uid, id: shank.id });
}

// ------------------------------------------------------------------ Trinket of Malice

const seenTrinkets = new WeakMap<Engine, Set<number>>();

/** Procura Trinket of Malice que acabou de entrar num descarte: escolhe um alvo na primeira fileira oponente e bane o item. */
export async function scanDiscard(e: Engine): Promise<void> {
  const seen = seenTrinkets.get(e) ?? new Set<number>();
  seenTrinkets.set(e, seen);
  const now = new Set<number>();
  const fresh: { p: number; uid: number }[] = [];
  for (const [p, pl] of e.s.players.entries()) {
    for (const c of pl.discard) {
      if (c.id !== Q.trinket) continue;
      now.add(c.uid);
      if (!seen.has(c.uid)) fresh.push({ p, uid: c.uid });
    }
  }
  for (const k of [...seen]) if (!now.has(k)) seen.delete(k);
  for (const { p, uid } of fresh) {
    seen.add(uid);
    const pl = e.s.players[p];
    const c = pl.discard.find((x) => x.uid === uid);
    if (!c) continue;
    const cands = e.foeUnits(p).filter((x) => e.pos(x).r === 0);
    const t = await e.pickUnit(p, cands, 'Trinket of Malice: quem sofre -2 de CA e perícia neste turno?', 'strike', { auto: true });
    if (t) {
      t.limited.push('q-trinket');
      await say(e, t, '-2 CA e perícia');
    }
    const k = pl.discard.indexOf(c);
    if (k >= 0) {
      pl.discard.splice(k, 1);
      e.removeCard(p, c);
    }
    seen.delete(uid);
    await e.emit({ t: 'sync' });
  }
}
export const afterOrder = scanDiscard;

// ------------------------------------------------------------------ ordens de item

const scepterTargets = (e: Engine, u: Unit): Unit[] => e.foeUnits(u.owner).filter((x) => e.dist(u, x) <= 2 && !e.warded(x, u.owner) && !NV.untargetable(x, u.owner));
const shrapTargets = (e: Engine, u: Unit): Unit[] => e.foeUnits(u.owner).filter((x) => e.dist(u, x) <= 2 && !NV.untargetable(x, u.owner));
/** Magias do descarte que o Well pode lançar agora: nível entre 1 e as cargas. */
const wellSpells = (e: Engine, u: Unit, it: Item) =>
  e.s.players[u.owner].discard.filter((c) => e.isDiscardSpell(c.id) && def(c.id).level >= 1 && def(c.id).level <= (it.charges ?? 0) && e.canPerform(u, c.id) && e.actionUsable(u, c.id));

export function itemOrders(e: Engine, p: number, u: Unit, it: Item, io: Io): void {
  const ir = it.orient === 'ready';
  const act = e.canAct(u);
  switch (it.id) {
    case Q.pony:
      if (ir && act && canJourney(e, u)) io('n-q-pony', 'gastar: viajar (avançar ou recuar uma fileira)');
      break;
    case Q.pendant:
      if (ir && act) io('n-q-pendant', 'gastar: vistoriar');
      break;
    case Q.darts:
      if (ir && act && e.rangedTargets(u).length) io('n-q-darts', 'gastar: golpe à distância +0');
      break;
    case Q.tshield:
      if (act && e.rangedTargets(u).length) io('n-q-tshield', 'destruir: golpe à distância +0');
      break;
    case Q.xcalam:
      if (ir && act) io('n-q-xcalam', 'gastar: revelar o topo do deck seu e de um oponente (nível maior dá vantagem)');
      break;
    case Q.scepter:
      if (ir && act && scepterTargets(e, u).length) io('n-q-scepter', 'gastar: um personagem a até duas fileiras testa reflexos (CD 15) ou fica gasto e ferido; os adjacentes, CD 10 ou ficam gastos');
      break;
    case Q.shrapnel:
      if (act && shrapTargets(e, u).length) io('n-q-shrapnel', 'destruir: golpe à distância +0 contra até três personagens a até duas fileiras');
      break;
    case Q.well:
      if (ir && act && (it.charges ?? 0) > 0 && wellSpells(e, u, it).length) io('n-q-well', 'gastar e tirar cargas: lançar uma magia do descarte de nível igual (depois é banida)');
      break;
  }
}

export async function item(e: Engine, p: number, u: Unit, it: Item, key: string): Promise<boolean | undefined> {
  if (!key.startsWith('n-q-')) return undefined;
  switch (key) {
    case 'n-q-pony':
      if (!canJourney(e, u)) return false;
      await spendItem(e, u, it);
      await e.journey(u, p, 'Scout Pony');
      return true;
    case 'n-q-pendant':
      await spendItem(e, u, it);
      await e.survey(p);
      return true;
    case 'n-q-darts':
      if (!e.rangedTargets(u).length) return false;
      await spendItem(e, u, it);
      await e.strike(u, { ranged: true, base: 0 });
      return true;
    case 'n-q-tshield':
      if (!e.rangedTargets(u).length || !(await destroyItem(e, u, it))) return false;
      await e.strike(u, { ranged: true, base: 0 });
      return true;
    case 'n-q-xcalam': {
      const foes = e.foes(p).filter((q) => !e.s.players[q].out);
      let q = foes[0];
      if (foes.length > 1) {
        const k = await e.pickOption(p, 'Xcalam Coatl: qual oponente revela o topo do deck?', foes.map((x) => e.s.players[x].name), true, 'generic');
        if (k < 0) return false;
        q = foes[k];
      }
      await spendItem(e, u, it);
      const mine = e.s.players[p].deck[e.s.players[p].deck.length - 1];
      const theirs = q === undefined ? undefined : e.s.players[q].deck[e.s.players[q].deck.length - 1];
      await e.say(`Xcalam Coatl: ${mine ? e.name(mine) + ` (nível ${def(mine.id).level})` : 'seu deck está vazio'} contra ${theirs ? e.name(theirs) + ` (nível ${def(theirs.id).level})` : 'deck vazio do oponente'}.`, p);
      if (mine && theirs && def(mine.id).level > def(theirs.id).level) {
        for (const x of e.units(p)) if (!has(x, 'q-adv')) x.limited.push('q-adv');
        await say(e, u, 'Vantagem na próxima rolagem');
      }
      return true;
    }
    case 'n-q-scepter': {
      const t = await e.pickUnit(p, scepterTargets(e, u), 'Scepter of Djarat: quem faz o teste de reflexos?', 'enemyStrikeTarget', { cancel: true, actor: u.uid });
      if (!t) return false;
      const near = e.adjacent(t);
      await spendItem(e, u, it);
      if (!(await e.save(t, 15, 'Teste de reflexos (Scepter of Djarat, CD 15)')) && e.inPlay(t)) {
        await spendUnit(e, t);
        await e.applyWounds(t, 1, u);
      }
      for (const x of near) if (e.inPlay(x) && !(await e.save(x, 10, 'Teste de reflexos (Scepter of Djarat, CD 10)'))) await spendUnit(e, x);
      return true;
    }
    case 'n-q-shrapnel': {
      const pool = shrapTargets(e, u);
      const chosen: Unit[] = [];
      for (let n = 0; n < 3; n++) {
        const left = pool.filter((x) => !chosen.includes(x));
        if (!left.length) break;
        const t = await e.pickUnit(p, left, `Shrapnelball: alvo ${n + 1} de até 3`, 'strike', n === 0 ? { cancel: true, actor: u.uid } : { skip: 'Pronto', actor: u.uid });
        if (!t) {
          if (n === 0) return false;
          break;
        }
        chosen.push(t);
      }
      if (!(await destroyItem(e, u, it))) return false;
      for (const t of chosen) if (e.inPlay(u) && e.inPlay(t)) await e.strike(u, { ranged: true, base: 0, target: t });
      return true;
    }
    case 'n-q-well': {
      const spells = wellSpells(e, u, it);
      if (!spells.length) return false;
      const k = spells.length > 1 ? await e.pickOption(p, 'Well of Screams: qual magia do descarte?', spells.map((c) => `${e.name(c)} (nível ${def(c.id).level}: tira ${def(c.id).level} carga(s))`), true, 'fromDiscard') : 0;
      if (k < 0) return false;
      const card = spells[k];
      const n = def(card.id).level;
      const before = it.charges ?? 0;
      await spendItem(e, u, it);
      it.charges = before - n;
      e.castFrom = 'discard';
      let ok = false;
      try {
        ok = await e.doAction(p, u, card);
      } finally {
        e.castFrom = 'hand';
      }
      if (!ok && u.items.includes(it) && e.s.players[p].discard.includes(card)) {
        it.orient = 'ready';
        it.charges = before;
        await e.emit({ t: 'sync' });
        return false;
      }
      return true;
    }
  }
  return undefined;
}

// ------------------------------------------------------------------ IA

export function aiAbility(e: Engine, u: Unit, key: string): number | undefined {
  if (!key.startsWith('n-q-')) return undefined;
  switch (key) {
    case 'n-q-pony':
      return e.pos(u).r > 0 && !e.meleeTargets(u).length ? 0.6 : -0.5;
    case 'n-q-pendant':
      return 0.5;
    case 'n-q-darts':
      return 1.2;
    case 'n-q-tshield':
      return 0.4;
    case 'n-q-xcalam':
      return 0.4;
    case 'n-q-scepter':
      return 1.5;
    case 'n-q-shrapnel':
      return scepterTargetsCount(e, u) >= 2 ? 1.8 : 0.5;
    case 'n-q-well':
      return 1.6;
  }
  return 0.5;
}
const scepterTargetsCount = (e: Engine, u: Unit): number => shrapTargets(e, u).length;
