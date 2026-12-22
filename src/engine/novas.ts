// Efeitos das cartas novas (X001–X166, TA01), cadastradas pela skill warlord-adicionar-carta.
// O motor (engine.ts) chama estas funções em poucos pontos: ordens, ações, bônus fixos,
// entrada em jogo, golpes, ferimentos, morte e fim do turno. Carta sem nada aqui joga só com os números.

import { CARDS } from './cards.ts';
import type { CardDef } from './cards.ts';
import type { Card, Item, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as OL from './olhos.ts';
import * as RS from './resto.ts';
import * as FL from './fel.ts';
import * as TH from './taoth.ts';
import * as MD from './masmorras.ts';
import * as EL from './elfos.ts';
import * as SN from './senhores.ts';
import * as D17 from './deck17.ts';
import * as BG from './bgc.ts';
import * as HB from './hb.ts';
import * as FX from './fx.ts';
import * as FX2 from './fx2.ts';
import * as FX4 from './fx4.ts';
import * as FX3 from './fx3.ts';

export const blocksPlay = OL.blocksPlay;
export const afterCritFail = OL.afterCritFail;
export async function saveDc(e: Engine, x: Unit, label = ''): Promise<number> {
  return (await OL.saveDc(e, x)) + FL.saveDc(e, x) + TH.saveDc(e, x, label);
}
export function strikeVs(e: Engine, a: Unit, t: Unit, ranged: boolean): number {
  return RS.strikeVs(e, a, t, ranged) + FL.strikeVs(e, a, t, ranged) + (ranged && e.lokiItem === a.uid ? 2 : 0);
}
export const afterReady = FL.afterReady;
export async function confound(e: Engine, a: Unit, t: Unit, ranged: boolean, noRedirect = false): Promise<{ t: Unit; cancel: boolean }> {
  if (!ranged && (await FL.vidileths(e, a, t))) return { t, cancel: true };
  const r = await FL.confound(e, a, t, ranged);
  if (r.cancel) return r;
  const nt = await RS.ravenwild(e, a, r.t, ranged);
  return { t: await TH.urgGuard(e, a, nt, ranged, noRedirect), cancel: false };
}
export async function afterAction(e: Engine, card: Card, by?: Unit, targetedFoe = false): Promise<void> {
  await FL.afterAction(e, card, by);
  if (targetedFoe) await RS.greenHag(e, by);
}
export async function actionTargeted(e: Engine, by: Unit, t: Unit, cands: Unit[]): Promise<Unit> {
  const nt = await RS.ravenwild(e, by, t, false, cands);
  await FL.beforeStrike(e, by, nt); // Caliopea: "depois que um oponente for alvo de Caliopea"
  return nt;
}
/** Depois de uma Ordem de personagem que mirou um oponente (Green Hag e Omnipath). */
export const orderTargeted = (e: Engine, by: Unit): Promise<void> => RS.greenHag(e, by);
export async function afterStrike(e: Engine, a: Unit): Promise<void> {
  await FL.afterStrike(e, a);
  FX4.afterStrike(e, a);
}
export const counterAction = OL.counterAction;
export async function beforeDeath(e: Engine, u: Unit): Promise<void> {
  await FX4.beforeDeath(e, u); // Well of Screams (bane em vez de matar) e Sutek Shank
  if (!e.inPlay(u)) return;
  OL.beforeDeath(u);
  await RS.beforeDeath(e, u);
  await TH.beforeDeath(e, u);
  await FX.beforeDeath(e, u);
  await FX3.beforeDeath(e, u);
  
  // Cheat Death (X418): reação de morte
  const cd = await cheatDeath(e, u);
  if (cd === 'hand') {
    // Vai para a mão do dono
    const owner = u.owner;
    const cardToReturn = { uid: u.uid, id: u.id };
    // Remover do jogo
    for (const rank of e.s.players[owner].ranks) {
      const idx = rank.indexOf(u);
      if (idx >= 0) {
        rank.splice(idx, 1);
        break;
      }
    }
    e.s.players[owner].hand.push(cardToReturn);
    await e.emit({ t: 'sync' });
  } else if (cd === 'stay') {
    // Fica em jogo com 1 PV
    u.wounds = 0;
    u.orient = 'ready';
    await e.emit({ t: 'orient', unit: u.uid });
    await e.emit({ t: 'sync' });
  }
}

/** Aura of Protection (X379, X380, X422) e Retribution (X420): reação quando uma ação mira um personagem.
 *  Chamado para cada personagem que poderia ser alvo. Retorna true se a ação deve ser cancelada. */
export async function auraOfProtection(e: Engine, target: Unit, actionCard: Card, source: Unit): Promise<boolean> {
  const targetOwner = target.owner;
  const sourceOwner = source.owner;
  
  // X379: Aura of Protection - quando um personagem seu for alvo de uma ação, teste de Carisma CD 10 ou a ação falha.
  // Você (dono do alvo) faz o teste.
  if (target.items.some((i) => i.id === 'X379') || (target.perm ?? []).includes('X379')) {
    const n = e.d20();
    const cha = await e.charisma(target, false);
    const total = n + cha;
    const ok = n !== 1 && (n === 20 || total >= 10);
    await e.emit({ t: 'roll', unit: target.uid, dice: [n], kept: n, bonus: cha, total, vs: 10, label: 'Teste de Carisma (Aura of Protection X379)', ok });
    if (!ok) {
      await e.emit({ t: 'ability', unit: target.uid, text: 'Ação falhou (Aura of Protection)' });
      return true; // cancelar ação
    }
  }
  
  // X380: Aura of Protection - quando um personagem seu for alvo de uma ação, o atacante faz teste de Carisma CD 10 ou a ação falha.
  // Atacante (dono da fonte) faz o teste.
  if (target.items.some((i) => i.id === 'X380') || (target.perm ?? []).includes('X380')) {
    const n = e.d20();
    const cha = await e.charisma(source, false);
    const total = n + cha;
    const ok = n !== 1 && (n === 20 || total >= 10);
    await e.emit({ t: 'roll', unit: source.uid, dice: [n], kept: n, bonus: cha, total, vs: 10, label: 'Teste de Carisma (Aura of Protection X380)', ok });
    if (!ok) {
      await e.emit({ t: 'ability', unit: target.uid, text: 'Ação falhou (Aura of Protection)' });
      return true; // cancelar ação
    }
  }
  
  // X422: Aura of Protection - quando um personagem seu for alvo de uma ação ou golpe, teste de Carisma CD 10 ou a ação/golpe falha.
  // Você (dono do alvo) faz o teste.
  if (target.items.some((i) => i.id === 'X422') || (target.perm ?? []).includes('X422')) {
    const n = e.d20();
    const cha = await e.charisma(target, false);
    const total = n + cha;
    const ok = n !== 1 && (n === 20 || total >= 10);
    await e.emit({ t: 'roll', unit: target.uid, dice: [n], kept: n, bonus: cha, total, vs: 10, label: 'Teste de Carisma (Aura of Protection X422)', ok });
    if (!ok) {
      await e.emit({ t: 'ability', unit: target.uid, text: 'Ação falhou (Aura of Protection)' });
      return true; // cancelar ação
    }
  }
  
  // X420: Retribution - quando um personagem seu for alvo de uma ação, o alvo faz um golpe corpo a corpo contra o declarante.
  if (target.items.some((i) => i.id === 'X420') || (target.perm ?? []).includes('X420')) {
    // Verificar se o alvo pode fazer golpe corpo a corpo contra o declarante
    if (e.inPlay(target) && e.canAct(target) && e.meleeTargets(target).some((x) => x.uid === source.uid)) {
      await e.emit({ t: 'ability', unit: target.uid, text: 'Retribution: golpe contra o declarante' });
      await e.strike(target, { target: source, base: 0 });
    }
    // Não cancela a ação original
  }
  
  return false;
}

/** Verifica se algum personagem do jogador tem Aura of Protection / Retribution ativo. */
export function hasAuraOfProtection(e: Engine, player: number): Unit[] {
  return e.units(player).filter((u) => {
    const hasX379 = u.items.some((i) => i.id === 'X379') || (u.perm ?? []).includes('X379');
    const hasX380 = u.items.some((i) => i.id === 'X380') || (u.perm ?? []).includes('X380');
    const hasX420 = u.items.some((i) => i.id === 'X420') || (u.perm ?? []).includes('X420');
    const hasX422 = u.items.some((i) => i.id === 'X422') || (u.perm ?? []).includes('X422');
    return hasX379 || hasX380 || hasX420 || hasX422;
  });
}

/** Fire Immunity (X419): verifica se a unidade tem imunidade a fogo. */
export function hasFireImmunity(u: Unit): boolean {
  return u.id === 'X419' || u.items.some((i) => i.id === 'X419') || (u.perm ?? []).includes('fireimmunity');
}

/** Fire Immunity: ignora Planar (retorna null para missParity). */
export function fireImmunityMissParity(e: Engine, t: Unit): number | null {
  if (hasFireImmunity(t)) return null;
  return RS.missParity(e, t);
}

/** Fire Immunity: vantagem em testes contra ações de fogo. */
export async function fireImmunitySaveDice(e: Engine, x: Unit, label: string): Promise<number | null> {
  if (hasFireImmunity(x) && /fogo|fire/i.test(label)) {
    // Vantagem: rola dois dados, fica com o maior
    const a = e.d20();
    const b = e.d20();
    return Math.max(a, b);
  }
  return RS.saveDice(e, x);
}

/** Fire Immunity: desvantagem em golpes de fogo contra a unidade. */
export function fireImmunityStrikeDis(e: Engine, a: Unit, t: Unit, spell: boolean): boolean {
  if (hasFireImmunity(t) && def(a.id).fire) return true;
  return false;
}

/** Fire Immunity: ignora dano de fogo. */
export async function fireImmunityBeforeWounds(e: Engine, t: Unit, n: number, src: Unit | null, fire: boolean): Promise<number> {
  if (hasFireImmunity(t) && fire && src) {
    await e.emit({ t: 'ability', unit: t.uid, text: 'Imune a dano de fogo (Fire Immunity)' });
    return 0;
  }
  return n;
}

/** Cheat Death (X418): reação de morte. Retorna 'hand' | 'stay' | 'none'. */
export async function cheatDeath(e: Engine, u: Unit): Promise<'hand' | 'stay' | 'none'> {
  // X418: Cheat Death - rolagem; 1-9: nada, 10-19: vai para a mão, 20: fica em jogo com 1 PV
  if (u.id === 'X418' || u.items.some((i) => i.id === 'X418') || (u.perm ?? []).includes('X418')) {
    const n = e.d20();
    await e.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: 0, total: n, vs: null, label: 'Rolagem de Cheat Death', ok: null });
    if (n >= 10 && n <= 19) {
      await e.emit({ t: 'ability', unit: u.uid, text: 'Cheat Death: volta para a mão' });
      return 'hand';
    } else if (n === 20) {
      await e.emit({ t: 'ability', unit: u.uid, text: 'Cheat Death: fica em jogo com 1 PV' });
      return 'stay';
    }
  }
  return 'none';
}

export const { realId, missParity, noReduce, dist, rawDist, itemLevel, equipBonus, payEquip, freeReaver, magicSaveBonus, mrBonus, charismaExtra, saveDice, performBonus, payPerform, impReady, beforeCast, afterSpell, gilded, itemsLocked, dcFrom, levelBonus, printedTrait, scribeBonus, weight, deathWatchers, afterStrikeKill, afterKillBy, snapshot, watch, beforeMove, chooseFaller, afterInitiative, afterDecree, keepsSpent, kilisCheck, afterMeleeStrike } = RS;
/** Depois de descartar da mão: Treyik e afins (resto.ts) e Trinket of Malice (fx4.ts). */
export async function afterHandDiscard(e: Engine, p: number, cards: Card[], forced = false): Promise<void> {
  await RS.afterHandDiscard(e, p, cards, forced);
  await FX4.scanDiscard(e);
}

/** Chamado sempre que uma carta entra no descarte (de qualquer origem: mão, deck, jogo, etc.). */
export async function afterCardEntersDiscard(e: Engine, p: number, cards: Card[]): Promise<void> {
  await FX4.scanDiscard(e);
}

export const entryOptions = (e: Engine, p: number, id: string) => FX.entryOptions(e, p, id, RS.entryOptions(e, p, id));
export async function afterDraw(e: Engine, p: number, n: number): Promise<void> {
  await RS.afterDraw(e, p, n);
  await TH.afterDraw(e, p);
}
export const afterOrder = TH.afterOrder;
export const sirkanReact = TH.sirkanReact;
export const stunnedMayPerform = TH.stunnedMayPerform;
export async function afterArmies(e: Engine): Promise<void> {
  await TH.afterArmies(e);
  await HB.afterArmies(e);
}
export const staffOfSecrets = TH.staffOfSecrets;
export const afterRetrieve = TH.afterRetrieve;
export const afterStrikeKilled = EL.afterStrikeKilled;
export const critHolder = EL.critHolder;

const def = (id: string): CardDef => CARDS[id];

// ------------------------------------------------------------------ identificadores
export const N = {
  adoramus: 'X001', amatria: 'X002', amonka: 'X003', blaze: 'X004', inferno: 'X005', aquiela: 'X007', ardanaalis: 'X008', artheon: 'X010',
  avatarYscar: 'X013', axeFury: 'X014', ayaaba: 'X015', bearSoul: 'X017', behemoth: 'X018', blackMoss: 'X021', blackwaters: 'X022',
  bracers: 'X024', brinespawn: 'X025', cael: 'X027', camel: 'X028', chainLightning: 'X030', chainPsyche: 'X031', churning: 'X032',
  clayGolem: 'X033', cobalt: 'X035', curseSpire: 'X039', deathFog: 'X042', kvar: 'X044', dimDoor: 'X045', dragonkin: 'X047', ebonwood: 'X049',
  eirlas: 'X050', ellyah: 'X051', enigmist: 'X052', extensions: 'X054', eyeEater: 'X055', faceMirrors: 'X056', flameArrows: 'X059', flameBlade: 'X060',
  frozenTomb: 'X063', getraxos: 'X065', giehox: 'X066', greaterRegen: 'X068', hack: 'X069', hail: 'X070', illDefense: 'X076', invis: 'X077',
  infernal: 'X078', ironhall: 'X079', jackals: 'X081', jevae: 'X082', journal: 'X083', kaimir: 'X084', kapix: 'X085', kargaz: 'X086',
  keridwen: 'X090', kinnell: 'X093', leviathan: 'X094', lordly: 'X095', massHall: 'X098', metamorphosis: 'X100', mistiff: 'X101',
  morghen: 'X102', nightclaw: 'X104', obliterate: 'X107', phantasm: 'X110', pwk: 'X112', rescue: 'X116', returnToUs: 'X117',
  ringVorn: 'X120', riseObey: 'X121', ssslik: 'X122', sssaurth: 'X123', salazar: 'X124', sedwin: 'X126', severedBone: 'X127', severedFlesh: 'X128',
  shahsyss: 'X130', skeletalArcher: 'X134', skincrawler: 'X135', slash: 'X136', spiritWing: 'X138', stolenDestiny: 'X141', strengthen: 'X142',
  suicidal: 'X143', sustaining: 'X145', talyn: 'X146', cuttingNorth: 'X149', lostBride: 'X151', wyvern: 'X152', towerShield: 'X153',
  trogid: 'X155', essila: 'X053', belt: 'X019', doppleganger: 'X046', fayed: 'X057', geltran: 'X064', ivory: 'X080', remorna: 'X115', shroud: 'X132', tyyphera: 'X157', graveRobbing: 'X253', boltUnrest: 'X254', scepter: 'X255', rose: 'X256', venom: 'X161', tsunami: 'X156', unclean: 'X159', whirlwind: 'X163', xantin: 'X166', } as const;

const has = (u: Unit, k: string) => u.limited.includes(k);
const count = (u: Unit, k: string) => u.limited.filter((x) => x === k).length;

async function spend(e: Engine, u: Unit): Promise<void> {
  if (u.orient === 'ready') {
    u.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
  }
}

async function stun(e: Engine, u: Unit): Promise<void> {
  if (SN.firm(u)) return; // Stalwart
  if (!e.inPlay(u) || u.orient === 'stunned') return;
  // Getraxos não pode ser atordoado por efeitos de carta.
  if (u.id === N.getraxos) return;
  u.orient = 'stunned';
  await e.emit({ t: 'orient', unit: u.uid });
}

/** Teste com CD (magia, reflexos, fortitude...): d20 + perícia. */
const save = (e: Engine, t: Unit, dc: number, label: string) => e.save(t, dc, label);

/** Inimigos a até N fileiras (alvos de ações que não são golpe: respeita Proteção). */
const foesWithin = (e: Engine, u: Unit, n: number) => e.foeUnits(u.owner).filter((x) => e.dist(u, x) <= n && !e.warded(x, u.owner));

/** Uma ação mira um personagem inimigo: dá ao dono a chance de cancelar (Aura of Protection, Prey on the Hunter, Rescue...). */
const canceled = async (e: Engine, t: Unit, p: number, u: Unit) => !e.inPlay(t) || (await e.auraOfProtection(t, p, u));

