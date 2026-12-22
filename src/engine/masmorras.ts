// Masmorras (Dungeons): regras 304, 408, 507.8, 507.9 e 602.13, e o efeito de cada uma das 24 cartas (DG01–DG24).
// Uma masmorra por vez, numa zona compartilhada pelos dois jogadores (s.dungeon).
// Chaves de ordem: 'n-d-…' (habilidades dadas pela masmorra) e a ordem "pôr em jogo" (kind 'action' com a carta da mão).

import * as SN from './senhores.ts';
import { CARDS } from './cards.ts';
import type { CardDef } from './cards.ts';
import type { Card, DungeonState, OrderOpt, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as NV from './novas.ts';

const def = (id: string): CardDef => CARDS[id];

export const D = {
  blackiron: 'DG01', sands: 'DG02', damothien: 'DG03', syneri: 'DG04', spire: 'DG05', baraxton: 'DG06', blackthorne: 'DG07', longtusk: 'DG08',
  loranth: 'DG09', hall: 'DG10', lair: 'DG11', reches: 'DG12', nexus: 'DG13', fates: 'DG14', knights: 'DG15', troll: 'DG16', madness: 'DG17',
  sorrow: 'DG18', bastion: 'DG19', wind: 'DG20', secrets: 'DG21', ice: 'DG22', fire: 'DG23', test: 'DG24',
} as const;

type Ab = (key: string, label: string) => void;

export const isDungeon = (id: string): boolean => def(id)?.type === 'dungeon';
export const cur = (e: Engine): DungeonState | null => e.s.dungeon ?? null;
export const isIn = (e: Engine, id: string): boolean => e.s.dungeon?.id === id;

/** "É o primeiro turno": o turno 1 ou a presença de The Bastion of Bascaron. */
export const firstTurn = (e: Engine): boolean => e.s.turn === 1 || isIn(e, D.bastion);

/** Nível de Desafio atual (602.13). */
export function crOf(e: Engine): number {
  const d = cur(e);
  if (!d) return 0;
  let v = def(d.id).cr ?? 0;
  if (d.id === D.reches) v += 2 * d.charges;
  if (d.id === D.lair) v += 5 * d.charges;
  if (d.id === D.loranth) v += e.units().filter((x) => e.hasTrait(x, 'Paladin')).length;
  return v;
}

const spend = async (e: Engine, u: Unit): Promise<void> => {
  if (u.orient === 'ready') {
    u.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
  }
};

// ------------------------------------------------------------------ bônus fixos

const printedAstral = (u: Unit) => def(u.id).traits.includes('Astral') || (u.perm ?? []).includes('trait:Astral') || u.limited.includes('trait:Astral');

export function statMods(e: Engine, u: Unit): { atk: number; ac: number; skill: number } {
  const d = cur(e);
  const z = { atk: 0, ac: 0, skill: 0 };
  if (!d) return z;
  switch (d.id) {
    case D.spire: {
      const l = e.level(u);
      return { atk: -l, ac: -l, skill: -l };
    }
    case D.hall:
      if (u.warlord || e.hasTrait(u, 'Hero')) return { atk: 3, ac: 3, skill: 3 };
      break;
    case D.loranth:
      if (u.owner === d.owner && e.hasTrait(u, 'Paladin')) {
        const l = e.level(u);
        return { atk: l, ac: l, skill: l };
      }
      break;
    case D.troll:
      if (e.hasTrait(u, 'Monster')) return { atk: 2, ac: 2, skill: 2 };
      break;
    case D.longtusk:
      if (d.picks.includes(u.uid)) return { atk: 3, ac: 3, skill: 0 };
      break;
    case D.damothien:
      if (!printedAstral(u)) return { atk: 0, ac: -3, skill: 0 };
      break;
  }
  return z;
}

export function extraTrait(e: Engine, u: Unit, t: string): boolean {
  return (t === 'Ethereal' || t === 'Undead') && isIn(e, D.damothien) && !printedAstral(u);
}

/** Alvos extras por Longtusk's Arena: os escolhidos do outro lado, ignorando a fileira. */
export function arenaTargets(e: Engine, u: Unit): Unit[] {
  const d = cur(e);
  if (!d || d.id !== D.longtusk) return [];
  return e.foeUnits(u.owner).filter((x) => d.picks.includes(x.uid));
}

/** Isle of Wind: no primeiro turno golpes à distância alcançam uma fileira a mais; depois, ninguém faz golpe à distância. */
export function rangedRule(e: Engine): 'none' | 'plus1' | null {
  if (!isIn(e, D.wind)) return null;
  return firstTurn(e) ? 'plus1' : 'none';
}

export const handBonus = (e: Engine): number => (isIn(e, D.nexus) ? 1 : 0);

// ------------------------------------------------------------------ ordens

/** Quem executa a Ordem de pôr a masmorra em jogo: o Warlord, se puder agir; senão qualquer personagem que possa agir. */
function performer(e: Engine, p: number): Unit | undefined {
  const us = e.units(p).filter((x) => e.canAct(x));
  return us.find((x) => x.warlord) ?? us[0];
}

const readyUnits = (e: Engine, p: number) => e.units(p).filter((x) => x.orient === 'ready');

/** Custos extras para pôr a masmorra em jogo (Castle Loranth, Troll's Warren). */
function playCostOk(e: Engine, p: number, id: string): boolean {
  if (id === D.loranth) return readyUnits(e, p).filter((x) => e.hasTrait(x, 'Paladin')).reduce((s, x) => s + e.level(x), 0) >= 12;
  if (id === D.troll) return readyUnits(e, p).some((x) => e.hasTrait(x, 'Seer'));
  return true;
}

/** Ordem de pôr uma masmorra da mão em jogo (507.8). */
export function playOrder(e: Engine, p: number, c: Card): OrderOpt | null {
  if (cur(e) || !playCostOk(e, p, c.id)) return null;
  const u = performer(e, p);
  if (!u) return null;
  return { key: 'action', kind: 'action', cardUid: c.uid, unitUid: u.uid, label: `Pôr ${def(c.id).name} em jogo (masmorra)` };
}

function spendable(e: Engine, p: number): Unit[] {
  const d = cur(e);
  return readyUnits(e, p).filter((x) => !(d?.id === D.lair && (e.hasTrait(x, 'Dragon') || e.hasTrait(x, 'Monster'))));
}

const canDefeat = (e: Engine, p: number): boolean => spendable(e, p).reduce((s, x) => s + e.level(x), 0) >= crOf(e);

/** Habilidades dadas pela masmorra em jogo a este personagem. */
export function unitOrders(e: Engine, p: number, u: Unit, ab: Ab): void {
  const d = cur(e);
  if (!d || !e.canAct(u)) return;
  const ready = u.orient === 'ready';
  const lim = (k: string) => u.limited.includes(k);
  // 507.9: todo Warlord pode derrotar a masmorra.
  if (u.warlord && canDefeat(e, p)) ab('n-d-defeat', `derrotar ${def(d.id).name} (Nível de Desafio ${crOf(e)})`);
  switch (d.id) {
    case D.baraxton:
      if (e.dgGrant === D.baraxton && u.warlord && !lim('dg-bar') && e.s.players[p].discard.some((c) => bounceable(e, p, c))) ab('n-d-bar', 'pôr em jogo um personagem do descarte');
      break;
    case D.blackthorne:
      if (ready && e.hasClass(u, 'rogue') && thorneItems(e, p, u).length) ab('n-d-thorne', 'teste de percepção (CD 15): buscar um item no deck');
      break;
    case D.fates:
      if ((u.warlord || e.hasTrait(u, 'Hero')) && !lim('dg-fate') && fateTargets(e, u).length) ab('n-d-fate', 'Carisma (CD 20): usar uma Ordem de um personagem do descarte');
      break;
    case D.madness:
      if (ready && u.warlord && firstTurn(e) && e.s.players[p].hand.length >= 2) ab('n-d-mad', 'descartar duas cartas e comprar duas');
      break;
    case D.ice:
      if (u.warlord && !lim('dg-ice') && e.units(p).length) ab('n-d-ice', '+5 de CA e +1 PV a um personagem seu (ele fica atordoado)');
      break;
    case D.fire:
      if (u.warlord && !lim('dg-fire') && e.units(p).length) ab('n-d-fire', 'ferir um personagem seu: +5 de ATK e um ferimento a mais');
      break;
  }
}

const bounceable = (e: Engine, p: number, c: Card): boolean => {
  const d = def(c.id);
  return d.type === 'character' && !d.warlord && e.canPlayChar(p, c.id);
};

function thorneItems(e: Engine, p: number, u: Unit): Card[] {
  const lim = 2 * e.level(u);
  return e.s.players[p].deck.filter((c) => def(c.id).type === 'item' && def(c.id).level <= lim);
}

/** Fires of Fate: o Warlord/Herói executa uma Ordem impressa na carta do descarte (ele "empresta" a carta: id trocado só durante a Ordem). */
async function performPrinted(e: Engine, p: number, u: Unit, target: Card): Promise<void> {
  const name = def(target.id).name;
  const opts: { key: string; label: string }[] = [];
  const orig = u.id;
  u.id = target.id;
  try {
    NV.orders(e, p, u, (key, label) => { if (!key.startsWith('n-d-')) opts.push({ key, label }); });
  } finally { u.id = orig; }
  if (!opts.length) { await e.say(`${name} não tem Ordem impressa que possa ser executada agora.`, p); return; }
  const k = opts.length > 1 ? await e.pickOption(p, `Fires of Fate: escolha a Ordem de ${name}`, opts.map((o) => o.label), true, 'dgDeck') : 0;
  if (k < 0 || !opts[k]) return;
  await e.say(`${e.name(u)} executa a Ordem de ${name}.`, p);
  u.id = target.id;
  try { await NV.ability(e, p, u, opts[k].key); } finally { u.id = orig; }
}

function fateTargets(e: Engine, u: Unit): Card[] {
  const lv = e.level(u);
  return e.s.players.flatMap((pl) => pl.discard.filter((c) => def(c.id).type === 'character' && def(c.id).level <= lv));
}

/** Pontuação das ordens de masmorra para o computador (undefined = usa a regra normal). */
export function aiScore(e: Engine, o: OrderOpt, hand: Card[]): number | undefined {
  if (o.kind === 'action' && o.cardUid !== undefined) {
    const c = hand.find((x) => x.uid === o.cardUid);
    if (c && isDungeon(c.id)) return 12;
  }
  if (o.kind !== 'ability' || !o.key.startsWith('n-d-')) return undefined;
  switch (o.key) {
    case 'n-d-defeat': return 6;
    case 'n-d-bar': return 220;
    case 'n-d-thorne': return 70;
    default: return -80;
  }
}

// ------------------------------------------------------------------ pôr em jogo

/** Escolhe e gasta personagens prontos até somar `need` níveis. Devolve null se desistir. */
async function paySpend(e: Engine, p: number, pool: Unit[], need: number, what: string): Promise<Unit[] | null> {
  const chosen: Unit[] = [];
  let sum = 0;
  while (sum < need) {
    const left = pool.filter((x) => !chosen.includes(x));
    if (!left.length) return null;
    const x = await e.pickUnit(p, left, `${what}: gaste personagens prontos (${sum}/${need} níveis)`, 'spendCost', { cancel: true });
    if (!x) return null;
    chosen.push(x);
    sum += e.level(x);
  }
  for (const x of chosen) await spend(e, x);
  return chosen;
}

/** Descarta n cartas da mão: o jogador escolhe (as que faltarem saem as de menor nível). */
async function discardN(e: Engine, p: number, n: number, why: string): Promise<void> {
  const pl = e.s.players[p];
  if (!pl.hand.length || n <= 0) return;
  const a = await e.ask({ kind: 'discard', player: p, prompt: `${why}: escolha ${n} carta${n > 1 ? 's' : ''} para descartar.` });
  const picked = Array.isArray(a) ? pl.hand.filter((c) => a.includes(c.uid)).slice(0, n) : [];
  const rest = pl.hand.filter((c) => !picked.includes(c)).sort((x, y) => def(x.id).level - def(y.id).level);
  while (picked.length < n && rest.length) picked.push(rest.shift()!);
  pl.hand = pl.hand.filter((c) => !picked.includes(c));
  pl.discard.push(...picked);
  e.log(`${pl.name} descarta ${picked.length} carta(s).`);
  await e.emit({ t: 'sync' });
}

const order = (e: Engine): number[] => e.seatsFrom(e.s.initiative);

export async function play(e: Engine, p: number, u: Unit, card: Card): Promise<boolean> {
  if (cur(e)) return false;
  const pl = e.s.players[p];
  const d = def(card.id);
  if (card.id === D.loranth) {
    const paid = await paySpend(e, p, readyUnits(e, p).filter((x) => e.hasTrait(x, 'Paladin')), 12, 'Castle Loranth');
    if (!paid) return false;
  } else if (card.id === D.troll) {
    const seers = readyUnits(e, p).filter((x) => e.hasTrait(x, 'Seer'));
    const s = await e.pickUnit(p, seers, "Troll's Warren: gaste um Vidente", 'spendCost', { cancel: true, auto: false });
    if (!s) return false;
    await spend(e, s);
  }
  pl.hand.splice(pl.hand.indexOf(card), 1);
  e.s.dungeon = { uid: card.uid, id: card.id, owner: p, charges: d.dcharges ?? 0, picks: [], used: {} };
  await e.say(`${pl.name} põe ${d.name} em jogo (masmorra, Nível de Desafio ${crOf(e)}).`, p);
  await e.emit({ t: 'sync' });
  await onEnter(e, p);
  return true;
}

async function onEnter(e: Engine, p: number): Promise<void> {
  const d = cur(e);
  if (!d) return;
  if (d.id === D.longtusk) {
    for (const q of order(e)) {
      const us = e.units(q);
      const x = await e.pickUnit(q, us, "Longtusk's Arena: escolha um personagem do seu exército (+3 ATK, +3 CA, pode ser alvo de qualquer fileira)", 'buff', { auto: true });
      if (x) {
        d.picks.push(x.uid);
        await e.emit({ t: 'ability', unit: x.uid, text: 'Campeão da arena: +3 ATK e +3 CA' });
      }
    }
  }
  if (d.id === D.secrets && firstTurn(e)) {
    for (const q of order(e)) await discardN(e, q, 2, 'Isle of Secrets (Amanhecer)');
  }
  void p;
}

// ------------------------------------------------------------------ habilidades

export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  const d = cur(e);
  if (!d) return false;
  const pl = e.s.players[p];
  switch (key) {
    case 'n-d-defeat':
      return defeat(e, p);
    case 'n-d-bar': {
      const cands = pl.discard.filter((c) => bounceable(e, p, c));
      const k = cands.length > 1 ? await e.pickOption(p, "Baraxton's Graveyard: qual personagem do descarte entra em jogo?", cands.map((c) => `${def(c.id).name} (nível ${def(c.id).level})`), true, 'dgDeck') : 0;
      if (k < 0 || !cands[k]) return false;
      const ok = await e.playCharacter(p, cands[k], true);
      if (ok) u.limited.push('dg-bar');
      return ok;
    }
    case 'n-d-thorne': {
      const items = thorneItems(e, p, u);
      if (!items.length) return false;
      await spend(e, u);
      const ok = await e.save(u, 15, 'Teste de percepção (Blackthorne\'s Quarters)');
      if (!ok) {
        await e.applyWounds(u, 1, null);
        return true;
      }
      const seen = new Set<string>();
      const opts = items.filter((c) => !seen.has(c.id) && !!seen.add(c.id));
      const k = opts.length > 1 ? await e.pickOption(p, 'Blackthorne\'s Quarters: qual item vai para a sua mão?', opts.map((c) => `${def(c.id).name} (nível ${def(c.id).level})`), false, 'dgDeck') : 0;
      const pick = opts[Math.max(0, k)];
      pl.deck.splice(pl.deck.indexOf(items.find((c) => c.id === pick.id)!), 1);
      pl.hand.push({ uid: e.newUid(), id: pick.id });
      e.shuffle(pl.deck);
      await e.say(`${pl.name} pega ${def(pick.id).name} do deck.`, p);
      await removeCharge(e);
      return true;
    }
    case 'n-d-fate': {
      const cands = fateTargets(e, u);
      const k = cands.length > 1 ? await e.pickOption(p, 'Fires of Fate: escolha o personagem do descarte', cands.map((c) => `${def(c.id).name} (nível ${def(c.id).level})`), true, 'dgDeck') : 0;
      if (k < 0 || !cands[k]) return false;
      u.limited.push('dg-fate');
      const n = e.d20();
      const b = e.skill(u) + (e.charismaBonus(u) ?? 0);
      const ok = n !== 1 && (n === 20 || n + b >= 20);
      await e.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: 20, label: 'Teste de Carisma (Fires of Fate)', ok });
      if (ok) await performPrinted(e, p, u, cands[k]);
      await removeCharge(e);
      return true;
    }
    case 'n-d-mad': {
      await spend(e, u);
      await discardN(e, p, 2, 'Isle of Madness (Amanhecer)');
      await e.drawCards(p, 2);
      return true;
    }
    case 'n-d-ice': {
      const t = await e.pickUnit(p, e.friendUnits(p), 'Isle of Ice: quem recebe +5 CA e +1 PV (e fica atordoado)?', 'buff', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push('dg-ice');
      t.temp.ac += 5;
      t.temp.hp += 1;
      if (t.orient !== 'stunned' && !SN.firm(t)) {
        t.orient = 'stunned';
        await e.emit({ t: 'orient', unit: t.uid });
      }
      await e.emit({ t: 'ability', unit: t.uid, text: '+5 CA, +1 PV (atordoado)' });
      return true;
    }
    case 'n-d-fire': {
      const t = await e.pickUnit(p, e.friendUnits(p), 'Isle of Fire: quem sofre um ferimento e ganha +5 ATK?', 'buff', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push('dg-fire');
      await e.applyWounds(t, 1, null);
      if (e.inPlay(t)) {
        t.temp.atk += 5;
        t.temp.extraWounds += 1;
        await e.emit({ t: 'ability', unit: t.uid, text: '+5 ATK e +1 ferimento nos golpes corpo a corpo' });
      }
      return true;
    }
  }
  return false;
}

