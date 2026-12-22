// Efeitos das cartas que jogavam só com os números (necromantes, ilusão, monstros, beholders).
// Chamado por novas.ts / engine.ts nos mesmos pontos do motor. Onde o texto da carta deixa dúvida,
// a leitura adotada está anotada no comentário ("Leitura:").

import * as SN from './senhores.ts';
import { CARDS, isFaction, deckByKey } from './cards.ts';
import type { CardDef } from './cards.ts';
import type { Card, Item, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import { asWater, frostReact } from './fel.ts';

const def = (id: string): CardDef => CARDS[id];

export const R = {
  varson: 'X205', leon: 'X206', tyron: 'X207', jethro: 'X208', ananasia: 'X209', moonFever: 'X213',
  anton: 'X006', aquiela: 'X007', arrow: 'X009', atheris: 'X011', avatarMagic: 'X012', avatarYscar: 'X013', wight: 'X016', journal: 'X020',
  boneFiend: 'X023', basilisk: 'X026', wyrm: 'X029', cloak: 'X034', corsis: 'X036', croupir: 'X037', mephit: 'X038', daanso: 'X040',
  monolith: 'X041', dkMail: 'X043', shelves: 'X048', imp: 'X058', freeze: 'X061', gorger: 'X062', gravity: 'X067', havellin: 'X071',
  helmUndying: 'X072', hema: 'X073', vardog: 'X074', hungry: 'X075', bracers: 'X087', kelemmen: 'X088', signet: 'X089', khil: 'X091',
  kilis: 'X092', maingal: 'X096', manaShield: 'X097', necklace: 'X103', noRest: 'X105', nothiel: 'X106', ophorus: 'X108', paradigm: 'X109',
  oath: 'X111', pravian: 'X113', revsheth: 'X118', ringSpell: 'X119', salazarG: 'X125', shadow: 'X129', shan: 'X131', sigil: 'X133',
  spectre: 'X137', ssithiss: 'X139', staff: 'X140', lesser: 'X144', westWind: 'X148', eastWind: 'X150', treyik: 'X154',
  sahuagin: 'X160', weirdling: 'X162', whizz: 'X164', wolf: 'X165', ithan: 'X168', fiend: 'X170', control: 'X182', insight: 'X183',
  barnas: 'X215', bansidhe: 'X216', vengeful: 'X218', zandara: 'X219', tisiphone: 'X220', austerion: 'X221', asimon: 'X222',
  greenHag: 'X263', ravenwild: 'X264', skyyrek: 'X265', kyros: 'X266', amon: 'X267', cyrus: 'X268', terbero: 'X269', donatien: 'X270',
  dreamGuard: 'TKDG', yil: 'X195', eirlas: 'X050', lostBride: 'X151',
  lorand: 'TKLO', skeleton: 'TKSK', vardogUnit: 'TKVD', lesserUnit: 'TKLF', forest: 'TKFB',
} as const;

// ------------------------------------------------------------------ apoios

const has = (u: Unit, k: string) => u.limited.includes(k);
const perm = (u: Unit, k: string) => (u.perm ?? []).includes(k);
const addPerm = (u: Unit, ...k: string[]) => {
  u.perm = [...(u.perm ?? []), ...k];
};
const dropPerm = (u: Unit, k: string) => {
  u.perm = (u.perm ?? []).filter((x) => x !== k);
};
const permValue = (u: Unit, prefix: string) => (u.perm ?? []).find((x) => x.startsWith(prefix))?.slice(prefix.length);
const charges = (u: Unit) => (u.perm ?? []).filter((k) => k === 'charge').length;
const wears = (u: Unit, id: string) => u.items.find((i) => i.id === id);
/** Texto próprio ativo: personagem atordoado não usa habilidades. */
const on = (e: Engine, id: string, p?: number) => e.units(p).filter((x) => x.id === id && e.canAct(x));
const foeOn = (e: Engine, id: string, p: number) => e.foes(p).flatMap((q) => on(e, id, q));

/** A carta real por baixo de uma ficha ou cópia (vai para o descarte no lugar dela). */
export function realId(u: Unit): string {
  return permValue(u, 'under:') ?? u.id;
}

async function spend(e: Engine, u: Unit): Promise<void> {
  if (u.orient === 'ready') {
    u.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
  }
}
async function stun(e: Engine, u: Unit): Promise<void> {
  if (SN.firm(u)) return; // Stalwart
  if (!e.inPlay(u) || u.orient === 'stunned' || u.id === 'X065') return;
  u.orient = 'stunned';
  await e.emit({ t: 'orient', unit: u.uid });
}
async function spendItem(e: Engine, it: Item): Promise<void> {
  it.orient = 'spent';
  await e.emit({ t: 'sync' });
}
/** "Spend Order" de item: quem gasta é o personagem que faz a ordem (o item não gira). */
async function spendUnit(e: Engine, u: Unit): Promise<void> {
  u.orient = 'spent';
  await e.emit({ t: 'orient', unit: u.uid });
}
async function dropItem(e: Engine, u: Unit, it: Item): Promise<void> {
  const k = u.items.indexOf(it);
  if (k < 0) return;
  u.items.splice(k, 1);
  e.discardItem(u.owner, it);
  await e.emit({ t: 'sync' });
}
const say = (e: Engine, u: Unit, text: string) => e.emit({ t: 'ability', unit: u.uid, text });
const foes = (e: Engine, u: Unit, n: number) => e.foeUnits(u.owner).filter((x) => e.dist(u, x) <= n && !e.warded(x, u.owner));
const cardList = (e: Engine, cs: Card[]) => cs.map((c) => `${e.name(c)} (nível ${def(c.id).level})`);
const isSpellCard = (e: Engine, c: Card) => e.isSpell(c.id);
const wizardSpell = (e: Engine, c: Card) => e.isDiscardSpell(c.id) && def(c.id).classes.includes('wizard');

async function pickCard(e: Engine, p: number, cs: Card[], prompt: string, purpose = 'search', cancel = true): Promise<Card | null> {
  if (!cs.length) return null;
  const k = await e.pickOption(p, prompt, cardList(e, cs), cancel, purpose);
  return k < 0 ? null : cs[k] ?? null;
}

/** Fileira de entrada normal de um personagem (0 = frente). */
const homeRank = (id: string) => (def(id).entersAs ?? def(id).level) - 1;

/** Põe em jogo uma carta (de qualquer lugar de onde já tenha saído) na fileira r. */
async function enter(e: Engine, p: number, c: Card, r: number, noLoyalty = false): Promise<Unit> {
  const pl = e.s.players[p];
  while (pl.ranks.length <= r) pl.ranks.push([]);
  const slot = await e.pickSlot(p, p, r);
  const nu = await e.putIntoPlay(p, c, r, Math.max(0, slot), noLoyalty);
  await (await import('./novas.ts')).enterFromDiscard(e, nu); // quem usa este atalho tira a carta do descarte (Ardanaalis)
  return nu;
}

/** Ficha ou cópia: um personagem novo com a carta real por baixo. */
async function token(e: Engine, p: number, c: Card, id: string, r: number, slot: number, perms: string[] = []): Promise<Unit> {
  const pl = e.s.players[p];
  while (pl.ranks.length <= r) pl.ranks.push([]);
  const nu = e.mkUnit({ uid: c.uid, id }, p);
  nu.perm = [...(c.id === id ? [] : ['under:' + c.id]), ...perms];
  pl.ranks[r].splice(Math.min(slot, pl.ranks[r].length), 0, nu);
  await e.emit({ t: 'play', player: p, uid: nu.uid, id: nu.id });
  return nu;
}

/** Teste de perícia com um traço de apoio (Escriba, Carisma). */
async function check(e: Engine, u: Unit, extra: number, dc: number, label: string): Promise<boolean> {
  const n = e.d20();
  const b = e.skill(u) + extra;
  const ok = n !== 1 && (n === 20 || n + b >= dc);
  await e.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: dc, label, ok });
  return ok;
}

export const scribeBonus = (u: Unit) => (def(u.id).scribe ?? 0) + u.items.reduce((s, i) => s + (def(i.id).scribe ?? 0), 0) + (has(u, 'brace-scribe') ? 4 : 0);

// ------------------------------------------------------------------ atributos e traços

export function atkBonus(e: Engine, u: Unit): number {
  let v = 0;
  if (u.id === R.gorger) v += e.units().filter((x) => x.id === R.gorger).reduce((s, x) => s + charges(x), 0);
  if (u.id === R.maingal && e.canAct(u) && e.s.players[u.owner].discard.length >= 12) v += 4;
  if (u.id === R.forest) v += e.units().filter((x) => x.id === R.forest && x !== u).length;
  v += Number(permValue(u, 'whizz:') ?? 0) && has(u, 'whizz') ? Number(permValue(u, 'whizz:')) : 0;
  return v;
}

export function acBonus(e: Engine, u: Unit): number {
  let v = 0;
  if (u.id === R.gorger && charges(u) >= 3) v += 3;
  if (u.id === R.maingal && e.canAct(u) && e.s.players[u.owner].discard.length >= 12) v += 4;
  if (u.id === R.forest) v += e.units().filter((x) => x.id === R.forest && x !== u).length;
  if (has(u, 'whizz')) v += Number(permValue(u, 'whizz:') ?? 0);
  if (u.orient === 'stunned') v -= 3 * foeOn(e, R.khil, u.owner).length;
  v += 2 * (u.attached ?? []).filter((c) => def(c.id).type === 'action' && perm(u, 'mana:' + c.uid)).length;
  for (const k of u.limited) if (k.startsWith('cloak:')) v += Number(k.slice(6));
  return v;
}

export function hpBonus(e: Engine, u: Unit): number {
  let v = 0;
  if (u.id === R.gorger && charges(u) >= 3) v += 1;
  if (u.id === R.maingal && e.canAct(u) && e.s.players[u.owner].discard.length >= 12) v += 1;
  return v;
}

export function skillBonus(e: Engine, u: Unit): number {
  // Green Hag: -2 de Perícia até o fim do turno (a marca some com `limited`).
  return (has(u, 'whizz') ? Number(permValue(u, 'whizz:') ?? 0) : 0) - 2 * u.limited.filter((k) => k === 'hag-debuff').length;
}

export function levelBonus(u: Unit, e?: Engine): number {
  // Amon Dythanus: com Perícia 6 ou mais, ganha +1 nível.
  const amon = u.id === R.amon && !!e && e.skill(u) >= 6 ? 1 : 0;
  return (u.items.some((i) => i.id === R.bracers) ? 1 : 0) + amon;
}

export function extraTrait(e: Engine, u: Unit, t: string): boolean {
  if (t === 'Necromancer') return u.items.some((i) => i.id === R.journal);
  if (t === 'Paladin') return u.id === R.maingal && e.s.players[u.owner].discard.length >= 12;
  // Leitura: "adjacente" ao Sahuagin, entre lados, é estar a até uma fileira.
  if (t === 'Poison') return e.foeUnits(u.owner).some((x) => x.id === R.sahuagin && e.canAct(x) && e.dist(x, u) <= 1);
  return false;
}

/** Ganha o texto/traços impressos da carta de baixo (Avatar of Yscar guarda os traços dele). */
export function printedTrait(u: Unit, t: string): boolean {
  const under = permValue(u, 'under:');
  return under === R.avatarYscar && def(under).traits.includes(t);
}

/** Qual rolagem natural erra contra ele: 1 = ímpar (Etéreo), 0 = par (Astral), null = nenhuma. */
export function missParity(e: Engine, t: Unit): 0 | 1 | null {
  if (t.id === R.weirdling) return e.initRolls[t.owner] % 2 === 1 ? 0 : 1;
  if (def(t.id).planar || def(t.id).traits.includes('Planar') || perm(t, 'planar') || t.items.some((i) => i.id === R.dkMail)) return 1;
  return null;
}

export function noReduce(e: Engine, a: Unit, ranged: boolean): boolean {
  // Yeg-Igryll's Altar: o golpe que ganhou +4 de ATK dele não tem ferimentos reduzidos.
  if (!ranged && a.limited.includes('altar-nr')) return true;
  return !ranged && a.id === R.maingal && e.s.players[a.owner].discard.length >= 12;
}

// ------------------------------------------------------------------ distância e alcance

/** Lado em que o personagem está de fato (infiltrado = no lado do oponente). */
/** Lado da mesa (par/ímpar = as duas duplas); o infiltrado conta no lado oposto. */
const side = (u: Unit) => (perm(u, 'infil') ? 1 - (u.owner % 2) : u.owner % 2);

export function rawDist(e: Engine, a: Unit, b: Unit): number {
  const ra = e.rankNo(a);
  const rb = e.rankNo(b);
  return side(a) === side(b) ? Math.abs(ra - rb) : ra + rb - 1;
}

export function dist(e: Engine, a: Unit, b: Unit): number {
  let d = rawDist(e, a, b);
  if (e.casting === a.uid && a.id === R.salazarG)
    for (const x of e.units(a.owner)) if (x !== a && e.isReady(x) && (e.hasTrait(x, 'Monster') || e.hasTrait(x, 'Daemon'))) d = Math.min(d, rawDist(e, x, b));
  if (e.reach && e.reach.uid === a.uid && a !== b && d > 1) d = Math.max(1, d - e.reach.bonus);
  return d;
}

