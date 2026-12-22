// Cartas HB X307-X314 (17/12/2026): Serolia Calix, Ricart Darpor, Bhaine of Miscaris, Blade of Dark Tidings,
// Staff of the Storm, High Priest Nassiral, Master Assassin Cear, Rafkin the Impure.
// Chaves de ordem: 'n-h-...'. Reaproveita Marksmanship, Stealth, Scribe e Medicina do motor.
import { CARDS, isFaction } from './cards.ts';
import type { Item, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as NV from './novas.ts';
import * as SN from './senhores.ts';

export const H = {
  serolia: 'X307', ricart: 'X308', bhaine: 'X309', blade: 'X310', staff: 'X311', nassiral: 'X312', cear: 'X313', rafkin: 'X314',
  yavlo: 'X315', niobe: 'X316', raimund: 'X317', grihilga: 'X318',
} as const;

type Ab = (key: string, label: string) => void;
const def = (id: string) => CARDS[id];
const has = (u: Unit, k: string) => u.limited.includes(k);
const count = (u: Unit, k: string) => u.limited.filter((x) => x === k).length;
const lord = (e: Engine, p: number, id: string) => e.units(p).find((x) => x.id === id);
const isElf = (e: Engine, x: Unit) => isFaction(def(x.id), 'elves') || e.hasTrait(x, 'Elf');
const wears = (u: Unit, id: string) => u.items.find((i) => i.id === id);
const say = (e: Engine, u: Unit, text: string) => e.emit({ t: 'ability', unit: u.uid, text });
const orient = async (e: Engine, u: Unit, o: Unit['orient']) => {
  u.orient = o;
  await e.emit({ t: 'orient', unit: u.uid });
};

/** Teste de perícia (d20 + perícia + extra) contra a CD; 1 natural falha e 20 natural passa. */
async function check(e: Engine, u: Unit, extra: number, dc: number, label: string): Promise<boolean> {
  const n = e.d20();
  const b = e.skill(u) + extra;
  const ok = n !== 1 && (n === 20 || n + b >= dc);
  await e.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: dc, label, ok });
  return ok;
}

/** Inimigos a até `d` fileiras que a ordem pode mirar (só invisíveis ficam de fora; Proteção é problema só da IA). */
const foesWithin = (e: Engine, u: Unit, d: number): Unit[] =>
  e.foeUnits(u.owner).filter((x) => e.dist(u, x) <= d && !NV.untargetable(x, u.owner));
/** O que a IA considera alvo bom: inimigos sem Proteção. */
const aiFoes = (e: Engine, u: Unit, d: number): Unit[] => foesWithin(e, u, d).filter((x) => !e.warded(x, u.owner));
/** Qualquer personagem a até `d` fileiras (o texto diz "um personagem", sem restringir lado). */
const anyWithin = (e: Engine, u: Unit, d: number): Unit[] => e.units().filter((x) => e.dist(u, x) <= d && !NV.untargetable(x, u.owner));

// ------------------------------------------------------------------ passivas

/** Blade of Dark Tidings: se este ladino é um Elfo, os ferimentos dos golpes corpo a corpo dele não podem ser reduzidos. */
export const noReduce = (e: Engine, a: Unit, ranged: boolean): boolean => !ranged && !!wears(a, H.blade) && e.hasClass(a, 'rogue') && isElf(e, a);

/** Staff of the Storm: mago Deverenian com o cajado dá +2 de CD e +2 nos golpes das magias escritas dele. */
export const staffBoost = (e: Engine, u: Unit): boolean => !!wears(u, H.staff) && e.hasClass(u, 'wizard') && e.faction(u) === 'deverenian';

/** Quem pode usar a ordem Escriba por causa do item (Staff of the Storm tem Escriba +0). */
export const itemScribe = (u: Unit): boolean => !!wears(u, H.staff);

/** Cear: +1 no tamanho da mão na fase de compra se você guardou alguma carta ao descartar. */
export const handBonus = (e: Engine, p: number, kept: boolean): number => (kept && lord(e, p, H.cear) ? 1 : 0);

