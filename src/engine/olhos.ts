// Beholders (traço Reaver), os olhos (Eyestalk) e o deck de The Chosen (Princess Alizeh): X167–X204.
// Chamado por novas.ts nos mesmos pontos do motor.

import * as SN from './senhores.ts';
import { CARDS, isFaction } from './cards.ts';
import type { CardDef } from './cards.ts';
import type { Card, Item, Unit } from './types.ts';
import type { Engine } from './engine.ts';

const def = (id: string): CardDef => CARDS[id];

export const O = {
  terror: 'TA01', sharn: 'X167', ithan: 'X168', bhaya: 'X169', horror: 'X171', condor: 'X172', destin: 'X173',
  will: 'X174', confusion: 'X175', disint: 'X176', sloth: 'X178', fear: 'X179', stone: 'X180', sleep: 'X181',
  alizeh: 'X184', altar: 'X185', scrambler: 'X186', mitrasz: 'X187', flavia: 'X188', sanai: 'X189', carr: 'X190', firam: 'X191', tam: 'X192',
  urshambi: 'X193', winti: 'X194', yil: 'X195', drums: 'X196', hole: 'X197', bardic: 'X198', counter: 'X199', exhaustion: 'X200',
  incentives: 'X201', thwarted: 'X202', meet: 'X203', burn: 'X204',
} as const;

/** Beholders que só equipam olhos. */
const ONLY_EYES: string[] = [O.terror, O.sharn, O.ithan, O.bhaya, O.horror, O.condor];
export const isEye = (id: string) => /^Eyestalk/.test(def(id).name);

const charges = (u: Unit) => (u.perm ?? []).filter((k) => k === 'charge').length;
const addCharge = (u: Unit, n = 1) => {
  u.perm = [...(u.perm ?? []), ...Array<string>(n).fill('charge')];
};
function removeCharges(u: Unit, n: number): void {
  for (let i = 0; i < n; i++) {
    const k = (u.perm ?? []).indexOf('charge');
    if (k >= 0) u.perm!.splice(k, 1);
  }
}

async function spend(e: Engine, u: Unit): Promise<void> {
  if (u.orient === 'ready') {
    u.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
  }
}
async function stun(e: Engine, u: Unit): Promise<void> {
  if (SN.firm(u)) return; // Stalwart
  if (!e.inPlay(u) || u.orient === 'stunned') return;
  u.orient = 'stunned';
  await e.emit({ t: 'orient', unit: u.uid });
}
const foes = (e: Engine, u: Unit, n: number) => e.foeUnits(u.owner).filter((x) => e.dist(u, x) <= n + (u.id === 'X168' ? 1 : 0) && !e.warded(x, u.owner));

/** Matar como custo (ou por alguém seu): dispara as reações de Servo (Redu Tam, Winti, Carr, Firam, Sanai). */
export async function payKill(e: Engine, v: Unit): Promise<void> {
  const p = v.owner;
  if (v.id === O.tam && !e.hasTrait(v, 'Daemon') && e.canAct(v)) {
    v.perm = [...(v.perm ?? []), 'trait:Daemon', 'planar'];
    v.permAtk = (v.permAtk ?? 0) + 5;
    v.permAc = (v.permAc ?? 0) + 6;
    v.permHp = (v.permHp ?? 0) + 1;
    if (!SN.woundsLocked(v)) v.wounds = 0;
    await e.emit({ t: 'ability', unit: v.uid, text: 'Vira Demônio!' });
    return;
  }
  const thrall = e.hasTrait(v, 'Thrall');
  if (v.id === O.winti && e.canAct(v) && e.rangedTargets(v).length) await e.strike(v, { ranged: true, base: 4 });
  const draws = v.id === O.carr && e.canAct(v);
  if (draws) v.banish = true;
  if (thrall) {
    for (const x of e.units(p)) {
      if (x === v || !e.canAct(x)) continue;
      if (x.id === O.firam) addCharge(x);
      if (x.id === O.sanai) addCharge(x);
      if (x.id === O.carr && e.pos(x).r > 0) await e.moveUnit(x, -1, p);
    }
  }
  v.limited.push('paid');
  if (e.inPlay(v)) await e.kill(v);
  if (draws) await e.drawCards(p, 1);
  await e.fixIllegal();
}

export function atkBonus(u: Unit): number {
  let v = 4 * u.limited.filter((k) => k === 'altar').length;
  if (u.id === O.firam && charges(u) >= 3) v += 3;
  return v;
}
export function acBonus(u: Unit): number {
  return u.id === O.firam && charges(u) >= 3 ? 3 : 0;
}
export function hpBonus(u: Unit): number {
  return u.id === O.firam && charges(u) >= 3 ? 1 : 0;
}
export function extraWounds(u: Unit): number {
  return u.id === O.firam && charges(u) >= 3 ? 1 : 0;
}

export function cannotEquip(u: Unit, itemId: string): boolean {
  return ONLY_EYES.includes(u.id) && !isEye(itemId);
}

/** B'haya na primeira fileira: ninguém põe em jogo personagens de nível 1 ou 2. */
export function blocksPlay(e: Engine, id: string): boolean {
  return def(id).level <= 2 && (['0', '1'] as const).some((p) => (e.s.players[+p].ranks[0] ?? []).some((x) => x.id === O.bhaya));
}

type Ab = (key: string, label: string) => void;