// ------------------------------------------------------------------ equipar

export function cannotEquip(e: Engine, u: Unit, itemId: string): boolean {
  if (u.id === R.forest) return true;
  if (itemId === R.journal && def(u.id).align !== 'evil') return true;
  if (itemId === R.signet && !isFaction(def(u.id), 'mercenary')) return true;
  // Avenger, Golden Dragon Shield e Dragon Plate: "good Paladin only".
  if (['A2040', 'A458', 'A2055'].includes(itemId) && def(u.id).align === 'evil') return true;
  return false;
}

/** Nível do item para este personagem (Death Knight's Mail é de nível 8 para Elfos). */
export function itemLevel(e: Engine, u: Unit, itemId: string): number {
  const elf = e.hasTrait(u, 'Elf') || isFaction(def(u.id), 'elves');
  // Tepheroth's Scepter: Necromantes têm +2 níveis para equipar.
  if (itemId === 'X255' && e.hasTrait(u, 'Necromancer')) return def(itemId).level - 2;
  return itemId === R.dkMail && elf ? 8 : def(itemId).level;
}

const antonOk = (e: Engine, u: Unit) => (e.hasClass(u, 'wizard') ? e.units(u.owner).find((x) => x.id === R.anton && x.orient === 'ready') : undefined);
const shelvesOk = (e: Engine, u: Unit) => e.units(u.owner).find((x) => x.items.some((i) => i.id === R.shelves && i.orient === 'ready') && e.canAct(x));
const controlBonus = (e: Engine, u: Unit) => (e.hasTrait(u, 'Reaver') && e.units(u.owner).some((x) => wears(x, R.control)) ? 3 : 0);

/** Níveis extras possíveis para equipar (alguns custam: ver payEquip). */
export function equipBonus(e: Engine, u: Unit): number {
  return controlBonus(e, u) + (u.id === R.varson ? 1 : 0) + (antonOk(e, u) ? 2 : 0) + (shelvesOk(e, u) ? 1 : 0);
}

/** Paga o que for preciso para o equipamento valer (Anton fica gasto; Dusty Shelves é gasto). */
export async function payEquip(e: Engine, u: Unit, itemId: string, own: number): Promise<void> {
  let falta = itemLevel(e, u, itemId) - own - controlBonus(e, u) - (u.id === R.varson ? 1 : 0);
  if (falta <= 0) return;
  const shelf = shelvesOk(e, u);
  if (falta === 1 && shelf) {
    await spendItem(e, wears(shelf, R.shelves)!);
    return;
  }
  const anton = antonOk(e, u);
  if (anton) {
    await spend(e, anton);
    await say(e, anton, '+2 níveis para equipar');
    falta -= 2;
  }
  if (falta > 0 && shelf) await spendItem(e, wears(shelf, R.shelves)!);
}

// ------------------------------------------------------------------ pôr personagens em jogo

export interface Entry {
  r: number;
  label: string;
  pay?: () => Promise<void>;
  infil?: boolean;
}

/** Eyestalk of Control: Reavers ignoram Único, Warlord e facção. */
export function freeReaver(e: Engine, p: number, id: string): boolean {
  return def(id).traits.includes('Reaver') && e.units(p).some((x) => wears(x, R.control));
}

export function noLoyalty(e: Engine, p: number, id: string): boolean {
  const d = def(id);
  const wf = def(deckByKey(e.s.players[p].deckKey).warlord);
  return freeReaver(e, p, id) || (d.traits.includes('Lycanthrope') && e.units(p).some((x) => x.id === R.varson)) || (d.classes.includes('wizard') && e.units(p).some((x) => x.id === R.anton)) || (d.classes.includes('rogue') && wf.id === 'VEX01');
}

/** B'haya, the Fiend: os personagens do oponente do mesmo nível entram uma fileira atrás. */
function delay(e: Engine, p: number, id: string): number {
  return e.foeUnits(p).filter((x) => has(x, 'fiendlv:' + def(id).level)).length;
}

export function entryOptions(e: Engine, p: number, id: string): Entry[] {
  const d = def(id);
  const base = homeRank(id) + (e.temple(p) ? 1 : 0) + delay(e, p, id);
  const out: Entry[] = [{ r: base, label: `Fileira ${base + 1}` }];
  if (isFaction(d, 'mercenary')) {
    const h = e.units(p).find((x) => wears(x, R.signet) && e.canAct(x));
    if (h)
      for (let k = 1; k <= 2 && base - k >= 0; k++)
        out.push({ r: base - k, label: `Fileira ${base - k + 1} (descarta o Kerebrus' Signet)`, pay: () => dropItem(e, h, wears(h, R.signet)!) });
  }
  if (d.traits.includes('Daemon') && base > 0) {
    const s = e.units(p).find((x) => x.id === R.shan && e.canAct(x) && !has(x, 'shan'));
    if (s)
      out.push({ r: base - 1, label: `Fileira ${base} (Shan-Kassyn)`, pay: async () => {
        s.limited.push('shan');
        await say(e, s, 'Demônio entra à frente');
      } });
  }
  if (id === R.weirdling) {
    const ill = e.units(p).find((x) => x.orient === 'ready' && e.hasTrait(x, 'Illusionist'));
    if (ill) out.push({ r: 0, label: `Na primeira fileira inimiga (gasta ${e.name(ill)})`, infil: true, pay: () => spend(e, ill) });
  }
  return out;
}

// ------------------------------------------------------------------ ações escritas (testes e magias)

/** Resistência a Magia (603.4): bônus do feat que o personagem tem (Eyestalk of Resistance +5, Bracers of Deflection +0,
 *  Kcal'den's Bracers +4 no turno); null = não tem o feat. */
export function mrBonus(u: Unit): number | null {
  const parts: number[] = [];
  for (const i of u.items) {
    if (i.id === 'X177') parts.push(5);
    if (i.id === 'X024') parts.push(0);
    if (i.id === 'X363') parts.push(5); // Spellblocker: Resistência a Magia +5
  }
  if (has(u, 'brace-mr')) parts.push(4);
  if (u.id === 'X071') parts.push(0); // Havellin Tansiq: Resistência a Magia +0 impressa
  return parts.length ? parts.reduce((s, n) => s + n, 0) : null;
}

export function magicSaveBonus(x: Unit): number {
  return 2 * (x.attached ?? []).filter((c) => (x.perm ?? []).includes('mana:' + c.uid)).length;
}

export const charismaExtra = (x: Unit) => (has(x, 'brace-cha') ? 4 : null);

/** Curious Mephit: antes do teste, rola dois dados e o dono do Mephit escolhe. */
export async function saveDice(e: Engine, x: Unit): Promise<number | null> {
  for (const p of e.seatsFrom(x.owner)) {
    const h = e.units(p).find((u) => e.canAct(u) && u.items.some((i) => i.id === R.mephit && i.orient === 'ready') && e.dist(u, x) <= 2);
    if (!h) continue;
    const c = await e.askReact(p, `${e.name(x)} vai fazer um teste. Reagir?`, [{ label: `Curious Mephit: dois dados, você escolhe`, unitUid: h.uid }]);
    if (c !== 0) continue;
    await spendItem(e, wears(h, R.mephit)!);
    const a = e.d20();
    const b = e.d20();
    return p === x.owner ? Math.max(a, b) : Math.min(a, b);
  }
  return null;
}

/** Pledged Oath: o clérigo se fere para ganhar 2 níveis ao lançar. */
export function performBonus(e: Engine, u: Unit, actId: string): number {
  return e.isSpell(actId) && e.hasClass(u, 'cleric') && wears(u, R.oath) ? 2 : 0;
}

export async function payPerform(e: Engine, u: Unit, actId: string, own: number): Promise<void> {
  if (own >= def(actId).level || !performBonus(e, u, actId)) return;
  await say(e, u, 'Pledged Oath');
  await e.applyWounds(u, 1, null);
}

/** Fire Imp: "quando mirar uma magia", gaste o diabrete para +2 de alcance. */
export const impReady = (e: Engine, u: Unit, actId: string) => e.isSpell(actId) && !!u.items.find((i) => i.id === R.imp && i.orient === 'ready');

export async function beforeCast(e: Engine, u: Unit, actId: string): Promise<number> {
  if (u.id === R.donatien && has(u, 'don-armed')) donCount.set(u.uid, e.foeUnits(u.owner).length);
  if (!impReady(e, u, actId)) return 0;
  const c = await e.askReact(u.owner, `${e.name(u)} vai lançar ${def(actId).name}. Reagir?`, [{ label: 'Fire Imp: +2 fileiras de alcance', unitUid: u.uid }]);
  if (c !== 0) return 0;
  await spendItem(e, wears(u, R.imp)!);
  return 2;
}

/** Donatien: quantos inimigos havia antes da magia armada. */
const donCount = new Map<number, number>();
/** Depois de lançar uma magia (a carta já está no descarte ou voltou a Escriba). */
export async function afterSpell(e: Engine, u: Unit, card: Card, scribed: boolean): Promise<void> {
  const p = u.owner;
  const pl = e.s.players[p];
  // Donatien: a magia armada matou um personagem oponente: +2 níveis e +4 de perícia para sempre.
  if (u.id === R.donatien && has(u, 'don-armed') && donCount.has(u.uid)) {
    const before = donCount.get(u.uid)!;
    donCount.delete(u.uid);
    u.limited.splice(u.limited.indexOf('don-armed'), 1);
    if (e.inPlay(u) && e.foeUnits(p).length < before) {
      u.permLevel = (u.permLevel ?? 0) + 2;
      u.permSkill = (u.permSkill ?? 0) + 4;
      await say(e, u, '+2 níveis e +4 de perícia para sempre');
    }
  }
  const inDiscard = () => pl.discard.includes(card);
  if (u.id === R.corsis && e.canAct(u) && !has(u, 'corsis') && inDiscard()) {
    const c = await e.askReact(p, 'Corsis lançou uma magia. Reagir?', [{ label: `Corsis: ${e.name(card)} volta para a mão`, unitUid: u.uid }]);
    if (c === 0) {
      u.limited.push('corsis');
      pl.discard.splice(pl.discard.indexOf(card), 1);
      pl.hand.push(card);
      await e.emit({ t: 'sync' });
    }
  }
  if (!scribed && wears(u, R.necklace) && e.canAct(u) && !has(u, 'necklace') && inDiscard()) {
    const c = await e.askReact(p, `${e.name(u)} lançou uma magia. Reagir?`, [{ label: 'Necklace of Spell Storing: teste de Escriba (CD 22) para guardar', unitUid: u.uid }]);
    if (c === 0) {
      u.limited.push('necklace');
      if (await check(e, u, scribeBonus(u), 22, 'Teste de Escriba (Necklace)')) {
        pl.discard.splice(pl.discard.indexOf(card), 1);
        (u.scribed ??= []).push(card);
      }
    }
  }
  if (!scribed)
    for (const av of on(e, R.avatarMagic, p)) {
      if (has(av, 'avatar') || !inDiscard()) continue;
      const c = await e.askReact(p, 'Você lançou uma magia. Reagir?', [{ label: 'Avatar of Magic: teste de Escriba (CD 20) para guardar nele', unitUid: av.uid }]);
      if (c !== 0) continue;
      av.limited.push('avatar');
      if (await check(e, av, scribeBonus(av), 20, 'Teste de Escriba (Avatar of Magic)')) {
        pl.discard.splice(pl.discard.indexOf(card), 1);
        (av.scribed ??= []).push(card);
      }
    }
  await afterTargetingBy(e, u);
}

/** Ssithiss: depois que um inimigo mira uma magia ou golpe à distância, golpe corpo a corpo nele. */
export async function afterTargetingBy(e: Engine, a: Unit): Promise<void> {
  if (!e.inPlay(a)) return;
  for (const s of foeOn(e, R.ssithiss, a.owner)) {
    if (has(s, 'ssithiss') || !e.meleeTargets(s).includes(a) || !e.inPlay(a)) continue;
    const c = await e.askReact(s.owner, `${e.name(a)} usou magia ou golpe à distância. Reagir?`, [{ label: 'Ssithiss: golpe corpo a corpo nele', unitUid: s.uid }]);
    if (c !== 0) continue;
    s.limited.push('ssithiss');
    await e.strike(s, { target: a });
  }
}

/** Ravenwild, Reação (uma vez por turno): depois que um personagem do seu exército for alvo de um golpe ou de uma ação, outro da mesma fileira vira o novo alvo.
 *  `alvos`: os alvos que a ação aceita (nos golpes, são os que o atacante alcança). */
