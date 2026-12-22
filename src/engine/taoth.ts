// Efeitos das cartas do deck Iceman do Taoth (Nothrog): X223–X237.
// Texto oficial de cada carta no comentário. Chaves de ordem: 'n-t-…'.

import { CARDS, isFaction } from './cards.ts';
import type { CardDef } from './cards.ts';
import type { Card, Item, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as NV from './novas.ts';

const def = (id: string): CardDef => CARDS[id];

export const T = {
  taoth: 'X223', gush: 'X224', urg: 'X225', cargrag: 'X226', daedelia: 'X227', sethusk: 'X228', brakil: 'X229', sken: 'X230',
  disabling: 'X231', evoke: 'X232', dust: 'X233', blood: 'X234', wyvern: 'X235', alley: 'X236', staff: 'X237',
  // Deck "Taoth (Magia)" (Faction War 25): X238–X251.
  gunda: 'X238', temb: 'X239', firral: 'X240', sirkan: 'X241', bohst: 'X242', tower: 'X243', blasting: 'X244', robe: 'X245',
  elemental: 'X246', fiery: 'X247', finalPower: 'X248', incinerate: 'X249', medusan: 'X250', wind: 'X251', finalRage: 'X252',
};

const has = (u: Unit, k: string) => u.limited.includes(k);
const count = (u: Unit, k: string) => u.limited.filter((x) => x === k).length;
const nothrog = (x: Unit) => isFaction(def(x.id), 'nothrog');

async function spend(e: Engine, u: Unit): Promise<void> {
  if (u.orient === 'ready') {
    u.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
  }
}

/** Staff of Secrets, Ordem: até o fim do turno ninguém faz ações para comprar cartas (a marca fica no dono e nos dois Warlords, que não saem de jogo). */
const drawLocked = (e: Engine) => e.units().some((u) => has(u, 'staff-lock'));

const foesWithin = (e: Engine, u: Unit, n: number) => e.foeUnits(u.owner).filter((x) => e.dist(u, x) <= n && !e.warded(x, u.owner));

// ------------------------------------------------------------------ bônus fixos do Taoth

/** Taoth: +4 nas jogadas de golpe à distância. */
export function rangedAtkBonus(u: Unit): number {
  return u.id === T.taoth ? 4 : 0;
}

/** Taoth: os testes de magia (não os de reflexos, fortitude...) contra as magias dele ganham +3 de CD. */
export function saveDc(e: Engine, x: Unit, label = ''): number {
  if (e.casting === null || !/magia/i.test(label)) return 0;
  const c = e.units().find((u) => u.uid === e.casting);
  if (!c || c.owner === x.owner) return 0;
  // Ring of Blasting (Ordem 1): as magias deste mago ganham +2 de CD por uso, até o fim do turno.
  return (c.id === T.taoth ? 3 : 0) + 2 * count(c, 'rb-boost');
}

/** Archer Tower: os outros personagens da fileira de uma Torre pronta ganham +6 nos golpes à distância. Ring of Blasting (Ordem 1): +2 por uso nas magias do mago. */
export function rangedBonus(e: Engine, u: Unit): number {
  let v = 0;
  const { r } = e.pos(u);
  if (r >= 0 && (e.s.players[u.owner].ranks[r] ?? []).some((x) => x !== u && x.id === T.tower && x.orient !== 'stunned')) v += 6;
  if (e.casting === u.uid) v += 2 * count(u, 'rb-boost');
  return v;
}

/** Ring of Blasting: os personagens do exército de quem tem o anel ganham -3 de ATK. */
export function ringAtk(e: Engine, u: Unit): number {
  return e.units(u.owner).some((x) => x.items.some((i) => i.id === T.blasting)) ? -3 : 0;
}

/** The Wind at Your Back pode ser feita por personagem atordoado. */
export const stunnedMayPerform = (actId: string): boolean => actId === T.wind;

// ------------------------------------------------------------------ entrar em jogo

/** Daedelia: depois de entrar, compra uma carta. Carg'rag (Daybreak): se for o primeiro turno, compra uma. */
export async function onEnter(e: Engine, nu: Unit): Promise<void> {
  if (nu.id === T.daedelia) {
    await e.emit({ t: 'ability', unit: nu.uid, text: 'Compra uma carta' });
    await e.drawCards(nu.owner, 1);
  }
  if (nu.id === T.cargrag && e.canAct(nu) && e.s.turn <= 1) {
    await e.emit({ t: 'ability', unit: nu.uid, text: 'Daybreak: compra uma carta' });
    await e.drawCards(nu.owner, 1);
  }
  // Bohst: teste de perícia (CD 9); se passar, um Nothrog seu avança uma fileira.
  if (nu.id === T.bohst && e.canAct(nu)) {
    const p = nu.owner;
    if (await e.save(nu, 9, 'Teste de perícia (Bohst, CD 9)')) {
      const cands = e.friendUnits(p).filter((x) => nothrog(x) && e.pos(x).r > 0);
      const t = cands.length ? await e.pickUnit(p, cands, 'Bohst: qual Nothrog avança uma fileira?', 'move', { actor: nu.uid, auto: true }) : null;
      if (t) await e.moveUnit(t, -1, p);
    }
  }
  // FirRal. Daybreak (primeiro turno): avança três fileiras e morre no fim do turno.
  // Nightfall (depois do primeiro turno): ele e um outro Nothrog seu que ainda não ganhou PV permanente ganham +1 PV para sempre.
  if (nu.id === T.firral && e.canAct(nu)) {
    const p = nu.owner;
    if (e.s.turn <= 1) {
      await e.emit({ t: 'ability', unit: nu.uid, text: 'Daybreak: avança três fileiras e morre no fim do turno' });
      nu.perm = [...(nu.perm ?? []), 'firral:' + e.s.turn];
      if (e.pos(nu).r > 0) await e.moveUnit(nu, -3, p);
    } else {
      const cands = e.friendUnits(p).filter((x) => x !== nu && nothrog(x) && !(x.permHp ?? 0));
      const t = cands.length ? await e.pickUnit(p, cands, 'FirRal (Nightfall): qual outro Nothrog ganha +1 PV para sempre?', 'buff', { actor: nu.uid, auto: true }) : null;
      nu.permHp = (nu.permHp ?? 0) + 1;
      if (t) t.permHp = (t.permHp ?? 0) + 1;
      await e.emit({ t: 'ability', unit: nu.uid, text: 'Nightfall: +1 PV para sempre' });
      await e.emit({ t: 'sync' });
    }
  }
}

/** FirRal (Daybreak) morre no fim do turno em que entrou. */
export async function endTurn(e: Engine): Promise<void> {
  for (const u of e.units()) if ((u.perm ?? []).includes('firral:' + e.s.turn) && e.inPlay(u)) await e.kill(u);
}

/** Temb'w'bam, Reação: depois que uma ação (Ordem) dela a moveu, golpe à distância +2 sem outros bônus ou penalidades. */
export async function afterMove(e: Engine, u: Unit, by?: number): Promise<void> {
  if (u.id !== T.temb || by !== u.owner || e.s.active !== u.owner || !e.canAct(u) || !e.rangedTargets(u).length) return;
  const c = await e.askReact(u.owner, "Temb'w'bam se moveu. Reagir?", [{ label: "Temb'w'bam: golpe à distância +2 (sem outros bônus nem penalidades)", unitUid: u.uid }]);
  if (c === 0) await e.strike(u, { ranged: true, base: 2, noBonus: true });
}

/** Sir'kan, Reação da mão: antes de um Nothrog mirar um golpe, ele entra em jogo; o golpe não pode ser cancelado nem desviado. */
export async function sirkanReact(e: Engine, a: Unit): Promise<boolean> {
  const p = a.owner;
  if (!nothrog(a)) return false;
  const card = e.s.players[p].hand.find((c) => c.id === T.sirkan);
  if (!card || !e.canPlayChar(p, card.id)) return false;
  const c = await e.askReact(p, `${e.name(a)} vai golpear. Reagir?`, [{ label: "Sir'kan (da mão): entra em jogo; o golpe fica Físico e não pode ser cancelado nem desviado", cardUid: card.uid }]);
  if (c < 0) return false;
  return e.playCharacter(p, card, true);
}

/** Ring of Blasting: "pode começar em jogo equipado ao seu Warlord" (depois que os exércitos iniciais são revelados). */
export async function afterArmies(e: Engine): Promise<void> {
  for (const p of e.seats()) {
    const pl = e.s.players[p];
    const ring = [...pl.deck, ...pl.hand].find((c) => c.id === T.blasting);
    const wl = e.units(p).find((x) => x.warlord);
    if (!ring || !wl || !e.canEquip(wl, ring.id)) continue;
    const k = await e.pickOption(p, 'Ring of Blasting: começar o jogo equipado ao seu Warlord?', ['Sim (seus personagens ficam com -3 de ATK)', 'Não'], false, 'ringStart');
    if (k !== 0) continue;
    if (pl.hand.includes(ring)) pl.hand.splice(pl.hand.indexOf(ring), 1);
    else pl.deck.splice(pl.deck.indexOf(ring), 1);
    e.shuffle(pl.deck);
    await e.doEquip(wl, ring);
  }
}

/** Gunda (Reação limitada) antes de sofrer ferimentos; Ring of Blasting (Ordem 2): as magias do dono ferem a mais. */
export async function beforeWounds(e: Engine, t: Unit, n: number, src: Unit | null): Promise<number> {
  if (t.id === T.gunda && n > 0 && e.canAct(t) && !has(t, 't-gunda')) {
    const c = await e.askReact(t.owner, `${e.name(t)} vai sofrer ${n} ferimento(s). Reagir?`, [{ label: 'Gunda: +5 de ATK, +1 PV e +1 nível neste turno', unitUid: t.uid }]);
    if (c === 0) {
      t.limited.push('t-gunda');
      t.temp.atk += 5;
      t.temp.hp += 1;
      t.temp.level += 1;
      await e.emit({ t: 'ability', unit: t.uid, text: '+5 ATK, +1 PV, +1 nível' });
    }
  }
  if (n > 0 && src && e.casting === src.uid) n += e.units(src.owner).reduce((s, x) => s + count(x, 'rb-wound'), 0);
  return n;
}

// ------------------------------------------------------------------ reações antes de morrer

/** Gush (golpe corpo a corpo), Brakil (golpe +3 à distância), Sken (golpe corpo a corpo só contra gasto), antes de morrer. */
export async function beforeDeath(e: Engine, u: Unit): Promise<void> {
  if (![T.gush, T.brakil, T.sken].includes(u.id) || !e.canAct(u) || has(u, 't-dying')) return;
  u.limited.push('t-dying'); // não reage de novo se a morte for revista durante o golpe
  const p = u.owner;
  if (u.id === T.gush && e.meleeTargets(u).length) {
    const c = await e.askReact(p, 'Gush vai morrer. Reagir?', [{ label: 'Gush: fazer um golpe corpo a corpo antes de morrer', unitUid: u.uid }]);
    if (c === 0) await e.strike(u, {});
  } else if (u.id === T.brakil && e.rangedTargets(u).length) {
    const c = await e.askReact(p, 'Brakil vai morrer. Reagir?', [{ label: 'Brakil: golpe à distância +3 antes de morrer', unitUid: u.uid }]);
    if (c === 0) await e.strike(u, { ranged: true, base: 3 });
  } else if (u.id === T.sken && e.meleeTargets(u).some((x) => x.orient === 'spent')) {
    const c = await e.askReact(p, 'Sken vai morrer. Reagir?', [{ label: 'Sken: golpe corpo a corpo, só contra personagem gasto', unitUid: u.uid }]);
    if (c === 0) await e.strike(u, { filter: (x) => x.orient === 'spent' });
  }
}

// ------------------------------------------------------------------ Urg: vira o alvo

/** Urg, reação uma vez por turno: depois que um personagem adjacente é alvo de golpe (corpo a corpo ou à distância), Urg vira o alvo. */
export async function urgGuard(e: Engine, a: Unit, t: Unit, ranged: boolean, noRedirect: boolean): Promise<Unit> {
  if (noRedirect || a.temp.trueStrike || !e.inPlay(t)) return t;
  const q = t.owner;
  const urgs = e.adjacent(t).filter((x) => x.id === T.urg && x.owner === q && e.canAct(x) && !has(x, 't-urg') && x !== a);
  if (!urgs.length) return t;
  const c = await e.askReact(q, `${e.name(a)} mira ${e.name(t)}. Reagir?`, urgs.map((x) => ({ label: `Urg: ${ranged ? 'o golpe à distância' : 'o golpe'} vai para ele`, unitUid: x.uid })));
  if (c < 0) return t;
  const urg = urgs[c];
  urg.limited.push('t-urg');
  await e.emit({ t: 'ability', unit: urg.uid, text: 'Eu seguro!' });
  return urg;
}

// ------------------------------------------------------------------ ordens de personagem

type Ab = (key: string, label: string) => void;

export function orders(e: Engine, p: number, u: Unit, ab: Ab): void {
  const ready = u.orient === 'ready';
  switch (u.id) {
    case T.sethusk:
      if (ready && e.s.players[p].deck.length && !drawLocked(e)) ab('n-t-sethusk', 'gastar: comprar uma carta');
      break;
    case T.disabling:
      if (!has(u, 'n-t-disabling') && disablingTargets(e, u).length) ab('n-t-disabling', 'golpe à distância +6 (alcança a fileira da frente), sem ferir; se acertar, gasta o alvo');
      break;
  }
}

/** Disabling Unit: alvos de golpe à distância mais personagens a até uma fileira (é um golpe: Ward não impede, só "não pode ser alvo"). */
function disablingTargets(e: Engine, u: Unit): Unit[] {
  const near = e.foeUnits(u.owner).filter((x) => e.dist(u, x) <= 1 && !NV.untargetable(x, u.owner));
  return [...new Set([...e.rangedTargets(u), ...near])];
}

export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  switch (key) {
    case 'n-t-sethusk':
      await spend(e, u);
      if (await e.curseOfGreed(u)) return true;
      await e.drawCards(p, 1);
      return true;
    case 'n-t-disabling': {
      const t = await e.pickUnit(p, disablingTargets(e, u), 'Disabling Unit: alvo do golpe', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push('n-t-disabling');
      await e.strike(u, {
        ranged: true,
        base: 6,
        target: t,
        noWounds: true,
        onHit: async (x) => {
          if (e.inPlay(x)) await spend(e, x);
        },
      });
      return true;
    }
  }
  return undefined;
}

// ------------------------------------------------------------------ itens: Staff of Secrets

export function itemOrders(e: Engine, p: number, u: Unit, it: Item, io: (key: string, label: string) => void): void {
  if (it.id === T.staff && u.orient === 'ready') io('n-t-staff', 'gastar o personagem: até o fim do turno ninguém faz ações para comprar cartas');
  const pl = e.s.players[p];
  if (it.id === T.blasting) {
    if (pl.discard.some((c) => e.isDiscardSpell(c.id))) io('n-t-rb-boost', 'tirar do jogo uma magia do descarte: as magias deste mago ganham +2 de CD e de golpe até o fim do turno');
    if (pl.hand.some((c) => e.isSpell(c.id))) io('n-t-rb-wound', 'descartar uma magia: suas magias causam um ferimento a mais até o fim do turno');
  }
  // Robe of the Planes: uma vez por turno, o mago sofre um ferimento e lança uma magia do descarte (depois é banida).
  if (it.id === T.robe && !has(u, 'n-t-robe') && e.canAct(u)) {
    const seen = new Set<string>();
    for (const c of pl.discard) {
      if (seen.has(c.id) || !e.isSpell(c.id) || !e.canPerform(u, c.id) || !e.actionUsable(u, c.id)) continue;
      seen.add(c.id);
      io('n-t-robe:' + c.uid, `ferir o mago e lançar ${e.name(c)} do descarte (a magia é banida)`);
    }
  }
}

/** Uma magia de cada nome (a mais recente do descarte ou da mão), para escolher numa lista. */
const distinctSpells = (e: Engine, cards: Card[], discard = false): Card[] => [...new Map(cards.filter((c) => (discard ? e.isDiscardSpell(c.id) : e.isSpell(c.id))).map((c) => [c.id, c])).values()];

export async function item(e: Engine, p: number, u: Unit, it: Item, key: string): Promise<boolean | undefined> {
  const pl = e.s.players[p];
  if (key === 'n-t-rb-boost' || key === 'n-t-rb-wound') {
    const boost = key === 'n-t-rb-boost';
    const spells = distinctSpells(e, boost ? pl.discard : pl.hand, boost);
    if (!spells.length) return false;
    const k = await e.pickOption(p, boost ? 'Ring of Blasting: qual magia do descarte sai do jogo?' : 'Ring of Blasting: qual magia da mão será descartada?', spells.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), true, 'ringSpell');
    if (k < 0 || !spells[k]) return false;
    const c = spells[k];
    if (boost) {
      pl.discard.splice(pl.discard.indexOf(c), 1);
      e.removeCard(p, c);
      u.limited.push('rb-boost');
      await e.emit({ t: 'ability', unit: u.uid, text: 'Anel: +2 de CD e de golpe nas magias' });
    } else {
      pl.hand.splice(pl.hand.indexOf(c), 1);
      pl.discard.push(c);
      u.limited.push('rb-wound');
      await e.emit({ t: 'ability', unit: u.uid, text: 'Anel: as magias ferem a mais' });
      await e.emit({ t: 'sync' });
      await NV.afterHandDiscard(e, p, [c]);
    }
    await e.emit({ t: 'sync' });
    return true;
  }
  if (key.startsWith('n-t-robe:')) {
    const card = pl.discard.find((c) => c.uid === Number(key.slice(9)));
    if (!card || !e.canPerform(u, card.id)) return false;
    await e.emit({ t: 'ability', unit: u.uid, text: 'Robe of the Planes' });
    // Custo: um ferimento no mago. Se o ferimento o matar, a magia não é lançada.
    await e.applyWounds(u, 1, null);
    u.limited.push('n-t-robe');
    if (!e.inPlay(u)) return true;
    e.castFrom = 'discard';
    try {
      await e.doAction(p, u, card);
    } finally {
      e.castFrom = 'hand';
    }
    return true;
  }
  if (key !== 'n-t-staff') return undefined;
  // Spend Order: quem gasta é o personagem; o Staff fica pronto para a Reação.
  await spend(e, u);
  void it;
  for (const w of [u, ...e.units().filter((x) => x.warlord)]) if (!has(w, 'staff-lock')) w.limited.push('staff-lock');
  await e.emit({ t: 'ability', unit: u.uid, text: 'Nada de comprar cartas neste turno' });
  await e.emit({ t: 'sync' });
  return true;
}