async function removeCharge(e: Engine): Promise<void> {
  const d = cur(e);
  if (!d) return;
  d.charges = Math.max(0, d.charges - 1);
  e.log(`${def(d.id).name} fica com ${d.charges} Carga(s).`);
  if (d.charges <= 0 && (d.id === D.blackthorne || d.id === D.fates)) await remove(e, 'sem Cargas');
  await e.emit({ t: 'sync' });
}

/** Tira a masmorra do jogo (banida) sem derrotá-la. */
async function remove(e: Engine, why: string): Promise<void> {
  const d = cur(e);
  if (!d) return;
  await e.say(`${def(d.id).name} sai do jogo (${why}).`);
  e.s.dungeon = null;
  e.removeCard(d.owner, { uid: d.uid, id: d.id });
  await e.emit({ t: 'sync' });
}

// ------------------------------------------------------------------ derrotar

async function defeat(e: Engine, p: number): Promise<boolean> {
  const d = cur(e);
  if (!d) return false;
  const name = def(d.id).name;
  const paid = await paySpend(e, p, spendable(e, p), crOf(e), name);
  if (!paid) return false;
  let sum = paid.reduce((s, x) => s + e.level(x), 0);
  // Reches' Labyrinth: o adversário pode gastar X personagens e pôr X Cargas (uma chance cada, antes de comparar os níveis).
  if (d.id === D.reches) {
    for (const q of e.foes(p)) {
    const rdy = readyUnits(e, q);
    if (rdy.length) {
      const opts = ['Não reagir', ...rdy.map((_, i) => `Gastar ${i + 1} personagem${i ? 'ns' : ''} e pôr ${i + 1} Carga${i ? 's' : ''}`)];
      const k = await e.pickOption(q, `Reches' Labyrinth: ${e.s.players[p].name} gastou ${sum} níveis. Reagir?`, opts, false, 'dgReches');
      if (k > 0) {
        for (let i = 0; i < k; i++) {
          const left = readyUnits(e, q);
          const x = await e.pickUnit(q, left, `Reches' Labyrinth: gaste um personagem (${i + 1}/${k})`, 'spendCost', { auto: true });
          if (x) {
            await spend(e, x);
            d.charges += 1;
          }
        }
        await e.say(`Reches' Labyrinth recebe Cargas: Nível de Desafio ${crOf(e)}.`, q);
      }
    }
    }
  }
  if (sum < crOf(e)) {
    await e.say(`${name} resiste: ${sum} níveis não bastam para o Nível de Desafio ${crOf(e)}.`, p);
    return true;
  }
  sum = 0;
  // Malrog's Lair: em vez de derrotar, pode remover uma Carga (a última dá a vitória).
  if (d.id === D.lair && d.charges > 0) {
    const k = await e.pickOption(p, "Malrog's Lair: o que fazer?", ['Remover uma Carga' + (d.charges === 1 ? ' (a última: você vence o jogo!)' : ''), 'Derrotar a masmorra e bani-la'], false, 'dgLair');
    if (k !== 1) {
      d.charges -= 1;
      await e.say(`${e.s.players[p].name} remove uma Carga de ${name}: restam ${d.charges}.`, p);
      if (d.charges <= 0) {
        await e.say(`${e.s.players[p].name} esvaziou ${name} e vence o jogo!`, p);
        e.win(p);
      }
      await e.emit({ t: 'sync' });
      return true;
    }
  }
  await e.say(`${e.s.players[p].name} derrota ${name}!`, p);
  e.s.dungeon = null;
  await e.emit({ t: 'sync' });
  await afterDefeat(e, p, d);
  return true;
}