/** Niobe, enquanto gasta: ela e os Reinos Livres adjacentes a ela ganham +2 de CA e Contra-ataque +5. */
const niobeAura = (e: Engine, x: Unit): boolean => {
  const n = x.id === H.niobe ? x : e.adjacent(x).find((y) => y.id === H.niobe);
  if (!n || n.orient !== 'spent') return false;
  return x === n || isFaction(def(x.id), 'freekingdoms');
};
export const acBonus = (e: Engine, u: Unit): number => (niobeAura(e, u) ? 2 : 0);
export const riposteBonus = (e: Engine, u: Unit): number => (niobeAura(e, u) ? 5 : 0);
/** Raimund: bônus de perícia (guardado como 'n-h-rs:N') até o fim do turno. */
export const skillBonus = (u: Unit): number => u.limited.reduce((s, k) => s + (k.startsWith('n-h-rs:') ? Number(k.slice(7)) : 0), 0);

/** Yavlo the Kindled: +3 nos golpes e nas CDs das magias de Fogo dele (antes de lançar). */
export const isFireSpell = (e: Engine, id: string): boolean => e.isSpell(id) && def(id).traits.includes('Fire');
export const yavloBoost = (e: Engine, u: Unit, id: string): boolean => u.id === H.yavlo && isFireSpell(e, id);
/** Reação: depois de gastar como parte do custo de uma magia de Fogo, prepare Yavlo (uma vez por turno; o custo continua pago). */
export async function afterFireCost(e: Engine, u: Unit, id: string, wasReady: boolean): Promise<void> {
  if (u.id !== H.yavlo || !wasReady || u.orient !== 'spent' || !isFireSpell(e, id) || has(u, 'n-h-yavlo') || !e.canAct(u) || !e.inPlay(u)) return;
  const c = await e.askReact(u.owner, `${e.name(u)} gastou-se para lançar uma magia de Fogo. Reagir?`, [{ label: 'Yavlo the Kindled: preparar Yavlo (o custo continua pago)', unitUid: u.uid }]);
  if (c !== 0) return;
  u.limited.push('n-h-yavlo');
  await orient(e, u, 'ready');
  await say(e, u, 'Pronto!');
}

// ------------------------------------------------------------------ início do jogo: High Priest Nassiral

/** "Pode começar o jogo com um guerreiro Nothrog de classe única e nível 3 na fileira dois, no lugar de um personagem de nível 2." */
export async function afterArmies(e: Engine): Promise<void> {
  for (const p of e.seats()) {
    const pl = e.s.players[p];
    const wl = e.units(p).find((x) => x.id === H.nassiral && x.warlord);
    if (!wl) continue;
    const row = pl.ranks[1] ?? [];
    const swap = row.filter((x) => def(x.id).level === 2 && !x.warlord);
    const pool = [...pl.deck, ...pl.hand].filter((c) => {
      const d = def(c.id);
      return d.type === 'character' && !d.warlord && d.level === 3 && isFaction(d, 'nothrog') && d.classes.length === 1 && d.classes[0] === 'fighter';
    });
    const seen = new Set<string>();
    const opts = pool.filter((c) => !seen.has(c.id) && !!seen.add(c.id));
    if (!swap.length || !opts.length) continue;
    const k = await e.pickOption(p, 'High Priest Nassiral: começar com um guerreiro Nothrog de nível 3 na fileira dois?', [...opts.map((c) => `${e.name(c)} (nível 3)`), 'Não trocar'], false, 'jautya');
    if (k < 0 || k >= opts.length) continue;
    const out = swap.length > 1 ? await e.pickUnit(p, swap, 'Nassiral: qual personagem de nível 2 sai do exército inicial?', 'spendCost', {}) : swap[0];
    if (!out) continue;
    const card = opts[k];
    const fromHand = pl.hand.includes(card);
    if (fromHand) pl.hand.splice(pl.hand.indexOf(card), 1);
    else pl.deck.splice(pl.deck.indexOf(card), 1);
    const at = e.pos(out);
    const nu = e.mkUnit(card, p);
    pl.ranks[at.r].splice(at.i, 1, nu);
    pl.deck.push({ uid: out.uid, id: out.id });
    e.shuffle(pl.deck);
    if (fromHand && pl.deck.length) pl.hand.push(pl.deck.pop()!);
    await e.say(`High Priest Nassiral: ${e.name(nu)} começa em jogo no lugar de ${e.name(out)}.`, p);
    await e.emit({ t: 'sync' });
  }
}