/** Golpe +5 do Amoudasi's Inferno contra quem o mirou; enquanto ele resolve, o alvo não reage com outro Inferno. */
async function infernoGolpe(e: Engine, inferno: Unit, alvo: Unit): Promise<void> {
  inferno.limited.push('inferno-reagindo');
  try {
    await e.strike(inferno, { target: alvo, base: 5, noRedirect: true });
  } finally {
    const i = inferno.limited.indexOf('inferno-reagindo');
    if (i >= 0) inferno.limited.splice(i, 1);
  }
}

// ------------------------------------------------------------------ utilitários para traços com valor numérico

/** Extrai o valor numérico de um traço no formato "Nome +N" ou "Nome -N". */
function parseTraitValue(traits: string[], traitName: string): number {
  const prefix = traitName + ' ';
  for (const t of traits) {
    if (t.startsWith(prefix)) {
      const val = t.slice(prefix.length);
      const n = parseInt(val, 10);
      if (!isNaN(n)) return n;
    }
  }
  return 0;
}

/** Verifica se a unidade tem um traço e retorna seu valor numérico (ex: "Marksmanship +2" → 2). */
export function traitValue(u: Unit, traitName: string): number {
  const d = def(u.id);
  // Traços impressos na carta
  const printed = parseTraitValue(d.traits, traitName);
  // Traços ganhos permanentemente
  const perm = (u.perm ?? []).filter(k => k.startsWith('trait:' + traitName + ' '));
  let gained = 0;
  for (const p of perm) {
    const val = p.slice(('trait:' + traitName + ' ').length);
    const n = parseInt(val, 10);
    if (!isNaN(n)) gained += n;
  }
  // Traços temporários (limited)
  const lim = u.limited.filter(k => k.startsWith('trait:' + traitName + ' '));
  for (const l of lim) {
    const val = l.slice(('trait:' + traitName + ' ').length);
    const n = parseInt(val, 10);
    if (!isNaN(n)) gained += n;
  }
  return printed + gained;
}

// ------------------------------------------------------------------ bônus fixos

/** Bônus de ATK (golpes corpo a corpo). */
export function atkBonus(e: Engine, u: Unit): number {
  let v = BG.atkBonus(e, u) + D17.atkBonus(e, u) + SN.atkBonus(e, u) + OL.atkBonus(u) + RS.atkBonus(e, u) + TH.ringAtk(e, u) + EL.atkBonus(e, u) + MD.statMods(e, u).atk;
  v += FX3.atkBonus(u);
  // Marksmanship NÃO se aplica a corpo a corpo (regra 603.11: só à distância).
  // Exceção: Zarra tem regra própria no engine.ts (meleeAtkAppliesToRanged).
  // Shah'syss: seus outros Monstros ganham +2 de ATK.
  if (e.hasTrait(u, 'Monster')) v += 2 * e.units(u.owner).filter((x) => x !== u && x.id === N.shahsyss).length;
  // Nightclaw: +1 de ATK por outro Abissal na fileira.
  if (u.id === N.nightclaw) {
    const { r } = e.pos(u);
    v += (e.s.players[u.owner].ranks[r] ?? []).filter((x) => x !== u && e.hasTrait(x, 'Abyssal')).length;
  }
  // Slash: penalidade igual ao número de personagens na fileira do alvo.
  v -= u.limited.filter((k) => k.startsWith('slash:')).reduce((s, k) => s + Number(k.slice(6)), 0);
  return v + FX4.atkBonus(e, u);
}

/** Bônus de ATK específico para ataques à distância (Taoth, torre). Marksmanship NÃO soma ATK: é uma Reação (603.5), ver Engine.marksmanship. */
export function rangedAtkBonus(e: Engine, u: Unit): number {
  return TH.rangedAtkBonus(u) + TH.rangedBonus(e, u);
}

/** Bônus de CA. */
export function acBonus(e: Engine, u: Unit): number {
  let v = BG.acBonus(e, u) + HB.acBonus(e, u) + D17.acBonus(e, u) + FL.acBonus(u) + SN.acBonus(e, u) + OL.acBonus(u) + RS.acBonus(e, u) + MD.statMods(e, u).ac;
  v -= u.limited.filter((k) => k.startsWith('hack:')).reduce((s, k) => s + Number(k.slice(5)), 0);
  if (has(u, 'tomb')) v += 5;
  v += 4 * count(u, 'ellyah+') - 4 * count(u, 'ellyah-');
  if (has(u, 'bracers')) v += 2;
  return v + FX4.acBonus(e, u);
}

/** Bônus de PV. */
export function hpBonus(e: Engine, u: Unit): number {
  let v = BG.hpBonus(e, u) + D17.hpBonus(u) + SN.hpBonus(u) + OL.hpBonus(u) + RS.hpBonus(e, u);
  v += (u.attached ?? []).filter((c) => c.id === N.infernal).length;
  return v;
}

/** Penalidade de golpes à distância (Slash). */
export function rangedPenalty(u: Unit): number {
  return u.limited.filter((k) => k.startsWith('slash:')).reduce((s, k) => s + Number(k.slice(6)), 0) - 5 * count(u, 'ivory');
}

/** Traços ganhos: Sal'Azar dá Thrall a quem não é Demônio nem Monstro. */
export function extraTrait(e: Engine, u: Unit, t: string): boolean {
  if (MD.extraTrait(e, u, t)) return true;
  if (RS.extraTrait(e, u, t) || RS.printedTrait(u, t) || FL.extraTrait(u, t)) return true;
  if (t !== 'Thrall') return false;
  const d = def(u.id);
  if (d.traits.includes('Daemon') || d.traits.includes('Monster')) return false;
  return e.units(u.owner).some((x) => x.id === N.salazar && x.warlord);
}

/** "Não pode equipar itens" (ou só Armas/Armaduras). */
export function cannotEquip(e: Engine, u: Unit, itemId: string): boolean {
  if (u.id === TH.T.tower) return true; // Archer Tower: não equipa itens
  if (RS.cannotEquip(e, u, itemId)) return true;
  const d = def(u.id);
  if (OL.cannotEquip(u, itemId)) return true;
  if (/May not equip items/i.test(d.text) || /Não pode equipar itens/i.test(d.text)) return true;
  if (u.id === N.sssaurth && def(itemId).traits.includes('Armor')) return true;
  if (u.id === 'X158' && def(itemId).traits.includes('Weapon')) return true;
  return false;
}

/** Nível para fazer a ação: Ilusionistas lançam certas magias como de nível menor; Morghen dá +1 aos magos Elfos da fileira. */
export function performLevel(e: Engine, u: Unit, actId: string, base: number): number {
  let lvl = base;
  const a = def(actId);
  const ill: Record<string, number> = { [N.phantasm]: 2, [N.invis]: 2, [N.faceMirrors]: 3, [N.illDefense]: 3 };
  if (ill[actId] !== undefined && e.hasTrait(u, 'Illusionist')) lvl = Math.max(lvl, base + (a.level - ill[actId]));
  if (actId === N.whirlwind && e.hasTrait(u, 'Druid')) lvl = Math.max(lvl, base + 1);
  if (e.isSpell(actId) && e.hasTrait(u, 'Elf') && e.hasClass(u, 'wizard') && u.id !== N.morghen) {
    const { r } = e.pos(u);
    if (r >= 0 && e.s.players[u.owner].ranks[r].some((x) => x.id === N.morghen)) lvl += 1;
  }
  lvl += FL.performLevel(e, u, actId) + SN.performLevel(e, u, actId) + FX.performLevel(e, u, actId);
  return lvl;
}

/** Thunic Wyvern faz ações de ladino; Frozen Tomb impede ações. Devolve true/false para forçar, ou undefined. */
export function performOverride(e: Engine, u: Unit, actId: string): boolean | undefined {
  if (u.id === TH.T.tower) return false; // Archer Tower: não usa cartas de ação
  if (has(u, 'tomb') || has(u, 'noact')) return false;
  const elf = EL.performOverride(e, u, actId);
  if (elf !== undefined) return elf;
  // Pull the Strings: bardos também lançam.
  if (actId === 'X114' && e.hasTrait(u, 'Bard') && e.level(u) >= def(actId).level) return true;
  // Return to Us: Necromantes lançam independentemente da classe.
  if (actId === N.returnToUs && e.hasTrait(u, 'Necromancer')) return true;
  if (u.id === N.wyvern && def(actId).classes.includes('rogue')) return true;
  return undefined;
}

/** Sal'Azar: seus Demônios não sofrem penalidade de lealdade. */
export function noLoyalty(e: Engine, p: number, id: string): boolean {
  if (RS.noLoyalty(e, p, id)) return true;
  return def(id).traits.includes('Daemon') && e.units(p).some((x) => x.id === N.salazar && x.warlord);
}

/** Improved Invisibility: não pode ser alvo de personagens. */
export function untargetable(t: Unit, by: number): boolean {
  return t.owner !== by && (t.perm ?? []).some((k) => k.startsWith('invis:'));
}

// ------------------------------------------------------------------ ordens dos personagens e itens

type Ab = (key: string, label: string) => void;

export function orders(e: Engine, p: number, u: Unit, ab: Ab): void {
  const pl = e.s.players[p];
  const ready = u.orient === 'ready';
  MD.unitOrders(e, p, u, ab);
  OL.orders(e, p, u, ab);
  RS.orders(e, p, u, ab);
  FL.orders(e, p, u, ab);
  TH.orders(e, p, u, ab);
  EL.orders(e, p, u, ab);
  BG.orders(e, p, u, ab);
  HB.orders(e, p, u, ab);
  FX.orders(e, p, u, ab);
  FX3.orders(e, p, u, ab);
  const { r } = e.pos(u);
  const rt = e.rangedTargets(u).length > 0;
  const lim = (k: string) => has(u, k);
  switch (u.id) {
    case N.salazar:
      if (count(u, 'salazar') < 2 && e.units(p).some((x) => x !== u && e.hasTrait(x, 'Thrall')) && pl.deck.length) ab('n-salazar', 'matar um Servo (Thrall) e buscar Demônio ou Monstro no topo do deck');
      break;
    case N.adoramus:
      if (pl.hand.length) ab('n-adoramus', 'descartar uma carta: +1 nível neste turno');
      break;
    case N.amonka:
      if (!lim('n-amonka') && u.wounds > 0 && e.units(p).some((x) => x !== u && (e.hasTrait(x, 'Undead') || e.hasTrait(x, 'Thrall')))) ab('n-amonka', 'matar um Morto-vivo seu e curar um ferimento');
      break;
    case N.artheon:
    case N.keridwen:
    case N.kinnell:
    case N.eirlas:
    case N.skeletalArcher:
      if (ready && rt) ab('n-ranged', `golpe à distância ${({ [N.artheon]: '+5', [N.keridwen]: '+4', [N.kinnell]: '+2', [N.eirlas]: '+2', [N.skeletalArcher]: '+2' } as Record<string, string>)[u.id]}`);
      break;
    case N.sedwin:
      if (ready && rt) ab('n-ranged', `golpe à distância +${e.skill(u)} (perícia)`);
      break;
    case N.kaimir:
      if (ready && rt) ab('n-kaimir', 'dois golpes à distância +5 (magia)');
      break;
    case N.talyn:
      if (ready && rt && pl.hand.length) ab('n-talyn', `descartar uma carta: ${e.level(u)} golpes à distância +0`);
      break;
    case N.kvar:
      if (ready && rt) ab('n-kvar', 'golpe à distância +8 que atordoa em vez de ferir');
      break;
    case N.dragonkin:
      if (ready && rt) ab('n-dragonkin', 'golpe à distância +3 e outro no vizinho do alvo');
      break;
    case N.hack:
      if (ready && foesWithin(e, u, 2).length) ab('n-hack', 'penalidade de CA no alvo (2 × personagens na fileira dele)');
      break;
    case N.slash:
      if (ready && foesWithin(e, u, 2).length) ab('n-slash', 'penalidade de ATK no alvo (personagens na fileira dele)');
      break;
    case N.eyeEater:
      if (ready && e.foeUnits(p).some((x) => x.orient === 'stunned' && e.dist(u, x) <= 1)) ab('n-eye-wound', '2 ferimentos num atordoado a até 1 fileira');
      if (ready && e.foeUnits(p).some((x) => x.orient !== 'stunned' && e.dist(u, x) === 1 && !e.warded(x, p))) ab('n-eye-stun', 'teste de magia (CD 18) ou atordoado');
      break;
    case N.ellyah:
      if (ready && foesWithin(e, u, 2).length) ab('n-ellyah', 'inimigo −4 CA e aliado +4 CA neste turno');
      break;
    case N.sssaurth:
      if (!lim('n-sssaurth') && e.meleeTargets(u).length) ab('n-sssaurth', 'golpe corpo a corpo de +3 (sem as Armas)');
      break;
    case N.wyvern:
    case N.spiritWing:
      if (!lim('n-journey') && (u.id === N.wyvern || pl.hand.length)) ab('n-journey', u.id === N.wyvern ? 'avançar ou recuar uma fileira' : 'descartar uma carta: avançar ou recuar');
      break;
    case N.jackals:
      if (!lim('n-jackals-f') && r >= 3) ab('n-jackals-f', 'avançar três fileiras');
      ab('n-jackals-b', 'recuar três fileiras');
      break;
    case N.xantin:
      if (r > 0) ab('n-xantin', 'pôr uma Carga: avançar uma fileira');
      break;
    case 'ZARRA':
      if (ready && rt) ab('n-zarra', 'ataque à distância +6 e ataque à distância +2');
      break;
    case N.skincrawler:
      if (r > 0 && (pl.ranks[r - 1] ?? []).some((x) => x.orient === 'ready' && e.hasTrait(x, 'Abyssal'))) ab('n-skincrawler', 'gastar um Abissal da fileira da frente: avançar');
      break;
    case N.giehox:
      if (u.wounds > 0 && e.units(p).length > 1) ab('n-giehox', 'matar um personagem seu e curar todos os ferimentos');
      break;
    case N.ayaaba:
      if (ready && pl.discard.some((c) => def(c.id).type === 'character' && def(c.id).traits.includes('Undead') && def(c.id).level <= 2)) ab('n-ayaaba', 'pôr em jogo um Morto-vivo de nível 1 ou 2 do descarte');
      break;
    case N.severedBone:
      if (!lim('n-severed') && pl.hand.length && e.units().some((x) => x !== u && e.dist(u, x) <= 3 && x.orient !== 'stunned')) ab('n-severed', 'descartar: teste de magia (CD 15+) ou atordoado');
      break;
    case N.cuttingNorth:
      if (e.foeUnits(p).some((x) => x.orient === 'spent' && e.dist(u, x) <= 1)) ab('n-north', 'ferir um gasto a até 1 fileira e movê-lo');
      break;
  }
  if (u.id === N.remorna && !lim('n-remorna') && pl.discard.length && rt) ab('n-remorna', 'prender uma carta do descarte: golpe à distância +4 (gelo)');
  if (u.id === N.tyyphera && !lim('n-tyyphera') && foesWithin(e, u, 2).length) ab('n-tyyphera', 'o alvo faz teste de veneno ou sofre um ferimento');
  for (const c of u.attached ?? []) if (c.id === N.greaterRegen && !lim('n-regen') && u.wounds > 0) ab('n-regen', 'Greater Regeneration: curar um ferimento');
}

/** Black Moss: o portador morreu por causa dele; o item está no descarte e pode ir para outro personagem da fileira. */
async function mossMoves(e: Engine, p: number, it: Item, row: number): Promise<void> {
  const pl = e.s.players[p];
  const k = pl.discard.findIndex((c) => c.uid === it.uid);
  if (k < 0) return;
  const cands = (pl.ranks[row] ?? []).filter((x) => e.canEquip(x, it.id));
  const t = await e.pickUnit(p, cands, 'Black Moss: equipar em outro personagem da fileira?', 'equip', { cancel: true });
  if (!t || !e.inPlay(t)) return;
  const [c] = pl.discard.splice(k, 1);
  await e.doEquip(t, c);
  const ni = t.items.find((i) => i.uid === c.uid);
  if (ni) ni.orient = 'spent';
  await e.emit({ t: 'sync' });
}

/** Camel: itens do próprio personagem, de nível 5 ou menor, gastos (não atordoados), fora o próprio camelo. */
function camelTargets(u: Unit, camel: Item): Item[] {
  return u.items.filter((x) => x !== camel && x.orient === 'spent' && def(x.id).level <= 5);
}

