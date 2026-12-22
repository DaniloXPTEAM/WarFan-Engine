// Efeitos dos Warlords Necromantes: Coreos Bodach, Thekem Netheryn, Rustiq Umbala, Tazian Dythanus, Feyd Rowan (Ramos Élficos) e Menhetiri (Guildas Mercenárias): X257–X262.
// Texto oficial de cada carta no comentário. Chaves de ordem: 'n-e-…'.

import { CARDS, isFaction } from './cards.ts';
import type { CardDef } from './cards.ts';
import type { Card, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as NV from './novas.ts';

const def = (id: string): CardDef => CARDS[id];

export const E = { coreos: 'X257', thekem: 'X258', rustiq: 'X259', tazian: 'X260', feyd: 'X261', menhetiri: 'X262' } as const;

const has = (u: Unit, k: string) => u.limited.includes(k);

/** Elfo = facção Ramos Élficos ou traço Elf (mesma regra de resto.ts). */
const isElfCard = (id: string) => def(id).type === 'character' && (isFaction(def(id), 'elves') || def(id).traits.includes('Elf'));
const isElf = (e: Engine, x: Unit) => isFaction(def(x.id), 'elves') || e.hasTrait(x, 'Elf');
const chars = (cs: Card[]) => cs.filter((c) => def(c.id).type === 'character' && !def(c.id).warlord);
const byLevelDesc = (cs: Card[]) => [...cs].sort((a, b) => def(b.id).level - def(a.id).level);
const lvlOf = (c: Card) => def(c.id).level;

// ------------------------------------------------------------------ Coreos Bodach
// "Ordem: uma vez por turno, mate um Morto-vivo do seu exército: o seu próximo golpe corpo a corpo é um Sucesso Crítico."

/** Mortos-vivos do exército que podem morrer pela ordem (nunca o próprio Warlord: o jogo acabaria). */
const coreosVictims = (e: Engine, u: Unit): Unit[] => e.units(u.owner).filter((x) => x !== u && !x.warlord && e.hasTrait(x, 'Undead'));

/** Mortos-vivos cuja morte já dá algo (Reação de Morte): a IA gosta de gastá-los. */
const DEATH_USEFUL = ['054', 'X160', 'X075', 'X151', '071'];

/** Custo (para a IA) de sacrificar o personagem: negativo = a morte compensa sozinha. */
function sacCost(e: Engine, x: Unit): number {
  if (DEATH_USEFUL.includes(x.id) && (x.id !== '054' || e.units(x.owner).some((y) => y !== x && y.id === '054'))) return -1;
  if (e.hp(x) - x.wounds <= 1) return 0.2;
  return 0.4 + 0.3 * e.level(x);
}

/** Quem ainda guarda um Sucesso Crítico para o próximo golpe corpo a corpo do jogador. */
export function critHolder(e: Engine, p: number): Unit | undefined {
  return e.units(p).find((x) => has(x, 'crit-next'));
}

// ------------------------------------------------------------------ Thekem Netheryn
// "Reação: uma vez por turno, depois que Thekem matar um personagem oponente: retire o alvo do jogo e ponha um Elfo de nível 4 ou menor
//  do seu descarte em jogo no mesmo lugar, exército e orientação do alvo. O Elfo ganha para sempre o traço Morto-vivo."

const thekemCands = (e: Engine, p: number): Card[] => byLevelDesc(chars(e.s.players[p].discard).filter((c) => isElfCard(c.id) && lvlOf(c) <= 4));

/** Depois que um golpe de `a` matou `t` (`at` e `orient` = onde e como ele estava). */
export async function afterStrikeKilled(e: Engine, a: Unit, t: Unit, at: { r: number; i: number }, orient: Unit['orient']): Promise<void> {
  if (a.id !== E.thekem || !e.inPlay(a) || !e.canAct(a) || has(a, 'n-e-thekem') || t.owner === a.owner) return;
  const p = a.owner;
  const pl = e.s.players[p];
  const cs = thekemCands(e, p);
  if (!cs.length) return;
  const c = await e.askReact(p, `${e.name(a)} matou ${e.name(t)}. Reagir?`, [{ label: 'Thekem: retirar o alvo do jogo e pôr um Elfo de nível 4 ou menor do seu descarte no lugar dele (ganha Morto-vivo)', unitUid: a.uid }]);
  if (c !== 0) return;
  a.limited.push('n-e-thekem');
  // o alvo sai do jogo (não fica no descarte do dono)
  const od = e.s.players[t.owner].discard;
  const ti = od.findIndex((x) => x.uid === t.uid);
  if (ti >= 0) od.splice(ti, 1);
  const k = cs.length > 1 ? await e.pickOption(p, 'Thekem: qual Elfo toma o lugar?', cs.map((x) => `${e.name(x)} (nível ${lvlOf(x)})`), false, 'fromDiscard') : 0;
  const card = cs[Math.max(0, k)];
  if (!pl.discard.includes(card)) return;
  // mesmo lugar: a mesma fileira (a mais atrás que ainda cabe) e a mesma posição
  let r = Math.min(at.r, pl.ranks.length);
  while (r > 0 && !e.rankOpen(p, r)) r--;
  while (pl.ranks.length <= r) pl.ranks.push([]);
  const slot = Math.min(at.i, pl.ranks[r].length);
  const nu = await e.putIntoPlay(p, card, r, slot, true);
  if (!e.inPlay(nu)) return;
  nu.orient = orient;
  nu.perm = [...(nu.perm ?? []).filter((x) => x !== 'trait:Undead'), 'trait:Undead'];
  await e.emit({ t: 'ability', unit: nu.uid, text: 'Morto-vivo no lugar do alvo' });
  await NV.enterFromDiscard(e, nu);
  await NV.afterReturn(e, a, nu);
  await e.fixIllegal();
}

// ------------------------------------------------------------------ Rustiq Umbala
// "Os outros Mortos-vivos do exército de Rustiq têm +2 de ATK. Rustiq pode lançar magias de mago de nível 1 e 2.
//  Ordem: uma vez por turno, mova outro Elfo Morto-vivo uma fileira para frente ou para trás."

export function atkBonus(e: Engine, u: Unit): number {
  if (!e.hasTrait(u, 'Undead')) return 0;
  return 2 * e.units(u.owner).filter((x) => x !== u && x.id === E.rustiq).length;
}

/** Rustiq lança magias de mago de nível 1 e 2 (a classe dele é clérigo). */
export function performOverride(e: Engine, u: Unit, actId: string): boolean | undefined {
  const a = def(actId);
  if (u.id === E.rustiq && a.type === 'action' && a.classes.includes('wizard') && a.level <= 2) return true;
  return undefined;
}

const rustiqCands = (e: Engine, u: Unit): Unit[] => e.units(u.owner).filter((x) => x !== u && e.hasTrait(x, 'Undead') && isElf(e, x));

// ------------------------------------------------------------------ Tazian Dythanus
// "Ordem Limitada: escolha até dois personagens em qualquer descarte: bana os alvos. Faça um golpe à distância +3 para cada personagem banido."

/** Personagens em qualquer descarte; a IA fica com o primeiro: os do oponente (maior nível) vêm antes. */
const tazianCands = (e: Engine, p: number): { c: Card; q: number }[] => {
  const mine = [...chars(e.s.players[p].discard)].sort((a, b) => Number(isElfCard(a.id)) - Number(isElfCard(b.id)) || lvlOf(a) - lvlOf(b)).map((c) => ({ c, q: p }));
  const theirs = e.foes(p).flatMap((q) => byLevelDesc(chars(e.s.players[q].discard)).map((c) => ({ c, q })));
  return [...theirs, ...mine];
};

// ------------------------------------------------------------------ Feyd Rowan
// "Ordem Limitada: bana um Elfo do seu descarte: faça um golpe à distância com bônus igual ao nível do personagem banido."

/** Elfos do descarte: os que não são Mortos-vivos (que Return to Us e Rose trazem de volta) e de maior nível vêm antes. */
const feydCands = (e: Engine, p: number): Card[] =>
  chars(e.s.players[p].discard)
    .filter((c) => isElfCard(c.id))
    .sort((a, b) => Number(def(a.id).traits.includes('Undead')) - Number(def(b.id).traits.includes('Undead')) || lvlOf(b) - lvlOf(a));

// ------------------------------------------------------------------ Menhetiri
// "Reação: uma vez por turno, depois que um personagem oponente de nível 0 for morto: recupere um personagem do seu descarte e ponha-o em jogo.
//  Ordem: uma vez por turno, escolha um personagem oponente de nível menor a até 3 fileiras: ele faz um teste de magia (CD 14 + nível de
//  Menhetiri) ou perde um nível para sempre e Menhetiri ganha um nível para sempre."

const menhTargets = (e: Engine, u: Unit): Unit[] => e.foeUnits(u.owner).filter((x) => e.dist(u, x) <= 3 && e.level(x) < e.level(u) && !e.warded(x, u.owner));

/** Depois que um personagem morreu (já fora da mesa). */
export async function afterDeath(e: Engine, u: Unit): Promise<void> {
  if (e.level(u) !== 0 || u.banish) return;
  for (const m of e.foeUnits(u.owner).filter((x) => x.id === E.menhetiri)) {
    const p = m.owner;
    const pl = e.s.players[p];
    if (!e.inPlay(m) || !e.canAct(m) || has(m, 'n-e-menh-r')) continue;
    const cs = byLevelDesc(chars(pl.discard));
    if (!cs.length) continue;
    const c = await e.askReact(p, `${e.name(u)} (nível 0) morreu. Reagir?`, [{ label: 'Menhetiri: recuperar um personagem do seu descarte e pô-lo em jogo', unitUid: m.uid }]);
    if (c !== 0) continue;
    m.limited.push('n-e-menh-r');
    const k = cs.length > 1 ? await e.pickOption(p, 'Menhetiri: qual personagem volta?', cs.map((x) => `${e.name(x)} (nível ${lvlOf(x)})`), false, 'fromDiscard') : 0;
    const card = cs[Math.max(0, k)];
    if (!pl.discard.includes(card)) continue;
    let r = Math.max(0, (def(card.id).entersAs ?? lvlOf(card)) - 1);
    r = Math.min(r, pl.ranks.length);
    while (r > 0 && !e.rankOpen(p, r)) r--;
    while (pl.ranks.length <= r) pl.ranks.push([]);
    const slot = await e.pickSlot(p, p, r);
    const nu = await e.putIntoPlay(p, card, r, Math.max(0, slot), false);
    if (e.inPlay(nu)) {
      await NV.enterFromDiscard(e, nu);
      await NV.afterReturn(e, m, nu);
    }
    await e.fixIllegal();
  }
}

// ------------------------------------------------------------------ ordens

export function orders(e: Engine, _p: number, u: Unit, ab: (key: string, label: string) => void): void {
  switch (u.id) {
    case E.coreos:
      if (!has(u, 'n-e-coreos') && coreosVictims(e, u).length) ab('n-e-coreos', 'matar um Morto-vivo seu: o próximo golpe corpo a corpo é Sucesso Crítico');
      break;
    case E.rustiq:
      if (!has(u, 'n-e-rustiq') && rustiqCands(e, u).length) ab('n-e-rustiq', 'mover outro Elfo Morto-vivo uma fileira');
      break;
    case E.tazian:
      if (!has(u, 'n-e-tazian') && e.rangedTargets(u).length && tazianCands(e, u.owner).length) ab('n-e-tazian', 'banir até dois personagens de qualquer descarte: um golpe à distância +3 por banido');
      break;
    case E.feyd:
      if (!has(u, 'n-e-feyd') && e.rangedTargets(u).length && feydCands(e, u.owner).length) ab('n-e-feyd', 'banir um Elfo do seu descarte: golpe à distância com o nível dele de bônus');
      break;
    case E.menhetiri:
      if (!has(u, 'n-e-menh') && menhTargets(e, u).length) ab('n-e-menh', 'inimigo de nível menor a até 3 fileiras: teste de magia ou perde um nível (e ele ganha um)');
      break;
  }
}

export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  const pl = e.s.players[p];
  switch (key) {
    case 'n-e-coreos': {
      const cs = coreosVictims(e, u).sort((a, b) => sacCost(e, a) - sacCost(e, b));
      const t = await e.pickUnit(p, cs, 'Coreos Bodach: qual Morto-vivo seu morre?', 'generic', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push('n-e-coreos');
      await e.kill(t);
      if (e.inPlay(u)) {
        u.limited.push('crit-next');
        await e.emit({ t: 'ability', unit: u.uid, text: 'Próximo golpe: Sucesso Crítico' });
      }
      await e.fixIllegal();
      return true;
    }
    case 'n-e-rustiq': {
      const t = await e.pickUnit(p, rustiqCands(e, u), 'Rustiq Umbala: qual Elfo Morto-vivo se move?', 'move', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push('n-e-rustiq');
      await e.journey(t, p, 'Rustiq Umbala');
      return true;
    }
    case 'n-e-tazian': {
      const cs = tazianCands(e, p);
      const labels = (l: { c: Card; q: number }[]) => l.map(({ c, q }) => `${e.name(c)} (nível ${lvlOf(c)}, descarte ${q === p ? 'seu' : 'do oponente'})`);
      const k1 = await e.pickOption(p, 'Tazian: primeiro personagem a banir', labels(cs), true, 'fromDiscard');
      if (k1 < 0) return false;
      const first = cs[k1];
      const rest = cs.filter((x) => x !== first);
      let second: { c: Card; q: number } | undefined;
      if (rest.length) {
        const k2 = await e.pickOption(p, 'Tazian: segundo personagem a banir (ou nenhum)', [...labels(rest), 'Só um'], false, 'fromDiscard');
        if (k2 >= 0 && k2 < rest.length) second = rest[k2];
      }
      u.limited.push('n-e-tazian');
      let n = 0;
      for (const x of [first, second]) {
        if (!x) continue;
        const d = e.s.players[x.q].discard;
        const i = d.indexOf(x.c);
        if (i < 0) continue;
        d.splice(i, 1);
        n++;
        e.removeCard(x.q, x.c);
      }
      await e.emit({ t: 'sync' });
      for (let k = 0; k < n && e.inPlay(u) && e.rangedTargets(u).length; k++) await e.strike(u, { ranged: true, base: 3 });
      return true;
    }
    case 'n-e-feyd': {
      const cs = feydCands(e, p);
      const k = await e.pickOption(p, 'Feyd Rowan: qual Elfo do descarte é banido?', cs.map((c) => `${e.name(c)} (nível ${lvlOf(c)}: golpe +${lvlOf(c)})`), true, 'fromDiscard');
      if (k < 0) return false;
      const c = cs[k];
      u.limited.push('n-e-feyd');
      pl.discard.splice(pl.discard.indexOf(c), 1);
      e.removeCard(p, c);
      await e.emit({ t: 'sync' });
      if (e.inPlay(u) && e.rangedTargets(u).length) await e.strike(u, { ranged: true, base: lvlOf(c) });
      return true;
    }
    case 'n-e-menh': {
      const t = await e.pickUnit(p, menhTargets(e, u), 'Menhetiri: qual inimigo perde um nível?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push('n-e-menh');
      await e.emit({ t: 'ability', unit: u.uid, text: 'Drena um nível' });
      if (!e.inPlay(t) || (await e.auraOfProtection(t, p, u))) return true;
      if (await e.save(t, 14 + e.level(u), 'Teste de magia (Menhetiri)')) return true;
      if (!e.inPlay(t)) return true;
      t.permLevel = (t.permLevel ?? 0) - 1;
      u.permLevel = (u.permLevel ?? 0) + 1;
      await e.emit({ t: 'ability', unit: t.uid, text: '-1 nível' });
      await e.emit({ t: 'ability', unit: u.uid, text: '+1 nível' });
      await e.fixIllegal();
      return true;
    }
  }
  return undefined;
}

/** Notas da IA (undefined = não é daqui). Valem só quando a ordem faz sentido. */
export function aiAbility(e: Engine, u: Unit, key: string): number | undefined {
  switch (key) {
    case 'n-e-coreos': {
      // só vale se alguém vai golpear em corpo a corpo e o sacrifício compensa (Reação de Morte ou quase morto)
      const strikers = e.units(u.owner).filter((x) => x.orient === 'ready' && e.canAct(x) && e.meleeTargets(x).length);
      if (!strikers.length) return -1;
      const best = Math.min(...coreosVictims(e, u).map((x) => sacCost(e, x)));
      const score = 1 - best;
      return score >= 0.8 ? score + 0.5 : -0.5;
    }
    case 'n-e-rustiq':
      return rustiqCands(e, u).some((x) => x.orient === 'ready' && e.pos(x).r > 0 && !e.meleeTargets(x).length) ? 0.5 : -0.5;
    case 'n-e-tazian': {
      if (!e.rangedTargets(u).length) return -1;
      const theirs = e.foes(u.owner).reduce((n, q) => n + chars(e.s.players[q].discard).length, 0);
      const mine = chars(e.s.players[u.owner].discard).filter((c) => !isElfCard(c.id)).length;
      const n = Math.min(2, theirs + mine);
      return n ? 0.4 + 0.5 * n + (theirs ? 0.3 : 0) : -1;
    }
    case 'n-e-feyd': {
      if (!e.rangedTargets(u).length) return -1;
      const best = feydCands(e, u.owner)[0];
      return best && lvlOf(best) >= 2 ? 0.3 + 0.3 * lvlOf(best) : -0.5;
    }
    case 'n-e-menh': {
      const ts = menhTargets(e, u);
      return ts.some((x) => e.level(x) >= 1) ? 1.1 : -0.5;
    }
  }
  return undefined;
}