// ------------------------------------------------------------------ ordens dos personagens

const hasRiding = (u: Unit): boolean => def(u.id).traits.some((t) => t.startsWith('Riding')) || (u.perm ?? []).some((k) => k.startsWith('trait:Riding'));
const dawnOn = (e: Engine, u: Unit) => e.s.turn === 1 && isElf(e, u) && !!lord(e, u.owner, H.serolia);

export function orders(e: Engine, p: number, u: Unit, ab: Ab): void {
  const pl = e.s.players[p];
  // Serolia Calix, Daybreak: no primeiro turno os Elfos têm esta ordem.
  if (dawnOn(e, u) && !has(u, 'n-h-dawn') && anyWithin(e, u, 1).length) ab('n-h-dawn', 'Daybreak (Serolia): teste de perícia (CD 20) para ferir um personagem a até uma fileira');
  // Riding (603.8): Ordem Limitada: Montaria gasta ou atordoada equipada: teste de Riding CD 20 para prepará-la.
  if (hasRiding(u) && !has(u, 'n-h-ride') && u.items.some((i) => def(i.id).traits.includes('Steed') && i.orient !== 'ready')) ab('n-h-ride', 'Riding: teste (CD 20) para preparar uma Montaria equipada gasta ou atordoada');
  switch (u.id) {
    case H.serolia:
      if (!has(u, 'n-h-sac') && pl.deck.length && !e.noFetch(p) && e.units(p).some((x) => isElf(e, x))) ab('n-h-sac', 'matar um Elfo seu: revelar as 5 cartas do topo do deck e pôr uma magia na mão');
      break;
    case H.ricart:
      if (u.orient === 'ready' && e.rangedTargets(u, true).length) ab('n-h-ricart', 'gastar: golpe à distância +5 e depois +3 (alcance +1 fileira)');
      break;
    case H.bhaine:
      if (count(u, 'n-h-bhaine') < 2 && e.meleeTargets(u).length) ab('n-h-bhaine', 'Speed 2: golpe corpo a corpo +1 contra alvo em fileira adjacente (até 2 vezes por turno)');
      break;
    case H.nassiral:
      if (!has(u, 'n-h-nass') && nassTargets(e, u).length) ab('n-h-nass', 'teste de Medicina (CD 20): causar ou tirar um ferimento de um personagem a até duas fileiras');
      break;
    case H.rafkin:
      if (u.orient === 'ready' && !has(u, 'n-h-rafkin') && e.foes(p).some((q) => e.units(q).length)) ab('n-h-rafkin', 'gastar: um oponente escolhe um personagem dele (+2 ATK e CA para sempre) e você prepara personagens de nível total até o dele');
      break;
    case H.niobe:
      if (u.orient === 'ready' && niobeCands(e, u).length) ab('n-h-niobe', 'gastar: um Reinos Livres seu a até 2 fileiras vai para o lado de Niobe');
      break;
    case H.raimund:
      if (u.items.some((i) => def(i.id).traits.includes('Steed') && i.orient === 'ready')) ab('n-h-raimund', 'gastar uma Montaria equipada: bônus de ATK, CA ou perícia igual ao nível dele até o fim do turno');
      break;
    case H.grihilga:
      if (!has(u, 'n-h-grihilga') && e.s.players.some((q) => q.deck.length)) ab('n-h-grihilga', 'todos revelam a carta do topo do deck: você escolhe se todas são compradas ou descartadas');
      break;
  }
}

const niobeCands = (e: Engine, n: Unit): Unit[] =>
  e.friendUnits(n.owner).filter((x) => x !== n && x.owner === n.owner && isFaction(def(x.id), 'freekingdoms') && e.dist(n, x) <= 2 && !e.adjacent(n).includes(x) && (e.pos(x).r === e.pos(n).r || e.rankOpen(n.owner, e.pos(n).r)));

const nassTargets = (e: Engine, u: Unit): Unit[] => anyWithin(e, u, 2);