export function itemOrders(e: Engine, p: number, u: Unit, it: Item, io: (key: string, label: string) => void): void {
  OL.itemOrders(e, p, u, it, io);
  RS.itemOrders(e, p, u, it, io);
  FL.itemOrders(e, p, u, it, io);
  TH.itemOrders(e, p, u, it, io);
  BG.itemOrders(e, p, u, it, io);
  HB.itemOrders(e, p, u, it, io);
  FX4.itemOrders(e, p, u, it, io);
  const ir = it.orient === 'ready';
  const { r } = e.pos(u);
  switch (it.id) {
    case N.cobalt:
      if (ir && r > 0) io('n-cobalt', 'avançar uma fileira');
      // Ordem: se o dragão está pronto, entra em jogo ao lado do guerreiro como Monstro (ficha).
      if (ir && e.hasClass(u, 'fighter') && e.rankOpen(u.owner, r)) io('n-cobalt-play', 'entrar em jogo ao lado como Monstro');
      break;
    case N.camel:
      if (ir && r > 0) io('n-camel', 'avançar uma fileira');
      if (ir && (e.s.players[u.owner].ranks[r]?.length ?? 0) > 1) io('n-camel-slot', 'mudar de lugar na fileira');
      if (ir && !u.limited.includes('n-camel-ready') && camelTargets(u, it).length) io('n-camel-ready', 'preparar um item de nível 5 ou menor');
      break;
    case N.ringVorn:
      if (ir) io('n-vorn', 'mover alguém desta fileira uma fileira');
      break;
    case N.blackMoss:
      if (ir && e.units().some((x) => e.isFoe(x.owner, u.owner) && Math.abs(e.rankNo(x) - e.rankNo(u)) <= 1)) io('n-moss', '1 ferimento em si e 1 num inimigo próximo');
      break;
    case N.ebonwood:
      if (ir) io('n-ebonwood', '+3 ATK ou +3 CA num personagem desta fileira ou vizinha');
      break;
    case N.shroud:
      if (ir && e.s.players.some((pl) => pl.discard.some((c) => def(c.id).type === 'character')) && foesWithin(e, u, 2).length) io('n-shroud', 'tirar um morto do jogo: o alvo faz teste de magia ou se fere');
      break;
    case N.rose:
      if (ir && e.s.players[p].hand.length && roseCands(e, p).length) io('n-rose', 'descartar uma carta: trazer um Morto-vivo de nível 1 ou 2 do descarte');
      break;
    case N.journal:
      if (u.orient === 'ready' && e.s.players[p].deck.some((c) => def(c.id).type === 'action' && e.canPerform(u, c.id))) io('n-journal', 'gastar o personagem e banir o diário: buscar no deck uma ação que ele possa fazer');
      break;
  }
}