export async function ravenwild(e: Engine, a: Unit, t: Unit, ranged: boolean, alvos?: Unit[]): Promise<Unit> {
  const q = t.owner;
  if (q === a.owner) return t;
  const rv = e.units(q).find((x) => (x.id === R.ravenwild || x.id === 'FEL20') && e.canAct(x) && !has(x, 'ravenwild'));
  if (!rv) return t;
  const row = e.s.players[q].ranks[e.pos(t).r] ?? [];
  const valid = alvos ?? (ranged ? e.rangedTargets(a) : e.meleeTargets(a));
  const others = row.filter((x) => x !== t && valid.includes(x) && !e.warded(x, a.owner));
  if (!others.length) return t;
  const c = await e.askReact(q, `${e.name(a)} mira ${e.name(t)}. Reagir?`, [{ label: `${e.name(rv)}: outro personagem da mesma fileira vira o alvo`, unitUid: rv.uid }]);
  if (c !== 0) return t;
  rv.limited.push('ravenwild');
  const nt = await e.pickUnit(q, others, `${e.name(rv)}: quem é o novo alvo?`, 'strike', { cancel: true, actor: rv.uid });
  if (!nt) return t;
  await say(e, rv, `Novo alvo: ${e.name(nt)}`);
  return nt;
}

/** Green Hag, Reação (uma vez por turno): depois que ela ou um Warlord adjacente usa uma ação, um personagem a até duas fileiras fica com -2 de CA e Perícia até o fim do turno.
 *  Só vale se a ação mirou um personagem oponente. */
export async function greenHag(e: Engine, by?: Unit): Promise<void> {
  if (!by || !e.inPlay(by)) return;
  for (const h of e.units(by.owner).filter((x) => (x.id === R.greenHag || x.id === 'FEL18') && e.canAct(x) && !has(x, 'hag') && (x === by || (by.warlord && e.adjacent(x).includes(by))))) {
    const cands = e.units().filter((x) => e.dist(h, x) <= 2 && !e.warded(x, h.owner));
    if (!cands.length) continue;
    const c = await e.askReact(h.owner, `${e.name(by)} usou uma ação. Reagir?`, [{ label: `${e.name(h)}: um personagem a até duas fileiras fica com -2 de CA e Perícia até o fim do turno`, unitUid: h.uid }]);
    if (c !== 0) continue;
    h.limited.push('hag');
    const v = await e.pickUnit(h.owner, cands, `${e.name(h)}: quem perde 2 de CA e Perícia?`, 'generic', { cancel: true, actor: h.uid });
    if (!v) continue;
    v.temp.ac -= 2;
    v.limited.push('hag-debuff');
    await say(e, v, '-2 CA e Perícia');
  }
}

/** Sal'Azar the Gilded: depois de mirar um golpe ou magia, destrói um item do alvo ou descarta uma carta anexada. */
export async function gilded(e: Engine, a: Unit, t: Unit): Promise<void> {
  if (a.id !== R.salazarG || !e.canAct(a) || a.owner === t.owner) return;
  const items = itemsLocked(t) ? [] : t.items;
  const list = [...items.map((i) => ({ label: `Destruir ${e.name(i)}`, run: () => dropItem(e, t, i) })), ...(t.attached ?? []).map((c) => ({ label: `Descartar ${e.name(c)}`, run: async () => {
    t.attached!.splice(t.attached!.indexOf(c), 1);
    e.s.players[c.owner ?? t.owner].discard.push(c);
    await e.emit({ t: 'sync' });
  } }))];
  if (!list.length) return;
  const c = await e.askReact(a.owner, `Sal'Azar mirou ${e.name(t)}. Reagir?`, list.map((x) => ({ label: x.label, unitUid: a.uid })));
  if (c >= 0) await list[c].run();
}

/** Terror of Ithan Spire: os itens dele não podem ser alvo dos outros. */
export const itemsLocked = (t: Unit) => t.id === R.ithan;
/** CD extra dos testes de magia pedidos pelas ações do Terror of Ithan Spire. */
export const dcFrom = (u: Unit) => (u.id === R.ithan ? 5 : 0);

// ------------------------------------------------------------------ ordens

type Ab = (key: string, label: string) => void;

export function orders(e: Engine, p: number, u: Unit, ab: Ab): void {
  const pl = e.s.players[p];
  const mine = e.units(p);
  const ready = u.orient === 'ready';
  const lim = (k: string) => has(u, k);
  const { r } = e.pos(u);
  const chars = pl.discard.filter((c) => def(c.id).type === 'character');
  switch (u.id) {
    case R.tyron:
      if (ready && !perm(u, 'tyron-used')) ab('n-r-tyron', 'uma vez por jogo (fica gasto): +3 ATK, CA e perícia e Contra-ataque +5 para sempre');
      break;
    case R.jethro:
      if (!perm(u, 'jethro') && e.hp(u) - u.wounds > 1) ab('n-r-jethro', 'uma vez por jogo: sofrer um ferimento e ganhar um golpe a mais para sempre');
      break;
    case R.ananasia:
      if (!wears(u, 'LF06') && pl.hand.some((x) => x.id === 'LF06')) ab('n-r-ananasia', 'equipar a Spider Form da mão, sem exigir nível');
      break;
    case R.aquiela:
      if (!lim('n-r-aquiela') && pl.hand.length && e.rankOpen(p, r)) ab('n-r-aquiela', 'pôr uma carta virada como Lorand');
      break;
    case R.boneFiend:
      if (mine.some((x) => x !== u && e.hasTrait(x, 'Undead'))) ab('n-r-bone', 'matar outro Morto-vivo seu: +3 ATK');
      break;
    case R.wyrm:
      if (!lim('n-r-wyrm')) ab('n-r-wyrm', 'mover uma fileira');
      break;
    case R.croupir:
      if (ready && r === pl.ranks.length - 1 && pl.ranks[r].length > 1 && e.foes(p).some((q) => e.s.players[q].hand.length)) ab('n-r-croupir', 'atordoar: o oponente descarta');
      break;
    case R.daanso:
      if (ready && e.foeUnits(p).some((x) => x.orient === 'stunned' && e.dist(u, x) === 1)) ab('n-r-daanso', 'ferir um atordoado e tirar um nível');
      break;
    case R.monolith:
      if (!lim('n-r-monolith') && pl.discard.length && foes(e, u, 2).length) ab('n-r-monolith', 'anexar do descarte: teste de magia (CD 16) ou ferimento');
      break;
    case R.gorger:
      if (!lim('n-r-gorger') && e.s.players.some((x) => x.discard.some((c) => def(c.id).type === 'character'))) ab('n-r-gorger', 'banir um morto: Carga nos Flesh Gorgers');
      break;
    case R.havellin:
      if (u.warlord && mine.some((x) => x !== u && isElf(e, x))) ab('n-r-havellin', 'matar um Elfo: outro ganha +1 PV');
      break;
    case R.donatien:
      if (ready && !has(u, 'don-used')) ab('n-r-don', 'uma vez por turno: se a próxima magia dele matar um inimigo, ganha +2 níveis e +4 de perícia para sempre');
      break;
    case R.barnas:
      if (ready && e.units().some((x) => e.level(x) < e.level(u))) ab('n-r-barnas', 'gastar: um personagem de nível menor perde um nível para sempre');
      break;
    case R.bansidhe:
      if (ready && e.level(u) < 5) ab('n-r-bansidhe', 'gastar: +1 nível para sempre (até o 5)');
      break;
    case R.zandara:
      if (ready && e.rangedTargets(u).length) ab('n-r-zandara', 'gastar: dois golpes à distância +3 (atingidos ficam gastos)');
      break;
    case R.austerion:
      if (ready && e.rangedTargets(u).length) ab('n-r-austerion', 'gastar: golpe à distância (+ Elfos no seu descarte)');
      break;
    case R.tisiphone:
      if (ready && r === 0 && e.rankOpen(p, 0) && pl.discard.some((c) => def(c.id).level <= 2 && def(c.id).traits.includes('Undead') && isElfCard(c.id))) ab('n-r-tisiphone', 'gastar: erguer do descarte um Elfo Morto-vivo de nível 2 ou menor');
      break;
    case R.kelemmen:
      if (ready && pl.discard.some((c) => isElfCard(c.id)) && e.rankOpen(p, 0)) ab('n-r-kelemmen', 'erguer um Elfo do descarte como Esqueleto');
      break;
    case R.khil:
      if (!lim('n-r-khil') && pl.hand.length && e.foes(p).length) ab('n-r-khil', 'descartar: Forest of Bone na frente inimiga');
      break;
    case R.nothiel:
      if (!lim('n-r-nothiel') && e.s.players.some((x) => x.discard.length) && e.units().some(plainUndead(e))) ab('n-r-nothiel', 'banir uma carta: Morto-vivo ganha +2 ATK e CA');
      if (ready && mine.some((x) => e.hasTrait(x, 'Undead') && e.pos(x).r > 0)) ab('n-r-nothiel-m', 'avançar um Morto-vivo');
      break;
    case R.ophorus:
      if (ready) ab('n-r-ophorus', 'prender uma fileira (quem sair fica gasto ou atordoado)');
      break;
    case R.salazarG:
      if (mine.some((x) => x !== u && !x.warlord && pl.hand.some((c) => def(c.id).type === 'character' && !def(c.id).warlord && def(c.id).level <= e.level(x) + 2))) ab('n-r-gilded', 'matar um seu e pôr outro no lugar');
      break;
    case R.shadow:
      if (!perm(u, 'sb-used') && pl.discard.some((c) => wizardSpell(e, c) && def(c.id).level <= 2)) ab('n-r-shadow', 'anexar uma magia do descarte');
      break;
    case R.spectre:
      if (ready && e.rangedTargets(u).length) ab('n-r-spectre', 'golpe à distância +4');
      break;
    case R.eastWind:
      if (ready && foes(e, u, 2).some((x) => e.isReady(x) && e.level(x) <= e.level(u))) ab('n-r-east', 'gastar um personagem');
      break;
    case R.treyik:
      if (mine.some((x) => e.hasTrait(x, 'Undead')) && e.units().some((x) => isElf(e, x))) ab('n-r-treyik', 'matar um Morto-vivo: Elfo +3 ATK e CA');
      break;
  }
  // Magias guardadas no Shadow Breath e no Avatar usam as ordens de Escriba do motor.
  // Barrow Wight no descarte: ordem do Warlord.
  if (u.warlord && !lim('n-r-wight') && pl.discard.some((c) => c.id === R.wight) && frontReach(e, p).length) ab('n-r-wight', 'Barrow Wight golpeia do descarte');
  // Revsheth no descarte: Necromantes de nível 3+.
  if (ready && e.level(u) >= 3 && e.hasTrait(u, 'Necromancer') && pl.discard.some((c) => c.id === R.revsheth)) ab('n-r-revsheth', 'trazer Revsheth do descarte para a mão');
  if (ready && e.hasTrait(u, 'Necromancer') && pl.discard.some((c) => c.id === R.spectre) && e.units().some((x) => x.items.length && !itemsLocked(x) && e.dist(u, x) <= 2)) ab('n-r-madness', 'Spectre of Madness: destruir um item');
  // Shan-Kassyn na mão: os The Chosen compram.
  if (ready && isFaction(def(u.id), 'chosen') && pl.hand.some((c) => c.id === R.shan) && pl.deck.length) ab('n-r-shanhand', 'embaralhar Shan-Kassyn e comprar');
  void chars;
}

const isElfCard = (id: string) => def(id).type === 'character' && (isFaction(def(id), 'elves') || def(id).traits.includes('Elf'));
const isElf = (e: Engine, x: Unit) => isFaction(def(x.id), 'elves') || e.hasTrait(x, 'Elf');
const plainUndead = (e: Engine) => (x: Unit) => !x.warlord && e.hasTrait(x, 'Undead') && !x.permAtk && !x.permAc && !x.permHp && !x.permSkill && !x.permLevel;
/** Quem a primeira fileira de p alcança em corpo a corpo. */
const frontReach = (e: Engine, p: number) => e.foes(p).flatMap((q) => e.s.players[q].ranks[0] ?? []);

export function itemOrders(e: Engine, p: number, u: Unit, it: Item, io: (key: string, label: string) => void): void {
  const pl = e.s.players[p];
  const ir = it.orient === 'ready';
  switch (it.id) {
    case R.arrow:
      io('n-r-arrow', 'descartar: +2 ferimentos à distância contra uma facção');
      break;
    case R.helmUndying: {
      const ok = e.units(p).some((x) => x.orient === 'ready' && !x.warlord && pl.discard.some((c) => def(c.id).type === 'character' && def(c.id).level <= e.level(x)));
      if (ok && !has(u, 'n-r-helm')) io('n-r-helm', 'matar um seu: recuperar um personagem');
      if (ok && u.orient === 'ready') io('n-r-helm-s', 'gastar o personagem: matar um seu e recuperar um personagem');
      break;
    }
    case R.bracers:
      if (!has(u, 'n-r-bracers')) io('n-r-bracers', 'Carisma, Escriba ou Resistência a Magia +4');
      break;
    case R.vardog:
      if (e.hp(u) - u.wounds > 1 && e.rankOpen(p, e.pos(u).r)) io('n-r-vardog', 'sofrer um ferimento: o Vardog vira personagem');
      break;
    case R.ringSpell:
      if (u.orient === 'ready' && !(it.attached ?? []).length && pl.hand.some((c) => wizardSpell(e, c) && def(c.id).level <= 5)) io('n-r-ring', 'gastar o personagem: guardar uma magia de mago no anel');
      for (const c of it.attached ?? []) if (e.canPerform(u, c.id) && e.actionUsable(u, c.id)) io('n-r-ringcast', `lançar ${e.name(c)} do anel`);
      break;
    case R.staff:
      if (ir && foes(e, u, 4).length) io('n-r-staff', 'o alvo conta como três na fileira');
      break;
    case R.insight:
      if (pl.hand.length && e.units(p).some((x) => x.items.some((i) => i !== it && i.orient !== 'ready' && def(i.id).name.startsWith('Eyestalk')))) io('n-r-insight', 'descartar uma carta: preparar um olho');
      break;
  }
}