export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  if (!key.startsWith('n-h-')) return undefined;
  const pl = e.s.players[p];
  if (key === 'n-h-dawn') {
    const cands = anyWithin(e, u, 1);
    const t = await e.pickUnit(p, cands, 'Daybreak (Serolia): ferir quem?', 'enemyStrikeTarget', { cancel: true, actor: u.uid });
    if (!t) return false;
    u.limited.push(key);
    if (await check(e, u, 0, 20, 'Teste de perícia (Daybreak)')) await e.applyWounds(t, 1, u);
    return true;
  }
  if (key === 'n-h-sac') {
    const cands = e.units(p).filter((x) => isElf(e, x) && !x.warlord);
    const v = await e.pickUnit(p, cands, 'Serolia Calix: qual Elfo seu morre?', 'spendCost', { cancel: true, actor: u.uid });
    if (!v) return false;
    u.limited.push(key);
    await e.kill(v);
    // Ruling: se o Elfo não morrer (ex.: Skyyrek), o custo não foi pago e a ação é cancelada.
    if (e.inPlay(v)) return true;
    const top = pl.deck.slice(-5).reverse();
    await e.say(`Serolia revela: ${top.map((c) => e.name(c)).join(', ') || 'nada'}.`, p);
    const spells = top.filter((c) => e.isSpell(c.id));
    if (spells.length) {
      const k = await e.pickOption(p, 'Serolia Calix: qual magia vai para a mão?', [...spells.map((c) => e.name(c)), 'Nenhuma'], false, 'fromDiscard');
      if (k >= 0 && k < spells.length) {
        pl.deck.splice(pl.deck.indexOf(spells[k]), 1);
        pl.hand.push(spells[k]);
      }
    }
    e.shuffle(pl.deck);
    await e.emit({ t: 'sync' });
    await e.lookedAtDeck(p);
    return true;
  }
  if (key === 'n-h-ride') {
    const sts = u.items.filter((i) => def(i.id).traits.includes('Steed') && i.orient !== 'ready');
    if (!sts.length) return false;
    const k = sts.length > 1 ? await e.pickOption(p, 'Riding: qual Montaria prepara?', sts.map((i) => e.name(i)), true, 'generic') : 0;
    if (k < 0) return false;
    u.limited.push(key);
    if (await check(e, u, NV.traitValue(u, 'Riding'), 20, 'Teste de Riding')) {
      sts[k].orient = 'ready';
      await e.emit({ t: 'orient', unit: u.uid });
      await say(e, u, 'Montaria pronta');
    }
    return true;
  }
  if (key === 'n-h-ricart') {
    if (u.orient !== 'ready' || !e.rangedTargets(u, true).length) return false;
    await orient(e, u, 'spent');
    await e.strike(u, { ranged: true, base: 5, extraRange: true });
    if (e.inPlay(u) && e.canAct(u) && e.rangedTargets(u, true).length) await e.strike(u, { ranged: true, base: 3, extraRange: true });
    return true;
  }
  if (key === 'n-h-bhaine') {
    if (!e.meleeTargets(u).length) return false;
    u.limited.push(key);
    await e.strike(u, { base: 1 });
    return true;
  }
  if (key === 'n-h-nass') {
    const all = nassTargets(e, u);
    const m = await e.pickOption(p, 'Nassiral: causar ou remover um ferimento?', ['Causar um ferimento', 'Remover um ferimento'], true, 'nassiral');
    if (m < 0) return false;
    const pool = m === 1 ? all.filter((x) => x.wounds > 0) : all;
    const t = await e.pickUnit(p, pool, 'Nassiral: Medicina em quem?', m === 1 ? 'heal' : 'enemyStrikeTarget', { cancel: true, actor: u.uid });
    if (!t) return false;
    u.limited.push(key);
    if (await check(e, u, e.medicineBonus(u), 20, 'Teste de Medicina')) {
      if (m === 0) await e.applyWounds(t, 1, u);
      else await e.heal(t);
    }
    return true;
  }
  if (key === 'n-h-rafkin') {
    if (u.orient !== 'ready') return false;
    const q = await e.chooseFoe(p, 'Rafkin the Impure: qual oponente escolhe um personagem dele?', (x) => e.units(x).length > 0);
    if (q < 0) return false;
    u.limited.push(key);
    await orient(e, u, 'spent');
    const t = await e.pickUnit(q, e.units(q), 'Rafkin the Impure: escolha um personagem seu (ele ganha +2 ATK e +2 CA para sempre)', 'spendCost', {});
    if (!t) return true;
    t.permAtk = (t.permAtk ?? 0) + 2;
    t.permAc = (t.permAc ?? 0) - 2;
    await say(e, t, '+2 ATK, +2 CA para sempre');
    let left = e.level(t);
    for (;;) {
      const c = e.units(p).filter((x) => x.orient === 'spent' && e.level(x) <= left);
      if (!c.length) break;
      const x = await e.pickUnit(p, c, `Rafkin: preparar quem? (nível restante ${left})`, 'ready', { skip: 'Terminar', actor: u.uid });
      if (!x) break;
      left -= e.level(x);
      await orient(e, x, 'ready');
      await say(e, x, 'Pronto!');
    }
    return true;
  }
  if (key === 'n-h-niobe') {
    if (u.orient !== 'ready') return false;
    const t = await e.pickUnit(p, niobeCands(e, u), 'Niobe: qual Reinos Livres vai para o lado dela?', 'move', { cancel: true, actor: u.uid });
    if (!t) return false;
    const k = await e.pickOption(p, `${e.name(t)} fica de que lado de Niobe?`, ['À esquerda de Niobe', 'À direita de Niobe'], false, 'side');
    await orient(e, u, 'spent');
    const from = e.pos(t);
    const before = e.ssikeSnapshot(t);
    await NV.beforeMove(e, t, from.r);
    pl.ranks[from.r].splice(from.i, 1);
    const n = e.pos(u);
    pl.ranks[n.r].splice(k === 1 ? n.i + 1 : n.i, 0, t);
    e.trim(p);
    await e.emit({ t: 'move', unit: t.uid });
    await e.fixIllegal();
    await e.ssikeReact(t, before);
    await e.tigerReact(t, before);
    await e.checkDeaths();
    await e.afterOwnMove(t);
    await e.afterEnemyMove(t);
    return true;
  }
  if (key === 'n-h-raimund') {
    const st = u.items.find((i) => def(i.id).traits.includes('Steed') && i.orient === 'ready');
    if (!st) return false;
    const k = await e.pickOption(p, `Raimund Aedroud: bônus igual ao nível dele (${e.level(u)}) em quê?`, ['ATK', 'CA', 'Perícia'], true, 'buff');
    if (k < 0) return false;
    st.orient = 'spent';
    const n = e.level(u);
    if (k === 0) u.temp.atk += n;
    else if (k === 1) u.temp.ac += n;
    else u.limited.push('n-h-rs:' + n);
    await e.emit({ t: 'orient', unit: u.uid });
    await say(e, u, `+${n} ${['ATK', 'CA', 'perícia'][k]}`);
    return true;
  }
  if (key === 'n-h-grihilga') {
    const qs = e.seats().filter((q) => e.s.players[q].deck.length);
    if (!qs.length) return false;
    u.limited.push(key);
    const tops = qs.map((q) => ({ q, c: e.s.players[q].deck[e.s.players[q].deck.length - 1] }));
    await e.say(`Grihilga revela: ${tops.map((x) => `${e.s.players[x.q].name}: ${e.name(x.c)}`).join('; ')}.`, p);
    const k = await e.pickOption(p, 'Grihilga: todas as cartas reveladas são...', ['Compradas', 'Descartadas'], false, 'grihilga');
    if (k === 1) {
      for (const x of tops) e.s.players[x.q].discard.push(e.s.players[x.q].deck.pop()!);
      await e.emit({ t: 'sync' });
    } else for (const x of tops) await e.drawCards(x.q, 1);
    return true;
  }
  return undefined;
}