export function orders(e: Engine, p: number, u: Unit, ab: Ab): void {
  const lim = (k: string) => u.limited.includes(k);
  const mine = e.units(p);
  const ready = u.orient === 'ready';
  const { r } = e.pos(u);
  switch (u.id) {
    case O.alizeh:
      if (!lim('n-o-alizeh') && mine.some((x) => x.orient === 'spent' && e.hasTrait(x, 'Thrall'))) ab('n-o-alizeh', 'preparar um Servo');
      break;
    case O.altar:
      if (e.units(p).some((x) => x !== u && !x.warlord && !e.warded(x, p))) ab('n-o-altar', 'matar um personagem seu e ganhar Cargas igual ao nível dele');
      break;
    case O.scrambler:
      if (!lim('n-o-scrambler') && e.rangedTargets(u).length) ab('n-o-scrambler', 'golpe à distância +2');
      break;
    case O.mitrasz:
      if (!lim('n-o-mitrasz') && e.meleeTargets(u).length && mine.some((x) => x.orient === 'ready' && isFaction(def(x.id), 'chosen') && e.level(x) > e.level(u))) ab('n-o-mitrasz', 'gastar um The Chosen maior: golpe corpo a corpo');
      break;
    case O.sanai:
      if (u.limited.filter((k) => k === 'n-o-sanai-r').length < 2 && charges(u) >= 3 && mine.some((x) => x.orient !== 'ready' && isFaction(def(x.id), 'chosen'))) ab('n-o-sanai-r', 'tirar 3 Cargas: preparar um The Chosen');
      if (!lim('n-o-sanai-t') && e.units().some((x) => !x.warlord && !e.hasTrait(x, 'Thrall'))) ab('n-o-sanai-t', 'dar o traço Servo (Thrall)');
      break;
    case O.urshambi:
      if (!lim('n-o-urshambi') && e.units().some((x) => x !== u && !x.warlord && !e.warded(x, p))) ab('n-o-urshambi', 'matar um personagem: o próximo golpe contra os seus falha');
      break;
    case O.winti:
      if (ready && e.rangedTargets(u).length) ab('n-o-winti', 'golpe à distância +2');
      break;
    case O.yil:
      if (!lim('n-o-yil') && e.units().some((x) => x !== u && e.hasTrait(x, 'Thrall') && !e.warded(x, p))) ab('n-o-yil', 'matar um Servo: inimigos próximos −4 ATK e CA');
      break;
    case O.terror:
      if (!lim('n-o-terror') && e.s.players[p].hand.length && e.s.players[p].discard.some((c) => isEye(c.id))) ab('n-o-terror', 'descartar uma carta: um olho do descarte volta para a mão');
      break;
    case O.horror:
      if (ready && mine.some((x) => x.items.some((i) => isEye(i.id)))) ab('n-o-horror', 'recolher um olho para a mão');
      break;
  }
  void r;
}

export function itemOrders(e: Engine, _p: number, u: Unit, it: Item, io: (key: string, label: string) => void): void {
  const ir = it.orient === 'ready';
  switch (it.id) {
    case O.confusion:
      if (ir && foes(e, u, 9).some((x) => e.isReady(x) && e.level(x) < e.level(u))) io('n-o-confusion', 'teste de magia (CD 16) ou gasto');
      break;
    case O.disint:
      if (ir && e.rangedTargets(u).length) io('n-o-disint', 'raio: golpe à distância +5');
      if (ir && foes(e, u, 2).some((x) => x.items.length)) io('n-o-disint-item', 'desintegrar um item (CD 14)');
      break;
    case O.sloth:
      if (ir && foes(e, u, 9).some((x) => e.strikes(x) > 1)) io('n-o-sloth', 'o alvo perde o último golpe');
      break;
    case O.fear:
      if (ir && foes(e, u, 2).length) io('n-o-fear', 'teste de magia (CD 14) ou recua');
      break;
    case O.stone:
      // Spend Order: gasta o personagem; o olho não gira.
      if (u.orient === 'ready' && foes(e, u, 2).length) io('n-o-stone', 'petrificar: CD 17 ou 2 ferimentos (gasta o personagem)');
      break;
    case O.sleep:
      if (ir && foes(e, u, 2).some((x) => x.orient !== 'stunned')) io('n-o-sleep', 'sono: CD 16 ou atordoado');
      break;
    case O.drums:
      if (ir && foes(e, u, 9).length) io('n-o-drums', 'pânico (gasta os tambores): CD 10, o alvo recua');
      // Spend Order: gasta o personagem, não os tambores.
      if (u.orient === 'ready' && foes(e, u, 9).length) io('n-o-drums-s', 'pânico (gasta o personagem): CD 20, o alvo recua e fica gasto');
      break;
    case O.hole:
      if (ir) io('n-o-hole', 'mover até duas fileiras');
      if (!u.limited.includes('n-o-hole-draw') && u.items.length && e.s.players[u.owner].deck.length) io('n-o-hole-draw', 'descartar um item: comprar uma carta');
      break;
  }
}