/**
 * Chamado quando um personagem paga uma ação para comprar ou buscar carta no deck (mesmo ponto do Curse of Greed).
 * Staff of Secrets: reação do inimigo (gasta o Staff) cancela a ação; a Ordem do Staff impede essas ações até o fim do turno.
 */
export async function staffOfSecrets(e: Engine, x: Unit, retrieve = false): Promise<boolean> {
  // A Ordem do Staff só impede comprar; buscar no deck (retrieve) continua permitido, mas a Reação pode cancelar as duas.
  if (!retrieve && drawLocked(e)) {
    await e.emit({ t: 'ability', unit: x.uid, text: 'Staff of Secrets: não pode comprar' });
    return true;
  }
  for (const q of e.foes(x.owner)) {
  const holders = e.units(q).filter((u) => e.canAct(u) && u.items.some((i) => i.id === T.staff && i.orient === 'ready'));
  if (!holders.length || !e.inPlay(x)) continue;
  const c = await e.askReact(q, `${e.name(x)} vai comprar ou buscar carta. Reagir?`, holders.map((h) => ({ label: `Staff of Secrets (${e.name(h)}): gastar e cancelar a ação`, unitUid: h.uid })));
  if (c < 0) continue;
  const st = holders[c].items.find((i) => i.id === T.staff && i.orient === 'ready')!;
  st.orient = 'spent';
  await e.emit({ t: 'ability', unit: x.uid, text: 'Cancelado!' });
  await e.emit({ t: 'sync' });
  return true;
  }
  return false;
}