// ------------------------------------------------------------------ itens

export function itemOrders(e: Engine, p: number, u: Unit, it: Item, io: (key: string, label: string) => void): void {
  if (it.id === H.blade && it.orient === 'ready' && e.meleeTargets(u).length) io('n-h-blade', 'gastar: golpe corpo a corpo +0');
  if (it.id === H.staff && !has(u, 'n-h-staff') && (u.scribed ?? []).length && foesWithin(e, u, 2).length) io('n-h-staff', 'teste de magia (CD 11) em um alvo por magia escrita, a até duas fileiras: falhou, sofre um ferimento');
  void p;
}

export async function item(e: Engine, p: number, u: Unit, it: Item, key: string): Promise<boolean | undefined> {
  if (key === 'n-h-blade') {
    if (it.orient !== 'ready' || !e.meleeTargets(u).length) return false;
    it.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
    await e.strike(u, { base: 0 });
    return true;
  }
  if (key === 'n-h-staff') {
    const x = (u.scribed ?? []).length;
    const pool = foesWithin(e, u, 2);
    if (!x || !pool.length) return false;
    u.limited.push(key);
    const alvos: Unit[] = [];
    while (alvos.length < Math.min(x, pool.length)) {
      const t = await e.pickUnit(p, pool.filter((c) => !alvos.includes(c)), `Staff of the Storm: alvo ${alvos.length + 1} de ${Math.min(x, pool.length)}`, 'enemyStrikeTarget', { actor: u.uid });
      if (!t) break;
      alvos.push(t);
    }
    for (const t of alvos) {
      if (!e.inPlay(t)) continue;
      if (!(await e.save(t, 11, 'Teste de magia (Staff of the Storm)'))) await e.applyWounds(t, 1, u);
    }
    return true;
  }
  return undefined;
}