export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  const mine = e.units(p);
  const pl = e.s.players[p];
  switch (key) {
    case 'n-o-alizeh': {
      const t = await e.pickUnit(p, e.friendUnits(p).filter((x) => x.orient === 'spent' && e.hasTrait(x, 'Thrall')), 'Alizeh: qual Servo se prepara?', 'ready', { cancel: true, auto: true });
      if (!t) return false;
      u.limited.push('n-o-alizeh');
      t.orient = 'ready';
      await e.emit({ t: 'orient', unit: t.uid });
      return true;
    }
    case 'n-o-altar': {
      const t = await e.pickUnit(p, e.units(p).filter((x) => x !== u && !x.warlord && !e.warded(x, p)), "Yeg-Igryll's Altar: qual personagem seu morre?", 'generic', { cancel: true });
      if (!t) return false;
      addCharge(u, e.level(t));
      await payKill(e, t);
      return true;
    }
    case 'n-o-scrambler': {
      const c = u.orient === 'ready' ? await e.pickOption(p, 'Wailing Scrambler: gastar para um ferimento a mais?', ['Gastar (+1 ferimento)', 'Não gastar'], true, 'mode') : 1;
      if (c < 0) return false;
      u.limited.push('n-o-scrambler');
      if (c === 0) await spend(e, u);
      await e.strike(u, { ranged: true, base: 2, extra: c === 0 ? 1 : 0 });
      return true;
    }
    case 'n-o-mitrasz': {
      const t = await e.pickUnit(p, mine.filter((x) => x.orient === 'ready' && isFaction(def(x.id), 'chosen') && e.level(x) > e.level(u)), 'Mitrasz: quem fica gasto?', 'spendCost', { cancel: true, auto: true });
      if (!t) return false;
      u.limited.push('n-o-mitrasz');
      await (SN.firm(t) ? null : spend(e, t));
      await e.strike(u, {});
      return true;
    }
    case 'n-o-sanai-r': {
      const t = await e.pickUnit(p, e.friendUnits(p).filter((x) => x.orient !== 'ready' && isFaction(def(x.id), 'chosen')), 'Sanai: quem se prepara?', 'ready', { cancel: true, auto: true });
      if (!t) return false;
      u.limited.push('n-o-sanai-r');
      removeCharges(u, 3);
      t.orient = 'ready';
      await e.emit({ t: 'orient', unit: t.uid });
      return true;
    }
    case 'n-o-sanai-t': {
      const t = await e.pickUnit(p, e.units().filter((x) => !x.warlord && !e.hasTrait(x, 'Thrall')), 'Sanai: quem vira Servo?', 'buff', { cancel: true });
      if (!t) return false;
      u.limited.push('n-o-sanai-t');
      t.perm = [...(t.perm ?? []), 'trait:Thrall'];
      await e.emit({ t: 'ability', unit: t.uid, text: 'Agora é Servo' });
      return true;
    }
    case 'n-o-urshambi': {
      const t = await e.pickUnit(p, e.units().filter((x) => x !== u && !x.warlord && !e.warded(x, p)), 'Urshambi: quem morre?', 'generic', { cancel: true });
      if (!t) return false;
      u.limited.push('n-o-urshambi', 'critfail');
      await payKill(e, t);
      return true;
    }
    case 'n-o-winti':
      await spend(e, u);
      await e.strike(u, { ranged: true, base: 2 });
      return true;
    case 'n-o-yil': {
      const t = await e.pickUnit(p, e.units().filter((x) => x !== u && e.hasTrait(x, 'Thrall') && !e.warded(x, p)), 'Yil-Grayl: qual Servo morre?', 'generic', { cancel: true });
      if (!t) return false;
      u.limited.push('n-o-yil');
      await payKill(e, t);
      if (!e.inPlay(u)) return true;
      for (const x of foes(e, u, 1)) {
        x.temp.atk -= 4;
        x.temp.ac -= 4;
        await e.emit({ t: 'ability', unit: x.uid, text: '−4 ATK e CA' });
      }
      return true;
    }
    case 'n-o-terror': {
      const h = await e.pickOption(p, 'Terror from the Abyss: qual carta da mão descartar?', pl.hand.map((c) => e.name(c)), true, 'discard');
      if (h < 0) return false;
      const olhos = pl.discard.filter((c) => isEye(c.id));
      const k = await e.pickOption(p, 'Terror from the Abyss: qual olho volta para a mão?', olhos.map((c) => e.name(c)), true, 'fromDiscard');
      if (k < 0) return false;
      u.limited.push('n-o-terror');
      const olho = olhos[k];
      pl.discard.splice(pl.discard.indexOf(olho), 1);
      pl.discard.push(...pl.hand.splice(h, 1));
      pl.hand.push(olho);
      await e.emit({ t: 'sync' });
      return true;
    }
    case 'n-o-horror': {
      const list = mine.flatMap((x) => x.items.filter((i) => isEye(i.id)).map((i) => ({ x, i })));
      const k = await e.pickOption(p, 'Horror of Merrick: qual olho volta para a mão?', list.map(({ x, i }) => `${e.name(i)} (${e.name(x)})`), true, 'search');
      if (k < 0) return false;
      await spend(e, u);
      const { x, i } = list[k];
      x.items.splice(x.items.indexOf(i), 1);
      pl.hand.push({ uid: i.uid, id: i.id });
      await e.emit({ t: 'sync' });
      return true;
    }
  }
  return undefined;
}