export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  const pl = e.s.players[p];
  const mine = e.units(p);
  const pick = (c: Unit[], prompt: string, purpose: 'strike' | 'buff' | 'generic' | 'move' = 'generic') => e.pickUnit(p, c, prompt, purpose, { cancel: true, actor: u.uid });
  switch (key) {
    case 'n-r-don': {
      u.limited.push('don-used', 'don-armed');
      await say(e, u, 'A próxima magia que matar dá +2 níveis e +4 de perícia');
      return true;
    }
    case 'n-r-tyron': {
      addPerm(u, 'tyron-used');
      u.orient = 'spent';
      u.permAtk = (u.permAtk ?? 0) + 3;
      u.permAc = (u.permAc ?? 0) - 3;
      u.permSkill = (u.permSkill ?? 0) + 3;
      u.permFeat = { ...(u.permFeat ?? {}), riposte: (u.permFeat?.riposte ?? 0) + 5 };
      await say(e, u, '+3 ATK, CA e perícia');
      return true;
    }
    case 'n-r-jethro': {
      addPerm(u, 'jethro');
      await say(e, u, 'Golpe a mais');
      await e.applyWounds(u, 1, null);
      return true;
    }
    case 'n-r-ananasia': {
      const card = pl.hand.find((x) => x.id === 'LF06');
      if (!card) return false;
      pl.hand.splice(pl.hand.indexOf(card), 1);
      await e.doEquip(u, card);
      return true;
    }
    case 'n-r-aquiela': {
      const c = await pickCard(e, p, pl.hand, 'Aquiela: qual carta vai virada?', 'cloudDiscard');
      if (!c) return false;
      const { r, i } = e.pos(u);
      u.limited.push('n-r-aquiela');
      pl.hand.splice(pl.hand.indexOf(c), 1);
      await token(e, p, c, R.lorand, r, i + 1, c.id === R.lorand ? [] : []);
      return true;
    }
    case 'n-r-bone': {
      const t = await pick(mine.filter((x) => x !== u && e.hasTrait(x, 'Undead')), 'Bone Fiend: qual Morto-vivo morre?');
      if (!t) return false;
      await e.kill(t);
      await e.fixIllegal();
      if (e.inPlay(u)) {
        u.temp.atk += 3;
        await say(e, u, '+3 ATK');
      }
      return true;
    }
    case 'n-r-wyrm': {
      const { r } = e.pos(u);
      const opts = r > 0 ? ['Avançar', 'Recuar'] : ['Recuar'];
      const k = await e.pickOption(p, 'Carcass Wyrm: mover', opts, true, 'maneuver');
      if (k < 0) return false;
      u.limited.push('n-r-wyrm');
      await e.moveUnit(u, opts[k] === 'Avançar' ? -1 : 1, p);
      return true;
    }
    case 'n-r-croupir': {
      const wl = e.units().filter((x) => x.warlord);
      const t = await pick(wl.filter((x) => e.isFoe(x.owner, p)), 'Croupir: qual Warlord?', 'strike');
      if (!t) return false;
      const n = pl.ranks[e.pos(u).r].length - 1;
      await stun(e, u);
      for (let k = 0; k < n && e.s.players[t.owner].hand.length; k++) await e.opponentDiscards(p, 'Croupir Dythanus');
      return true;
    }
    case 'n-r-daanso': {
      const t = await pick(e.foeUnits(p).filter((x) => x.orient === 'stunned' && e.dist(u, x) === 1), 'Daanso: quem?', 'strike');
      if (!t) return false;
      await spend(e, u);
      await e.applyWounds(t, 1, u);
      if (e.inPlay(t)) {
        t.permLevel = (t.permLevel ?? 0) - 1;
        await say(e, t, '−1 nível');
        await e.checkDeaths();
      }
      return true;
    }
    case 'n-r-monolith': {
      const c = await pickCard(e, p, pl.discard, 'Dark Monolith: qual carta anexar virada?', 'fromDiscard');
      if (!c) return false;
      const t = await pick(foes(e, u, 2), 'Dark Monolith: alvo', 'strike');
      if (!t) return false;
      u.limited.push('n-r-monolith');
      pl.discard.splice(pl.discard.indexOf(c), 1);
      (u.attached ??= []).push(c);
      if (!(await e.auraOfProtection(t, p, u)) && !(await e.save(t, 16, 'Teste de magia (Dark Monolith)'))) await e.applyWounds(t, 1, u);
      return true;
    }
    case 'n-r-gorger': {
      const dead = e.s.players.flatMap((x) => x.discard.filter((c) => def(c.id).type === 'character').map((c) => ({ x, c })));
      const k = await e.pickOption(p, 'Flesh Gorger: qual morto sai do jogo?', dead.map(({ x, c }) => `${e.name(c)} (${x.name})`), true, 'fromDiscard');
      if (k < 0) return false;
      u.limited.push('n-r-gorger');
      const { x, c } = dead[k];
      x.discard.splice(x.discard.indexOf(c), 1);
      e.removeCard(e.s.players.indexOf(x), c);
      for (const g of e.units().filter((y) => y.id === R.gorger)) {
        addPerm(g, 'charge');
        await say(e, g, '+1 Carga');
      }
      return true;
    }
    case 'n-r-havellin': {
      const v = await pick(mine.filter((x) => x !== u && isElf(e, x)), 'Havellin: qual Elfo morre?');
      if (!v) return false;
      const t = await pick(e.friendUnits(p).filter((x) => x !== v && isElf(e, x)), 'Qual Elfo ganha +1 PV?', 'buff');
      if (!t) return false;
      t.permHp = (t.permHp ?? 0) + 1;
      await say(e, t, '+1 PV');
      await e.kill(v);
      await e.fixIllegal();
      return true;
    }
    case 'n-r-barnas': {
      const t = await pick(e.units().filter((x) => e.level(x) < e.level(u)), 'Barnas: quem perde um nível?', 'strike');
      if (!t) return false;
      await spend(e, u);
      if (!(await e.auraOfProtection(t, p, u))) {
        t.permLevel = (t.permLevel ?? 0) - 1;
        await say(e, t, '−1 nível');
        await e.checkDeaths();
      }
      return true;
    }
    case 'n-r-bansidhe':
      await spend(e, u);
      u.permLevel = (u.permLevel ?? 0) + 1;
      await say(e, u, '+1 nível');
      return true;
    case 'n-r-zandara': {
      await spend(e, u);
      for (let k = 0; k < 2; k++) {
        if (!e.inPlay(u) || !e.rangedTargets(u).length) break;
        await e.strike(u, { ranged: true, base: 3, noWounds: true, onHit: (t) => (SN.firm(t) ? Promise.resolve() : spend(e, t)) });
      }
      return true;
    }
    case 'n-r-austerion': {
      await spend(e, u);
      await e.strike(u, { ranged: true, base: 0 });
      return true;
    }
    case 'n-r-tisiphone': {
      const c = await pickCard(e, p, pl.discard.filter((x) => def(x.id).level <= 2 && def(x.id).traits.includes('Undead') && isElfCard(x.id)), 'Tisiphone: qual Elfo Morto-vivo se ergue?', 'fromDiscard');
      if (!c) return false;
      await spend(e, u);
      pl.discard.splice(pl.discard.indexOf(c), 1);
      await enter(e, p, c, homeRank(c.id));
      return true;
    }
    case 'n-r-kelemmen': {
      const c = await pickCard(e, p, pl.discard.filter((x) => isElfCard(x.id)), 'Kelemmen: qual Elfo se ergue?', 'fromDiscard');
      if (!c) return false;
      await spend(e, u);
      const slot = await e.pickSlot(p, p, 0);
      pl.discard.splice(pl.discard.indexOf(c), 1);
      await token(e, p, c, R.skeleton, 0, slot, ['banishdeath']);
      return true;
    }
    case 'n-r-khil': {
      const c = await pickCard(e, p, pl.hand, 'Khilkhameth: qual carta descartar?', 'cloudDiscard');
      if (!c) return false;
      u.limited.push('n-r-khil');
      pl.hand.splice(pl.hand.indexOf(c), 1);
      pl.discard.push(c);
      // A floresta é sua, mas fica na primeira fileira inimiga (e sai do jogo quando morre).
      const nu = await token(e, p, { uid: e.newUid(), id: R.forest }, R.forest, 0, pl.ranks[0]?.length ?? 0, ['infil', 'banishdeath']);
      await say(e, nu, 'Floresta na frente inimiga');
      await afterHandDiscard(e, p, [c]);
      return true;
    }
    case 'n-r-nothiel': {
      const all = e.s.players.flatMap((x) => x.discard.map((c) => ({ x, c })));
      const k = await e.pickOption(p, 'Nothiel: qual carta sai do jogo?', all.map(({ x, c }) => `${e.name(c)} (${x.name})`), true, 'fromDiscard');
      if (k < 0) return false;
      const t = await pick(e.units().filter(plainUndead(e)), 'Nothiel: qual Morto-vivo cresce?', 'buff');
      if (!t) return false;
      u.limited.push('n-r-nothiel');
      const { x, c } = all[k];
      x.discard.splice(x.discard.indexOf(c), 1);
      e.removeCard(e.s.players.indexOf(x), c);
      t.permAtk = (t.permAtk ?? 0) + 2;
      t.permAc = (t.permAc ?? 0) - 2;
      await say(e, t, '+2 ATK e CA');
      return true;
    }
    case 'n-r-nothiel-m': {
      const t = await pick(e.friendUnits(p).filter((x) => e.hasTrait(x, 'Undead') && e.pos(x).r > 0), 'Nothiel: quem avança?', 'move');
      if (!t) return false;
      await spend(e, u);
      await e.moveUnit(t, -1, p);
      return true;
    }
    case 'n-r-ophorus': {
      const ranks: { q: number; r: number; label: string }[] = [];
      for (const q of [...e.foes(p), ...e.allies(p)]) e.s.players[q].ranks.forEach((row, r) => {
        const d = q === p ? Math.abs(e.rankNo(u) - (r + 1)) : e.rankNo(u) + r;
        if (row.length && d <= 3) ranks.push({ q, r, label: `${r + 1}ª fileira de ${e.s.players[q].name}` });
      });
      const k = await e.pickOption(p, 'Ophorus: qual fileira?', ranks.map((x) => x.label), true, 'mode');
      if (k < 0) return false;
      await spend(e, u);
      for (const x of e.s.players[ranks[k].q].ranks[ranks[k].r]) {
        x.limited.push(`ophorus:${ranks[k].r}`);
        await say(e, x, 'Preso na fileira');
      }
      return true;
    }
    case 'n-r-gilded': {
      const fit = (x: Unit) => pl.hand.filter((c) => def(c.id).type === 'character' && !def(c.id).warlord && def(c.id).level <= e.level(x) + 2);
      // Leitura: o alvo é um personagem seu (sem Warlord).
      const t = await pick(mine.filter((x) => x !== u && !x.warlord && fit(x).length), "Sal'Azar: quem morre?");
      if (!t) return false;
      const c = await pickCard(e, p, fit(t), 'Quem entra no lugar?', 'fromDiscard');
      if (!c) return false;
      const at = e.pos(t);
      await e.kill(t);
      const rr = Math.min(at.r, pl.ranks.length);
      const nu = await e.putIntoPlay(p, c, rr, Math.min(at.i, pl.ranks[rr]?.length ?? 0), false);
      await (await import('./novas.ts')).enterFromDiscard(e, nu);
      await e.fixIllegal();
      return true;
    }
    case 'n-r-shadow': {
      const c = await pickCard(e, p, pl.discard.filter((x) => wizardSpell(e, x) && def(x.id).level <= 2), 'Shadow Breath: qual magia anexar?', 'fromDiscard');
      if (!c) return false;
      pl.discard.splice(pl.discard.indexOf(c), 1);
      (u.attached ??= []).push(c);
      addPerm(u, 'sb-used');
      await say(e, u, `Guardou ${e.name(c)}`);
      return true;
    }
    case 'n-r-spectre':
      await spend(e, u);
      await e.strike(u, { ranged: true, base: 4 });
      return true;
    case 'n-r-east': {
      const t = await pick(foes(e, u, 2).filter((x) => e.isReady(x) && e.level(x) <= e.level(u)), 'East Wind: quem fica gasto?', 'strike');
      if (!t) return false;
      await spend(e, u);
      if (!(await e.auraOfProtection(t, p, u))) await (SN.firm(t) ? null : spend(e, t));
      return true;
    }
    case 'n-r-treyik': {
      const v = await pick(mine.filter((x) => e.hasTrait(x, 'Undead')), 'Treyik: qual Morto-vivo morre?');
      if (!v) return false;
      const t = await pick(e.units().filter((x) => x !== v && isElf(e, x)), 'Qual Elfo ganha +3?', 'buff');
      if (!t) return false;
      t.temp.atk += 3;
      t.temp.ac += 3;
      await say(e, t, '+3 ATK e CA');
      await e.kill(v);
      await e.fixIllegal();
      return true;
    }
    case 'n-r-wight': {
      const card = pl.discard.find((c) => c.id === R.wight);
      if (!card) return false;
      const t = await pick(frontReach(e, p), 'Barrow Wight: quem ele golpeia?', 'strike');
      if (!t) return false;
      u.limited.push('n-r-wight');
      // Golpeia como se estivesse na sua primeira fileira, e volta para o descarte.
      pl.discard.splice(pl.discard.indexOf(card), 1);
      const ghost = e.mkUnit(card, p);
      if (!pl.ranks.length) pl.ranks.push([]);
      pl.ranks[0].push(ghost);
      let hit = false;
      await e.strike(ghost, { target: t, noRedirect: true, onRoll: (h) => (hit = h) });
      const k = pl.ranks[0].indexOf(ghost);
      if (k >= 0) pl.ranks[0].splice(k, 1);
      e.trim(p);
      if (hit) pl.discard.push(card);
      else e.removeCard(p, card);
      await e.emit({ t: 'sync' });
      return true;
    }
    case 'n-r-revsheth': {
      const c = pl.discard.find((x) => x.id === R.revsheth);
      if (!c) return false;
      await spend(e, u);
      pl.discard.splice(pl.discard.indexOf(c), 1);
      pl.hand.push(c);
      await e.emit({ t: 'sync' });
      return true;
    }
    case 'n-r-madness': {
      const c = pl.discard.find((x) => x.id === R.spectre);
      const t = await pick(e.units().filter((x) => x.items.length && !itemsLocked(x) && e.dist(u, x) <= 2), 'Spectre of Madness: item de quem?', 'strike');
      if (!c || !t) return false;
      const k = t.items.length > 1 ? await e.pickOption(p, 'Qual item?', t.items.map((i) => e.name(i)), true, 'enemyItem') : 0;
      if (k < 0) return false;
      const it = t.items[k];
      await spend(e, u);
      pl.discard.splice(pl.discard.indexOf(c), 1);
      e.removeCard(p, c);
      if (await check(e, u, 0, 8 + def(it.id).level, 'Teste de perícia (Spectre of Madness)')) await dropItem(e, t, it);
      return true;
    }
    case 'n-r-shanhand': {
      const c = pl.hand.find((x) => x.id === R.shan);
      if (!c) return false;
      await spend(e, u);
      pl.hand.splice(pl.hand.indexOf(c), 1);
      pl.deck.push(c);
      e.shuffle(pl.deck);
      await e.say('Shan-Kassyn volta embaralhado ao deck (mostrado ao oponente).', p);
      await e.drawCards(p, 1);
      return true;
    }
  }
  return undefined;
}