async function afterDefeat(e: Engine, p: number, d: DungeonState): Promise<void> {
  const first = firstTurn(e) || d.id === D.bastion;
  switch (d.id) {
    case D.troll:
      await e.drawCards(p, 2);
      break;
    case D.reches:
      for (const q of order(e)) {
        const pl = e.s.players[q];
        pl.discard.push(...pl.hand);
        pl.hand = [];
        await e.drawCards(q, 5);
      }
      break;
    case D.sorrow:
      if (e.s.turn === 1) {
        for (const q of order(e)) {
          const pl = e.s.players[q];
          const chars = pl.deck.filter((c) => def(c.id).type === 'character');
          if (!chars.length) continue;
          const seen = new Set<string>();
          const opts = chars.filter((c) => !seen.has(c.id) && !!seen.add(c.id));
          const k = opts.length > 1 ? await e.pickOption(q, 'Isle of Sorrow (Amanhecer): qual personagem do deck vai para a mão?', opts.map((c) => `${def(c.id).name} (nível ${def(c.id).level})`), false, 'dgDeck') : 0;
          const pick = chars.find((c) => c.id === opts[Math.max(0, k)].id)!;
          pl.deck.splice(pl.deck.indexOf(pick), 1);
          pl.hand.push(pick);
          e.shuffle(pl.deck);
          await e.say(`${pl.name} revela e pega ${def(pick.id).name}.`, q);
        }
      } else {
        for (const q of order(e)) {
          const pl = e.s.players[q];
          const out = pl.hand.filter((c) => def(c.id).type === 'character');
          if (out.length) await e.say(`${pl.name} revela e descarta: ${out.map((c) => def(c.id).name).join(', ')}.`, q);
          pl.hand = pl.hand.filter((c) => !out.includes(c));
          pl.discard.push(...out);
        }
      }
      break;
    case D.secrets:
      if (!first) for (const q of order(e)) await e.drawCards(q, 2);
      break;
    case D.test: {
      const card: Card = { uid: e.newUid(), id: 'DG24D' };
      const pl = e.s.players[p];
      while (pl.ranks.length < 1) pl.ranks.push([]);
      const slot = await e.pickSlot(p, p, 0);
      const nu = await e.putIntoPlay(p, card, 0, Math.max(0, slot), true);
      await e.say(`${e.name(nu)} é seu agora, na primeira fileira.`, p);
      break;
    }
  }
  await e.emit({ t: 'sync' });
}