export async function item(e: Engine, p: number, u: Unit, it: Item, key: string): Promise<boolean | undefined> {
  const use = async (spendIt = true) => {
    if (spendIt) it.orient = 'spent';
    // Destin: depois de usar a ação de um olho, o olho é descartado.
    if (u.id === O.destin && isEye(it.id) && u.items.includes(it)) {
      u.items.splice(u.items.indexOf(it), 1);
      e.discardItem(u.owner, it);
    }
    await e.emit({ t: 'sync' });
  };
  const pick = (c: Unit[], prompt: string) => e.pickUnit(p, c, prompt, 'strike', { cancel: true, actor: u.uid });
  const saveOr = async (t: Unit, dc: number, label: string, fail: () => Promise<unknown>, spendIt = true) => {
    await use(spendIt);
    if (!e.inPlay(t) || (await e.auraOfProtection(t, p, u))) return;
    if (!(await e.save(t, dc, label)) && e.inPlay(t)) await fail();
  };
  switch (key) {
    case 'n-o-confusion': {
      const t = await pick(foes(e, u, 9).filter((x) => e.isReady(x) && e.level(x) < e.level(u)), 'Olho da Confusão: alvo');
      if (!t) return false;
      await saveOr(t, 16, 'Teste de magia (Eyestalk of Confusion)', () => (SN.firm(t) ? Promise.resolve() : spend(e, t)));
      return true;
    }
    case 'n-o-disint': {
      const t = await pick(e.rangedTargets(u), 'Olho da Desintegração: alvo');
      if (!t) return false;
      await use();
      // Armaduras e Elmos não contam na CA contra este golpe.
      const armor = t.items.filter((i) => ['Armor', 'Helm'].some((x) => def(i.id).traits.includes(x))).reduce((s, i) => s + def(i.id).ac, 0);
      if (armor) t.limited.push('hack:' + armor);
      await e.strike(u, { ranged: true, base: 5, target: t, spell: true });
      if (armor) t.limited.splice(t.limited.indexOf('hack:' + armor), 1);
      return true;
    }
    case 'n-o-disint-item': {
      const t = await pick(foes(e, u, 2).filter((x) => x.items.length && x.id !== 'X168'), 'Desintegrar item de quem?');
      if (!t) return false;
      await saveOr(t, 14, 'Teste de magia (Eyestalk of Disintegration)', async () => {
        const k = t.items.length > 1 ? await e.pickOption(p, 'Qual item?', t.items.map((i) => e.name(i)), false, 'enemyItem') : 0;
        const x = t.items[Math.max(0, k)];
        t.items.splice(t.items.indexOf(x), 1);
        e.discardItem(t.owner, x);
        await e.emit({ t: 'sync' });
      });
      return true;
    }
    case 'n-o-sloth': {
      const t = await pick(foes(e, u, 9).filter((x) => e.strikes(x) > 1), 'Olho da Preguiça: alvo');
      if (!t) return false;
      await use();
      t.limited.push('sloth');
      await e.emit({ t: 'ability', unit: t.uid, text: 'Perde um golpe' });
      return true;
    }
    case 'n-o-fear': {
      const t = await pick(foes(e, u, 2), 'Olho do Medo: alvo');
      if (!t) return false;
      await saveOr(t, 14, 'Teste de magia (Eyestalk of Fear)', () => e.moveUnit(t, 1, p));
      return true;
    }
    case 'n-o-stone': {
      const t = await pick(foes(e, u, 2), 'Olho da Pedra: alvo');
      if (!t) return false;
      await spend(e, u);
      await saveOr(t, 17, 'Teste de magia (Eyestalk of Stoneflesh)', () => e.applyWounds(t, 2, u), false);
      return true;
    }
    case 'n-o-sleep': {
      const t = await pick(foes(e, u, 2).filter((x) => x.orient !== 'stunned'), 'Olho do Sono: alvo');
      if (!t) return false;
      await saveOr(t, 16, 'Teste de magia (Eyestalk of Sleep)', () => stun(e, t));
      return true;
    }
    case 'n-o-drums':
    case 'n-o-drums-s': {
      const t = await pick(foes(e, u, 9), 'Drums of Panic: alvo');
      if (!t) return false;
      // Ordem: gasta os tambores (CD 10). Ordem de Gasto: gasta o personagem, os tambores não giram (CD 20).
      const strong = key === 'n-o-drums-s';
      if (strong) await spend(e, u);
      await saveOr(t, strong ? 20 : 10, 'Teste de medo (Drums of Panic)', async () => {
        await e.moveUnit(t, 1, p);
        if (strong && e.inPlay(t)) await (SN.firm(t) ? null : spend(e, t));
      }, !strong);
      return true;
    }
    case 'n-o-hole-draw': {
      const k = await e.pickOption(p, 'Portable Hole: qual item descartar?', u.items.map((i) => e.name(i)), true, 'cloudDiscard');
      if (k < 0 || !u.items[k]) return false;
      u.limited.push('n-o-hole-draw');
      const x = u.items[k];
      u.items.splice(k, 1);
      e.discardItem(u.owner, x);
      await e.emit({ t: 'sync' });
      if (await e.curseOfGreed(u)) return true;
      await e.drawCards(p, 1);
      return true;
    }
    case 'n-o-hole': {
      const { r } = e.pos(u);
      const opts = [-2, -1, 1, 2].filter((d) => r + d >= 0);
      const k = await e.pickOption(p, 'Portable Hole: mover quanto?', opts.map((d) => (d < 0 ? `Avançar ${-d}` : `Recuar ${d}`)), true, 'maneuver');
      if (k < 0) return false;
      await use();
      await e.moveUnit(u, opts[k], p);
      return true;
    }
  }
  return undefined;
}