export async function item(e: Engine, p: number, u: Unit, it: Item, key: string): Promise<boolean | undefined> {
  const pl = e.s.players[p];
  const mine = e.units(p);
  switch (key) {
    case 'n-r-arrow': {
      const n = e.d20();
      const f = n <= 3 ? 'mercenary' : n <= 6 ? 'deverenian' : n <= 9 ? 'forges' : n <= 12 ? 'elves' : n <= 15 ? 'freekingdoms' : n <= 18 ? 'nothrog' : 'any';
      await dropItem(e, u, it);
      u.limited.push('slay:' + f);
      await e.say(`Arrow of Slaying: rolou ${n}.`, p);
      await say(e, u, 'Flecha da Matança');
      return true;
    }
    case 'n-r-helm':
    case 'n-r-helm-s': {
      const fit = (x: Unit) => pl.discard.filter((c) => def(c.id).type === 'character' && def(c.id).level <= e.level(x));
      const v = await e.pickUnit(p, mine.filter((x) => x.orient === 'ready' && !x.warlord && fit(x).length), 'Helm of Undying: quem morre?', 'generic', { cancel: true });
      if (!v) return false;
      const c = await pickCard(e, p, fit(v), 'Quem volta para a mão?', 'fromDiscard');
      if (!c) return false;
      if (key === 'n-r-helm') u.limited.push('n-r-helm');
      else await spendUnit(e, u);
      pl.discard.splice(pl.discard.indexOf(c), 1);
      pl.hand.push(c);
      await e.kill(v);
      await e.fixIllegal();
      return true;
    }
    case 'n-r-bracers': {
      const k = await e.pickOption(p, "Kcal'den's Bracers: o que ganhar?", ['Carisma +4', 'Escriba +4', 'Resistência a Magia +4'], true, 'mode');
      if (k < 0) return false;
      u.limited.push('n-r-bracers', ['brace-cha', 'brace-scribe', 'brace-mr'][k]);
      await say(e, u, ['Carisma +4', 'Escriba +4', 'Resistência a Magia +4'][k]);
      return true;
    }
    case 'n-r-vardog': {
      const { r, i } = e.pos(u);
      const stats = [`atk:${e.meleeBonus(u, 0)}`, `ac:${e.ac(u)}`, `skill:${e.skill(u)}`, `level:${e.level(u)}`];
      const val = (k: string) => Number(stats.find((s) => s.startsWith(k))!.split(':')[1]);
      u.items.splice(u.items.indexOf(it), 1);
      const nu = await token(e, p, { uid: it.uid, id: R.vardog }, R.vardogUnit, r, i + 1);
      nu.permAtk = val('atk');
      nu.permAc = def(R.vardogUnit).ac - val('ac');
      nu.permSkill = val('skill') - def(R.vardogUnit).skill;
      nu.permLevel = val('level') - def(R.vardogUnit).level;
      await e.applyWounds(u, 1, null);
      return true;
    }
    case 'n-r-ring': {
      const c = await pickCard(e, p, pl.hand.filter((x) => wizardSpell(e, x) && def(x.id).level <= 5), 'Ring of Spell Storing: qual magia guardar?', 'cloudDiscard');
      if (!c) return false;
      await spendUnit(e, u);
      pl.hand.splice(pl.hand.indexOf(c), 1);
      (it.attached ??= []).push(c);
      return true;
    }
    case 'n-r-ringcast': {
      const c = it.attached?.[0];
      if (!c) return false;
      it.attached = [];
      pl.hand.push(c);
      const done = await e.doAction(p, u, c);
      if (!done) {
        const k = pl.hand.indexOf(c);
        if (k >= 0) pl.hand.splice(k, 1);
        it.attached = [c];
      }
      return done;
    }
    case 'n-r-staff': {
      const t = await e.pickUnit(p, foes(e, u, 4), 'Staff of Command: alvo', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await spendItem(e, it);
      if (!(await e.auraOfProtection(t, p, u)) && !(await e.save(t, 15, 'Teste de magia (Staff of Command)'))) await makeHeavy(e, t, e.s.turn);
      return true;
    }
    case 'n-r-insight': {
      const eyes = mine.flatMap((x) => x.items.filter((i) => i !== it && i.orient !== 'ready' && def(i.id).name.startsWith('Eyestalk')));
      const c = await pickCard(e, p, pl.hand, 'Qual carta descartar?', 'cloudDiscard');
      if (!c || !eyes.length) return false;
      const k = eyes.length > 1 ? await e.pickOption(p, 'Qual olho se prepara?', eyes.map((i) => e.name(i)), false, 'buff') : 0;
      pl.hand.splice(pl.hand.indexOf(c), 1);
      pl.discard.push(c);
      eyes[Math.max(0, k)].orient = 'ready';
      await e.emit({ t: 'sync' });
      await afterHandDiscard(e, p, [c]);
      return true;
    }
  }
  return undefined;
}

// ------------------------------------------------------------------ ações (cartas)

interface Act {
  usable: (e: Engine, u: Unit) => boolean;
  run: (e: Engine, p: number, u: Unit, card: Card) => Promise<boolean>;
  ai?: (e: Engine, u: Unit) => number;
}

/** "Conta como três personagens" para fileiras ilegais, até o fim do turno `until`. */
async function makeHeavy(e: Engine, t: Unit, until: number): Promise<void> {
  addPerm(t, 'heavy:' + until);
  await say(e, t, 'Conta como três na fileira');
  await e.fixIllegal();
}
export const weight = (u: Unit) => ((u.perm ?? []).some((k) => k.startsWith('heavy:')) ? 3 : 1);

const SUBCLASS = ['Illusionist', 'Necromancer', 'Enchanter', 'Evoker', 'Summoner', 'Abjurer', 'Conjurer', 'Diviner', 'Transmuter'];

export const ACTS: Record<string, Act> = {
  [R.freeze]: {
    usable: (e, u) => u.orient === 'ready' && !has(u, 'freeze'),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        u.limited.push('freeze');
        await say(e, u, 'Nevasca pronta');
      });
      return true;
    },
    ai: (e, u) => (e.foeUnits(u.owner).some((x) => x.orient === 'ready' && e.dist(u, x) <= 2) ? 1.1 : -0.5),
  },
  [R.gravity]: {
    usable: (e, u) => u.orient === 'ready' && foes(e, u, 4).length > 0,
    run: async (e, p, u, card) => {
      const cands = foes(e, u, 4);
      const a = await e.pickUnit(p, cands, 'Gravity Well: primeiro alvo', 'strike', { cancel: true, actor: u.uid });
      if (!a) return false;
      const rest = cands.filter((x) => x !== a);
      const b = rest.length ? await e.pickUnit(p, rest, 'Segundo alvo', 'strike', { actor: u.uid, skip: 'Só um' }) : null;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const until = e.s.turn + (SUBCLASS.some((t) => e.hasTrait(u, t)) ? 0 : 1);
        for (const t of [a, b])
          if (t && e.inPlay(t) && !(await e.auraOfProtection(t, p, u)) && !(await e.save(t, 8 + e.skill(u), 'Teste de magia (Gravity Well)'))) await makeHeavy(e, t, until);
      });
      return true;
    },
    ai: (e, u) => (foes(e, u, 4).some((x) => e.pos(x).r > 0) ? 1 : -0.5),
  },
  [R.manaShield]: {
    usable: (e, u) => e.s.players[u.owner].discard.some((c) => wizardSpell(e, c)),
    run: async (e, p, u, card) => {
      const pl = e.s.players[p];
      const c = await pickCard(e, p, pl.discard.filter((x) => wizardSpell(e, x)), 'Mana Shield: qual magia anexar?', 'fromDiscard');
      if (!c) return false;
      const t = await e.pickUnit(p, e.friendUnits(p), 'Em quem?', 'buff', { cancel: true });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        pl.discard.splice(pl.discard.indexOf(c), 1);
        (t.attached ??= []).push(c);
        addPerm(t, 'mana:' + c.uid);
        await say(e, t, '+2 CA e Resistência a Magia');
      });
      // Mana Shield sai do jogo depois de usada.
      const k = pl.discard.indexOf(card);
      if (k >= 0) {
        pl.discard.splice(k, 1);
        e.removeCard(p, card);
      }
      return true;
    },
    ai: () => 0.9,
  },
  [R.sigil]: {
    usable: (e, u) => u.orient === 'ready' && e.units(u.owner).some((x) => x !== u),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.friendUnits(p).filter((x) => x !== u), 'Sigil of Salvation: em quem?', 'buff', { cancel: true });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
      });
      const pl = e.s.players[p];
      const k = pl.discard.indexOf(card);
      if (k >= 0 && e.inPlay(t)) {
        pl.discard.splice(k, 1);
        (t.attached ??= []).push({ uid: card.uid, id: card.id, owner: p });
      }
      return true;
    },
    ai: () => 0.4,
  },
  [R.lesser]: {
    usable: (e, u) => u.orient === 'ready' && e.units(u.owner).some((x) => x !== u && x.orient === 'ready' && !x.warlord),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.units(p).filter((x) => x !== u && x.orient === 'ready' && !x.warlord), 'Summon Lesser Fiend: quem sai do jogo?', 'generic', { cancel: true });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const at = e.pos(t);
        const lv = e.level(t);
        t.banish = true;
        await e.kill(t);
        const pl = e.s.players[p];
        const k = pl.discard.indexOf(card);
        if (k >= 0) pl.discard.splice(k, 1);
        const rr = Math.min(at.r, pl.ranks.length);
        const nu = await token(e, p, card, R.lesserUnit, rr, at.i);
        nu.permHp = lv - def(R.lesserUnit).hp;
        await e.checkDeaths();
        await e.fixIllegal();
      });
      // A carta virou o personagem: não pode ficar também no descarte.
      const pl = e.s.players[p];
      if (e.units(p).some((x) => x.uid === card.uid)) pl.discard = pl.discard.filter((c) => c.uid !== card.uid);
      return true;
    },
    ai: (e, u) => (e.units(u.owner).some((x) => x !== u && x.orient === 'ready' && !x.warlord && e.level(x) >= 3) ? 0.6 : -1),
  },
};

// ------------------------------------------------------------------ reações