// ------------------------------------------------------------------ fases do turno

/** Fase de preparo: Syneri's Complex limita a 3; Isle of Ice e Isle of Fire pedem testes de magia ao deixar de estar atordoado. */
export async function readyPlan(e: Engine): Promise<Set<number> | null> {
  const d = cur(e);
  if (!d || d.id !== D.syneri) return null;
  const allowed = new Set<number>();
  for (const p of order(e)) {
    const cands = e.units(p).filter((x) => x.orient === 'spent');
    if (cands.length <= 3) {
      cands.forEach((x) => allowed.add(x.uid));
      continue;
    }
    const left = [...cands];
    for (let i = 0; i < 3; i++) {
      const x = await e.pickUnit(p, left, `Syneri's Complex: escolha quem fica pronto (${i + 1}/3)`, 'ready', { auto: false });
      const pick = x ?? left[0];
      allowed.add(pick.uid);
      left.splice(left.indexOf(pick), 1);
    }
  }
  return allowed;
}

/** Decide o novo estado de um personagem na fase de preparo. */
export async function readyState(e: Engine, u: Unit, was: string, allowed: Set<number> | null): Promise<'ready' | 'spent' | 'stunned'> {
  const d = cur(e);
  if (was === 'stunned') {
    if (d?.id === D.ice) {
      const ok = await e.save(u, 15, 'Teste de magia para deixar de estar atordoado (Isle of Ice)');
      return ok ? 'spent' : 'stunned';
    }
    if (d?.id === D.fire) {
      const ok = await e.save(u, 15, 'Teste de magia para ficar pronto (Isle of Fire)');
      return ok ? 'ready' : 'spent';
    }
    return 'spent';
  }
  if (allowed && !allowed.has(u.uid)) return was === 'ready' ? 'ready' : 'spent';
  return 'ready';
}