/** Alizeh: Servo morto pelo oponente dispara as mesmas reações como se fosse custo seu. */
export async function afterDeath(e: Engine, u: Unit): Promise<void> {
  if (u.limited.includes('paid') || u.owner === e.s.active || !e.hasTrait(u, 'Thrall')) return;
  if (!e.units(u.owner).some((x) => x.id === O.alizeh)) return;
  for (const x of e.units(u.owner)) {
    if (!e.canAct(x)) continue;
    if (x.id === O.firam || x.id === O.sanai) addCharge(x);
    if (x.id === O.carr && e.pos(x).r > 0) await e.moveUnit(x, -1, u.owner);
  }
}

/** Urshambi, Reação: depois de uma falha crítica num golpe corpo a corpo a até 2 fileiras (3 com Warlord Mercenário), golpeia quem falhou. */
export async function afterCritFail(e: Engine, a: Unit): Promise<void> {
  for (const u of e.units().filter((x) => x.id === O.urshambi && x !== a)) {
    if (!e.inPlay(a) || !e.canAct(u) || u.limited.includes('n-o-urshambi-r')) continue;
    const wl = e.units(u.owner).find((x) => x.warlord);
    const reach = wl && isFaction(def(wl.id), 'mercenary') ? 3 : 2;
    if (e.dist(u, a) > reach) continue;
    const c = await e.askReact(u.owner, `${e.name(a)} teve falha crítica. Reagir?`, [{ label: 'Urshambi: golpe corpo a corpo nele', unitUid: u.uid }]);
    if (c !== 0) continue;
    u.limited.push('n-o-urshambi-r');
    await e.strike(u, { target: a });
  }
}

export async function onEnter(e: Engine, nu: Unit): Promise<void> {
  // Terror from the Abyss: entra em jogo com um olho do baralho, à escolha do dono
  if (nu.id === O.terror) {
    const pl = e.s.players[nu.owner];
    const olhos = [...new Map(pl.deck.filter((c) => isEye(c.id)).map((c) => [c.id, c])).values()];
    if (!olhos.length || !e.inPlay(nu)) return;
    const k = await e.pickOption(nu.owner, 'Terror from the Abyss: qual olho ele traz do baralho?', olhos.map((c) => e.name(c)), false, 'search');
    const c = olhos[Math.max(0, k)];
    pl.deck.splice(pl.deck.indexOf(c), 1);
    e.shuffle(pl.deck);
    nu.items.push({ uid: c.uid, id: c.id, orient: 'ready' });
    await e.emit({ t: 'equip', player: nu.owner, uid: c.uid, id: c.id, unit: nu.uid });
    return;
  }
  if (nu.id !== O.flavia) return;
  const p = nu.owner;
  const cs = e.foes(p).flatMap((q) => e.s.players[q].discard).filter((c) => def(c.id).type === 'character' && !def(c.id).warlord && def(c.id).level < e.level(nu));
  if (!cs.length) return;
  const k = await e.pickOption(p, 'Mistress Flavia: qual morto do oponente passa a servir você?', [...cs.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), 'Nenhum'], false, 'fromDiscard');
  if (k < 0 || k >= cs.length) return;
  const c = cs[k];
  const opp = e.s.players[e.foes(p).find((q) => e.s.players[q].discard.includes(c)) ?? e.foes(p)[0]];
  opp.discard.splice(opp.discard.indexOf(c), 1);
  const pl = e.s.players[p];
  const r = (def(c.id).entersAs ?? def(c.id).level) - 1;
  while (pl.ranks.length <= r) pl.ranks.push([]);
  const slot = await e.pickSlot(p, p, r);
  const x = await e.putIntoPlay(p, c, r, Math.max(0, slot), true);
  x.perm = [...(x.perm ?? []), 'trait:Thrall'];
}

/** Antes do golpe: true cancela. */
export async function beforeStrike(e: Engine, a: Unit, t: Unit, ranged: boolean): Promise<boolean> {
  // Urshambi: o próximo golpe contra o seu exército é falha crítica.
  const ur = e.isFoe(t.owner, a.owner) ? e.units(t.owner).find((x) => x.limited.includes('critfail')) : undefined;
  if (ur) {
    ur.limited.splice(ur.limited.indexOf('critfail'), 1);
    await e.emit({ t: 'ability', unit: a.uid, text: 'Falha crítica!' });
    return true;
  }
  // Olho do Medo: o atacante faz teste de magia (CD 20) ou o golpe falha.
  const fear = !ranged && e.isFoe(t.owner, a.owner) && e.canAct(t) ? t.items.find((i) => i.id === O.fear && i.orient === 'ready') : undefined;
  if (fear) {
    const c = await e.askReact(t.owner, `${e.name(a)} mira ${e.name(t)}. Reagir?`, [{ label: 'Eyestalk of Fear: teste de magia (CD 20) ou o golpe falha', unitUid: t.uid }]);
    if (c === 0) {
      fear.orient = 'spent';
      if (!(await e.save(a, 20, 'Teste de magia (Eyestalk of Fear)'))) return true;
    }
  }
  // Altar de Yeg-Igryll: tirar uma Carga dá +4 ATK neste golpe.
  if (!ranged) {
    const al = e.units(a.owner).find((x) => x.id === O.altar && charges(x) > 0 && e.canAct(x));
    if (al) {
      const c = await e.askReact(a.owner, `${e.name(a)} vai golpear. Reagir?`, [{ label: `Altar (${charges(al)} Cargas): +4 ATK neste golpe`, unitUid: al.uid }]);
      if (c === 0) {
        removeCharges(al, 1);
        a.limited.push('altar');
      }
    }
  }
  return false;
}