/** Ordem de um personagem nova. Devolve undefined se a chave não é daqui. */
export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  if (key.startsWith('n-d-')) return MD.ability(e, p, u, key);
  if (key.startsWith('n-o-')) return OL.ability(e, p, u, key);
  if (key.startsWith('n-r-')) return RS.ability(e, p, u, key);
  if (key.startsWith('n-f-')) return FL.ability(e, p, u, key);
  if (key.startsWith('n-t-')) return TH.ability(e, p, u, key);
  if (key.startsWith('n-e-')) return EL.ability(e, p, u, key);
  if (key.startsWith('n-b-')) return BG.ability(e, p, u, key);
  if (key.startsWith('n-h-')) return HB.ability(e, p, u, key);
  if (key.startsWith('n-x-')) return FX.ability(e, p, u, key);
  if (key.startsWith('n-x3-')) return FX3.ability(e, p, u, key);
  const pl = e.s.players[p];
  switch (key) {
    case 'n-salazar': {
      const ts = e.units(p).filter((x) => x !== u && e.hasTrait(x, 'Thrall'));
      const t = await e.pickUnit(p, ts, "Sal'Azar: qual Servo morre?", 'generic', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push('salazar');
      const X = e.level(t);
      const at = e.pos(t);
      await e.kill(t);
      const top = e.noFetch(p) ? [] : pl.deck.slice(0, 7);
      const ok = top.filter((c) => { const d = def(c.id); return d.type === 'character' && !d.warlord && d.level <= X + 1 && (d.traits.includes('Daemon') || d.traits.includes('Monster')); });
      await e.say(`Sal'Azar revela: ${top.map((c) => e.name(c)).join(', ') || 'nada'}.`, p);
      if (ok.length) {
        const k = await e.pickOption(p, "Sal'Azar: quem entra no lugar do Servo?", [...ok.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), 'Ninguém'], false, 'salazar');
        if (k >= 0 && k < ok.length) {
          const c = ok[k];
          pl.deck.splice(pl.deck.indexOf(c), 1);
          pl.hand.push(c);
          const rr = Math.min(at.r, pl.ranks.length);
          await e.putIntoPlay(p, c, rr, Math.min(at.i, pl.ranks[rr]?.length ?? 0), true);
        }
      }
      e.shuffle(pl.deck);
      await e.fixIllegal();
      return true;
    }
    case 'n-adoramus': {
      const k = await e.pickOption(p, 'Adoramus Te: qual carta descartar?', pl.hand.map((c) => e.name(c)), true, 'discard');
      if (k < 0) return false;
      pl.discard.push(...pl.hand.splice(k, 1));
      u.temp.level += 1;
      await e.emit({ t: 'ability', unit: u.uid, text: '+1 nível' });
      return true;
    }
    case 'n-amonka': {
      const t = await e.pickUnit(p, e.units(p).filter((x) => x !== u && (e.hasTrait(x, 'Undead') || e.hasTrait(x, 'Thrall'))), 'Amon-Ka: quem morre?', 'generic', { cancel: true });
      if (!t) return false;
      u.limited.push('n-amonka');
      await e.kill(t);
      await e.heal(u);
      await e.fixIllegal();
      return true;
    }
    case 'n-ranged': {
      const base = ({ [N.artheon]: 5, [N.keridwen]: 4, [N.kinnell]: 2, [N.eirlas]: 2, [N.skeletalArcher]: 2 } as Record<string, number>)[u.id] ?? e.skill(u);
      await spend(e, u);
      await e.strike(u, { ranged: true, base, ...(u.id === N.kinnell ? { extraVsLowerEq: false } : {}) });
      return true;
    }
    case 'n-kaimir':
      await spend(e, u);
      for (let k = 0; k < 2 && e.inPlay(u) && e.rangedTargets(u).length; k++) await e.strike(u, { ranged: true, base: 5, spell: true });
      return true;
    case 'n-talyn': {
      const k = await e.pickOption(p, 'Talyn: qual carta descartar?', pl.hand.map((c) => e.name(c)), true, 'discard');
      if (k < 0) return false;
      pl.discard.push(...pl.hand.splice(k, 1));
      await spend(e, u);
      for (let n = 0; n < e.level(u) && e.inPlay(u) && e.rangedTargets(u).length; n++) await e.strike(u, { ranged: true, base: 0 });
      return true;
    }
    case 'n-kvar':
      await spend(e, u);
      await e.strike(u, { ranged: true, base: 8, noWounds: true, onHit: (t) => stun(e, t) });
      return true;
    case 'n-zarra': {
      await spend(e, u);
      // Primeiro ataque à distância +6
      await e.strike(u, { ranged: true, base: 6 });
      // Segundo ataque à distância +2 (pode ser alvo diferente ou adjacente)
      if (e.inPlay(u) && e.rangedTargets(u).length) {
        const targets = e.rangedTargets(u);
        // O texto diz "mirando o mesmo inimigo ou um inimigo adjacente a ele"
        // Por simplicidade, permite escolher qualquer alvo válido
        const t = await e.pickUnit(p, targets, 'Zarra: alvo do segundo ataque (+2)', 'strike', { actor: u.uid, auto: true, skip: 'Não atacar' });
        if (t && e.inPlay(u)) await e.strike(u, { ranged: true, base: 2, target: t });
      }
      // Reação: usar uma magia da mão (qualquer tipo de ação), mirando o mesmo inimigo ou um adjacente a ele.
      const tgt = e.lastStrikeTarget;
      if (tgt && e.inPlay(u) && e.inPlay(tgt) && e.isFoe(tgt.owner, p)) {
        const pl = e.s.players[p];
        const was = u.orient;
        u.orient = 'ready';
        const spells = pl.hand.filter((c) => e.isSpell(c.id) && e.canPerform(u, c.id) && e.actionUsable(u, c.id));
        u.orient = was;
        if (spells.length) {
          const k = await e.askReact(p, `Zarra: lançar uma magia da mão como reação (alvo: ${e.name(tgt)} ou adjacente)?`, spells.map((c) => ({ label: `Lançar ${e.name(c)}`, cardUid: c.uid, unitUid: u.uid })));
          if (k >= 0 && spells[k]) {
            e.spellTargetLimit = { by: p, ok: new Set([tgt.uid, ...e.adjacent(tgt).map((x) => x.uid)]) };
            u.orient = 'ready';
            try {
              await e.doAction(p, u, spells[k]);
            } finally {
              e.spellTargetLimit = null;
              if (e.inPlay(u)) u.orient = was;
            }
          }
        }
      }
      return true;
    }
    case 'n-dragonkin': {
      await spend(e, u);
      let first: Unit | null = null;
      let adj: Unit[] = [];
      const cands = e.rangedTargets(u);
      first = await e.pickUnit(p, cands, 'Dragonkin: alvo do primeiro golpe', 'strike', { actor: u.uid, auto: true });
      if (!first) return true;
      adj = e.adjacent(first);
      await e.strike(u, { ranged: true, base: 3, target: first });
      const rest = adj.filter((x) => e.inPlay(x));
      const t2 = rest.length ? await e.pickUnit(p, rest, 'Dragonkin: segundo golpe no vizinho', 'strike', { actor: u.uid, skip: 'Não golpear' }) : null;
      if (t2 && e.inPlay(u)) await e.strike(u, { ranged: true, base: 3, target: t2 });
      return true;
    }
    case 'n-hack':
    case 'n-slash': {
      const t = await e.pickUnit(p, foesWithin(e, u, 2), key === 'n-hack' ? 'Hack: quem perde CA?' : 'Slash: quem perde ATK?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await spend(e, u);
      const n = e.s.players[t.owner].ranks[e.pos(t).r].length;
      if (key === 'n-hack') t.limited.push('hack:' + 2 * n);
      else t.limited.push('slash:' + n);
      await e.emit({ t: 'ability', unit: t.uid, text: key === 'n-hack' ? `−${2 * n} CA` : `−${n} ATK` });
      return true;
    }
    case 'n-eye-wound': {
      const t = await e.pickUnit(p, e.foeUnits(p).filter((x) => x.orient === 'stunned' && e.dist(u, x) <= 1), 'Eye Eater: quem sofre 2 ferimentos?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await spend(e, u);
      await e.applyWounds(t, 2, u);
      return true;
    }
    case 'n-eye-stun': {
      const t = await e.pickUnit(p, e.foeUnits(p).filter((x) => x.orient !== 'stunned' && e.dist(u, x) === 1 && !e.warded(x, p)), 'Eye Eater: quem pode ser atordoado?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await spend(e, u);
      if (!(await save(e, t, 18, 'Teste de magia (Eye Eater)'))) await stun(e, t);
      return true;
    }
    case 'n-ellyah': {
      const t = await e.pickUnit(p, foesWithin(e, u, 2), 'Ellyah: qual inimigo perde 4 de CA?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      const a = await e.pickUnit(p, e.friendUnits(p), 'Ellyah: qual aliado ganha 4 de CA?', 'buff', { auto: true });
      await spend(e, u);
      t.limited.push('ellyah-');
      if (a) a.limited.push('ellyah+');
      await e.emit({ t: 'ability', unit: t.uid, text: '−4 CA' });
      return true;
    }
    case 'n-sssaurth':
      u.limited.push('n-sssaurth');
      await e.strike(u, { base: 3 - e.weaponAtk(u) });
      return true;
    case 'n-journey':
      if (u.id === N.spiritWing) {
        const k = await e.pickOption(p, 'Spirit Wing: qual carta descartar?', pl.hand.map((c) => e.name(c)), true, 'discard');
        if (k < 0) return false;
        pl.discard.push(...pl.hand.splice(k, 1));
      }
      u.limited.push('n-journey');
      await e.journey(u, p, e.name(u));
      return true;
    case 'n-jackals-f':
      u.limited.push('n-jackals-f');
      await e.moveUnit(u, -3, p);
      return true;
    case 'n-jackals-b':
      await e.moveUnit(u, 3, p);
      return true;
    case 'n-xantin':
      u.perm = [...(u.perm ?? []), 'charge'];
      await e.moveUnit(u, -1, p);
      return true;
    case 'n-skincrawler': {
      const r = e.pos(u).r;
      const ab = (pl.ranks[r - 1] ?? []).filter((x) => x.orient === 'ready' && e.hasTrait(x, 'Abyssal'));
      const x = await e.pickUnit(p, ab, 'Skincrawler: qual Abissal fica gasto?', 'spendCost', { cancel: true, auto: true });
      if (!x) return false;
      await spend(e, x);
      await e.moveUnit(u, -1, p);
      if (e.inPlay(u) && e.pos(u).r === 0 && u.orient === 'ready' && e.meleeTargets(u).length) {
        const c = await e.pickOption(p, 'Skincrawler chegou na primeira fileira. Atacar?', ['Atacar', 'Não'], false, 'attack');
        if (c === 0) {
          u.orient = 'spent';
          for (let k = 0; k < e.strikes(u) && e.inPlay(u) && e.meleeTargets(u).length; k++) await e.strike(u, { k });
        }
      }
      return true;
    }
    case 'n-giehox': {
      const t = await e.pickUnit(p, e.units(p).filter((x) => x !== u && !x.warlord), 'Giehox Nemesis: quem morre?', 'generic', { cancel: true });
      if (!t) return false;
      await e.kill(t);
      if (!SN.woundsLocked(u)) u.wounds = 0;
      await e.emit({ t: 'heal', unit: u.uid });
      await e.fixIllegal();
      return true;
    }
    case 'n-ayaaba': {
      const cs = pl.discard.filter((c) => def(c.id).type === 'character' && def(c.id).traits.includes('Undead') && def(c.id).level <= 2);
      const k = cs.length > 1 ? await e.pickOption(p, 'Ayaaba Waverunner: qual Morto-vivo volta?', cs.map((c) => e.name(c)), true, 'fromDiscard') : 0;
      if (k < 0) return false;
      await spend(e, u);
      await putFromDiscardCard(e, p, cs[k], u);
      return true;
    }
    case 'n-severed': {
      const k = await e.pickOption(p, 'Severed of Bone: qual carta descartar?', pl.hand.map((c) => e.name(c)), true, 'discard');
      if (k < 0) return false;
      const t = await e.pickUnit(p, e.units().filter((x) => x !== u && e.dist(u, x) <= 3 && x.orient !== 'stunned'), 'Severed of Bone: quem pode ser atordoado?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      pl.discard.push(...pl.hand.splice(k, 1));
      u.limited.push('n-severed');
      if (e.isFoe(t.owner, p) && (await canceled(e, t, p, u))) return true;
      const dc = 15 + e.units(p).filter((x) => e.hasTrait(x, 'Necromancer')).length;
      if (!(await save(e, t, dc, `Teste de magia (Severed of Bone, CD ${dc})`))) await stun(e, t);
      return true;
    }
    case 'n-north': {
      const t = await e.pickUnit(p, e.foeUnits(p).filter((x) => x.orient === 'spent' && e.dist(u, x) <= 1), 'The Cutting North Wind: quem é ferido e movido?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.applyWounds(t, 1, u);
      if (e.inPlay(t)) await e.journey(t, p, 'The Cutting North Wind');
      return true;
    }
    case 'n-remorna': {
      const k = await e.pickOption(p, 'Remorna: qual carta do descarte prender?', pl.discard.map((c) => e.name(c)), true, 'fromDiscard');
      if (k < 0) return false;
      const [c] = pl.discard.splice(k, 1);
      (u.attached ??= []).push({ uid: c.uid, id: c.id, owner: p });
      u.perm = [...(u.perm ?? []), 'rem:' + c.uid];
      u.limited.push('n-remorna');
      // Remorna: "This is a Frost action and a spell" (Frost = Water; vale Andros, Giant Turtle e a reação do Bake-kujira).
      const was = e.casting;
      e.casting = u.uid;
      try {
        await FL.asWater(u, () => e.strike(u, { ranged: true, base: 4, spell: true }));
      } finally {
        e.casting = was;
      }
      await FL.frostReact(e);
      return true;
    }
    case 'n-tyyphera': {
      const t = await e.pickUnit(p, foesWithin(e, u, 2), 'Tyyphera: quem faz o teste de veneno?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      let dc = 11;
      if (u.orient === 'ready' && (await e.pickOption(p, 'Gastar Tyyphera para a CD subir de 11 para 15?', ['Gastar (CD 15)', 'Não (CD 11)'], false, 'mode')) === 0) {
        dc = 15;
        await spend(e, u);
      }
      u.limited.push('n-tyyphera');
      if (await canceled(e, t, p, u)) return true;
      if (!(await save(e, t, dc, `Teste de veneno (Tyyphera, CD ${dc})`))) await e.applyWounds(t, 1, u);
      return true;
    }
    case 'n-regen':
      u.limited.push('n-regen');
      await e.heal(u);
      return true;
  }
  return undefined;
}

/** Ordem de item nova. */
export async function item(e: Engine, p: number, u: Unit, it: Item, key: string): Promise<boolean | undefined> {
  if (key.startsWith('n-o-')) return OL.item(e, p, u, it, key);
  if (key.startsWith('n-r-')) return RS.item(e, p, u, it, key);
  if (key.startsWith('n-f-')) return FL.item(e, p, u, it, key);
  if (key.startsWith('n-t-')) return TH.item(e, p, u, it, key);
  if (key.startsWith('n-b-')) return BG.item(e, p, u, it, key);
  if (key.startsWith('n-h-')) return HB.item(e, p, u, it, key);
  if (key.startsWith('n-q-')) return FX4.item(e, p, u, it, key);
  const spendIt = async () => {
    it.orient = 'spent';
    await e.emit({ t: 'sync' });
  };
  switch (key) {
    case 'n-rose': {
      const pl = e.s.players[p];
      const cs = roseCands(e, p);
      const hand = [...pl.hand].sort((a, b) => def(a.id).level - def(b.id).level);
      if (!cs.length || !hand.length) return false;
      const k = await e.pickOption(p, 'Bloodstone Rose: qual carta descartar?', hand.map((c) => e.name(c)), true, 'discard');
      if (k < 0) return false;
      const j = cs.length > 1 ? await e.pickOption(p, 'Bloodstone Rose: qual Morto-vivo volta?', cs.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), true, 'fromDiscard') : 0;
      if (j < 0) return false;
      await spendIt();
      const d = hand[k];
      pl.hand.splice(pl.hand.indexOf(d), 1);
      pl.discard.push(d);
      await putFromDiscardCard(e, p, cs[j], u);
      return true;
    }
    case 'n-cobalt':
    case 'n-camel':
      await spendIt();
      await e.moveUnit(u, -1, p);
      return true;
    case 'n-camel-slot':
      // mesma fileira, outro lugar: só gasta se o jogador escolher o lugar
      return e.moveUnit(u, 0, p, { cancel: true, beforePlace: spendIt });
    case 'n-camel-ready': {
      const t = await e.pickOption(p, 'Camelo: qual item é preparado?', camelTargets(u, it).map((x) => e.name(x)), true, 'camelReady');
      if (t < 0) return false;
      const target = camelTargets(u, it)[t];
      u.limited.push('n-camel-ready');
      await spendIt();
      target.orient = 'ready';
      await e.emit({ t: 'sync' });
      return true;
    }
    case 'n-cobalt-play': {
      const { r, i } = e.pos(u);
      if (!e.rankOpen(p, r)) return false;
      // O dragão deixa de ser item e vira um personagem (a carta volta ao descarte quando morre).
      u.items.splice(u.items.indexOf(it), 1);
      const nu = e.mkUnit({ uid: it.uid, id: 'TKLD' }, p);
      nu.perm = ['under:' + N.cobalt];
      e.s.players[p].ranks[r].splice(Math.min(i + 1, e.s.players[p].ranks[r].length), 0, nu);
      await e.emit({ t: 'play', player: p, uid: nu.uid, id: nu.id });
      await e.emit({ t: 'sync' });
      return true;
    }
    case 'n-vorn': {
      const { r } = e.pos(u);
      const t = await e.pickUnit(p, e.s.players[p].ranks[r], 'Ring of Vorn: quem se move?', 'move', { cancel: true, auto: true });
      if (!t) return false;
      await spendIt();
      await e.journey(t, p, 'Ring of Vorn');
      return true;
    }
    case 'n-moss': {
      const ts = e.units().filter((x) => e.isFoe(x.owner, u.owner) && Math.abs(e.rankNo(x) - e.rankNo(u)) <= 1);
      const t = await e.pickUnit(p, ts, 'Black Moss: quem sofre 1 ferimento?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await spendIt();
      const row = e.pos(u).r;
      await e.applyWounds(u, 1, null);
      // Se o Black Moss matou o portador, pode ser equipado em outro personagem seu da mesma fileira.
      if (!e.inPlay(u)) await mossMoves(e, p, it, row);
      if (e.inPlay(t)) await e.applyWounds(t, 1, u);
      return true;
    }
    case 'n-ebonwood': {
      const ts = e.friendUnits(p).filter((x) => Math.abs(e.rankNo(x) - e.rankNo(u)) <= 1);
      const t = await e.pickUnit(p, ts, 'Ebonwood: quem ganha o bônus?', 'buff', { cancel: true });
      if (!t) return false;
      const c = await e.pickOption(p, 'Ebonwood: qual bônus?', ['+3 ATK', '+3 CA'], true, 'buff');
      if (c < 0) return false;
      await spendIt();
      if (c === 0) t.temp.atk += 3;
      else t.temp.ac += 3;
      await e.emit({ t: 'ability', unit: t.uid, text: c === 0 ? '+3 ATK' : '+3 CA' });
      return true;
    }
    case 'n-shroud': {
      const dead = e.s.players.flatMap((pl) => pl.discard.filter((c) => def(c.id).type === 'character').map((c) => ({ pl, c })));
      const k = await e.pickOption(p, 'Shroud of Lost Souls: qual morto sai do jogo?', dead.map((x) => `${e.name(x.c)} (nível ${def(x.c.id).level}, ${x.pl.name})`), true, 'fromDiscard');
      if (k < 0) return false;
      const t = await e.pickUnit(p, foesWithin(e, u, 2), 'Shroud of Lost Souls: quem faz o teste?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await spendIt();
      const { pl, c } = dead[k];
      pl.discard.splice(pl.discard.indexOf(c), 1);
      if (await canceled(e, t, p, u)) return true;
      const dc = 11 + def(c.id).level;
      if (!(await save(e, t, dc, `Teste de magia (Shroud of Lost Souls, CD ${dc})`))) await e.applyWounds(t, e.hasTrait(u, 'Necromancer') ? 2 : 1, u);
      return true;
    }
    case 'n-journal': {
      const pl = e.s.players[p];
      const cs = e.noFetch(p) ? [] : pl.deck.filter((c) => def(c.id).type === 'action' && e.canPerform(u, c.id));
      const seen = [...new Map(cs.map((c) => [c.id, c])).values()];
      if (!seen.length) return false;
      const k = await e.pickOption(p, 'Journal Entry: qual ação buscar?', seen.map((c) => e.name(c)), true, 'search');
      if (k < 0) return false;
      // Spend Order: o personagem fica gasto; o diário é banido.
      u.orient = 'spent';
      await e.emit({ t: 'orient', unit: u.uid });
      u.items.splice(u.items.indexOf(it), 1);
      e.removeCard(p, { uid: it.uid, id: it.id });
      const c = seen[k];
      pl.deck.splice(pl.deck.indexOf(c), 1);
      pl.hand.push(c);
      e.shuffle(pl.deck);
      await e.say(`Journal Entry é banida e busca ${e.name(c)} (mostrada ao oponente).`, p);
      await TH.afterRetrieve(e, p);
      await e.emit({ t: 'sync' });
      return true;
    }
  }
  return undefined;
}

/** Põe em jogo um personagem do descarte, na fileira do nível dele. */
async function putFromDiscardCard(e: Engine, p: number, c: Card, by?: Unit): Promise<Unit> {
  const d = def(c.id);
  const pl = e.s.players[p];
  const r = (d.entersAs ?? d.level) - 1;
  while (pl.ranks.length <= r) pl.ranks.push([]);
  const slot = await e.pickSlot(p, p, r);
  const nu = await e.putIntoPlay(p, c, r, Math.max(0, slot), false);
  await enterFromDiscard(e, nu);
  if (by) await afterReturn(e, by, nu);
  return nu;
}

/** Tepheroth's Scepter, Reação: depois que este mago põe um personagem do descarte em jogo, gasta o Cetro: o personagem ganha o traço Morto-vivo e +1 PV para sempre. */
export async function afterReturn(e: Engine, by: Unit, nu: Unit): Promise<void> {
  if (!e.inPlay(by) || !e.inPlay(nu) || !e.hasClass(by, 'wizard')) return;
  const sc = by.items.find((i) => i.id === N.scepter && i.orient === 'ready');
  if (!sc) return;
  const c = await e.askReact(by.owner, `${e.name(nu)} voltou do descarte. Reagir?`, [{ label: `Tepheroth's Scepter (gastar): ${e.name(nu)} ganha Morto-vivo e +1 PV para sempre`, unitUid: by.uid }]);
  if (c !== 0) return;
  sc.orient = 'spent';
  nu.perm = [...(nu.perm ?? []).filter((k) => k !== 'trait:Undead'), 'trait:Undead'];
  nu.permHp = (nu.permHp ?? 0) + 1;
  await e.emit({ t: 'ability', unit: nu.uid, text: 'Morto-vivo, +1 PV' });
  await e.emit({ t: 'sync' });
}

/** Tira o personagem do jogo sem ele morrer (Bolt of Unrest: "banish"). */
async function banishUnit(e: Engine, u: Unit): Promise<void> {
  if (!e.inPlay(u)) return;
  const pl = e.s.players[u.owner];
  const at = e.pos(u);
  pl.ranks[at.r].splice(at.i, 1);
  for (const it of u.items) e.discardItem(u.owner, it);
  u.items = [];
  for (const k of u.attached ?? []) e.s.players[k.owner ?? u.owner].discard.push(k);
  u.attached = [];
  for (const k of u.scribed ?? []) pl.discard.push(k);
  u.scribed = [];
  e.trim(u.owner);
  e.removeCard(u.owner, { uid: u.uid, id: u.id });
  await e.emit({ t: 'death', unit: u.uid, id: u.id, owner: u.owner, banish: true });
}

const cardsByLevelDesc = (cs: Card[]) => [...cs].sort((a, b) => def(b.id).level - def(a.id).level);
/** Grave Robbing: personagens de nível menor que o do mago, no seu descarte (melhor primeiro; a IA escolhe o primeiro). */
const graveCands = (e: Engine, u: Unit): Card[] => cardsByLevelDesc(e.s.players[u.owner].discard.filter((c) => def(c.id).type === 'character' && !def(c.id).warlord && def(c.id).level < e.level(u)));
const graveWarlord = (e: Engine, p: number): Unit | undefined => e.units(p).find((x) => x.warlord);
const gravePending = (e: Engine, p: number): string | undefined => (graveWarlord(e, p)?.perm ?? []).find((k) => k.startsWith('grave:'));
/** Bolt of Unrest: personagem de nível igual ou menor que o do mago, em qualquer descarte. */
const boltCands = (e: Engine, u: Unit): { c: Card; q: number }[] =>
  e
    .seats()
    .flatMap((q) => e.s.players[q].discard.filter((c) => def(c.id).type === 'character' && !def(c.id).warlord && def(c.id).level <= e.level(u)).map((c) => ({ c, q })))
    .sort((a, b) => def(b.c.id).level - def(a.c.id).level);
/** Bloodstone Rose: Morto-vivo de nível 1 ou 2 no descarte. */
const roseCands = (e: Engine, p: number): Card[] => cardsByLevelDesc(e.s.players[p].discard.filter((c) => def(c.id).type === 'character' && def(c.id).traits.includes('Undead') && def(c.id).level <= 2));

/**
 * Grave Robbing: na próxima Ordem de quem lançou, a Ordem é pulada e o morto entra na primeira fileira com 1 PV e Morto-vivo.
 * Chamado pelo motor no começo de cada vez do jogador na fase de ordens. Devolve true se a vez foi gasta assim.
 */
export async function pendingOrder(e: Engine, p: number): Promise<boolean> {
  const w = graveWarlord(e, p);
  const k = gravePending(e, p);
  if (!w || !k) return false;
  w.perm = (w.perm ?? []).filter((x) => x !== k);
  const [, cuid, necro, caster] = k.split(':');
  const pl = e.s.players[p];
  const c = pl.discard.find((x) => x.uid === Number(cuid));
  await e.say('Grave Robbing: a Ordem é usada para desenterrar o morto.', p);
  if (!c || !e.rankOpen(p, 0)) {
    e.log('Grave Robbing: o alvo não está mais no descarte ou a primeira fileira está cheia.');
    return true;
  }
  while (pl.ranks.length < 1) pl.ranks.push([]);
  const slot = await e.pickSlot(p, p, 0);
  const nu = await e.putIntoPlay(p, c, 0, Math.max(0, slot), false);
  if (!e.inPlay(nu)) return true;
  nu.perm = [...(nu.perm ?? []).filter((x) => x !== 'trait:Undead'), 'trait:Undead'];
  nu.permHp = 1 - def(nu.id).hp;
  nu.wounds = 0;
  if (necro !== '1') nu.perm.push('suicidal:' + e.s.turn); // não Necromante: morre no fim do turno
  await e.emit({ t: 'ability', unit: nu.uid, text: 'Desenterrado: 1 PV, Morto-vivo' });
  await enterFromDiscard(e, nu);
  const by = e.units(p).find((x) => x.uid === Number(caster));
  if (by) await afterReturn(e, by, nu);
  await e.fixIllegal();
  return true;
}

export async function enterFromDiscard(e: Engine, nu: Unit): Promise<void> {
  // Ardanaalis: depois de entrar em jogo vindo do descarte, golpe corpo a corpo.
  if (nu.id === N.ardanaalis && e.canAct(nu) && e.meleeTargets(nu).length) {
    const c = await e.askReact(nu.owner, 'Ardanaalis voltou do descarte. Reagir?', [{ label: 'Ardanaalis: golpe corpo a corpo', unitUid: nu.uid }]);
    if (c === 0) await e.strike(nu, {});
  }
}

// ------------------------------------------------------------------ ações

interface Act {
  usable: (e: Engine, u: Unit) => boolean;
  run: (e: Engine, p: number, u: Unit, card: Card) => Promise<boolean>;
  ai?: (e: Engine, u: Unit) => number;
}

const rangedAct = (base: number, extra = 0, spell = true): Act => ({
  usable: (e, u) => u.orient === 'ready' && e.rangedTargets(u).length > 0,
  run: async (e, p, u, card) => {
    await e.withActionCard(p, u, card, async () => {
      await spend(e, u);
      await e.strike(u, { ranged: true, base, extra, spell });
    });
    return true;
  },
  ai: () => 1 + base * 0.1 + extra,
});

export const ACTS: Record<string, Act> = {
  ...OL.ACTS,
  ...RS.ACTS,
  ...FL.ACTS,
  ...TH.ACTS,
  ...BG.ACTS,
  ...FX2.ACTS,
  // Pull the Strings: o alvo passa para o seu lado até o fim do turno.
  X114: {
    usable: (e, u) => u.orient === 'ready' && e.foeUnits(u.owner).some((x) => !x.warlord && e.level(x) < e.level(u) && !e.warded(x, u.owner)),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.foeUnits(p).filter((x) => !x.warlord && e.level(x) < e.level(u) && !e.warded(x, p)), 'Pull the Strings: quem você controla?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        if (await canceled(e, t, p, u)) return;
        if (await save(e, t, 20, 'Teste de vontade (Pull the Strings)')) return;
        if (!e.inPlay(t)) return;
        const at = e.pos(t);
        await takeControl(e, t, p, at.r, at.i);
        if (e.inPlay(t)) {
          t.perm = [...(t.perm ?? []), 'puppet'];
          t.temp.stealth += 15;
        }
      });
      return true;
    },
    ai: (e, u) => (e.foeUnits(u.owner).some((x) => !x.warlord && e.level(x) < e.level(u) && e.level(x) >= 3) ? 1.1 : -0.5),
  },
  [N.graveRobbing]: {
    usable: (e, u) => u.orient === 'ready' && !gravePending(e, u.owner) && !!graveWarlord(e, u.owner) && graveCands(e, u).length > 0 && e.rankOpen(u.owner, 0),
    run: async (e, p, u, card) => {
      const cs = graveCands(e, u);
      if (!cs.length) return false;
      const k = await e.pickOption(p, 'Grave Robbing: quem você desenterra na próxima Ordem?', cs.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), true, 'fromDiscard');
      if (k < 0) return false;
      const w = graveWarlord(e, p);
      if (!w) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        w.perm = [...(w.perm ?? []), `grave:${cs[k].uid}:${e.hasTrait(u, 'Necromancer') ? 1 : 0}:${u.uid}`];
        await e.emit({ t: 'ability', unit: u.uid, text: 'Grave Robbing: próxima Ordem desenterra' });
      });
      return true;
    },
    // só vale com um bom morto no descarte; com Necromante o morto fica, sem ele morre no fim do turno
    ai: (e, u) => {
      const best = graveCands(e, u)[0];
      if (!best) return -1;
      const lv = def(best.id).level;
      return e.hasTrait(u, 'Necromancer') ? (lv >= 2 ? 0.5 + 0.3 * lv : 0.2) : lv >= 3 ? 0.4 : -0.3;
    },
  },
  [N.boltUnrest]: {
    usable: (e, u) => u.orient === 'ready' && boltCands(e, u).length > 0 && e.rankOpen(u.owner, 0) && e.foes(u.owner).some((q) => (e.s.players[q].ranks[0] ?? []).length > 0),
    run: async (e, p, u, card) => {
      const cs = boltCands(e, u);
      if (!cs.length) return false;
      const k = await e.pickOption(p, 'Bolt of Unrest: qual morto golpeia?', cs.map(({ c, q }) => `${e.name(c)} (nível ${def(c.id).level}, descarte ${q === p ? 'seu' : 'do oponente'})`), true, 'fromDiscard');
      if (k < 0) return false;
      const { c, q } = cs[k];
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const from = e.s.players[q].discard;
        if (!from.includes(c)) return;
        from.splice(from.indexOf(c), 1);
        const slot = await e.pickSlot(p, p, 0);
        const nu = await e.putIntoPlay(p, c, 0, Math.max(0, slot), true);
        nu.orient = 'ready';
        await enterFromDiscard(e, nu);
        if (e.inPlay(nu) && e.canAct(nu) && e.meleeTargets(nu).length) await e.strike(nu, {});
        if (e.inPlay(nu)) await banishUnit(e, nu);
        else {
          // morreu no golpe: banido mesmo assim (sai do descarte)
          const d = e.s.players[p].discard;
          const j = d.findIndex((x) => x.uid === c.uid);
          if (j >= 0) d.splice(j, 1);
        }
        await e.fixIllegal();
      });
      return true;
    },
    // um golpe grátis de um morto forte, que some depois: bom com personagem de nível alto e alvo na frente inimiga
    ai: (e, u) => {
      const best = boltCands(e, u)[0];
      return best && def(best.c.id).level >= 3 ? 0.5 + 0.2 * def(best.c.id).level : 0.2;
    },
  },
  [N.churning]: rangedAct(3, 1),
  [N.flameArrows]: {
    usable: (e, u) => u.orient === 'ready' && e.rangedTargets(u).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.rangedTargets(u), 'Flame Arrows: primeiro alvo', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      const adj = e.adjacent(t);
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        await e.strike(u, { ranged: true, base: 2, spell: true, target: t });
        const rest = adj.filter((x) => e.inPlay(x));
        const t2 = rest.length ? await e.pickUnit(p, rest, 'Flame Arrows: segundo alvo (vizinho do primeiro)', 'strike', { actor: u.uid, skip: 'Não golpear' }) : null;
        if (t2 && e.inPlay(u) && !e.spellCanceled) await e.strike(u, { ranged: true, base: 2, spell: true, target: t2 });
      });
      return true;
    },
    ai: () => 1.4,
  },
  [N.chainLightning]: {
    usable: (e, u) => u.orient === 'ready' && e.rangedTargets(u).length > 0,
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const used = new Set<number>();
        let last: { owner: number; r: number } | null = null;
        for (const base of [7, 4, 0]) {
          if (!e.inPlay(u) || e.spellCanceled) break;
          let cands = last ? e.units(last.owner).filter((x) => Math.abs(e.pos(x).r - last!.r) === 1 && !used.has(e.pos(x).r)) : e.rangedTargets(u);
          if (!cands.length) break;
          const t = await e.pickUnit(p, cands, `Chain Lightning: golpe à distância +${base}`, 'strike', { actor: u.uid, auto: !last, skip: last ? 'Parar' : undefined });
          if (!t) break;
          const at = { owner: t.owner, r: e.pos(t).r };
          used.add(at.r);
          let killed = false;
          await e.strike(u, { ranged: true, base, extra: 1, spell: true, target: t, onKill: async () => { killed = true; } });
          if (!killed) break;
          last = at;
          cands = [];
        }
      });
      return true;
    },
    ai: () => 1.8,
  },
  [N.chainPsyche]: {
    usable: (e, u) => u.orient === 'ready' && e.foeUnits(u.owner).some((x) => e.dist(u, x) <= 3 && !e.warded(x, u.owner)),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, foesWithin(e, u, 3), 'Chain the Psyche: quem faz o teste?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        if (await canceled(e, t, p, u)) return;
        if (!(await save(e, t, 21, 'Teste de magia (Chain the Psyche)'))) await e.applyWounds(t, 2, u);
      });
      return true;
    },
    ai: () => 1.6,
  },
  [N.curseSpire]: {
    usable: (e, u) => u.orient === 'ready' && foesWithin(e, u, 3).length > 0,
    run: async (e, p, u, card) => {
      const n = e.hasTrait(u, 'Illusionist') ? 2 : 1;
      const t1 = await e.pickUnit(p, foesWithin(e, u, 3), 'Curse of Broken Spire: alvo', 'strike', { cancel: true, actor: u.uid });
      if (!t1) return false;
      const rest = foesWithin(e, u, 3).filter((x) => x !== t1);
      const t2 = n > 1 && rest.length ? await e.pickUnit(p, rest, 'Curse of Broken Spire: segundo alvo (Ilusionista)', 'strike', { actor: u.uid, skip: 'Só um' }) : null;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const dc = 8 + e.skill(u) + (e.hasTrait(u, 'Necromancer') ? 5 : 0);
        for (const t of [t1, t2]) {
          if (!t || (await canceled(e, t, p, u))) continue;
          if (!(await save(e, t, dc, `Teste de magia (Curse of Broken Spire, CD ${dc})`))) {
            await e.applyWounds(t, 1, u);
            if (e.hasTrait(u, 'Summoner')) await searchToHand(e, p, (d) => d.type === 'character' && d.level <= e.level(u), 'Curse of Broken Spire');
          }
        }
      });
      return true;
    },
    ai: () => 1.2,
  },
  [N.dimDoor]: {
    usable: (e, u) => u.orient === 'ready',
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        let left = e.level(u) + 2;
        const done = new Set<number>();
        for (;;) {
          const cands = e.units().filter((x) => !done.has(x.uid) && e.level(x) <= left && (x.owner === p || !e.warded(x, p)));
          const t = await e.pickUnit(p, cands, `Dimension Door: quem se move? (níveis restantes: ${left})`, 'move', { skip: 'Parar' });
          if (!t) break;
          done.add(t.uid);
          left -= e.level(t);
          if (e.isFoe(t.owner, p) && (await canceled(e, t, p, u))) continue;
          await e.journey(t, p, 'Dimension Door');
        }
      });
      return true;
    },
    ai: () => -0.3,
  },
  [N.extensions]: {
    usable: (e, u) => u.orient === 'ready' && e.s.players[u.owner].deck.length > 0,
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const pl = e.s.players[p];
        const top = pl.deck.splice(0, e.noFetch(p) ? 0 : 5);
        const k = await e.pickOption(p, 'Extensions: qual carta vai para a mão?', [...top.map((c) => e.name(c)), 'Nenhuma'], false, 'search');
        if (k >= 0 && k < top.length) pl.hand.push(...top.splice(k, 1));
        const where = top.length ? await e.pickOption(p, 'Extensions: as outras voltam para', ['O topo do deck', 'O fundo do deck'], false, 'search') : 0;
        if (where === 1) pl.deck.push(...top);
        else pl.deck.unshift(...top);
        await e.emit({ t: 'sync' });
      });
      return true;
    },
    ai: () => 0.9,
  },
  [N.frozenTomb]: {
    usable: (e, u) => u.orient === 'ready',
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.units().filter((x) => e.dist(u, x) <= 2 && (x.owner === p || !e.warded(x, p))), 'Frozen Tomb: quem é congelado?', 'buff', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        if (e.isFoe(t.owner, p) && (await canceled(e, t, p, u))) return;
        t.limited.push('tomb', 'tomb-w', 'tomb-w');
        await e.emit({ t: 'ability', unit: t.uid, text: '+5 CA, sem ações, anula 2 ferimentos' });
      });
      return true;
    },
    ai: () => 0.3,
  },
  [N.greaterRegen]: {
    usable: (e, u) => u.orient === 'ready' && e.units(u.owner).some((x) => !(x.attached ?? []).some((c) => c.id === N.greaterRegen)),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.friendUnits(p).filter((x) => !(x.attached ?? []).some((c) => c.id === N.greaterRegen)), 'Greater Regeneration: em quem anexar?', 'buff', { cancel: true });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
      });
      attachFromDiscard(e, p, card, t);
      await e.emit({ t: 'ability', unit: t.uid, text: 'Greater Regeneration anexada' });
      return true;
    },
    ai: () => 1.2,
  },
  [N.hail]: {
    usable: (e, u) => u.orient === 'ready' && e.foeUnits(u.owner).some((x) => e.dist(u, x) <= 2),
    run: async (e, p, u, card) => {
      const q = await e.chooseFoe(p, 'De qual oponente?', (o) => e.units(o).some((x) => e.dist(u, x) <= 2));
      if (q < 0) return false;
      const rows = [...new Set(e.units(q).filter((x) => e.dist(u, x) <= 2).map((x) => e.pos(x).r))];
      const k = rows.length > 1 ? await e.pickOption(p, 'Hail Storm: qual fileira inimiga?', rows.map((r) => `Fileira ${r + 1}`), true, 'rank') : 0;
      if (k < 0) return false;
      const r = rows[k];
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        for (const t of [...e.s.players[q].ranks[r]]) if (e.inPlay(u) && e.inPlay(t) && !e.spellCanceled) await e.strike(u, { ranged: true, base: 2, spell: true, target: t });
      });
      return true;
    },
    ai: () => 1.7,
  },
  [N.illDefense]: {
    usable: (e, u) => u.orient === 'ready',
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        u.limited.push('illdef');
        await e.emit({ t: 'ability', unit: u.uid, text: 'Defesa Ilusória' });
      });
      return true;
    },
    ai: () => 0.4,
  },
  [N.invis]: {
    usable: (e, u) => e.units(u.owner).some((x) => e.dist(u, x) <= 2),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.friendUnits(p).filter((x) => e.dist(u, x) <= 2), 'Improved Invisibility: quem fica invisível?', 'buff', { cancel: true });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        t.perm = [...(t.perm ?? []).filter((k) => !k.startsWith('invis:')), 'invis:' + (e.s.turn + 1)];
        t.temp.stealth += 10;
        await e.emit({ t: 'ability', unit: t.uid, text: 'Invisível' });
      });
      return true;
    },
    ai: () => 0.5,
  },
  [N.ironhall]: {
    usable: (e, u) => u.orient === 'ready' && e.foeUnits(u.owner).length > 0,
    run: async (e, p, u, card) => {
      const opts = e.seats().flatMap((o) => e.s.players[o].ranks.map((_, r) => ({ o, r }))).filter((x) => e.s.players[x.o].ranks[x.r].length);
      const k = await e.pickOption(p, "Ironhall's Rise: qual fileira?", opts.map((x) => `${x.o === p ? 'Sua' : e.seats().length > 2 ? e.s.players[x.o].name + ':' : 'Inimiga'} fileira ${x.r + 1}`), true, 'rank');
      if (k < 0) return false;
      const { o, r } = opts[k];
      const dc = e.hasTrait(u, 'Gargoyle') ? 20 : 15;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        for (const t of [...e.s.players[o].ranks[r]]) {
          if (!e.inPlay(t) || (e.isFoe(t.owner, p) && e.warded(t, p))) continue;
          if (await save(e, t, dc, `Teste de destreza (Ironhall's Rise, CD ${dc})`)) continue;
          await e.moveUnit(t, 1, p);
          if (e.inPlay(t)) await (SN.firm(t) ? null : spend(e, t));
        }
      });
      return true;
    },
    ai: () => 0.8,
  },
  [N.lordly]: {
    usable: (e, u) => e.foeUnits(u.owner).some((x) => e.dist(u, x) <= 2 && x.orient !== 'stunned'),
    run: async (e, p, u, card) => {
      const opts = ['Ordem: inimigos a até 2 fileiras, teste de magia (CD perícia) ou atordoados'];
      if (u.orient === 'ready') opts.push('Ordem de Gastar: teste de magia (CD 5 + perícia) ou gastos (gasto que falha fica atordoado)');
      const c = await e.pickOption(p, 'Lordly Might', opts, true, 'mode');
      if (c < 0) return false;
      await e.withActionCard(p, u, card, async () => {
        if (c === 1) await spend(e, u);
        const dc = (c === 1 ? 5 : 0) + e.skill(u);
        for (const t of foesWithin(e, u, 2).filter((x) => x.orient !== 'stunned')) {
          if (!e.inPlay(t) || (await save(e, t, dc, `Teste de magia (Lordly Might, CD ${dc})`))) continue;
          if (c === 0 || t.orient === 'spent') await stun(e, t);
          else await (SN.firm(t) ? null : spend(e, t));
        }
      });
      return true;
    },
    ai: (e, u) => 0.4 * foesWithin(e, u, 2).length,
  },
  [N.massHall]: {
    usable: (e, u) => u.orient === 'ready',
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        u.perm = [...(u.perm ?? []).filter((k) => k !== 'masshall'), 'masshall'];
        await e.emit({ t: 'ability', unit: u.uid, text: 'Alucinação em massa' });
      });
      return true;
    },
    ai: () => 1,
  },
  [N.metamorphosis]: {
    usable: (e, u) => e.hasTrait(u, 'Monster') && e.s.players[u.owner].hand.some((c) => def(c.id).type === 'character' && def(c.id).traits.includes('Monster') && def(c.id).level <= e.level(u) + 2 && !def(c.id).warlord),
    run: async (e, p, u, card) => {
      const pl = e.s.players[p];
      const cs = pl.hand.filter((c) => c !== card && def(c.id).type === 'character' && def(c.id).traits.includes('Monster') && def(c.id).level <= e.level(u) + 2 && !def(c.id).warlord);
      const k = await e.pickOption(p, 'Metamorphosis: qual Monstro entra no lugar?', cs.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), true, 'play');
      if (k < 0) return false;
      await e.withActionCard(p, u, card, async () => {
        const at = e.pos(u);
        await e.kill(u);
        const rr = Math.min(at.r, pl.ranks.length);
        await e.putIntoPlay(p, cs[k], rr, Math.min(at.i, pl.ranks[rr]?.length ?? 0), false);
      });
      await e.fixIllegal();
      return true;
    },
    ai: () => 1.5,
  },
  [N.phantasm]: {
    usable: (e, u) => u.orient === 'ready' && !e.noFetch(u.owner) && e.s.players[u.owner].deck.some((c) => def(c.id).type === 'character' && !def(c.id).warlord && def(c.id).level <= e.level(u)),
    run: async (e, p, u, card) => {
      const pl = e.s.players[p];
      const cs = e.noFetch(p) ? [] : [...new Map(pl.deck.filter((c) => def(c.id).type === 'character' && !def(c.id).warlord && def(c.id).level <= e.level(u)).map((c) => [c.id, c])).values()];
      const k = await e.pickOption(p, 'Phantasm: quem entra na primeira fileira?', cs.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), true, 'search');
      if (k < 0) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const c = cs[k];
        pl.deck.splice(pl.deck.indexOf(c), 1);
        pl.hand.push(c);
        e.shuffle(pl.deck);
        const slot = await e.pickSlot(p, p, 0);
        const nu = await e.putIntoPlay(p, c, 0, Math.max(0, slot), true);
        nu.perm = [...(nu.perm ?? []), 'phantasm'];
      });
      return true;
    },
    ai: () => 1.6,
  },
  [N.returnToUs]: {
    usable: (e, u) => u.orient === 'ready' && e.s.players[u.owner].discard.some((c) => def(c.id).type === 'character' && def(c.id).level < e.level(u)),
    run: async (e, p, u, card) => {
      const pl = e.s.players[p];
      let n = 1;
      if (pl.hand.length > 1) {
        const c = await e.pickOption(p, 'Return to Us: descartar uma carta para trazer dois?', ['Descartar uma carta (trazer dois)', 'Não (trazer um)'], true, 'discard');
        if (c < 0) return false;
        if (c === 0) {
          const others = pl.hand.filter((x) => x !== card);
          const k = await e.pickOption(p, 'Qual carta descartar?', others.map((x) => e.name(x)), false, 'discard');
          const d = others[Math.max(0, k)];
          pl.hand.splice(pl.hand.indexOf(d), 1);
          pl.discard.push(d);
          n = 2;
        }
      }
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        for (let i = 0; i < n; i++) {
          const cs = pl.discard.filter((c) => def(c.id).type === 'character' && def(c.id).level < e.level(u));
          if (!cs.length) break;
          const k = cs.length > 1 ? await e.pickOption(p, 'Return to Us: quem volta para a mão?', cs.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), false, 'fromDiscard') : 0;
          const c = cs[Math.max(0, k)];
          pl.discard.splice(pl.discard.indexOf(c), 1);
          pl.hand.push(c);
        }
        await e.emit({ t: 'sync' });
      });
      return true;
    },
    ai: () => 1.1,
  },
  [N.riseObey]: {
    usable: (e, u) => u.orient === 'ready' && !e.noFetch(u.owner) && e.s.players[u.owner].deck.some((c) => def(c.id).type === 'character'),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        await searchToHand(e, p, (d) => d.type === 'character' && !d.warlord, 'Rise, and Obey!');
      });
      return true;
    },
    ai: () => 1.2,
  },
  [N.stolenDestiny]: {
    usable: (e, u) => u.orient === 'ready' && !u.warlord && e.foeUnits(u.owner).some((x) => !x.warlord && e.dist(u, x) <= 2 && !e.warded(x, u.owner)),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, foesWithin(e, u, 2).filter((x) => !x.warlord), 'Stolen Destiny: quem você tenta tomar?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        if (await canceled(e, t, p, u)) return;
        if (await save(e, t, 15, 'Teste de destino (Stolen Destiny)')) return;
        if (!e.inPlay(u) || !e.inPlay(t)) return;
        const at = e.pos(u);
        // Morrer é o custo da ação: Redu Tam, Winti, Servos (Firam, Sanai, Carr) reagem.
        await OL.payKill(e, u);
        if (!e.inPlay(t)) return;
        await takeControl(e, t, p, at.r, at.i);
      });
      return true;
    },
    ai: (e, u) => (e.foeUnits(u.owner).some((x) => !x.warlord && e.dist(u, x) <= 2 && e.level(x) > e.level(u)) ? 1.4 : -0.5),
  },
  [N.strengthen]: {
    usable: () => true,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.friendUnits(p), 'Strengthen: quem ganha +1 nível?', 'buff', { cancel: true, auto: true });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        t.temp.level += 1;
        await e.emit({ t: 'ability', unit: t.uid, text: '+1 nível' });
      });
      return true;
    },
    ai: () => 0.2,
  },
  [N.suicidal]: {
    usable: (e, u) => u.orient === 'ready' && e.pos(u).r > 0 && !u.warlord,
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        await e.moveUnit(u, -1, p);
        u.perm = [...(u.perm ?? []), 'suicidal:' + e.s.turn];
        if (e.inPlay(u) && e.pos(u).r === 0 && e.canAct(u)) {
          u.limited.push('suicidal-x');
          for (let k = 0; k < e.strikes(u) && e.inPlay(u) && e.meleeTargets(u).length; k++) await e.strike(u, { k });
        }
      });
      return true;
    },
    ai: () => 0.1,
  },
  [N.sustaining]: {
    usable: (e, u) => u.orient === 'ready' && e.units(u.owner).some((x) => x.orient === 'spent' && e.level(x) < e.level(u)),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.friendUnits(p).filter((x) => x.orient === 'spent' && e.level(x) < e.level(u)), 'Sustaining Aura: quem se prepara?', 'ready', { cancel: true });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        t.orient = 'ready';
        await e.emit({ t: 'orient', unit: t.uid });
        if (e.hasTrait(u, 'Cantor')) {
          t.temp.atk += 5;
          t.temp.ac += 5;
        }
        if (e.hasTrait(u, 'Druid')) await e.journey(t, p, 'Sustaining Aura');
      });
      return true;
    },
    ai: () => 1,
  },
  [N.tsunami]: {
    usable: (e, u) => u.orient === 'ready' && e.foeUnits(u.owner).some((x) => e.dist(u, x) <= 2),
    run: async (e, p, u, card) => {
      const q = await e.chooseFoe(p, 'De qual oponente?', (o) => e.units(o).some((x) => e.dist(u, x) <= 2));
      if (q < 0) return false;
      const rows = [...new Set(e.units(q).filter((x) => e.dist(u, x) <= 2).map((x) => e.pos(x).r))];
      const k = rows.length > 1 ? await e.pickOption(p, 'Tsunami: qual fileira inimiga?', rows.map((r) => `Fileira ${r + 1}`), true, 'rank') : 0;
      if (k < 0) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const dc = 5 + e.skill(u);
        for (const t of [...(e.s.players[q].ranks[rows[k]] ?? [])]) {
          if (!e.inPlay(t) || e.warded(t, p)) continue;
          const a = await save(e, t, dc, `Teste de magia (Tsunami, CD ${dc})`);
          const b = e.inPlay(t) && (await save(e, t, dc, `Teste de magia (Tsunami, CD ${dc})`));
          if (a && b) continue;
          await (SN.firm(t) ? null : spend(e, t));
          if (!a && !b) await e.applyWounds(t, 2, u);
        }
      });
      return true;
    },
    ai: () => 1.5,
  },
  [N.whirlwind]: {
    usable: (e, u) => e.foeUnits(u.owner).some((x) => x.orient !== 'stunned' && !e.warded(x, u.owner)),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.foeUnits(p).filter((x) => x.orient !== 'stunned' && !e.warded(x, p)), 'Whirlwind: quem pode ser atordoado?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        if (await canceled(e, t, p, u)) return;
        if (!(await save(e, t, 15, 'Teste de magia (Whirlwind)'))) await stun(e, t);
      });
      return true;
    },
    ai: () => 1.3,
  },
  [N.bearSoul]: {
    usable: (e, u) => e.meleeTargets(u).length > 0,
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await e.strike(u, {});
      });
      const pl = e.s.players[p];
      const c = await e.pickOption(p, "Bear's Soul: embaralhar a carta de volta no deck?", ['Sim', 'Não'], false, 'shuffle');
      if (c === 0 && pl.discard.includes(card)) {
        pl.discard.splice(pl.discard.indexOf(card), 1);
        pl.deck.push(card);
        e.shuffle(pl.deck);
      }
      return true;
    },
    ai: () => 1.2,
  },
  [N.flameBlade]: {
    usable: (e, u) => e.meleeTargets(u).length > 0 || e.rangedTargets(u).length > 0,
    run: async (e, p, u, card) => {
      const opts = [];
      if (e.meleeTargets(u).length) opts.push('Golpe corpo a corpo +5');
      if (e.rangedTargets(u).length) opts.push('Golpe à distância +5');
      const c = opts.length > 1 ? await e.pickOption(p, 'Flame Blade', opts, true, 'mode') : 0;
      if (c < 0) return false;
      const ranged = opts[c].includes('distância');
      await e.withActionCard(p, u, card, async () => {
        await e.strike(u, { ranged, base: 5 });
      });
      return true;
    },
    ai: () => 1.3,
  },
  [N.obliterate]: {
    usable: (e, u) => u.orient === 'ready' && e.pos(u).r === 0 && e.foeUnits(u.owner).some((x) => !x.warlord && e.dist(u, x) <= 2),
    run: async (e, p, u, card) => {
      const cands = e.foeUnits(p).filter((x) => !x.warlord && e.dist(u, x) <= 2);
      const t1 = await e.pickUnit(p, cands, 'Obliterate: primeiro alvo', 'strike', { cancel: true, actor: u.uid });
      if (!t1) return false;
      const rest = cands.filter((x) => x !== t1);
      const t2 = rest.length ? await e.pickUnit(p, rest, 'Obliterate: segundo alvo', 'strike', { actor: u.uid, skip: 'Só um' }) : null;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        for (const t of [t1, t2]) {
          if (!t || !e.inPlay(t) || !e.inPlay(u)) continue;
          await e.strike(u, { target: t, onHit: undefined });
          if (e.inPlay(t) && e.pos(t).r > 0 && t.limited.includes('n-hitby:' + u.uid)) await e.moveUnit(t, -1, p);
        }
        // "Faça um ataque sem gastar"
        for (let k = 0; k < e.strikes(u) && e.inPlay(u) && e.meleeTargets(u).length; k++) await e.strike(u, { k });
      });
      return true;
    },
    ai: () => 1.8,
  },
};