// ------------------------------------------------------------------ Back Alley Tavern (reação)

/** Back Alley Tavern: depois que o outro jogador usa um efeito de carta para comprar ou buscar carta, compre duas. */
export async function afterDraw(e: Engine, p: number): Promise<void> {
  for (const q of e.foes(p)) {
  const pl = e.s.players[q];
  const card = pl.hand.find((c) => c.id === T.alley);
  if (!card || !pl.deck.length) continue;
  const perfs = e.units(q).filter((x) => e.canPerform(x, T.alley));
  if (!perfs.length || drawLocked(e)) continue;
  const c = await e.askReact(q, 'O oponente comprou carta por um efeito. Reagir?', perfs.map((x) => ({ label: `Back Alley Tavern (${e.name(x)}): comprar duas cartas`, cardUid: card.uid, unitUid: x.uid })));
  if (c < 0) continue;
  await e.withActionCard(q, perfs[c], card, async () => {
    if (await e.curseOfGreed(perfs[c])) return;
    await e.drawCards(q, 2);
  });
  }
}

/** O outro jogador buscou carta no deck (From Dust to Dust, Journal Entry...): mesma reação da Back Alley Tavern. */
export const afterRetrieve = afterDraw;

// ------------------------------------------------------------------ Wyvern's Flames