export function endStrike(a: Unit): void {
  // 'altar-nr' = os ferimentos deste golpe não podem ser reduzidos (lido em resto.noReduce, depois desta chamada).
  const old = a.limited.indexOf('altar-nr');
  if (old >= 0) a.limited.splice(old, 1);
  const k = a.limited.indexOf('altar');
  if (k >= 0) {
    a.limited.splice(k, 1);
    a.limited.push('altar-nr');
  }
}

export async function afterWounded(e: Engine, t: Unit): Promise<void> {
  // Beholders que só usam olhos: ferido, descarta um olho ao acaso.
  if (!ONLY_EYES.includes(t.id) || t.id === O.ithan || !e.inPlay(t)) return;
  const eyes = t.items.filter((i) => isEye(i.id));
  if (!eyes.length) return;
  const x = eyes[e.d20() % eyes.length];
  t.items.splice(t.items.indexOf(x), 1);
  e.discardItem(t.owner, x);
  await e.emit({ t: 'sync' });
}

export function beforeDeath(u: Unit): void {
  // Mistress Flavia sai do jogo.
  if (u.id === O.flavia) u.banish = true;
}

/**
 * Princess Alizeh: quando um inimigo mata um Servo seu (qualquer personagem com o traço Servo/Thrall),
 * os seus personagens podem usar as Reações impressas "Antes de ser morto como pagamento de uma ação"
 * como se o Servo tivesse morrido como pagamento.
 * Isso vale para QUALQUER personagem com o traço Thrall que tenha essa reação impressa.
 */
export async function alizehBefore(e: Engine, t: Unit, n: number, src: Unit | null): Promise<number> {
  if (!src || src.owner === t.owner || !e.hasTrait(t, 'Thrall') || t.wounds + n < e.hp(t) || t.limited.includes('paid')) return n;
  const al = e.units(t.owner).find((x) => x.id === O.alizeh && e.canAct(x));
  if (!al) return n;

  // Verifica se o Servo que vai morrer tem uma reação "Antes de ser morto como pagamento"
  // As reações conhecidas são baseadas no ID do personagem (texto impresso na carta).
  const defT = def(t.id);
  const text = defT.text;

  // Redu Tam (X192): vira Demônio e não morre
  if (t.id === O.tam && !e.hasTrait(t, 'Daemon') && e.canAct(t) && text.includes('killed as part of an action') && text.includes('Daemon')) {
    const c = await e.askReact(t.owner, `${e.name(t)} vai morrer. Reagir?`, [{ label: 'Alizeh: Redu Tam reage como se morresse como pagamento (vira Demônio e não morre)', unitUid: al.uid }]);
    if (c === 0) {
      t.perm = [...(t.perm ?? []), 'trait:Daemon', 'planar'];
      t.permAtk = (t.permAtk ?? 0) + 5;
      t.permAc = (t.permAc ?? 0) + 6;
      t.permHp = (t.permHp ?? 0) + 1;
      if (!SN.woundsLocked(t)) t.wounds = 0;
      await e.emit({ t: 'ability', unit: t.uid, text: 'Vira Demônio!' });
      return 0;
    }
  }

  // Winti (X194): golpe à distância +4
  if (t.id === O.winti && e.canAct(t) && e.rangedTargets(t).length && text.includes('killed as part of an action') && text.includes('ranged strike')) {
    const c = await e.askReact(t.owner, `${e.name(t)} vai morrer. Reagir?`, [{ label: 'Alizeh: Winti reage como se morresse como pagamento (golpe à distância +4)', unitUid: al.uid }]);
    if (c === 0) {
      await e.strike(t, { ranged: true, base: 4 });
      if (!e.inPlay(t)) return 0;
    }
  }

  // Qualquer outro Thrall com reação "Before ... killed as part of an action's payment"
  // Se não for Tam nem Winti, marcamos para afterDeath processar (Carr, Firam, Sanai, etc.)
  // mas também permitimos que o jogador escolha se há outras reações genéricas.
  if (t.id !== O.tam && t.id !== O.winti && text.includes('killed as part of an action')) {
    const c = await e.askReact(t.owner, `${e.name(t)} vai morrer. Reagir?`, [{ label: `Alizeh: ${e.name(t)} reage como se morresse como pagamento`, unitUid: al.uid }]);
    if (c === 0) {
      // O jogador escolheu reagir - marcamos para afterDeath processar efeitos pós-morte
      t.limited.push('alizeh');
      return n;
    }
  }

  // Carr: removido do jogo depois de morrer; compra uma carta (em afterDeath).
  if (t.id === O.carr && e.canAct(t)) t.banish = true;
  // Para os demais (Firam, Sanai, etc.), marcamos para afterDeath
  t.limited.push('alizeh');
  return n;
}

/** Olho da Vontade: aumenta a CD de um teste feito por um personagem a até 3 fileiras. */
export async function saveDc(e: Engine, x: Unit): Promise<number> {
  const holder = e.foeUnits(x.owner).find((h) => e.canAct(h) && e.dist(h, x) <= 3 && h.items.some((i) => i.id === O.will && i.orient === 'ready'));
  if (!holder) return 0;
  const bonus = 2 * holder.items.filter((i) => isEye(i.id)).length;
  const c = await e.askReact(holder.owner, `${e.name(x)} vai fazer um teste. Reagir?`, [{ label: `Eyestalk of Will: +${bonus} na CD`, unitUid: holder.uid }]);
  if (c !== 0) return 0;
  holder.items.find((i) => i.id === O.will)!.orient = 'spent';
  return bonus;
}