export async function onEnter(e: Engine, nu: Unit): Promise<void> {
  // Cyrus Netheryn, Reação: depois de entrar, mata um Elfo de nível X e põe em jogo do descarte um Morto-vivo de nível X ou menor.
  if (nu.id === R.cyrus && e.canAct(nu)) {
    const p = nu.owner;
    const pl = e.s.players[p];
    const undead = (max: number) => pl.discard.filter((c) => def(c.id).type === 'character' && !def(c.id).warlord && def(c.id).traits.includes('Undead') && def(c.id).level <= max);
    const elves = e.units().filter((x) => x !== nu && isElf(e, x) && !x.warlord && !e.warded(x, p) && undead(e.level(x) + 1).length);
    if (elves.length) {
      const c = await e.askReact(p, 'Cyrus entrou em jogo. Reagir?', [{ label: 'Cyrus Netheryn: matar um Elfo de nível X e trazer um Morto-vivo de nível X ou menor do descarte', unitUid: nu.uid }]);
      if (c === 0) {
        const v = await e.pickUnit(p, elves, 'Cyrus: qual Elfo é morto?', 'generic', { cancel: true, actor: nu.uid });
        if (v) {
          const lv = e.level(v);
          await e.kill(v);
          const cands = undead(lv);
          if (cands.length) {
            const k = cands.length > 1 ? await e.pickOption(p, `Cyrus: qual Morto-vivo (nível até ${lv}) entra em jogo?`, cardList(e, cands), false, 'generic') : 0;
            await e.playCharacter(p, cands[Math.max(0, k)], false);
          }
        }
      }
    }
  }
  // Yil-Grayl, Reação: as duas cartas do topo do deck viram Dream Guards (Servos de nível 3) na fileira dele.
  if (nu.id === R.yil && e.canAct(nu)) {
    const p = nu.owner;
    const pl = e.s.players[p];
    const { r } = e.pos(nu);
    for (let k = 0; k < 2 && pl.deck.length; k++) {
      const c = pl.deck.pop()!;
      const slot = await e.pickSlot(p, p, r);
      await token(e, p, c, R.dreamGuard, r, Math.max(0, slot));
    }
    await e.lookedAtDeck(p);
    await e.fixIllegal();
  }
  if (nu.id === R.moonFever) {
    const pl = e.s.players[nu.owner];
    const forms = e.noFetch(nu.owner) ? [] : pl.deck.filter((x) => e.isForm(x.id));
    const ids = [...new Set(forms.map((x) => x.id))];
    if (ids.length) {
      const k = ids.length > 1 ? await e.pickOption(nu.owner, 'Moon Fever: qual Forma anexar?', ids.map((id) => def(id).name), false, 'yscarForm') : 0;
      const card = forms.find((x) => x.id === ids[Math.max(0, k)])!;
      pl.deck.splice(pl.deck.indexOf(card), 1);
      e.shuffle(pl.deck);
      await e.doEquip(nu, card);
      await e.lookedAtDeck(nu.owner);
    }
  }
  const p = nu.owner;
  if (nu.id === R.hungry && !perm(nu, 'uncharged')) addPerm(nu, 'charge');
  // Avatar of Yscar: copia o Monstro de nível 5 ou menos que entrou.
  if (def(nu.id).traits.includes('Monster') && def(nu.id).level <= 5)
    for (const av of e.units().filter((x) => x !== nu && e.canAct(x) && realId(x) === R.avatarYscar)) {
      const level = e.level(av);
      if (!perm(av, 'under:' + R.avatarYscar)) addPerm(av, 'under:' + R.avatarYscar);
      av.id = nu.id;
      av.permLevel = level - def(nu.id).level;
      await say(e, av, `Avatar vira ${def(nu.id).name}`);
      await e.emit({ t: 'sync' });
      await e.checkDeaths();
    }
  if (!e.canAct(nu)) return;
  if (nu.id === R.pravian) {
    if (e.s.turn <= 1) {
      await e.moveUnit(nu, -1, p);
      nu.permFeat = { ...(nu.permFeat ?? {}), powerattack: (nu.permFeat?.powerattack ?? 0) + 10 };
      await say(e, nu, 'Alvorada: avança e Ataque Poderoso +10');
    } else {
      nu.permHp = (nu.permHp ?? 0) + 1;
      addPerm(nu, 'nightfall');
      await say(e, nu, 'Anoitecer: +1 PV');
    }
  }
  // East Wind: o inimigo que entrou não ataca nem manobra neste turno.
  const w = foeOn(e, R.eastWind, p).find((x) => !has(x, 'eastwind') && e.level(nu) <= e.level(x));
  if (w && e.inPlay(nu)) {
    const c = await e.askReact(w.owner, `${e.name(nu)} entrou. Reagir?`, [{ label: 'Howling East Wind: ele não ataca nem manobra neste turno', unitUid: w.uid }]);
    if (c === 0) {
      w.limited.push('eastwind');
      nu.limited.push('noattack');
      await say(e, nu, 'Não ataca nem manobra');
    }
  }
}

/** Antes do golpe: reações de quem é alvo. true cancela. */
export async function beforeStrike(e: Engine, a: Unit, t: Unit, ranged: boolean): Promise<boolean> {
  // Amon Dythanus, Reação com gasto: antes de um personagem de nível igual ou menor golpear, mata Amon: o golpe é uma Falha Crítica.
  for (const m of e.units().filter((x) => x.id === R.amon && x !== a && e.isReady(x) && e.canAct(x) && e.level(a) <= e.level(x))) {
    if (!e.inPlay(m) || !e.inPlay(a)) break;
    const c = await e.askReact(m.owner, `${e.name(a)} vai golpear ${e.name(t)}. Reagir?`, [{ label: `Amon Dythanus: gastar e matar Amon; o golpe de ${e.name(a)} é uma Falha Crítica`, unitUid: m.uid }]);
    if (c !== 0) continue;
    await spend(e, m);
    await e.kill(m);
    if (!e.inPlay(a)) return true;
    a.limited.push('critfail');
    await say(e, a, 'Falha Crítica!');
    break;
  }
  if (!ranged && t.id === R.moonFever && e.isFoe(a.owner, t.owner) && e.canAct(t) && !(await e.save(a, 12, 'Teste de medo (Moon Fever)'))) {
    await say(e, a, 'Golpe cancelado (medo)');
    return true;
  }
  const q = t.owner;
  const pl = e.s.players[q];
  const cloak = wears(t, R.cloak);
  const spells = pl.hand.filter((c) => isSpellCard(e, c));
  if (cloak && e.canAct(t) && spells.length && e.isFoe(a.owner, q)) {
    const c = await e.askReact(q, `${e.name(a)} mira ${e.name(t)}. Reagir?`, spells.map((s) => ({ label: `Cloak of Flames: descartar ${e.name(s)} (+${2 * def(s.id).level} CA)`, cardUid: s.uid, unitUid: t.uid })));
    if (c >= 0) {
      pl.hand.splice(pl.hand.indexOf(spells[c]), 1);
      pl.discard.push(spells[c]);
      t.limited.push('cloak:' + 2 * def(spells[c].id).level);
      await say(e, t, `+${2 * def(spells[c].id).level} CA`);
      await afterHandDiscard(e, q, [spells[c]]);
    }
  }
  await gilded(e, a, t);
  if (ranged && e.isFoe(a.owner, t.owner)) await afterTargetingBy(e, a);
  return false;
}

/** Depois da rolagem do golpe corpo a corpo (acertando ou não). */
export async function afterMeleeStrike(e: Engine, a: Unit, t: Unit): Promise<void> {
  const wolf = t.items.find((i) => i.id === R.wolf && i.orient === 'ready');
  if (wolf && e.inPlay(t) && e.inPlay(a) && e.canAct(t)) {
    const c = await e.askReact(t.owner, `${e.name(a)} golpeou ${e.name(t)}. Reagir?`, [{ label: 'Wolf Companion: golpe +0 em quem atacou', unitUid: t.uid }]);
    if (c === 0) {
      await spendItem(e, wolf);
      await e.strike(t, { target: a, base: 0, noRedirect: true });
    }
  }
  // Shadow Breath: depois do golpe corpo a corpo, gasta a magia anexada e a lança como mago.
  const sp = a.id === R.shadow && e.inPlay(a) && e.canAct(a) ? a.attached?.find((c) => def(c.id).type === 'action') : undefined;
  if (sp) {
    const pl = e.s.players[a.owner];
    const c = await e.askReact(a.owner, 'Shadow Breath golpeou. Reagir?', [{ label: `Lançar ${e.name(sp)} anexada`, unitUid: a.uid }]);
    if (c === 0) {
      a.attached!.splice(a.attached!.indexOf(sp), 1);
      pl.hand.push(sp);
      a.limited.push('shadowcast');
      const was = a.orient;
      a.orient = 'ready';
      const done = e.actionUsable(a, sp.id) && (await e.doAction(a.owner, a, sp));
      if (e.inPlay(a) && a.orient === 'ready') a.orient = was;
      a.limited.splice(a.limited.indexOf('shadowcast'), 1);
      if (!done) {
        const k = pl.hand.indexOf(sp);
        if (k >= 0) pl.hand.splice(k, 1);
        pl.discard.push(sp);
      }
    }
  }
}

export async function afterMeleeHit(e: Engine, a: Unit, t: Unit): Promise<void> {
  if (!e.inPlay(t) || !e.canAct(a)) return;
  if (a.id === R.vengeful && !(await e.save(t, 13 + (e.hasTrait(t, 'Dwarf') ? 3 : 0), 'Teste de magia (Vengeful Spirit)')) && e.inPlay(t)) {
    t.permLevel = (t.permLevel ?? 0) - 1;
    await say(e, t, '−1 nível');
    await e.checkDeaths();
  }
  if (a.id === R.basilisk && !has(a, 'basilisk')) {
    a.limited.push('basilisk');
    t.limited.push('burrow:' + ORIENT[t.orient]);
    await say(e, t, 'Sangra ao gastar');
  }
  if (a.id === R.wyrm && !(await e.save(t, 15, 'Teste de veneno (Carcass Wyrm)')) && e.inPlay(t)) {
    t.permLevel = (t.permLevel ?? 0) - 2;
    await say(e, t, '−2 níveis');
    await e.checkDeaths();
  }
}

export function strikeWounds(e: Engine, a: Unit, t: Unit, ranged: boolean, w: number): number {
  if (ranged && (has(a, 'slay:any') || a.limited.some((k) => k.startsWith('slay:') && isFaction(def(t.id), k.slice(5) as never)))) w += 2;
  return w;
}

export async function beforeWounds(e: Engine, t: Unit, n: number, src: Unit | null): Promise<number> {
  const q = t.owner;
  const wolf = wears(t, R.wolf);
  if (n > 0 && wolf && e.canAct(t)) {
    const c = await e.askReact(q, `${e.name(t)} vai sofrer ${n} ferimento(s). Reagir?`, [{ label: 'Wolf Companion: descartar para reduzir um', unitUid: t.uid }]);
    if (c === 0) {
      await dropItem(e, t, wolf);
      n--;
    }
  }
  const sig = t.attached?.find((c) => c.id === R.sigil);
  if (n > 0 && sig && src) {
    const c = await e.askReact(q, `${e.name(t)} vai sofrer ${n} ferimento(s). Reagir?`, [{ label: 'Sigil of Salvation: quem fere faz teste de magia (CD 17)', unitUid: t.uid }]);
    if (c === 0) {
      t.attached!.splice(t.attached!.indexOf(sig), 1);
      e.s.players[sig.owner ?? q].discard.push(sig);
      if (e.inPlay(src) && !(await e.save(src, 17, 'Teste de magia (Sigil of Salvation)'))) {
        await e.applyWounds(src, n, null);
        return 0;
      }
    }
  }
  return n;
}