/** Depois de uma ordem de quem está sob Wyvern's Flames: teste de magia (CD 19) ou um ferimento. */
export async function afterOrder(e: Engine, who: Unit): Promise<void> {
  if (!has(who, 'wyvern') || !e.inPlay(who)) return;
  // Se o Taoth lançou, o teste é de uma magia dele: +3 de CD.
  const dc = 19 + (has(who, 'wyvern-t') ? 3 : 0);
  if (!(await e.save(who, dc, "Teste de magia (Wyvern's Flames, CD " + dc + ')'))) await e.applyWounds(who, 1, null);
}

// ------------------------------------------------------------------ ações

interface Act {
  usable: (e: Engine, u: Unit) => boolean;
  run: (e: Engine, p: number, u: Unit, card: Card) => Promise<boolean>;
  ai?: (e: Engine, u: Unit) => number;
}

/** Nota da IA para uma magia de golpes à distância: chance de acertar vezes o valor do melhor alvo (matar vale muito mais que ferir). */
function shotValue(e: Engine, u: Unit, base: number, shots = 1, wounds = 1): number {
  const bonus = base + e.strikeRollBonus(u) + NV.rangedAtkBonus(e, u);
  let best = 0;
  for (const t of e.rangedTargets(u)) {
    const hit = Math.min(0.95, Math.max(0.05, (21 - (e.ac(t, true) - bonus)) / 20));
    const left = e.hp(t) - t.wounds;
    const val = wounds >= left ? 1.2 + 0.25 * e.level(t) + (t.warlord ? 5 : 0) : 0.3 + 0.04 * e.level(t) + (t.warlord ? 0.6 : 0);
    best = Math.max(best, hit * val);
  }
  // vários golpes: o primeiro vale inteiro, os outros um pouco menos; magia que só faria cócegas não vale uma carta
  const total = best * (1 + 0.7 * (shots - 1));
  return total < 0.25 ? 0.05 : Math.min(3, total);
}