/** Reações a uma ação do oponente (Counterspell, Exhaustion, Thwarted). true = a ação é cancelada. */
export async function counterAction(e: Engine, p: number, u: Unit, card: Card): Promise<boolean> {
  for (const q of e.foes(p)) {
  const hand = e.s.players[q].hand;
  if (!e.inPlay(u)) return false;
  const spent = u.orient !== 'ready';
  const cs = hand.find((c) => c.id === O.counter);
  if (cs && e.isSpell(card.id)) {
    const who = e.units(q).filter((x) => e.canPerform(x, O.counter));
    const c = who.length ? await e.askReact(q, `${e.name(u)} lança ${e.name(card)}. Reagir?`, who.map((x) => ({ label: `Counterspell (${e.name(x)})`, cardUid: cs.uid, unitUid: x.uid }))) : -1;
    if (c >= 0) {
      let ok = false;
      await e.withActionCard(q, who[c], cs, async () => {
        ok = await e.save(who[c], 3 + e.skill(u), 'Teste de magia (Counterspell)');
      });
      if (ok) {
        await spend(e, u);
        return true;
      }
    }
  }
  for (const id of [O.thwarted, O.exhaustion]) {
    const cd = hand.find((c) => c.id === id);
    if (!cd) continue;
    const who = e.units(q).filter((x) => x.orient === 'ready' && e.canPerform(x, id) && (id !== O.thwarted || e.level(u) <= e.level(x)));
    if (!who.length) continue;
    const label = spent ? 'cancelar a ação' : `gastar ${e.name(u)}`;
    const c = await e.askReact(q, `${e.name(u)} usa ${e.name(card)}. Reagir?`, who.map((x) => ({ label: `${def(id).name} (${e.name(x)} fica gasto): ${label}`, cardUid: cd.uid, unitUid: x.uid })));
    if (c < 0) continue;
    await e.withActionCard(q, who[c], cd, async () => {
      await spend(e, who[c]);
      if (!spent) await spend(e, u);
    });
    return spent;
  }
  // Disperse (X410): Reação de Gasto - depois que oponente paga custo de ação: teste de vontade CD 10 + perícia ou ação cancelada.
  const disperse = hand.find((c) => c.id === 'X410' && e.canPerform(u, 'X410'));
  if (disperse && e.canAct(u)) {
    const c = await e.askReact(q, `${e.name(u)} usa ${e.name(card)}. Reagir?`, [{ label: `Disperse (${e.name(u)}): teste de vontade CD ${10 + e.skill(u)} para cancelar`, cardUid: disperse.uid, unitUid: u.uid }]);
    if (c === 0) {
      const dc = 10 + e.skill(u);
      const n = e.d20();
      const b = e.skill(u);
      const ok = n !== 1 && (n === 20 || n + b >= dc);
      await e.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: dc, label: 'Teste de vontade (Disperse)', ok });
      if (!ok) {
        await e.withActionCard(q, u, disperse, async () => {
          await spend(e, u);
        });
        return true;
      }
    }
  }
  }
  return false;
}

interface Act {
  usable: (e: Engine, u: Unit) => boolean;
  run: (e: Engine, p: number, u: Unit, card: Card) => Promise<boolean>;
  ai?: (e: Engine, u: Unit) => number;
}

export const ACTS: Record<string, Act> = {
  [O.meet]: {
    usable: () => true,
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        if (await e.curseOfGreed(u)) return;
        // "Each player may draw": o oponente escolhe.
        for (const q of e.foes(p)) if (e.s.players[q].deck.length) {
          const c = await e.pickOption(q, 'Meet at the Inn!: você pode comprar uma carta.', ['Comprar', 'Não comprar'], false, 'inn');
          if (c === 0) await e.drawCards(q, 1);
        }
        await e.drawCards(p, 2);
      });
      return true;
    },
    ai: () => 1.4,
  },
  [O.bardic]: {
    usable: (e, u) => e.hasTrait(u, 'Bard') && e.s.players[u.owner].deck.length > 0,
    run: async (e, p, u, card) => {
      const k = await e.pickOption(p, 'Bardic Knowledge: quantas cartas olhar? (teste CD 10 + número)', ['1', '2', '3', '4', '5'], true, 'search');
      if (k < 0) return false;
      await e.withActionCard(p, u, card, async () => {
        if (!(await e.save(u, 11 + k, 'Teste de perícia (Bardic Knowledge)'))) return;
        const pl = e.s.players[p];
        const top = pl.deck.splice(0, e.noFetch(p) ? 0 : k + 1);
        if (!top.length) return;
        const c = await e.pickOption(p, 'Qual vai para a mão?', top.map((x) => e.name(x)), false, 'search');
        pl.hand.push(...top.splice(Math.max(0, c), 1));
        pl.deck.unshift(...top);
        await e.emit({ t: 'sync' });
      });
      return true;
    },
    ai: () => 0.9,
  },
  [O.incentives]: {
    usable: (e, u) => u.orient === 'ready' && e.units(u.owner).some((x) => e.canAct(x) && e.meleeTargets(x).length > 0),
    run: async (e, p, u, card) => {
      const cands = () => e.units(p).filter((x) => e.canAct(x) && e.meleeTargets(x).length > 0);
      const first = await e.pickUnit(p, cands(), 'Incentives: quem golpeia primeiro?', 'buff', { cancel: true });
      if (!first) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const done: Unit[] = [];
        for (let x: Unit | null = first; x && done.length < 2; ) {
          done.push(x);
          const hurt = (await e.pickOption(p, `Ferir ${e.name(x)} para +5 ATK?`, ['Ferir (+5 ATK)', 'Não ferir'], false, 'mode')) === 0;
          if (hurt) {
            x.temp.atk += 5;
            await e.applyWounds(x, 1, null);
          }
          if (e.inPlay(x) && e.meleeTargets(x).length) await e.strike(x, {});
          if (hurt && e.inPlay(x)) x.temp.atk -= 5;
          const rest = cands().filter((y) => !done.includes(y));
          x = done.length < 2 && rest.length ? await e.pickUnit(p, rest, 'Incentives: segundo golpeador', 'buff', { skip: 'Parar' }) : null;
        }
      });
      return true;
    },
    ai: () => 1.2,
  },
};