/** Antes de morrer (a carta ainda está na mesa). */
export async function beforeDeath(e: Engine, u: Unit): Promise<void> {
  const p = u.owner;
  const pl = e.s.players[p];
  // Skyyrek, Reação (vale atordoado): antes de morrer, sai do jogo e traz do descarte um Elfo Morto-vivo de nível menor.
  if (u.id === R.skyyrek && !u.limited.includes('r-dying')) {
    u.limited.push('r-dying');
    const cands = pl.discard.filter((c) => c.uid !== u.uid && isElfCard(c.id) && !def(c.id).warlord && def(c.id).traits.includes('Undead') && def(c.id).level < e.level(u));
    if (cands.length) {
      const c = await e.askReact(p, 'Skyyrek vai morrer. Reagir?', [{ label: 'Skyyrek: sair do jogo e trazer um Elfo Morto-vivo de nível menor do descarte', unitUid: u.uid }]);
      if (c === 0) {
        const k = cands.length > 1 ? await e.pickOption(p, 'Skyyrek: qual Elfo Morto-vivo entra em jogo?', cardList(e, cands), false, 'generic') : 0;
        u.banish = true;
        await say(e, u, 'Sai do jogo!');
        await e.playCharacter(p, cands[Math.max(0, k)], false);
      }
    }
  }
  // Kyros Calix, Reação com gasto: antes de um Morto-vivo de nível 3 ou menor, a uma fileira, morrer, mata Kyros: o alvo perde os ferimentos, fica Etéreo e perde 5 de CA.
  if (e.hasTrait(u, 'Undead') && e.level(u) <= 3) {
    for (const k of e.units().filter((x) => x.id === R.kyros && x !== u && e.isReady(x) && e.canAct(x) && e.dist(x, u) <= 1)) {
      if (!e.inPlay(k) || !e.inPlay(u)) break;
      const c = await e.askReact(k.owner, `${e.name(u)} vai morrer. Reagir?`, [{ label: `Kyros Calix: gastar e matar Kyros; ${e.name(u)} não morre, fica Etéreo e perde 5 de CA`, unitUid: k.uid }]);
      if (c !== 0) continue;
      await spend(e, k);
      await e.kill(k);
      if (!e.inPlay(u)) return;
      if (!SN.woundsLocked(u)) u.wounds = 0;
      addPerm(u, 'trait:Ethereal');
      u.permAc = (u.permAc ?? 0) + 5; // permAc positivo = redução de CA
      u.limited.push('survive');
      await say(e, u, 'Não morre! (Etéreo, −5 CA)');
      return;
    }
  }
  if (perm(u, 'banishdeath')) u.banish = true;
  // The Lost Bride: sai do jogo depois de morrer.
  if (u.id === R.lostBride) u.banish = true;
  // Undead Sahuagin, Reação: antes de ser morto, os inimigos a uma fileira ganham Veneno até o fim do turno.
  if (u.id === R.sahuagin && e.canAct(u) && !u.limited.includes('r-dying')) {
    u.limited.push('r-dying');
    for (const x of e.foeUnits(p).filter((y) => e.dist(u, y) <= 1)) x.limited.push('trait:Poison');
    await e.emit({ t: 'ability', unit: u.uid, text: 'Veneno!' });
  }
  // Eirlas, Reação: antes de morrer, golpe à distância +4 (pode fazer atordoado).
  if (u.id === R.eirlas && !u.limited.includes('r-dying') && e.rangedTargets(u).length) {
    u.limited.push('r-dying');
    const c = await e.askReact(p, 'Eirlas vai morrer. Reagir?', [{ label: 'Eirlas: golpe à distância +4 antes de morrer (vale atordoado)', unitUid: u.uid }]);
    if (c === 0) {
      const was = u.orient;
      if (was === 'stunned') u.orient = 'spent'; // o golpe de reação ignora o atordoamento (strikeInner exige não atordoado)
      try {
        await e.strike(u, { ranged: true, base: 4 });
      } finally {
        if (e.inPlay(u) && was === 'stunned') u.orient = 'stunned';
      }
    }
  }
  if (!e.hasTrait(u, 'Undead') && e.units().some((x) => x !== u && x.id === R.atheris && e.canAct(x) && e.dist(x, u) <= 1)) u.banish = true;
  if (u.id === R.hungry && charges(u) > 0 && !u.banish) {
    const c = await e.askReact(p, 'Hungry Dead vai morrer. Reagir?', [{ label: 'Tirar a Carga: ele volta depois de morrer', unitUid: u.uid }]);
    if (c === 0) {
      dropPerm(u, 'charge');
      addPerm(u, 'uncharged', 'revive');
    }
  }
  // Mana Shield: as magias presas voltam para a mão.
  for (const c of [...(u.attached ?? [])])
    if (perm(u, 'mana:' + c.uid)) {
      u.attached!.splice(u.attached!.indexOf(c), 1);
      pl.hand.push(c);
    }
  // Dark Monolith: revela o que está preso e põe até 7 níveis de Elfos em jogo; o resto sai do jogo.
  if (u.id === R.monolith) {
    const cards = u.attached ?? [];
    u.attached = [];
    u.banish = true;
    let left = 7;
    for (;;) {
      const fit = cards.filter((c) => isElfCard(c.id) && !def(c.id).warlord && def(c.id).level <= left);
      const c = await pickCard(e, p, fit, `Dark Monolith: pôr quem em jogo? (restam ${left} níveis)`, 'fromDiscard');
      if (!c) break;
      cards.splice(cards.indexOf(c), 1);
      left -= def(c.id).level;
      await enter(e, p, c, homeRank(c.id));
    }
  }
}

export interface Death {
  r: number;
  i: number;
  orient: Unit['orient'];
}

/** Depois que um personagem morreu. */
export async function afterDeath(e: Engine, u: Unit, at: Death): Promise<void> {
  const p = u.owner;
  const pl = e.s.players[p];
  // Terbero, Reação (uma vez por turno): depois que um Elfo seu morrer, descarte 1 carta: ponha um Elfo de nível 1 do descarte em jogo.
  if (isElfCard(realId(u)) && pl.hand.length) {
    const tb = e.units(p).find((x) => x.id === R.terbero && e.canAct(x) && !has(x, 'terbero') && x.uid !== u.uid);
    const cands = () => pl.discard.filter((c) => isElfCard(c.id) && !def(c.id).warlord && def(c.id).level === 1);
    if (tb && cands().length) {
      const c = await e.askReact(p, `${e.name(u)} morreu. Reagir?`, [{ label: 'Terbero: descartar 1 carta e trazer um Elfo de nível 1 do descarte', unitUid: tb.uid }]);
      if (c === 0) {
        tb.limited.push('terbero');
        const k0 = pl.hand.length > 1 ? await e.pickOption(p, 'Terbero: qual carta da mão é descartada?', cardList(e, pl.hand), false, 'generic') : 0;
        const [gone] = pl.hand.splice(Math.max(0, k0), 1);
        pl.discard.push(gone);
        await afterHandDiscard(e, p, [gone]);
        const cs = cands();
        if (cs.length) {
          const k = cs.length > 1 ? await e.pickOption(p, 'Terbero: qual Elfo de nível 1 entra em jogo?', cardList(e, cs), false, 'generic') : 0;
          await e.playCharacter(p, cs[Math.max(0, k)], false);
        }
      }
    }
  }
  const card = pl.discard.find((c) => c.uid === u.uid);
  const putBack = async (q: number, c: Card, r: number, perms: string[]) => {
    const own = e.s.players[q];
    const rr = Math.min(r, own.ranks.length);
    const nu = await token(e, q, c, c.id, rr, at.i, perms);
    return nu;
  };
  if (card && perm(u, 'revive')) {
    pl.discard.splice(pl.discard.indexOf(card), 1);
    const nu = await putBack(p, card, at.r, ['uncharged']);
    nu.orient = at.orient;
    await say(e, nu, 'Voltou!');
    await e.fixIllegal();
    return;
  }
  // Kilis of Flesh: Elfo morto na fase de ordens volta gasto como Morto-vivo.
  if (card && e.s.phase === 'order' && isElfCard(card.id) && !def(card.id).warlord) {
    const k = e.units(p).find((x) => x.id === R.kilis && e.isReady(x) && x.uid !== u.uid);
    if (k) {
      const c = await e.askReact(p, `${e.name(u)} morreu. Reagir?`, [{ label: 'Kilis of Flesh: volta como Morto-vivo +3 ATK, +1 PV', unitUid: k.uid }]);
      if (c === 0) {
        await spend(e, k);
        pl.discard.splice(pl.discard.indexOf(card), 1);
        const nu = await putBack(p, card, at.r, ['trait:Undead', 'kilis:' + k.uid]);
        nu.orient = 'spent';
        nu.permAtk = 3;
        nu.permHp = 1;
        await say(e, nu, 'Erguido por Kilis');
        await e.fixIllegal();
        return;
      }
    }
  }
  // No Rest: o inimigo morto volta gasto na sua primeira fileira, sob o seu controle.
  for (const q of e.foes(p)) {
  if (card && !pl.discard.includes(card)) break;
  const ql = e.s.players[q];
  const nr = ql.hand.find((c) => c.id === R.noRest);
  if (card && nr && !def(card.id).warlord) {
    const lv = def(card.id).level;
    const who = e.units(q).filter((x) => x.orient === 'ready' && e.canPerform(x, R.noRest));
    const c = who.length ? await e.askReact(q, `${e.name(u)} morreu. Reagir?`, who.map((x) => ({ label: `No Rest (${e.name(x)}): teste CD ${5 * lv} para trazê-lo para o seu lado`, cardUid: nr.uid, unitUid: x.uid }))) : -1;
    if (c >= 0) {
      await e.withActionCard(q, who[c], nr, async () => {
        await spend(e, who[c]);
        if (!(await check(e, who[c], 0, 5 * lv, 'Teste de perícia (No Rest)'))) return;
        pl.discard.splice(pl.discard.indexOf(card), 1);
        const nu = await token(e, q, card, card.id, 0, ql.ranks[0]?.length ?? 0, ['trait:Undead']);
        nu.orient = 'spent';
        await say(e, nu, 'Sem descanso');
      });
      await e.fixIllegal();
    }
  }
  }
}

/** Atheris: depois de matar alguém de nível igual ou maior, +1 PV para sempre. */
export async function afterKill(e: Engine, k: Unit, victimLvl: number): Promise<void> {
  if (k.id !== R.atheris || has(k, 'atheris') || !e.canAct(k) || victimLvl < e.level(k)) return;
  k.limited.push('atheris');
  k.permHp = (k.permHp ?? 0) + 1;
  await say(e, k, '+1 PV');
}

/** Quem pode reagir à morte do alvo por um golpe (medido antes de ele sair da mesa). */
export function deathWatchers(e: Engine, t: Unit): Unit[] {
  return on(e, R.hema).filter((x) => x !== t && !has(x, 'hema') && e.dist(x, t) <= 2);
}
/** Bônus de rolagem que depende do alvo: Vengeful Spirit (+3 contra Anões) e Austerion (à distância: Elfos no descarte). */
export function strikeVs(e: Engine, a: Unit, t: Unit, ranged: boolean): number {
  let v = 0;
  if (a.id === R.vengeful && e.hasTrait(t, 'Dwarf')) v += 3;
  if (a.id === R.austerion && ranged) v += e.s.players[a.owner].discard.filter((c) => isElfCard(c.id)).length;
  return v;
}

/** Barnas: depois de matar um personagem de nível igual ou maior, ganha +1 nível, +1 PV e Furtividade +3 para sempre. */
export async function afterKillBy(e: Engine, a: Unit, killedLevel: number): Promise<void> {
  if (a.id !== R.barnas || !e.inPlay(a) || !e.canAct(a) || has(a, 'barnas') || killedLevel < e.level(a)) return;
  a.limited.push('barnas');
  a.permLevel = (a.permLevel ?? 0) + 1;
  a.permHp = (a.permHp ?? 0) + 1;
  a.permFeat = { ...(a.permFeat ?? {}), stealth: (a.permFeat?.stealth ?? 0) + 3 };
  await say(e, a, '+1 nível, +1 PV, Furtividade +3');
}

export async function afterStrikeKill(e: Engine, watchers: Unit[]): Promise<void> {
  for (const h of watchers) {
    if (!e.inPlay(h) || has(h, 'hema')) continue;
    h.limited.push('hema');
    if (await check(e, h, e.charismaBonus(h) ?? 0, 20, 'Teste de Carisma (Hema)')) {
      h.permHp = (h.permHp ?? 0) + 1;
      await say(e, h, '+1 PV');
    }
  }
}

export async function afterAttack(e: Engine, u: Unit): Promise<void> {
  for (const w of e.foeUnits(u.owner).filter((x) => has(x, 'freeze') && e.canAct(x))) {
    const ts = foes(e, w, 2);
    if (!ts.length) continue;
    const c = await e.askReact(w.owner, `${e.name(u)} atacou. Reagir?`, [{ label: 'Flash Freeze: teste de magia ou ferimento', unitUid: w.uid }]);
    if (c !== 0) continue;
    const t = await e.pickUnit(w.owner, ts, 'Flash Freeze: alvo', 'strike', { auto: true, actor: w.uid });
    if (t && !(await e.auraOfProtection(t, w.owner, w)) && !(await e.save(t, 6 + e.skill(w), 'Teste de magia (Flash Freeze)'))) await e.applyWounds(t, 1, w);
  }
}

const ORIENT = { ready: 0, spent: 1, stunned: 2 } as const;

/** Chamado depois de cada ordem: quem gastou ou atordoou, e o que depende disso. */
export async function watch(e: Engine, before: Map<number, number>, active: number): Promise<void> {
  for (const u of e.units()) {
    const mark = u.limited.find((k) => k.startsWith('burrow:'));
    if (mark && ORIENT[u.orient] > Number(mark.slice(7))) {
      u.limited.splice(u.limited.indexOf(mark), 1);
      await e.applyWounds(u, 1, null);
    }
    const b = before.get(u.uid);
    if (!e.inPlay(u) || b === undefined || ORIENT[u.orient] <= b) continue;
    // West Wind: inimigo que gastou ou atordoou por efeito de carta ou por cair para a frente.
    if (u.owner === active && !has(u, 'fell')) continue;
    for (const w of foeOn(e, R.westWind, u.owner)) {
      if (has(w, 'westwind') || !e.rangedTargets(w).includes(u) || !e.inPlay(u)) continue;
      const c = await e.askReact(w.owner, `${e.name(u)} ficou gasto ou atordoado. Reagir?`, [{ label: 'The Biting West Wind: golpe à distância +6', unitUid: w.uid }]);
      if (c !== 0) continue;
      w.limited.push('westwind');
      await e.strike(w, { ranged: true, base: 6, target: u });
    }
  }
  await kilisCheck(e);
}
export const snapshot = (e: Engine) => new Map(e.units().map((u) => [u.uid, ORIENT[u.orient]]));