/** Teste de resistência como `Engine.save`, devolvendo também por quanto falhou e se foi falha crítica (Medusan Lords' Gambit). */
async function saveDetail(e: Engine, x: Unit, dc: number, label: string): Promise<{ ok: boolean; margin: number; crit: boolean }> {
  dc += await NV.saveDc(e, x, label);
  if (e.dcBonus.n && e.isFoe(x.owner, e.dcBonus.owner)) dc += e.dcBonus.n;
  const n = (await NV.saveDice(e, x)) ?? e.d20();
  const b = e.skill(x) + (/magia/i.test(label) ? NV.magicSaveBonus(x) : 0);
  const ok = n !== 1 && (n === 20 || n + b >= dc);
  await e.emit({ t: 'roll', unit: x.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: dc, label, ok });
  return { ok, margin: dc - (n + b), crit: n === 1 };
}

export const ACTS: Record<string, Act> = {
  // Elemental Bolt (mago, nível 2): Elemental (escolha Fogo, Gelo, Raio ou Físico: o motor não tem resistências, então a escolha não muda nada).
  // Ordem de Gasto: golpe à distância +X (X = nível deste mago). Se o mago for nível 5 ou mais, mais dois golpes +X.
  [T.elemental]: {
    usable: (e, u) => u.orient === 'ready' && e.rangedTargets(u).length > 0,
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const x = e.level(u);
        const n = x >= 5 ? 3 : 1;
        for (let k = 0; k < n && e.inPlay(u) && !e.spellCanceled && e.rangedTargets(u).length; k++) await e.strike(u, { ranged: true, base: x, spell: true });
      });
      return true;
    },
    ai: (e, u) => shotValue(e, u, e.level(u), e.level(u) >= 5 ? 3 : 1),
  },
  // Fiery Bolts (mago, nível 2): Ordem: golpe à distância +4. Com pelo menos dois outros personagens nesta fileira, o mago tem
  // Marksmanship +5 neste golpe e pode aplicá-lo a esta magia (Reação de Marksmanship, 603.5).
  [T.fiery]: {
    usable: (e, u) => e.rangedTargets(u).length > 0,
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        const { r } = e.pos(u);
        const crowd = r >= 0 && (e.s.players[p].ranks[r] ?? []).filter((x) => x !== u).length >= 2;
        await e.strike(u, { ranged: true, base: 4, spell: true, mark: crowd ? 5 : undefined });
      });
      return true;
    },
    ai: (e, u) => {
      const { r } = e.pos(u);
      return shotValue(e, u, 4 + (r >= 0 && (e.s.players[u.owner].ranks[r] ?? []).filter((x) => x !== u).length >= 2 ? 2 : 0));
    },
  },
  // Final Power (mago, nível 2): Ordem: golpe à distância +5. Se houver cópias de Final Rage no seu descarte, mais um golpe +5.
  [T.finalPower]: {
    usable: (e, u) => e.rangedTargets(u).length > 0,
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await e.strike(u, { ranged: true, base: 5, spell: true });
        if (e.inPlay(u) && !e.spellCanceled && e.s.players[p].discard.some((c) => def(c.id).name === 'Final Rage') && e.rangedTargets(u).length) await e.strike(u, { ranged: true, base: 5, spell: true });
      });
      return true;
    },
    ai: (e, u) => shotValue(e, u, 5, e.s.players[u.owner].discard.some((c) => def(c.id).name === 'Final Rage') ? 2 : 1),
  },
  // Incinerate (mago, nível 4, Fogo): Ordem: golpe à distância +6. Ordem de Gasto: dois golpes à distância +9.
  [T.incinerate]: {
    usable: (e, u) => e.rangedTargets(u).length > 0,
    run: async (e, p, u, card) => {
      let two = false;
      if (u.orient === 'ready') {
        const k = await e.pickOption(p, 'Incinerate: qual Ordem?', ['Ordem de Gasto: dois golpes à distância +9', 'Ordem: um golpe à distância +6'], true, 'incinerate');
        if (k < 0) return false;
        two = k === 0;
      }
      await e.withActionCard(p, u, card, async () => {
        if (two) await spend(e, u);
        for (let k = 0; k < (two ? 2 : 1) && e.inPlay(u) && !e.spellCanceled && e.rangedTargets(u).length; k++) await e.strike(u, { ranged: true, base: two ? 9 : 6, spell: true });
      });
      return true;
    },
    ai: (e, u) => (u.orient === 'ready' ? shotValue(e, u, 9, 2) : shotValue(e, u, 6)),
  },
  // Medusan Lords' Gambit (mago, nível 5): Ordem de Gasto: até dois personagens em fileiras diferentes fazem teste de magia
  // (CD 5 + perícia de quem lança) ou sofrem um ferimento; se falharem por 10 ou mais (ou falha crítica), mais um.
  // Ninguém pode fazer Reações a esta ação nem durante ela.
  [T.medusan]: {
    usable: (e, u) => u.orient === 'ready' && foesWithin(e, u, 99).length > 0,
    run: async (e, p, u, card) => {
      const foes = foesWithin(e, u, 99);
      const t1 = await e.pickUnit(p, foes, "Medusan Lords' Gambit: primeiro alvo", 'strike', { cancel: true, actor: u.uid });
      if (!t1) return false;
      const rank = (x: Unit) => x.owner + ':' + e.pos(x).r;
      const rest = foes.filter((x) => x !== t1 && rank(x) !== rank(t1));
      const t2 = rest.length ? await e.pickUnit(p, rest, "Medusan Lords' Gambit: segundo alvo (fileira diferente)", 'strike', { actor: u.uid, skip: 'Só um alvo' }) : null;
      e.noReacts = true;
      try {
        await e.withActionCard(p, u, card, async () => {
          await spend(e, u);
          const dc = 5 + e.skill(u);
          for (const t of [t1, t2]) {
            if (!t || !e.inPlay(t) || !e.inPlay(u)) continue;
            const r = await saveDetail(e, t, dc, `Teste de magia (Medusan Lords' Gambit, CD ${dc})`);
            if (r.ok) continue;
            await e.applyWounds(t, 1 + (r.margin >= 10 || r.crit ? 1 : 0), u);
          }
        });
      } finally {
        e.noReacts = false;
      }
      return true;
    },
    ai: (e, u) => {
      const dc = 5 + e.skill(u) + (u.id === T.taoth ? 3 : 0);
      const vals = foesWithin(e, u, 99)
        .map((t) => {
          const fail = Math.min(0.95, Math.max(0.05, (dc - e.skill(t) - 1) / 20));
          const left = e.hp(t) - t.wounds;
          return fail * (left <= 1 ? 1.2 + 0.25 * e.level(t) + (t.warlord ? 5 : 0) : 0.35 + 0.04 * e.level(t));
        })
        .sort((a, b) => b - a);
      const v = (vals[0] ?? 0) + 0.8 * (vals[1] ?? 0);
      return v < 0.3 ? 0.05 : Math.min(3.2, v);
    },
  },
  // Final Rage (lutador, nível 2): Ordem: o próximo golpe corpo a corpo tem +5 ATK e fere a mais. Com Final Trickery no descarte, faça um golpe corpo a corpo.
  [T.finalRage]: {
    usable: (e, u) => e.canAct(u),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        if (!e.inPlay(u)) return;
        u.limited.push('final-rage');
        await e.emit({ t: 'ability', unit: u.uid, text: 'Final Rage: próximo golpe +5 ATK e +1 ferimento' });
        if (e.s.players[p].discard.some((c) => def(c.id).name === 'Final Trickery') && e.meleeTargets(u).length) await e.strike(u, {});
      });
      return true;
    },
    // Só compensa se o lutador ainda vai golpear neste turno.
    ai: (e, u) => (u.orient === 'ready' && e.meleeTargets(u).length ? 1.2 : -0.5),
  },
  // The Wind at Your Back (mago, nível 3, só Xamã): pode ser feita por personagem atordoado. Ordem: prepare este Xamã.
  [T.wind]: {
    usable: (e, u) => u.orient !== 'ready',
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        if (!e.inPlay(u) || u.orient === 'ready') return;
        u.orient = 'ready';
        await e.emit({ t: 'ability', unit: u.uid, text: 'Preparado!' });
        await e.emit({ t: 'orient', unit: u.uid });
      });
      return true;
    },
    // Só vale se o Xamã tem o que fazer depois de preparado: uma magia castável na mão ou alvo para golpear.
    ai: (e, u) => {
      const hand = e.s.players[u.owner].hand;
      const spells = hand.filter((c) => def(c.id).type === 'action' && c.id !== T.wind && e.canPerform(u, c.id) && e.actionUsable(u, c.id)).length;
      return spells ? (u.orient === 'stunned' ? 1.8 : 1.4) : u.warlord && e.rangedTargets(u).length ? 0.6 : 0.05;
    },
  },
  // Evoke Crisis (mago, nível 1): golpes à distância desta magia podem mirar uma fileira adjacente.
  // Ordem: descarte qualquer número de cartas, até o nível do personagem: golpe à distância +2; mais um golpe +0 por carta descartada.
  [T.evoke]: {
    usable: (e, u) => e.rangedTargets(u, true).length > 0,
    run: async (e, p, u, card) => {
      const pl = e.s.players[p];
      const max = Math.min(e.level(u), pl.hand.filter((c) => c !== card).length);
      let chosen: Card[] = [];
      if (max > 0) {
        const a = await e.ask({ kind: 'discard', player: p, prompt: `Evoke Crisis: descarte até ${max} carta(s) (um golpe +0 para cada).` });
        if (Array.isArray(a)) {
          const set = new Set(a);
          chosen = pl.hand.filter((c) => set.has(c.uid) && c !== card).slice(0, max);
        }
      }
      // Descartar é custo da Ordem: paga antes de a ação poder ser cancelada.
      for (const c of chosen) {
        pl.hand.splice(pl.hand.indexOf(c), 1);
        pl.discard.push(c);
      }
      if (chosen.length) {
        e.log(`${pl.name} descarta ${chosen.length} carta(s) para Evoke Crisis.`);
        await e.emit({ t: 'sync' });
        await NV.afterHandDiscard(e, p, chosen);
      }
      await e.withActionCard(p, u, card, async () => {
        await e.strike(u, { ranged: true, base: 2, extraRange: true, spell: true });
        for (let k = 0; k < chosen.length && e.inPlay(u) && !e.spellCanceled && e.rangedTargets(u, true).length; k++) await e.strike(u, { ranged: true, base: 0, extraRange: true, spell: true });
      });
      return true;
    },
    ai: (e, u) => 1.3 + 0.2 * Math.min(2, e.level(u) - 1),
  },
  // From Dust to Dust (mago, nível 1): Ordem de gasto: alvo de nível X a até 3 fileiras faz teste de magia (CD 12 + perícia) ou sofre um ferimento.
  // Se for morto por esta ação (ou ferido, se o mago for Invocador), busque no deck um personagem de nível X ou menor para a mão.
  [T.dust]: {
    usable: (e, u) => u.orient === 'ready' && foesWithin(e, u, 3).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, foesWithin(e, u, 3), 'From Dust to Dust: alvo (a até 3 fileiras)', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        // Alvo de ação: Aura of Protection, Rescue, Prey on the Hunter e Avenger podem cancelar.
        if (!e.inPlay(t) || (await e.auraOfProtection(t, p, u)) || (e.isFoe(t.owner, p) && (await e.avenger(t)))) return;
        const x = e.level(t);
        const dc = 12 + e.skill(u);
        if (await e.save(t, dc, `Teste de magia (From Dust to Dust, CD ${dc})`)) return;
        const before = t.wounds;
        await e.applyWounds(t, 1, u);
        // Morto por esta ação; ou ferido, se o mago for Invocador (ferimento reduzido a zero não conta).
        const worked = !e.inPlay(t) || (e.hasTrait(u, 'Summoner') && t.wounds > before);
        if (!worked) return;
        const pl = e.s.players[p];
        const cs = e.noFetch(p) ? [] : [...new Map(pl.deck.filter((c) => def(c.id).type === 'character' && def(c.id).level <= x).map((c) => [c.id, c])).values()];
        if (!cs.length || (await e.curseOfGreed(u, true))) return;
        const k = await e.pickOption(p, `From Dust to Dust: buscar qual personagem (nível ${x} ou menor)?`, [...cs.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), 'Nenhum'], false, 'search');
        if (k >= 0 && k < cs.length) {
          const c = cs[k];
          pl.deck.splice(pl.deck.indexOf(c), 1);
          pl.hand.push(c);
          e.shuffle(pl.deck);
          await e.say(`From Dust to Dust: busca ${e.name(c)} (mostrada ao oponente).`, p);
          await e.emit({ t: 'draw', player: p, uids: [c.uid] });
          await afterRetrieve(e, p);
        }
      });
      return true;
    },
    ai: () => 1.4,
  },
  // Blood Price (mago, nível 3): Ordem: este mago sofre um ferimento: olhe as 7 cartas do topo do deck. Você pode escolher uma magia
  // de mago e anexá-la a este mago, como se tivesse sido escrita (Scribe). Embaralhe o deck.
  [T.blood]: {
    usable: (e, u) => e.hp(u) - u.wounds > 1 && e.s.players[u.owner].deck.length > 0,
    run: async (e, p, u, card) => {
      const pl = e.s.players[p];
      if (e.hp(u) - u.wounds <= 1) return false;
      await e.withActionCard(p, u, card, async () => {
        await e.applyWounds(u, 1, null);
        if (!e.inPlay(u)) return;
        const top = pl.deck.splice(e.noFetch(p) ? pl.deck.length : Math.max(0, pl.deck.length - 7)).reverse();
        const spells = top.filter((c) => e.isSpell(c.id) && def(c.id).classes.includes('wizard'));
        let pick: Card | null = null;
        if (spells.length) {
          const k = await e.pickOption(p, 'Blood Price: qual magia de mago escrever neste mago?', [...spells.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), 'Nenhuma'], false, 'search');
          if (k >= 0 && k < spells.length) pick = spells[k];
        }
        if (pick) {
          top.splice(top.indexOf(pick), 1);
          (u.scribed ??= []).push(pick);
          await e.emit({ t: 'ability', unit: u.uid, text: `Escreveu ${e.name(pick)}` });
        }
        pl.deck.push(...top);
        e.shuffle(pl.deck);
        await e.emit({ t: 'sync' });
      });
      return true;
    },
    // A IA não se fere à toa: o Warlord fica com pelo menos 2 PV e não guarda mais de uma magia escrita.
    ai: (e, u) => ((u.warlord && e.hp(u) - u.wounds < 3) || (u.scribed?.length ?? 0) >= 1 ? -1 : 0.9),
  },
  // Wyvern's Flames (mago, nível 4): Ordem de gasto: um personagem a até 3 fileiras ganha +7 de ATK até o fim do turno e, depois de fazer
  // uma ação, faz teste de magia (CD 19) ou sofre um ferimento.
  [T.wyvern]: {
    usable: (e, u) => u.orient === 'ready' && e.units().some((x) => e.dist(u, x) <= 3 && !(e.isFoe(x.owner, u.owner) && e.warded(x, u.owner))),
    run: async (e, p, u, card) => {
      const cands = e.units().filter((x) => e.dist(u, x) <= 3 && !(e.isFoe(x.owner, p) && e.warded(x, p)));
      const t = await e.pickUnit(p, cands, "Wyvern's Flames: quem recebe +7 de ATK?", 'buff', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        if (!e.inPlay(t) || (await e.auraOfProtection(t, p, u)) || (e.isFoe(t.owner, p) && (await e.avenger(t)))) return;
        t.temp.atk += 7;
        t.limited.push('wyvern');
        if (u.id === T.taoth) t.limited.push('wyvern-t');
        await e.emit({ t: 'ability', unit: t.uid, text: '+7 ATK (Wyvern)' });
      });
      return true;
    },
    ai: (e, u) => (e.units(u.owner).some((x) => e.canAct(x) && x.orient === 'ready' && x !== u && e.meleeTargets(x).length) ? 1.2 : 0.2),
  },
  // Back Alley Tavern (neutra, nível 3): Reação (ver afterDraw). Ordem de gasto: compre uma carta.
  [T.alley]: {
    usable: (e, u) => u.orient === 'ready' && e.s.players[u.owner].deck.length > 0 && !drawLocked(e),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        if (await e.curseOfGreed(u)) return;
        await e.drawCards(p, 1);
      });
      return true;
    },
    ai: () => 0.7,
  },
};