/**
 * Altar na IA (as 3 IAs usam): o objetivo é a Reação de morte de quem é sacrificado (paga como custo de ação),
 * não só a Carga. Só vale com: Redu Tam (vira Demônio sem morrer), Winti (golpe +4 grátis), Redu Carr (compra carta)
 * ou Servo (Thrall) com Firam/Sanai/Carr em jogo para receber Carga ou avançar. Fora disso a IA não sacrifica.
 */
function altarValue(e: Engine, x: Unit): number {
  const me = x.owner;
  if (!e.canAct(x)) return 0;
  if (x.id === O.tam && !e.hasTrait(x, 'Daemon')) return 10;
  if (x.id === O.winti && e.rangedTargets(x).length) return 6;
  if (x.id === O.carr) return 5;
  // Reações de Morte comuns (disparam também quando o personagem é pago como custo; ver Engine.kill / NV.beforeDeath)
  const nm = CARDS[x.id]?.name;
  const ranged = e.rangedTargets(x).length > 0;
  const melee = e.meleeTargets(x).length > 0;
  if (nm === 'Hungry Dead' && (x.perm ?? []).some((k) => k === 'charge')) return 9; // volta a jogo: dá para repetir
  if (nm === 'Eirlas' && ranged) return 6;
  if ((nm === 'Brakil' && ranged) || (nm === 'Gush' && melee)) return 5;
  if (nm === 'Llyr Militia' && x.orient === 'ready') return 5;
  if (nm === 'Undead Sahuagin' && e.foeUnits(me).some((t) => e.dist(x, t) <= 1)) return 3; // Veneno nos inimigos a uma fileira
  if (nm === 'Sken' && e.meleeTargets(x).some((t) => t.orient === 'spent')) return 4;
  if (nm === 'Corpse Crowd' && e.adjacent(x).some((y) => y.id === x.id)) return 4;
  if (e.hasTrait(x, 'Thrall') && e.units(me).some((y) => y !== x && e.canAct(y) && (y.id === O.firam || y.id === O.sanai || (y.id === O.carr && e.pos(y).r > 0)))) return 3;
  return 0;
}

export function altarVictims(e: Engine, al: Unit): Unit[] {
  if (charges(al) >= 4) return [];
  const me = al.owner;
  const mine = e.units(me);
  const cands = mine.filter((x) => x !== al && !x.warlord && !e.warded(x, me));
  // quem morre de verdade só é sacrificado com exército folgado; o Tam não morre
  return cands.filter((x) => altarValue(e, x) >= (mine.length >= 4 ? 3 : 10));
}

/** A melhor das vítimas (maior valor da Reação de morte). */
export function altarPick(e: Engine, al: Unit, uids: number[]): number | undefined {
  const vs = altarVictims(e, al).filter((x) => uids.includes(x.uid));
  if (!vs.length) return undefined;
  return vs.reduce((a, b) => (altarValue(e, b) > altarValue(e, a) ? b : a)).uid;
}

export function aiAbility(e: Engine, u: Unit, key: string): number | undefined {
  switch (key) {
    case 'n-o-alizeh':
    case 'n-o-sanai-r':
      return 1.8;
    case 'n-o-scrambler':
    case 'n-o-winti':
    case 'n-o-mitrasz':
      return 1.3;
    case 'n-o-altar':
      return altarVictims(e, u).length ? 1.1 : -0.8;
    case 'n-o-urshambi':
    case 'n-o-terror':
      return 0.5;
    case 'n-o-horror':
      return -0.8;
    case 'n-o-sanai-t':
      return -0.4;
    case 'n-o-yil':
      return e.foeUnits(u.owner).some((x) => e.dist(u, x) <= 1) ? 0.2 : -1;
    case 'n-o-confusion':
    case 'n-o-sleep':
    case 'n-o-stone':
    case 'n-o-disint':
      return 1.5;
    case 'n-o-fear':
    case 'n-o-sloth':
    case 'n-o-drums':
    case 'n-o-drums-s':
    case 'n-o-disint-item':
      return 0.7;
    case 'n-o-hole':
      return e.pos(u).r > 0 && !e.meleeTargets(u).length ? 0.5 : -0.5;
    case 'n-o-hole-draw':
      return -0.8;
  }
  return undefined;
}