/** Depois da fase de compra: Isle of Madness (Anoitecer). */
export async function afterDraw(e: Engine): Promise<void> {
  if (!isIn(e, D.madness) || firstTurn(e)) return;
  for (const p of order(e)) {
    const pl = e.s.players[p];
    const q = e.foes(p)[0];
    if (!pl.hand.length) continue;
    await e.say(`${pl.name} revela a mão: ${pl.hand.map((c) => def(c.id).name).join(', ')}.`, p);
    const taken: Card[] = [];
    for (;;) {
      const left = pl.hand.filter((c) => !taken.includes(c));
      if (!left.length) break;
      const opts = [...left.map((c) => `${def(c.id).name} (nível ${def(c.id).level})`), 'Terminar'];
      const k = await e.pickOption(q, `Isle of Madness (Anoitecer): escolha cartas da mão de ${pl.name} para descartar (${taken.length} até agora)`, opts, false, 'dgTake' + taken.length);
      if (k < 0 || k >= left.length) break;
      taken.push(left[k]);
    }
    pl.hand = pl.hand.filter((c) => !taken.includes(c));
    pl.discard.push(...taken);
    if (taken.length) {
      await e.say(`${pl.name} descarta ${taken.length} carta(s) e compra ${taken.length}.`, p);
      await e.drawCards(p, taken.length);
    }
  }
}