/** Busca no deck uma carta que passa no filtro e põe na mão (mostrada ao oponente). */
async function searchToHand(e: Engine, p: number, ok: (d: CardDef) => boolean, who: string): Promise<void> {
  const pl = e.s.players[p];
  const cs = e.noFetch(p) ? [] : [...new Map(pl.deck.filter((c) => ok(def(c.id))).map((c) => [c.id, c])).values()];
  if (!cs.length) return;
  const k = await e.pickOption(p, `${who}: qual carta buscar?`, cs.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), false, 'search');
  const c = cs[Math.max(0, k)];
  pl.deck.splice(pl.deck.indexOf(c), 1);
  pl.hand.push(c);
  e.shuffle(pl.deck);
  await e.say(`${who}: busca ${e.name(c)} (mostrada ao oponente).`, p);
  await TH.afterRetrieve(e, p);
}

/** Tira do descarte a carta de ação recém-usada e anexa ao personagem. */
function attachFromDiscard(e: Engine, p: number, card: Card, t: Unit): void {
  const pl = e.s.players[p];
  const k = pl.discard.indexOf(card);
  if (k >= 0 && e.inPlay(t)) {
    pl.discard.splice(k, 1);
    (t.attached ??= []).push({ uid: card.uid, id: card.id, owner: p });
  }
}