/** O Elfo erguido morre se o Kilis ficar pronto, atordoado ou sair de jogo. */
export async function kilisCheck(e: Engine): Promise<void> {
  for (const u of e.units()) {
    const k = permValue(u, 'kilis:');
    if (!k || !e.inPlay(u)) continue;
    const h = e.unit(Number(k));
    if (!h || !e.inPlay(h) || h.orient !== 'spent') {
      dropPerm(u, 'kilis:' + k);
      await e.kill(u);
      await e.fixIllegal();
    }
  }
}

/** Mover para fora de uma fileira presa por Ophorus custa gastar (ou atordoar). */
export async function beforeMove(e: Engine, u: Unit, r: number): Promise<void> {
  if (!has(u, 'ophorus:' + r)) return;
  u.orient = u.orient === 'ready' ? 'spent' : 'stunned';
  await e.emit({ t: 'orient', unit: u.uid });
}

/** Forest of Bone: quem entra na fileira dela faz teste de magia. */
export async function afterMove(e: Engine, u: Unit): Promise<void> {
  for (const f of foeOn(e, R.forest, u.owner)) {
    if (!e.inPlay(u) || has(f, 'forest') || e.dist(f, u) !== 0) continue;
    f.limited.push('forest');
    if (!(await e.save(u, 14, 'Teste de magia (Forest of Bone)'))) await e.applyWounds(u, 1, f);
  }
  // Pin Down (X378): Reação de Gasto - depois que um oponente se mover sem gastar, gaste o alvo.
  if (u.limited.includes('pindown') && u.orient === 'ready') {
    u.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
    await e.say(`${e.name(u)} fica gasto (Pin Down).`, u.owner);
    u.limited = u.limited.filter((x) => x !== 'pindown');
  }
  // Spiked Pit Trap (X381): verifica se entrou numa fileira com armadilha.
  const { r } = e.pos(u);
  for (const p of e.seatsFrom(u.owner)) {
    for (const x of e.units(p)) {
      const pit = x.limited.find((k) => k.startsWith('spikedpit:'));
      if (pit) {
        const pitRank = Number(pit.split(':')[1]);
        if (r === pitRank && e.inPlay(u)) {
          if (!(await e.save(u, 12, 'Teste de reflexos (Spiked Pit Trap)'))) {
            await e.applyWounds(u, 1, x);
          }
        }
      }
    }
  }
  // Death From Below (X407): Reação - depois que um oponente alvo se mover para uma fileira a duas fileiras de distância: faça um golpe à distância +4 contra o alvo.
  if (e.pos(u).r >= 0) {
    for (const p of e.seatsFrom(u.owner)) {
      for (const x of e.units(p)) {
        const dfb = x.limited.find((k) => k.startsWith('deathfrombelow:'));
        if (dfb) {
          const srcRank = Number(dfb.split(':')[1]);
          const dist = Math.abs(r - srcRank);
          if (dist === 2 && e.inPlay(u) && e.isFoe(u.owner, x.owner) && e.rangedTargets(x).includes(u)) {
            await e.strike(x, { ranged: true, base: 4, target: u });
          }
        }
      }
    }
  }
}

/** Paradigm Shift: antes de consertar uma fileira ilegal, o oponente escolhe quem cai. */
export async function chooseFaller(e: Engine, p: number, row: Unit[]): Promise<Unit | null> {
  for (const q of e.foes(p)) {
  const card = e.s.players[q].hand.find((c) => c.id === R.paradigm);
  if (!card) continue;
  const who = e.units(q).filter((x) => e.canPerform(x, R.paradigm));
  if (!who.length) continue;
  const c = await e.askReact(q, 'Uma fileira inimiga vai ser consertada. Reagir?', who.map((x) => ({ label: `Paradigm Shift (${e.name(x)}): você escolhe quem cai`, cardUid: card.uid, unitUid: x.uid })));
  if (c < 0) continue;
  let t: Unit | null = null;
  await e.withActionCard(q, who[c], card, async () => {
    t = await e.pickUnit(q, row, 'Paradigm Shift: quem cai para a frente?', 'strike', { auto: true });
  });
  return t;
  }
  return null;
}

export async function afterInitiative(e: Engine): Promise<void> {
  for (const p of e.seatsFrom(e.s.initiative)) {
    const pl = e.s.players[p];
    // Pravian que entrou ao anoitecer.
    for (const u of e.units(p).filter((x) => perm(x, 'nightfall') && e.canAct(x)))
      for (const t of foes(e, u, 1)) if (e.inPlay(t) && !(await e.save(t, 11, 'Teste de magia (Pravian)'))) await e.applyWounds(t, 1, u);
    // Whizzwhir: revela uma ação e ganha a classe e +X.
    for (const w of on(e, R.whizz, p)) {
      const acts = pl.hand.filter((c) => def(c.id).type === 'action' && def(c.id).level > 0);
      if (!acts.length) continue;
      const c = await e.askReact(p, 'Iniciativa rolada. Reagir?', acts.map((a) => ({ label: `Whizzwhir: revelar ${e.name(a)} (+${def(a.id).level})`, cardUid: a.uid, unitUid: w.uid })));
      if (c < 0) continue;
      w.perm = [...(w.perm ?? []).filter((k) => !k.startsWith('whizz')), 'whizz:' + def(acts[c].id).level, 'whizzc:' + def(acts[c].id).classes.join(',')];
      w.limited.push('whizz');
      await say(e, w, `+${def(acts[c].id).level} ATK, CA e perícia`);
    }
    // B'haya, the Fiend: põe um personagem da mão e atrasa os do oponente do mesmo nível.
    for (const f of on(e, R.fiend, p)) {
      const cs = pl.hand.filter((c) => def(c.id).type === 'character' && e.canPlayChar(p, c.id));
      if (!cs.length) continue;
      const c = await e.askReact(p, 'Iniciativa rolada. Reagir?', cs.map((x) => ({ label: `B'haya, the Fiend: pôr ${e.name(x)} em jogo`, cardUid: x.uid, unitUid: f.uid })));
      if (c < 0) continue;
      f.limited.push('fiendlv:' + def(cs[c].id).level);
      await e.playCharacter(p, cs[c]);
    }
  }
}

/** Fim da fase de ordens ("depois da fase de decretos"). */
export async function afterDecree(e: Engine): Promise<void> {
  for (const p of e.seatsFrom(e.s.initiative)) {
    const pl = e.s.players[p];
    for (const th of e.units(p).filter((x) => x.id === 'FEL13' && e.isReady(x))) {
      const spells = pl.discard.filter((c) => e.isDiscardSpell(c.id));
      const ts = foes(e, th, 3);
      if (!spells.length || !ts.length) continue;
      const max = Math.min(4, spells.length);
      const qtd = Array.from({ length: max }, (_, i) => max - i); // "até quatro": a maior primeiro
      const c = await e.askReact(p, 'Fim das ordens. Reagir?', qtd.map((q) => ({ label: `Thalaasa: banir ${q} magia(s): teste CD ${9 + 2 * q} para todos a até três fileiras`, unitUid: th.uid })));
      if (c < 0 || !qtd[c]) continue;
      const n = qtd[c];
      await spend(e, th);
      for (const s of spells.slice(0, n)) {
        pl.discard.splice(pl.discard.indexOf(s), 1);
        e.removeCard(th.owner, s);
      }
      // Thalaasa: acao de Gelo (Frost = Water): vale Andros, Giant Turtle e a reacao do Bake-kujira.
      await asWater(th, async () => {
        for (const t of ts) {
          if (!e.inPlay(t) || (await e.auraOfProtection(t, p, th)) || (await e.save(t, 9 + 2 * n, 'Teste de resistência (Thalaasa)'))) continue;
          addPerm(t, 'frozen:' + (e.s.turn + 1));
          await e.applyWounds(t, 1, th);
        }
      });
      await frostReact(e);
    }
  }
}

/** Na preparação: quem fica gasto (Thalaasa) ou prefere ficar (Kilis of Flesh). */
export async function keepsSpent(e: Engine, u: Unit): Promise<boolean> {
  if (perm(u, 'frozen:' + e.s.turn)) {
    dropPerm(u, 'frozen:' + e.s.turn);
    return true;
  }
  if (u.id === R.kilis && u.orient === 'spent' && e.units(u.owner).some((x) => perm(x, 'kilis:' + u.uid))) {
    return (await e.pickOption(u.owner, 'Kilis of Flesh: continuar gasto (mantém o Elfo erguido)?', ['Ficar gasto', 'Preparar'], false, 'mode')) === 0;
  }
  return false;
}

export async function endTurn(e: Engine): Promise<void> {
  for (const u of e.units()) {
    for (const k of (u.perm ?? []).filter((x) => x.startsWith('heavy:'))) if (Number(k.slice(6)) <= e.s.turn) dropPerm(u, k);
  }
  // Bone Fiend: mate um Elfo seu ou bana um Elfo do descarte.
  for (const b of e.units().filter((x) => x.id === R.boneFiend)) {
    const p = b.owner;
    const pl = e.s.players[p];
    if (!e.inPlay(b)) continue;
    const dead = pl.discard.find((c) => isElfCard(c.id));
    if (dead) {
      pl.discard.splice(pl.discard.indexOf(dead), 1);
      e.removeCard(b.owner, dead);
      e.log(`Bone Fiend bane ${def(dead.id).name} do descarte.`);
      continue;
    }
    const mine = e.units(p).filter((x) => isFaction(def(x.id), 'elves') && !x.warlord);
    const v = await e.pickUnit(p, mine, 'Bone Fiend: qual Elfo seu morre?', 'generic', { auto: true });
    if (v) await e.kill(v);
  }
  await e.fixIllegal();
}

// ------------------------------------------------------------------ cartas que saem da mão e compras

/** Treyik descartado da mão pode entrar em jogo. */
export async function afterHandDiscard(e: Engine, p: number, cards: Card[], forced = false): Promise<void> {
  const pl = e.s.players[p];
  if (forced && cards.length) {
    for (const a of foeOn(e, R.asimon, p)) {
      if (has(a, 'asimon')) continue;
      const k = await e.askReact(a.owner, 'O oponente descartou uma carta por uma ação. Reagir?', [{ label: 'Asimon: comprar uma carta', unitUid: a.uid }]);
      if (k !== 0) continue;
      a.limited.push('asimon');
      await e.drawCards(a.owner, 1);
    }
  }
  for (const c of cards) {
    if (c.id !== R.treyik || !pl.discard.includes(c) || !e.canPlayChar(p, c.id)) continue;
    const k = await e.askReact(p, 'Treyik foi descartado. Reagir?', [{ label: 'Treyik entra em jogo', cardUid: c.uid }]);
    if (k === 0) await enter(e, p, c, homeRank(c.id));
  }
}

/** Eyestalk of Insight: quando o outro compra, você pega o mesmo número do deck ou do descarte. */
export async function afterDraw(e: Engine, p: number, n: number): Promise<void> {
  for (const q of e.foes(p)) {
  const h = e.units(q).find((x) => e.canAct(x) && wears(x, R.insight));
  if (!h || n <= 0) continue;
  const pl = e.s.players[q];
  const c = await e.askReact(q, `O oponente comprou ${n} carta(s). Reagir?`, [{ label: `Eyestalk of Insight: buscar ${n} carta(s) no deck ou descarte`, unitUid: h.uid }]);
  if (c !== 0) continue;
  for (let k = 0; k < n; k++) {
    const all = [...pl.deck, ...pl.discard];
    const uniq = [...new Map(all.map((x) => [x.id, x])).values()];
    const x = await pickCard(e, q, uniq, 'Eyestalk of Insight: qual carta?', 'search', false);
    if (!x) break;
    const from = pl.deck.includes(x) ? pl.deck : pl.discard;
    from.splice(from.indexOf(x), 1);
    pl.hand.push(x);
  }
  e.shuffle(pl.deck);
  await e.emit({ t: 'sync' });
  }
}

export function aiAbility(e: Engine, u: Unit, key: string): number {
  switch (key) {
    case 'n-r-don':
      return e.s.players[u.owner].hand.some((c) => e.isSpell(c.id)) ? 1.2 : 0.2;
    case 'n-r-tyron':
    case 'n-r-ananasia':
    case 'n-r-jethro':
    case 'n-r-kelemmen':
    case 'n-r-gorger':
    case 'n-r-nothiel':
    case 'n-r-monolith':
    case 'n-r-staff':
      return 1.3;
    case 'n-r-aquiela':
    case 'n-r-khil':
    case 'n-r-shadow':
    case 'n-r-revsheth':
    case 'n-r-ring':
    case 'n-r-ringcast':
      return 0.9;
    case 'n-r-daanso':
    case 'n-r-croupir':
    case 'n-r-spectre':
    case 'n-r-east':
    case 'n-r-wight':
    case 'n-r-madness':
      return 1.2;
    case 'n-r-arrow':
      return e.rangedTargets(u).length ? 0.7 : -1;
    case 'n-r-bracers':
    case 'n-r-ophorus':
      return 0.3;
  }
  return -0.8;
}