export function aiAbility(e: Engine, u: Unit, key: string): number {
  switch (key) {
    case 'n-t-sethusk': return 0.9;
    case 'n-t-disabling': return 1.6;
    // A trava vale para os dois lados (inclusive a Tavern e o Sethusk do próprio dono): a IA usa o Staff só pela Reação de cancelar.
    case 'n-t-staff': return -0.5;
    // Ring of Blasting: +2 em CD e golpe só vale com uma magia para lançar na mão; descartar magia da mão só quando sobra.
    case 'n-t-rb-boost': return has(u, 'rb-boost') ? -1 : e.s.players[u.owner].hand.some((c) => e.isSpell(c.id) && e.canPerform(u, c.id)) && u.orient === 'ready' ? 0.7 : -1;
    case 'n-t-rb-wound': return has(u, 'rb-wound') ? -1 : e.s.players[u.owner].hand.filter((c) => e.isSpell(c.id) && e.canPerform(u, c.id)).length >= 3 ? 0.4 : -1;
  }
  // Robe of the Planes: a nota é a da magia do descarte menos o ferimento (nunca com o mago perto de morrer).
  if (key.startsWith('n-t-robe:')) {
    const card = e.s.players[u.owner].discard.find((c) => c.uid === Number(key.slice(9)));
    if (!card || e.hp(u) - u.wounds <= (u.warlord ? 3 : 2)) return -1;
    return (NV.ACTS[card.id]?.ai?.(e, u) ?? 0.5) - 0.6;
  }
  return 0;
}