/** Toma o controle de um personagem inimigo para sempre (Stolen Destiny). */
async function takeControl(e: Engine, t: Unit, p: number, r: number, i: number): Promise<void> {
  const from = e.s.players[t.owner];
  const at = e.pos(t);
  from.ranks[at.r].splice(at.i, 1);
  e.trim(t.owner);
  t.owner = p;
  for (const it of t.items) void it;
  const pl = e.s.players[p];
  const rr = Math.min(r, pl.ranks.length);
  while (pl.ranks.length <= rr) pl.ranks.push([]);
  pl.ranks[rr].splice(Math.min(i, pl.ranks[rr].length), 0, t);
  await e.emit({ t: 'ability', unit: t.uid, text: 'Mudou de lado!' });
  await e.emit({ t: 'sync' });
  await e.fixIllegal();
}

// ------------------------------------------------------------------ reações

/** Depois que um personagem entra em jogo (da mão ou de outro lugar). */
export async function onEnter(e: Engine, nu: Unit): Promise<void> {
  await OL.onEnter(e, nu);
  await RS.onEnter(e, nu);
  await TH.onEnter(e, nu);
  await BG.onEnter(e, nu);
  await FX.onEnter(e, nu);
  const p = nu.owner;
  const pl = e.s.players[p];
  if (!e.canAct(nu)) return;
  switch (nu.id) {
    case N.jevae: {
      // Reação de Gastar: teste de magia (CD 9) em toda uma primeira fileira inimiga, ou um ferimento.
      if (nu.orient !== 'ready' || !e.foes(p).some((q) => (e.s.players[q].ranks[0] ?? []).length)) return;
      const c = await e.askReact(p, 'Jevae entrou. Reagir?', [{ label: 'Jevae (fica gasta): a primeira fileira inimiga faz teste de magia (CD 9) ou sofre um ferimento', unitUid: nu.uid }]);
      if (c !== 0) return;
      await spend(e, nu);
      const q = await e.chooseFoe(p, 'Jevae: qual primeira fileira?', (o) => (e.s.players[o].ranks[0] ?? []).length > 0);
      for (const t of [...(e.s.players[q]?.ranks[0] ?? [])]) if (e.inPlay(t) && !e.warded(t, p) && !(await save(e, t, 9, 'Teste de magia (Jevae)'))) await e.applyWounds(t, 1, nu);
      return;
    }
    case N.kapix: {
      const its = e.units().filter((x) => !RS.itemsLocked(x) && (e.dist(nu, x) <= 2 || x.owner === p)).flatMap((x) => x.items.map((i) => ({ x, i })));
      if (!its.length) return;
      const c = await e.askReact(p, 'Kapix entrou. Reagir?', [{ label: 'Kapix: descartar um item a até duas fileiras', unitUid: nu.uid }]);
      if (c !== 0) return;
      const k = its.length > 1 ? await e.pickOption(p, 'Kapix: qual item é descartado?', its.map(({ x, i }) => `${e.name(i)} (${e.name(x)})`), false, 'enemyItem') : 0;
      const { x, i } = its[Math.max(0, k)];
      x.items.splice(x.items.indexOf(i), 1);
      e.discardItem(x.owner, i);
      await e.emit({ t: 'sync' });
      return;
    }
    case N.fayed: {
      const cs = pl.discard.filter((c) => def(c.id).type === 'action' && e.isSpell(c.id) && e.canPerform(nu, c.id) && e.actionUsable(nu, c.id));
      if (!cs.length) return;
      const k = await e.pickOption(p, 'Fayed Dythanus: lançar uma magia do descarte? (depois é banida)', [...cs.map((c) => e.name(c)), 'Nenhuma'], false, 'fromDiscard');
      if (k >= 0 && k < cs.length) {
        e.castFrom = 'discard';
        await e.doAction(p, nu, cs[k]);
        e.castFrom = 'hand';
      }
      return;
    }
    case N.clayGolem: {
      // Cada um só é escolhido uma vez: quem não pode ser atordoado (Getraxos) não volta à lista.
      const used = new Set<Unit>();
      for (const mode of ['atordoar', 'matar'] as const) {
        for (;;) {
          const cs = e.units(p).filter((x) => x !== nu && !x.warlord && x.orient === 'ready' && !used.has(x));
          const t = await e.pickUnit(p, cs, mode === 'atordoar' ? 'Clay Golem: atordoar quem? (+1 ATK e CA para sempre)' : 'Clay Golem: matar quem? (+1 PV para sempre)', 'spendCost', { skip: 'Ninguém mais' });
          if (!t || !e.inPlay(nu)) break;
          used.add(t);
          if (mode === 'atordoar') {
            await stun(e, t);
            nu.permAtk = (nu.permAtk ?? 0) + 1;
            nu.permAc = (nu.permAc ?? 0) - 1;
          } else {
            await e.kill(t);
            nu.permHp = (nu.permHp ?? 0) + 1;
          }
          await e.emit({ t: 'ability', unit: nu.uid, text: mode === 'atordoar' ? '+1 ATK e CA' : '+1 PV' });
        }
      }
      await e.fixIllegal();
      return;
    }
    case N.lostBride:
      await e.drawCards(p, 1);
      return;
    case N.ssslik:
      if (e.units(p).some((x) => x.warlord && e.faction(x) === 'mercenary')) {
        nu.temp.atk += 2;
        await e.emit({ t: 'ability', unit: nu.uid, text: '+2 ATK' });
      }
      return;
    case N.kargaz: {
      const cs = pl.discard.filter((c) => def(c.id).type === 'character' && def(c.id).traits.includes('Undead') && def(c.id).level === 1);
      if (!cs.length) return;
      const c = await e.askReact(p, 'Kargaz Dythanus entrou. Reagir?', [{ label: 'Kargaz: pôr em jogo um Morto-vivo de nível 1 do descarte', unitUid: nu.uid }]);
      if (c === 0) await putFromDiscardCard(e, p, cs[0]);
      return;
    }
    case N.deathFog: {
      const cs = pl.discard.filter((c) => def(c.id).type === 'character' && (def(c.id).traits.includes('Monster') || def(c.id).traits.includes('Undead')));
      if (!cs.length) return;
      const k = await e.pickOption(p, 'Death Fog: trazer um Monstro ou Morto-vivo do descarte para a mão?', [...cs.map((c) => e.name(c)), 'Nenhum'], false, 'fromDiscard');
      if (k >= 0 && k < cs.length) {
        pl.discard.splice(pl.discard.indexOf(cs[k]), 1);
        pl.hand.push(cs[k]);
        await e.emit({ t: 'sync' });
      }
      return;
    }
  }
}