// ------------------------------------------------------------------ Cear

/** React: uma vez por turno, depois que Cear mira um personagem preparado com um golpe corpo a corpo, o alvo testa medo (CD 16) ou fica gasto. */
export async function beforeStrike(e: Engine, a: Unit, t: Unit, ranged: boolean): Promise<void> {
  if (ranged || a.id !== H.cear || !e.canAct(a) || has(a, 'n-h-cear') || !e.isReady(t) || !e.isFoe(a.owner, t.owner)) return;
  const c = await e.askReact(a.owner, `${e.name(a)} mira ${e.name(t)}. Reagir?`, [{ label: 'Master Assassin Cear: o alvo testa medo (CD 16) ou fica gasto', unitUid: a.uid }]);
  if (c !== 0) return;
  a.limited.push('n-h-cear');
  if (!(await e.save(t, 16, 'Teste de medo (Cear)')) && e.inPlay(t) && !SN.firm(t) && t.orient === 'ready') await orient(e, t, 'spent');
}

// ------------------------------------------------------------------ IA

export function aiAbility(e: Engine, u: Unit, key: string): number | undefined {
  if (!key.startsWith('n-h-')) return undefined;
  const p = u.owner;
  switch (key) {
    case 'n-h-dawn':
      return aiFoes(e, u, 1).length ? 0.9 : -1;
    case 'n-h-sac': {
      // Só vale matar um Elfo de nível baixo quando há magia nas 5 cartas do topo.
      const top = e.s.players[p].deck.slice(-5);
      const cheap = e.units(p).some((x) => isElf(e, x) && !x.warlord && e.level(x) <= 1);
      return cheap && top.some((c) => e.isSpell(c.id)) ? 0.8 : -1;
    }
    case 'n-h-ricart':
      return 2.6;
    case 'n-h-niobe':
      return 1.0;
    case 'n-h-raimund':
      return e.meleeTargets(u).length && u.orient === 'ready' ? 1.6 : -1;
    case 'n-h-grihilga':
      return 0.7;
    case 'n-h-bhaine':
      return 1.1;
    case 'n-h-blade':
      return 1.9;
    case 'n-h-staff':
      return aiFoes(e, u, 2).length ? 1.8 : -1;
    case 'n-h-nass': {
      const mine = e.friendUnits(p).some((x) => x.wounds > 0 && e.dist(u, x) <= 2);
      return mine ? 1.8 : aiFoes(e, u, 2).length ? 1.3 : -1;
    }
    case 'n-h-ride':
      return 1.2;
    case 'n-h-rafkin': {
      // O oponente escolhe: conta com o personagem de menor nível dele.
      const lv = Math.min(...e.foeUnits(p).map((x) => e.level(x)));
      return e.units(p).some((x) => x !== u && x.orient === 'spent' && e.level(x) <= lv) ? 1.4 : -1;
    }
  }
  return 0.5;
}