/** Depois de rolar a Iniciativa: Baraxton's Graveyard dá a habilidade aos Warlords até o fim do turno. */
export function afterInitiative(e: Engine): void {
  e.dgGrant = isIn(e, D.baraxton) ? D.baraxton : null;
}

/** Depois que um jogador passa: Shifting Sands. */
export async function afterPass(e: Engine, p: number): Promise<void> {
  if (!isIn(e, D.sands)) return;
  const x = await e.pickUnit(p, readyUnits(e, p), 'Shifting Sands: gaste um personagem pronto', 'spendCost', { auto: true });
  if (x) {
    await spend(e, x);
    await e.say(`${e.name(x)} é gasto (Shifting Sands).`, p);
  }
}

/** Fim do turno: Blackiron Mine derruba a última fileira; sem ninguém caindo, ela sai do jogo. */
export async function endTurn(e: Engine): Promise<void> {
  e.dgGrant = null;
  if (!isIn(e, D.blackiron)) return;
  for (const p of order(e)) {
    if (!isIn(e, D.blackiron)) return;
    const pl = e.s.players[p];
    let last = pl.ranks.length - 1;
    while (last > 0 && !pl.ranks[last].length) last--;
    let fell = 0;
    if (last > 0) {
      for (const u of [...pl.ranks[last]]) {
        if (!e.inPlay(u) || !e.rankOpen(p, last - 1)) continue;
        if (await e.moveUnit(u, -1, p, { noReact: true })) {
          fell++;
          e.log(`${e.name(u)} cai para a frente (Blackiron Mine).`);
        }
      }
    }
    if (!fell) {
      await remove(e, 'ninguém caiu');
      return;
    }
  }
}

/** Knights Repose: a primeira vez em cada turno que um jogador põe um personagem em jogo, pode buscar outra cópia. */
export async function afterEnter(e: Engine, nu: Unit): Promise<void> {
  const d = cur(e);
  if (!d || d.id !== D.knights || def(nu.id).token || !e.inPlay(nu)) return;
  const p = nu.owner;
  if (d.used[p] === e.s.turn) return;
  d.used[p] = e.s.turn;
  const pl = e.s.players[p];
  const copy = pl.deck.find((c) => c.id === nu.id);
  if (!copy || !e.canPlayChar(p, nu.id)) return;
  const c = await e.askReact(p, `Knights Repose: ${e.name(nu)} entrou. Buscar outra cópia no deck?`, [{ label: `Pôr outra ${e.name(nu)} em jogo`, unitUid: nu.uid }]);
  if (c !== 0) return;
  pl.deck.splice(pl.deck.indexOf(copy), 1);
  const ok = await e.playCharacter(p, copy, true);
  if (!ok) pl.deck.push(copy);
  e.shuffle(pl.deck);
  await e.emit({ t: 'sync' });
}