/** Antes do golpe (depois de mirar): true cancela o golpe. */
export async function beforeStrike(e: Engine, a: Unit, t: Unit, ranged: boolean): Promise<boolean> {
  if (await OL.beforeStrike(e, a, t, ranged)) return true;
  if (await RS.beforeStrike(e, a, t, ranged)) return true;
  await FL.beforeStrike(e, a, t);
  await HB.beforeStrike(e, a, t, ranged);
  // Ivory Ring: antes do golpe à distância de outro personagem seu, gaste o anel: +5.
  if (ranged) {
    for (const x of e.units(a.owner)) {
      const ring = x !== a && e.canAct(x) ? x.items.find((i) => i.id === N.ivory && i.orient === 'ready') : undefined;
      if (!ring) continue;
      const c = await e.askReact(a.owner, `${e.name(a)} vai atirar. Reagir?`, [{ label: 'Ivory Ring (gasta o anel): +5 no golpe', unitUid: x.uid }]);
      if (c === 0) {
        ring.orient = 'spent';
        a.limited.push('ivory');
      }
    }
  }
  // Geltran, gasto e alvo de golpe corpo a corpo: um personagem do descarte volta para a mão.
  if (!ranged && t.id === N.geltran && e.isFoe(t.owner, a.owner) && !e.isReady(t)) {
    const pl = e.s.players[t.owner];
    const cs = pl.discard.filter((c) => def(c.id).type === 'character');
    if (cs.length) {
      const k = await e.pickOption(t.owner, 'Geltran: trazer um personagem do descarte para a mão?', [...cs.map((c) => e.name(c)), 'Nenhum'], false, 'fromDiscard');
      if (k >= 0 && k < cs.length) {
        pl.discard.splice(pl.discard.indexOf(cs[k]), 1);
        pl.hand.push(cs[k]);
      }
    }
  }
  // Essila: uma vez por turno, golpe corpo a corpo contra alguém da fileira dela é cancelado e um seu da fileira golpeia.
  if (!ranged && e.isFoe(t.owner, a.owner)) {
    const row = e.s.players[t.owner].ranks[e.pos(t).r] ?? [];
    const es = row.find((x) => x.id === N.essila && e.canAct(x) && !x.limited.includes('essila'));
    if (es) {
      const c = await e.askReact(t.owner, `${e.name(a)} mira ${e.name(t)}. Reagir?`, [{ label: 'Essila: cancelar o golpe e um seu desta fileira golpeia', unitUid: es.uid }]);
      if (c === 0) {
        es.limited.push('essila');
        await e.emit({ t: 'ability', unit: t.uid, text: 'Golpe cancelado' });
        const hit = row.filter((x) => e.canAct(x) && e.meleeTargets(x).length);
        const h = hit.length ? await e.pickUnit(t.owner, hit, 'Essila: quem golpeia?', 'strike', { auto: true }) : null;
        if (h) await e.strike(h, { noRedirect: true });
        return true;
      }
    }
  }
  // Improved Invisibility acaba quando o personagem mira outro.
  if (a.perm?.some((k) => k.startsWith('invis:'))) a.perm = a.perm.filter((k) => !k.startsWith('invis:'));
  // Illusionary Defense: golpe corpo a corpo contra o exército de quem lançou: teste de magia (CD 10 + nível do alvo) ou é cancelado.
  if (!ranged && e.isFoe(t.owner, a.owner) && e.units(t.owner).some((x) => x.limited.includes('illdef'))) {
    if (!(await save(e, a, 10 + e.level(t), 'Teste de magia (Illusionary Defense)'))) {
      await e.emit({ t: 'ability', unit: a.uid, text: 'Golpe cancelado (ilusão)' });
      return true;
    }
  }
  // Mass Hallucination: enquanto quem lançou estiver gasto, golpes do exército alvo exigem teste de percepção (CD 15).
  if (e.isFoe(t.owner, a.owner) && e.units(t.owner).some((x) => x.orient === 'spent' && (x.perm ?? []).includes('masshall'))) {
    if (!(await save(e, a, 15, 'Teste de percepção (Mass Hallucination)'))) {
      await e.emit({ t: 'ability', unit: a.uid, text: 'Golpe cancelado (alucinação)' });
      return true;
    }
  }
  // Amoudasi's Inferno: depois de ser alvo de golpe corpo a corpo, golpe +5 contra quem mirou.
  // (a reação de um Inferno não dispara a de outro Inferno: sem isso, dois Infernos reagem um ao outro para sempre.)
  if (!ranged && t.id === N.inferno && e.isFoe(t.owner, a.owner) && e.canAct(t) && e.dist(t, a) <= 1 && !a.limited.includes('inferno-reagindo')) {
    const c = await e.askReact(t.owner, `${e.name(a)} mira Amoudasi's Inferno. Reagir?`, [{ label: "Amoudasi's Inferno: golpe corpo a corpo +5 contra ele", unitUid: t.uid }]);
    if (c === 0) await infernoGolpe(e, t, a);
    if (!e.inPlay(a) || !e.inPlay(t)) return true;
  }
  // Power Word Kill: depois que um personagem mira este mago com golpe corpo a corpo.
  if (!ranged && e.isFoe(t.owner, a.owner) && e.canAct(t)) {
    const pw = e.s.players[t.owner].hand.find((c) => c.id === N.pwk);
    if (pw && e.canPerform(t, N.pwk)) {
      const c = await e.askReact(t.owner, `${e.name(a)} mira ${e.name(t)}. Reagir?`, [{ label: 'Power Word Kill: teste de magia (CD 20) ou 2 ferimentos', cardUid: pw.uid, unitUid: t.uid }]);
      if (c === 0) {
        await e.withActionCard(t.owner, t, pw, async () => {
          if (!(await save(e, a, 20, 'Teste de magia (Power Word Kill)'))) await e.applyWounds(a, 2, t);
        });
        if (!e.inPlay(a)) return true;
      }
    }
  }
  // Tower Shield: alvo de golpe à distância, gaste o escudo: +10 de CA neste golpe.
  if (ranged && e.isFoe(t.owner, a.owner)) {
    const ts = t.items.find((i) => i.id === N.towerShield && i.orient === 'ready');
    if (ts && e.canAct(t)) {
      const c = await e.askReact(t.owner, `${e.name(a)} mira ${e.name(t)} à distância. Reagir?`, [{ label: 'Tower Shield (gasta o escudo): +10 de CA neste golpe', unitUid: t.uid }]);
      if (c === 0) {
        ts.orient = 'spent';
        t.limited.push('tower');
      }
    }
  }
  // Bracers of Deflection: uma vez por turno, mago alvo de golpe ganha +2 de CA.
  if (e.isFoe(t.owner, a.owner) && e.hasClass(t, 'wizard') && t.items.some((i) => i.id === N.bracers) && !t.limited.includes('bracers')) t.limited.push('bracers');

  // Feint (X404): Reação - quando este personagem for alvo de um golpe, teste de perícia ou o golpe falha.
  if (t.limited.includes('feint')) {
    const skill = e.skill(t);
    const n = e.d20();
    const total = n + skill;
    const ok = n !== 1 && (n === 20 || total >= 10); // CD 10 implícito para teste de perícia
    await e.emit({ t: 'roll', unit: t.uid, dice: [n], kept: n, bonus: skill, total, vs: 10, label: 'Teste de perícia (Feint)', ok });
    if (!ok) {
      await e.emit({ t: 'ability', unit: t.uid, text: 'Golpe falhou (Feint)' });
      return true; // cancela o golpe
    }
    // Feint só funciona uma vez por turno
    const idx = t.limited.indexOf('feint');
    if (idx >= 0) t.limited.splice(idx, 1);
  }

  // Parry (X405): Reação - quando este personagem for alvo de um golpe corpo a corpo, teste de perícia ou o golpe falha.
  if (!ranged && t.limited.includes('parry')) {
    const skill = e.skill(t);
    const n = e.d20();
    const total = n + skill;
    const ok = n !== 1 && (n === 20 || total >= 10);
    await e.emit({ t: 'roll', unit: t.uid, dice: [n], kept: n, bonus: skill, total, vs: 10, label: 'Teste de perícia (Parry)', ok });
    if (!ok) {
      await e.emit({ t: 'ability', unit: t.uid, text: 'Golpe falhou (Parry)' });
      return true; // cancela o golpe
    }
    // Parry só funciona uma vez por turno
    const idx = t.limited.indexOf('parry');
    if (idx >= 0) t.limited.splice(idx, 1);
  }

  // Riposte (X406): Reação - quando este personagem for alvo de um golpe corpo a corpo, teste de perícia ou o golpe falha; se falhar, faça um golpe corpo a corpo contra o atacante.
  if (!ranged && t.limited.includes('riposte')) {
    const skill = e.skill(t);
    const n = e.d20();
    const total = n + skill;
    const ok = n !== 1 && (n === 20 || total >= 10);
    await e.emit({ t: 'roll', unit: t.uid, dice: [n], kept: n, bonus: skill, total, vs: 10, label: 'Teste de perícia (Riposte)', ok });
    if (!ok) {
      await e.emit({ t: 'ability', unit: t.uid, text: 'Golpe falhou, Riposte contra-ataca! (Riposte)' });
      // Contra-ataque: golpe corpo a corpo contra o atacante
      if (e.inPlay(t) && e.inPlay(a) && e.canAct(t) && e.meleeTargets(t).some((x) => x.uid === a.uid)) {
        await e.strike(t, { target: a, base: 0, noRedirect: true });
      }
      return true; // cancela o golpe original
    }
    // Riposte só funciona uma vez por turno
    const idx = t.limited.indexOf('riposte');
    if (idx >= 0) t.limited.splice(idx, 1);
  }

  // Sidestep (X408): Reação - quando este personagem for alvo de um golpe à distância, teste de reflexos ou o golpe falha.
  if (ranged && t.limited.includes('sidestep')) {
    const reflex = e.skill(t); // perícia serve para reflexos
    const n = e.d20();
    const total = n + reflex;
    const ok = n !== 1 && (n === 20 || total >= 10);
    await e.emit({ t: 'roll', unit: t.uid, dice: [n], kept: n, bonus: reflex, total, vs: 10, label: 'Teste de reflexos (Sidestep)', ok });
    if (!ok) {
      await e.emit({ t: 'ability', unit: t.uid, text: 'Golpe à distância falhou (Sidestep)' });
      return true; // cancela o golpe
    }
    // Sidestep só funciona uma vez por turno
    const idx = t.limited.indexOf('sidestep');
    if (idx >= 0) t.limited.splice(idx, 1);
  }

  // Aura of Protection X422: Reação - quando personagem seu for alvo de um golpe, teste de Carisma CD 10 ou o golpe falha.
  if (t.items.some((i) => i.id === 'X422') || (t.perm ?? []).includes('X422')) {
    const cha = await e.charisma(t, false);
    const n = e.d20();
    const total = n + cha;
    const ok = n !== 1 && (n === 20 || total >= 10);
    await e.emit({ t: 'roll', unit: t.uid, dice: [n], kept: n, bonus: cha, total, vs: 10, label: 'Teste de Carisma (Aura of Protection X422 vs golpe)', ok });
    if (!ok) {
      await e.emit({ t: 'ability', unit: t.uid, text: 'Golpe falhou (Aura of Protection)' });
      return true; // cancela o golpe
    }
  }

  return false;
}

/** CA extra só durante o golpe (Tower Shield). */
export function strikeAc(t: Unit): number {
  return (t.limited.includes('tower') ? 10 : 0) + FX4.strikeAc(t);
}

export function endStrike(a: Unit, t: Unit): void {
  OL.endStrike(a);
  a.limited = a.limited.filter((x) => x !== 'ivory');
  const k = t.limited.indexOf('tower');
  if (k >= 0) t.limited.splice(k, 1);
  FX4.endStrike(t);
}

/** Ferimentos extras do golpe (ou 0 para "atordoa em vez de ferir"). */
export async function strikeWounds(e: Engine, a: Unit, t: Unit, ranged: boolean, w: number): Promise<number> {
  w += OL.extraWounds(a);
  w = RS.strikeWounds(e, a, t, ranged, w) + FX4.strikeWounds(a, t, ranged);
  if (!ranged && a.id === RS.R.leon && e.canAct(a) && !(await e.save(t, 14, 'Teste de veneno (Léon Yscar)'))) w++;
  if (!ranged) {
    t.limited.push('n-hitby:' + a.uid);
    if (a.id === N.getraxos || a.id === N.cuttingNorth) w++;
    if (a.limited.includes('suicidal-x')) w += 0;
    // Mistiff: atordoa em vez de ferir.
    if (a.id === N.mistiff) {
      await stun(e, t);
      return 0;
    }
  } else if (a.id === N.kinnell && e.level(t) < e.level(a)) w++;
  return w;
}

/** Depois de um golpe corpo a corpo que acertou. */
export async function afterMeleeHit(e: Engine, a: Unit, t: Unit): Promise<void> {
  await RS.afterMeleeHit(e, a, t);
  await FL.afterMeleeHit(e, a, t);
  await BG.afterMeleeHit(e, a, t);
  // Leviathan: alvo pronto faz teste de reflexos (CD 15) ou fica gasto.
  if (a.id === N.leviathan && e.inPlay(t) && t.orient === 'ready' && !(await save(e, t, 15, 'Teste de reflexos (Leviathan)'))) await (SN.firm(t) ? null : spend(e, t));
  // Unclean Spirits: depois de ferir, cura um ferimento.
  if (a.id === N.unclean && a.wounds > 0) await e.heal(a);
}

/** Antes de sofrer ferimentos: devolve quantos sobram. */
export async function beforeWounds(e: Engine, t: Unit, n: number, src: Unit | null): Promise<number> {
  // Fire Immunity (X419): ignora dano de fogo
  if (src && hasFireImmunity(t) && def(src.id).fire) {
    n = await fireImmunityBeforeWounds(e, t, n, src, true);
    if (n === 0) return 0;
  }
  n = await OL.alizehBefore(e, t, n, src);
  if (n <= 0) return 0;
  n = await TH.beforeWounds(e, t, n, src);
  // Frozen Tomb: os próximos dois ferimentos neste turno são anulados.
  while (n > 0 && t.limited.includes('tomb-w')) {
    t.limited.splice(t.limited.indexOf('tomb-w'), 1);
    n--;
  }
  // Blackwaters: antes de sofrer mais de um, teste de fortitude (CD 10 + nível de quem fere) para reduzir a um.
  if (t.id === N.blackwaters && n > 1 && e.canAct(t)) {
    const dc = 10 + (src ? e.level(src) : 0);
    if (await save(e, t, dc, `Teste de fortitude (Blackwaters, CD ${dc})`)) n = 1;
  }
  // Face of Mirrors: o ferimento de um golpe corpo a corpo inimigo passa para um personagem ao lado de quem golpeou.
  const fm = n > 0 && src && e.isFoe(src.owner, t.owner) && e.dist(src, t) <= 1 ? e.s.players[t.owner].hand.find((c) => c.id === N.faceMirrors) : undefined;
  if (fm && src) {
    const casters = e.units(t.owner).filter((x) => x.orient === 'ready' && e.canPerform(x, N.faceMirrors));
    const adj = e.adjacent(src);
    if (casters.length && adj.length) {
      const c = await e.askReact(t.owner, `${e.name(t)} vai sofrer ${n} ferimento(s). Reagir?`, casters.map((x) => ({ label: `Face of Mirrors (${e.name(x)} fica gasto): o ferimento vai para o vizinho do atacante`, cardUid: fm.uid, unitUid: x.uid })));
      if (c >= 0) {
        const caster = casters[c];
        const dmg = n;
        await e.withActionCard(t.owner, caster, fm, async () => {
          await (SN.firm(caster) ? null : spend(e, caster));
          const x = await e.pickUnit(t.owner, adj.filter((y) => e.inPlay(y)), 'Face of Mirrors: quem recebe os ferimentos?', 'strike', { auto: true });
          if (x) await e.applyWounds(x, dmg, caster);
        });
        return 0;
      }
    }
  }
  await FL.beforeWounds(e, t, n, src);
  n = await RS.beforeWounds(e, t, n, src);
  if (n > 0 && src && e.isFoe(src.owner, t.owner) && t.wounds + n >= e.hp(t)) await beforeKill(e, src, t);
  return n;
}

/** src está para matar o inimigo t. */
async function beforeKill(e: Engine, src: Unit, t: Unit): Promise<void> {
  const p = src.owner;
  const pl = e.s.players[p];
  // Amatria Tansiq: antes de ser morta, quem mata faz teste de veneno (CD 12) ou sofre um ferimento.
  if (t.id === N.amatria && e.canAct(t) && !(await save(e, src, 12, 'Teste de veneno (Amatria Tansiq)'))) await e.applyWounds(src, 1, t);
  if (!e.inPlay(src) || !e.canAct(src)) return;
  // The Lost Bride, Reação: antes de matar, o alvo sai do jogo depois de morrer e ela perde todos os ferimentos.
  if (src.id === N.lostBride) {
    t.banish = true;
    if (!SN.woundsLocked(src)) src.wounds = 0;
    await e.emit({ t: 'heal', unit: src.uid });
    await e.emit({ t: 'ability', unit: src.uid, text: 'Sem ferimentos' });
  }
  const melee = e.dist(src, t) <= 1;
  // Axe of Fury: uma vez por turno, antes de matar com golpe corpo a corpo: +nível do alvo em ATK e CA.
  if (melee && e.meleeStrike && !src.limited.includes('axefury') && src.items.some((i) => i.id === N.axeFury)) {
    src.limited.push('axefury');
    src.temp.atk += e.level(t);
    src.temp.ac += e.level(t);
    await e.emit({ t: 'ability', unit: src.uid, text: `Fúria: +${e.level(t)} ATK e CA` });
  }
  // Doppleganger: copia para sempre um atributo de quem matou.
  if (melee && src.id === N.doppleganger) {
    const d = def(src.id);
    const v = def(t.id);
    const opts = [`ATK ${v.atk[0] ?? 0}`, `CA ${e.ac(t)}`, `PV ${e.hp(t)}`, `Perícia ${e.skill(t)}`, `Nível ${e.level(t)}`, 'Nada'];
    const k = await e.pickOption(p, `Doppleganger: copiar o quê de ${e.name(t)}?`, opts, false, 'buff');
    if (k === 0) src.permAtk = (v.atk[0] ?? 0) - (d.atk[0] ?? 0);
    if (k === 1) src.permAc = d.ac - e.ac(t);
    if (k === 2) src.permHp = e.hp(t) - d.hp;
    if (k === 3) src.permSkill = e.skill(t) - d.skill;
    if (k === 4) src.permLevel = e.level(t) - d.level;
  }
  // Venom Vines: a primeira fileira do alvo é envenenada (−2 ATK e CA); Necromante traz até dois de nível 1; o alvo é banido.
  const vv = pl.hand.find((c) => c.id === N.venom);
  if (vv && e.canPerform(src, N.venom)) {
    const c = await e.askReact(p, `${e.name(src)} vai matar ${e.name(t)}. Reagir?`, [{ label: 'Venom Vines: envenenar a primeira fileira inimiga e banir o alvo', cardUid: vv.uid, unitUid: src.uid }]);
    if (c === 0) {
      await e.withActionCard(p, src, vv, async () => {
        for (const x of e.s.players[t.owner].ranks[0] ?? []) {
          x.temp.atk -= 2;
          x.temp.ac -= 2;
          x.limited.push('trait:Poison');
          await e.emit({ t: 'ability', unit: x.uid, text: 'Veneno: −2 ATK e CA' });
        }
        t.banish = true;
        if (e.hasTrait(src, 'Necromancer'))
          for (let k = 0; k < 2; k++) {
            const cs = pl.discard.filter((x) => def(x.id).type === 'character' && def(x.id).level === 1);
            if (!cs.length) break;
            await putFromDiscardCard(e, p, cs[0]);
          }
      });
    }
  }
}

/** Behemoth: uma vez por turno, quem se move para perto dele sofre um ferimento. */
export async function afterMove(e: Engine, u: Unit, by?: number): Promise<void> {
  await RS.afterMove(e, u);
  await TH.afterMove(e, u, by);
  await FX.afterMove(e, u);
  for (const b of e.foeUnits(u.owner)) {
    if (b.id !== N.behemoth || b.limited.includes('behemoth') || !e.canAct(b) || !e.inPlay(u) || e.dist(b, u) > 1) continue;
    b.limited.push('behemoth');
    await e.emit({ t: 'ability', unit: b.uid, text: 'Esmaga!' });
    await e.applyWounds(u, 1, b);
  }
}

/** Tyyphera no descarte, com Warlord Elfo: os inimigos perdem 2 de perícia (uma vez só). */
export function skillBonus(e: Engine, u: Unit): number {
  const tyy = e.foes(u.owner).some((o) => e.s.players[o].discard.some((c) => c.id === N.tyyphera) && e.units(o).some((x) => x.warlord && e.faction(x) === 'elves'));
  return BG.skillBonus(e, u) + HB.skillBonus(u) + RS.skillBonus(e, u) + MD.statMods(e, u).skill + (tyy ? -2 : 0) + FX4.skillBonus(u);
}

/** Depois que um personagem sofreu ferimentos e continua em jogo. */
export async function afterWounded(e: Engine, t: Unit): Promise<void> {
  await OL.afterWounded(e, t);
  // Phantasm: o personagem morre depois de sofrer um ou mais ferimentos.
  if ((t.perm ?? []).includes('phantasm') && e.inPlay(t)) await e.kill(t);
  // Enigmist: uma vez por turno, depois que outro Monstro seu sofre ferimento, avança.
  if (e.inPlay(t) && e.hasTrait(t, 'Monster'))
    for (const g of e.units(t.owner).filter((x) => x.id === N.enigmist && x !== t && !x.limited.includes('enigmist') && e.pos(x).r > 0 && e.canAct(x))) {
      const c = await e.askReact(g.owner, `${e.name(t)} foi ferido. Reagir?`, [{ label: 'Enigmist: avançar uma fileira', unitUid: g.uid }]);
      if (c === 0) {
        g.limited.push('enigmist');
        await e.moveUnit(g, -1, g.owner);
      }
    }
}

/** Depois que k matou um inimigo. */
export async function afterKill(e: Engine, k: Unit, victimOwner: number, victimLvl = 0): Promise<void> {
  if (!e.inPlay(k) || victimOwner === k.owner) return;
  await RS.afterKill(e, k, victimLvl);
  await FL.afterKill(e, k, victimLvl);
  // Shah'syss: depois de matar, um Monstro seu avança uma fileira.
  if (k.id === N.shahsyss) {
    const ms = e.units(k.owner).filter((x) => e.hasTrait(x, 'Monster') && e.pos(x).r > 0);
    if (ms.length) {
      const c = await e.askReact(k.owner, "Shah'syss matou. Reagir?", [{ label: "Shah'syss: um Monstro seu avança uma fileira", unitUid: k.uid }]);
      if (c === 0) {
        const m = await e.pickUnit(k.owner, ms, 'Qual Monstro avança?', 'move', { auto: true });
        if (m) await e.moveUnit(m, -1, k.owner);
      }
    }
  }
  // Infernal Designs: depois de matar com golpe ou ação, anexe a carta: +1 PV.
  const pl = e.s.players[k.owner];
  const inf = pl.hand.find((c) => c.id === N.infernal);
  if (inf && e.inPlay(k) && e.canPerform(k, N.infernal) && !k.limited.includes('infernal')) {
    const c = await e.askReact(k.owner, `${e.name(k)} matou. Reagir?`, [{ label: 'Infernal Designs: anexar (+1 PV para sempre)', cardUid: inf.uid, unitUid: k.uid }]);
    if (c === 0) {
      k.limited.push('infernal');
      await e.withActionCard(k.owner, k, inf, async () => {
        await e.emit({ t: 'ability', unit: k.uid, text: '+1 PV' });
      });
      attachFromDiscard(e, k.owner, inf, k);
    }
  }
}

/** Depois que um personagem morreu (já fora da mesa). r e i = onde ele estava. */
export async function afterDeath(e: Engine, u: Unit, r: number, i: number, wasStunned: boolean): Promise<void> {
  await OL.afterDeath(e, u);
  await RS.afterDeath(e, u, { r, i, orient: u.orient });
  await EL.afterDeath(e, u);
  const p = u.owner;
  const pl = e.s.players[p];
  // Remorna, Reação de Morte: as magias presas voltam embaralhadas ao deck; o resto é banido.
  // Remorna também sai do jogo.
  if (u.id === N.remorna) {
    for (const k of (u.perm ?? []).filter((x) => x.startsWith('rem:'))) {
      const i = pl.discard.findIndex((c) => c.uid === Number(k.slice(4)));
      if (i < 0) continue;
      const [c] = pl.discard.splice(i, 1);
      if (e.isSpell(c.id)) pl.deck.push(c);
      else e.removeCard(p, c);
    }
    e.shuffle(pl.deck);
    u.banish = true;
  }
  // Spectre of Madness (X137): Reação de Morte - sai do jogo.
  if (u.id === 'X137') {
    u.banish = true;
  }
  // Trogid, Reação de Morte: um Monstro seu viaja.
  if (u.id === N.trogid) {
    const ms = e.units(p).filter((x) => e.hasTrait(x, 'Monster'));
    if (ms.length) {
      const m = await e.pickUnit(p, ms, 'Trogid morreu: qual Monstro seu viaja?', 'move', { auto: true, skip: 'Nenhum' });
      if (m) await e.journey(m, p, 'Trogid');
    }
  }
  // Severed of Flesh: depois que um personagem seu não atordoado morre, ele volta ao mesmo lugar como Morto-vivo com 1 PV.
  const card = pl.discard.find((c) => c.uid === u.uid);
  const sev = pl.hand.find((c) => c.id === N.severedFlesh);
  if (card && sev && !wasStunned && !u.warlord) {
    const casters = e.units(p).filter((x) => e.canPerform(x, N.severedFlesh));
    if (casters.length) {
      const c = await e.askReact(p, `${e.name(u)} morreu. Reagir?`, casters.map((x) => ({ label: `Severed of Flesh (${e.name(x)}): ${e.name(u)} volta como Morto-vivo com 1 PV`, cardUid: sev.uid, unitUid: x.uid })));
      if (c >= 0) {
        const caster = casters[c];
        await e.withActionCard(p, caster, sev, async () => {
          pl.discard.splice(pl.discard.indexOf(card), 1);
          const nu = e.mkUnit(card, p);
          nu.perm = ['trait:Undead'];
          nu.permHp = 1 - def(nu.id).hp;
          while (pl.ranks.length <= r) pl.ranks.push([]);
          pl.ranks[r].splice(Math.min(i, pl.ranks[r].length), 0, nu);
          if (!e.hasTrait(caster, 'Necromancer')) nu.orient = 'spent';
          await e.emit({ t: 'play', player: p, uid: nu.uid, id: nu.id });
          await e.emit({ t: 'ability', unit: nu.uid, text: 'Volta como Morto-vivo' });
        });
      }
    }
  }
}

/** Fim do turno (antes de zerar os efeitos do turno). */
export async function endTurn(e: Engine): Promise<void> {
  await RS.endTurn(e);
  await TH.endTurn(e);
  // Pull the Strings: o controle volta no fim do turno.
  for (const u of e.units().filter((x) => (x.perm ?? []).includes('puppet'))) {
    u.perm = u.perm!.filter((k) => k !== 'puppet');
    const at = e.pos(u);
    await takeControl(e, u, e.foes(u.owner)[0], at.r, at.i);
  }
  for (const u of e.units()) {
    // Grave Robbing que não chegou a ser usado: acaba no fim do turno.
    if (u.perm?.some((k) => k.startsWith('grave:'))) u.perm = u.perm.filter((k) => !k.startsWith('grave:'));
    // Brinespawn: +1 PV para sempre no fim de cada turno.
    if (u.id === N.brinespawn) u.permHp = (u.permHp ?? 0) + 1;
    // Phantasm: morre no fim do turno.
    if ((u.perm ?? []).includes('phantasm') && e.inPlay(u)) await e.kill(u);
    // Suicidal Charge: morre no fim do turno.
    if ((u.perm ?? []).some((k) => k === 'suicidal:' + e.s.turn) && e.inPlay(u)) await e.kill(u);
    // Improved Invisibility acaba no fim do turno seguinte.
    if (u.perm?.some((k) => k.startsWith('invis:') && Number(k.slice(6)) <= e.s.turn)) u.perm = u.perm.filter((k) => !k.startsWith('invis:'));
    // Mass Hallucination acaba quando quem lançou fica pronto ou atordoado (no próximo preparo).
    if (u.perm?.includes('masshall') && u.orient !== 'spent') u.perm = u.perm.filter((k) => k !== 'masshall');
  }
}

/** Amoudasi's Blaze: depois de atacar, morre e põe Amoudasi's Inferno do deck em jogo, gasto, nesta fileira. */
export async function afterAttack(e: Engine, u: Unit): Promise<void> {
  await RS.afterAttack(e, u);
  if (u.id !== N.blaze || !e.inPlay(u)) return;
  const p = u.owner;
  const pl = e.s.players[p];
  const inf = e.noFetch(p) ? undefined : pl.deck.find((c) => c.id === N.inferno);
  const at = e.pos(u);
  await e.kill(u);
  if (inf) {
    pl.deck.splice(pl.deck.indexOf(inf), 1);
    pl.hand.push(inf);
    const rr = Math.min(at.r, pl.ranks.length);
    const nu = await e.putIntoPlay(p, inf, rr, Math.min(at.i, pl.ranks[rr]?.length ?? 0), true);
    nu.orient = 'spent';
    await e.emit({ t: 'orient', unit: nu.uid });
    e.shuffle(pl.deck);
  }
  await e.fixIllegal();
}

/** Reação a ser alvo de uma ação que não produz golpe (chamada dentro de auraOfProtection). Devolve true se cancelou. */
export async function onTargetedByAction(e: Engine, t: Unit, by: number, actor?: Unit): Promise<boolean> {
  if (actor && e.inPlay(actor)) await RS.gilded(e, actor, t);
  const q = t.owner;
  const pl = e.s.players[q];
  // Cael Ben-Jinn, Reação de Gastar: recua uma fileira e cancela.
  if (t.id === N.cael && e.isReady(t) && e.canAct(t)) {
    const c = await e.askReact(q, `${e.name(t)} é alvo de uma ação. Reagir?`, [{ label: 'Cael Ben-Jinn (fica gasto): recuar uma fileira e cancelar', unitUid: t.uid }]);
    if (c === 0) {
      await (SN.firm(t) ? null : spend(e, t));
      await e.moveUnit(t, 1, q);
      return true;
    }
  }
  // Rescue (só Warlord): personagem do seu exército alvo de ação: cancele e anexe Rescue ao Warlord (−5 de perícia).
  const rescue = pl.hand.find((c) => c.id === N.rescue);
  const wl = e.units(q).find((x) => x.warlord && e.canAct(x));
  if (rescue && wl) {
    const c = await e.askReact(q, `${e.name(t)} é alvo de uma ação. Reagir?`, [{ label: 'Rescue (Warlord): cancelar a ação (o Warlord fica com −5 de perícia)', cardUid: rescue.uid, unitUid: wl.uid }]);
    if (c === 0) {
      await e.withActionCard(q, wl, rescue, async () => {
        await e.emit({ t: 'ability', unit: t.uid, text: 'Ação cancelada' });
      });
      attachFromDiscard(e, q, rescue, wl);
      wl.permSkill = (wl.permSkill ?? 0) - 5;
      return true;
    }
  }
  // Amoudasi's Inferno: depois de ser alvo de ação, golpe +5 contra quem mirou.
  if (t.id === N.inferno && actor && e.inPlay(actor) && e.canAct(t) && e.dist(t, actor) <= 1 && !actor.limited.includes('inferno-reagindo')) {
    const c = await e.askReact(q, `${e.name(actor)} mira Amoudasi's Inferno com uma ação. Reagir?`, [{ label: "Amoudasi's Inferno: golpe corpo a corpo +5 contra ele", unitUid: t.uid }]);
    if (c === 0) await infernoGolpe(e, t, actor);
  }
  // Sneak (X380): Reação - depois que este personagem for alvo de uma ação que não seja ataque, teste de percepção CD 18 para cancelar.
  const sneak = pl.hand.find((c) => c.id === 'X380' && e.canPerform(t, 'X380'));
  if (sneak && e.hasClass(t, 'rogue') && e.canAct(t)) {
    const c = await e.askReact(q, `${e.name(t)} é alvo de uma ação. Reagir?`, [{ label: 'Sneak: teste de percepção CD 18 para cancelar a ação', unitUid: t.uid }]);
    if (c === 0) {
      const dc = 18;
      const n = e.d20();
      const b = e.skill(t);
      const ok = n !== 1 && (n === 20 || n + b >= dc);
      await e.emit({ t: 'roll', unit: t.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: dc, label: 'Teste de percepção (Sneak)', ok });
      if (ok) {
        const idx = pl.hand.indexOf(sneak);
        if (idx >= 0) {
          pl.hand.splice(idx, 1);
          pl.discard.push(sneak);
          await afterHandDiscard(e, q, [sneak]);
        }
        await e.emit({ t: 'ability', unit: t.uid, text: 'Ação cancelada (Sneak)' });
        return true;
      }
    }
  }
  // Final Farewell (X418): Reação de Morte - faça um golpe corpo a corpo +2 que causa um ferimento a mais.
  const ff = pl.hand.find((c) => c.id === 'X418' && e.canPerform(t, 'X418'));
  if (ff && e.canAct(t)) {
    const c = await e.askReact(q, `${e.name(t)} vai morrer. Reagir?`, [{ label: 'Final Farewell: golpe corpo a corpo +2 com +1 ferimento (gasta a carta)', unitUid: t.uid }]);
    if (c === 0) {
      const idx = pl.hand.indexOf(ff);
      if (idx >= 0) {
        pl.hand.splice(idx, 1);
        pl.discard.push(ff);
        await afterHandDiscard(e, q, [ff]);
      }
      await e.strike(t, { base: 2, extra: 1 });
      await e.emit({ t: 'ability', unit: t.uid, text: 'Golpe final +2, +1 ferimento (Final Farewell)' });
    }
  }
  void by;
  return false;
}

/** Pontuação da IA para as ordens novas (undefined = não é daqui). */
export function aiAbility(e: Engine, u: Unit, key: string): number | undefined {
  if (key.startsWith('n-w-')) return SN.aiAbility(key);
  if (key.startsWith('n-o-')) return OL.aiAbility(e, u, key);
  if (key.startsWith('n-r-')) return RS.aiAbility(e, u, key);
  if (key.startsWith('n-f-')) return FL.aiAbility(key);
  if (key.startsWith('n-t-')) return TH.aiAbility(e, u, key);
  if (key.startsWith('n-e-')) return EL.aiAbility(e, u, key);
  if (key.startsWith('n-b-')) return BG.aiAbility(e, u, key);
  if (key.startsWith('n-h-')) return HB.aiAbility(e, u, key);
  if (key.startsWith('n-x-')) return FX.aiAbility(e, u, key);
  if (key.startsWith('n-x3-')) return FX3.aiAbility(e, u, key);
  if (key.startsWith('n-q-')) return FX4.aiAbility(e, u, key);
  switch (key) {
    case 'n-zarra':
      return 1.5; // Dois ataques à distância fortes
      return 1.6;
    case 'n-salazar':
      return 1.2;
    case 'n-ranged':
    case 'n-kaimir':
    case 'n-kvar':
    case 'n-dragonkin':
      return 1.3;
    case 'n-talyn':
      return 0.6;
    case 'n-hack':
    case 'n-slash':
      return 0.5;
    case 'n-eye-wound':
      return 2;
    case 'n-eye-stun':
    case 'n-severed':
      return 1;
    case 'n-ellyah':
      return 0.4;
    case 'n-sssaurth':
      return 1;
    case 'n-regen':
    case 'n-amonka':
      return 1.5;
    case 'n-ayaaba':
      return 1.4;
    case 'n-north':
      return 0.9;
    case 'n-journey':
    case 'n-jackals-f':
    case 'n-xantin':
    case 'n-skincrawler':
      return e.pos(u).r > 0 && !e.meleeTargets(u).length ? 0.5 : -0.5;
    case 'n-cobalt':
    case 'n-camel':
      return e.pos(u).r > 0 && !e.meleeTargets(u).length ? 0.6 : -0.5;
    case 'n-camel-slot':
      return -0.5;
    case 'n-camel-ready':
      return 0.9;
    case 'n-cobalt-play':
      return u.orient === 'ready' ? 0.7 : 0.9;
    case 'n-ebonwood':
      return 0.3;
    case 'n-journal':
      // Gasta o personagem (Ordem de Gasto): só vale se ele não tem golpe para fazer.
      return e.meleeTargets(u).length ? -0.5 : 0.5;
    case 'n-rose': {
      const best = roseCands(e, u.owner)[0];
      return best && e.s.players[u.owner].hand.length > 1 ? 0.6 + 0.3 * def(best.id).level : -0.3;
    }
    case 'n-remorna':
    case 'n-tyyphera':
    case 'n-shroud':
      return 1.2;
    case 'n-moss':
      return u.wounds + 1 < e.hp(u) ? 0.4 : -1;
  }
  return undefined;
}
