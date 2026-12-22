// Cartas do baralho do Felipe X319-X338 (17/12/2026): Deverenianos, Nothrog e Forjas Anãs.
// Chaves de ordem: 'n-x-...'. Reaproveita Escriba, Defender, Trade, fichas e o resto do motor.
import { CARDS, isFaction } from './cards.ts';
import type { Item, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as NV from './novas.ts';
import * as SN from './senhores.ts';

export const X = {
  abd: 'X319', augustin: 'X320', duke: 'X321', novice: 'X322', estelle: 'X323', hellene: 'X324', belasco: 'X325',
  anvil: 'X326', beacon: 'X327', bilder: 'X328', chovan: 'X329', otto: 'X330',
  bear: 'X331', draljaca: 'X332', hagunk: 'X333', mocan: 'X334', muddflek: 'X335', nog: 'X336', flamefall: 'X337', green: 'X338',
} as const;

/** Ficha de Armadilha (703.9.1) e de Escudo Simples. */
export const TRAP = 'TKTR';
const SHIELD = 'T01';

/** Personagens com dano de Raio impresso (banco oficial). */
const LIGHTNING_CHARS = new Set(['Archivist Augustin', 'Eager Novice', 'Gadgeteer Bilder', 'Ghed Bane', 'Grand Inventor Otto', 'High Acolyte Hellene', 'Lady Estelle', 'Master Dresden', 'Kyros Calix']);

type Ab = (key: string, label: string) => void;
const def = (id: string) => CARDS[id];
const has = (u: Unit, k: string) => u.limited.includes(k);
const say = (e: Engine, u: Unit, text: string) => e.emit({ t: 'ability', unit: u.uid, text });
const orient = async (e: Engine, u: Unit, o: Unit['orient']) => {
  u.orient = o;
  await e.emit({ t: 'orient', unit: u.uid });
};
const isDev = (u: Unit) => isFaction(def(u.id), 'deverenian');
/** Personagem do próprio jogador, ou inimigo que Proteção (Ward) não protege desta ordem. */
const targetable = (e: Engine, x: Unit, p: number): boolean => !NV.untargetable(x, p) && (x.owner === p || !e.warded(x, p));
const within = (e: Engine, u: Unit, d: number): Unit[] => e.units().filter((x) => x !== u && e.dist(u, x) <= d && targetable(e, x, u.owner));
const encumbered = (x: Unit): boolean => x.items.length >= 3;

async function dropItem(e: Engine, u: Unit, it: Item): Promise<void> {
  const k = u.items.indexOf(it);
  if (k < 0) return;
  u.items.splice(k, 1);
  e.discardItem(u.owner, it);
  await e.emit({ t: 'sync' });
}

/** Descarta uma carta da mão (o jogador escolhe). Devolve false se não havia carta. */
async function discardHand(e: Engine, p: number, prompt: string): Promise<boolean> {
  const pl = e.s.players[p];
  if (!pl.hand.length) return false;
  const k = pl.hand.length > 1 ? await e.pickOption(p, prompt, pl.hand.map((c) => e.name(c)), false, 'discard') : 0;
  const [c] = pl.hand.splice(Math.max(0, Math.min(pl.hand.length - 1, k)), 1);
  pl.discard.push(c);
  e.log(`${pl.name} descarta ${e.name(c)}.`);
  await e.emit({ t: 'sync' });
  await NV.afterHandDiscard(e, p, [c]);
  return true;
}

/** Depois de mover `u` por `delta` fileiras (negativo = para a frente), todas as fileiras continuam legais? */
export function legalMove(e: Engine, u: Unit, delta: number): boolean {
  const pl = e.s.players[u.owner];
  const { r } = e.pos(u);
  const nr = r + delta;
  if (nr < 0) return false;
  const sizes = pl.ranks.map((row) => row.reduce((s, x) => s + (x === u ? 0 : NV.weight(x)), 0));
  while (sizes.length <= nr) sizes.push(0);
  sizes[nr] += NV.weight(u);
  while (sizes.length && sizes[sizes.length - 1] === 0) sizes.pop();
  for (let k = 1; k < sizes.length; k++) if (sizes[k] > sizes[k - 1]) return false;
  return true;
}

// ------------------------------------------------------------------ passivas

/** Hagunk: os golpes à distância dele podem mirar uma fileira a mais. */
export const extraRanged = (u: Unit): boolean => u.id === X.hagunk;
/** Lord Belasco tem Golpe Certeiro (True Strike) impresso. */
export const trueStrike = (u: Unit): boolean => u.id === X.belasco;
/** Otto conta com +1 nível para equipar itens; Greenflower Warden, +1 para lançar magias. */
export const equipBonus = (u: Unit): number => (u.id === X.otto ? 1 : 0) + (u.limited.filter((k) => k === 'x3-eq+').length - u.limited.filter((k) => k === 'x3-eq-').length); // x3-eq: Quartermaster Dirge (fx3.ts)
export const performLevel = (e: Engine, u: Unit, actId: string): number => (u.id === X.green && e.isSpell(actId) ? 1 : 0);

const isLightningSpell = (id: string | null): boolean => !!id && !!def(id) && (def(id).traits.includes('Lightning') || /Lightning/.test(def(id).name));
/** Eager Novice: golpes de Raio que o miram sofrem desvantagem. */
export function strikeDis(e: Engine, a: Unit, t: Unit, spell: boolean): boolean {
  if (t.id !== X.novice) return false;
  return spell ? isLightningSpell(e.castId) : LIGHTNING_CHARS.has(def(a.id).name);
}
/** Eager Novice: vantagem nos testes contra ações de dano de Raio. */
export const saveAdv = (e: Engine, x: Unit): boolean => x.id === X.novice && isLightningSpell(e.castId);

/** High Acolyte Hellene: os Deverenianos de nível 4 do jogador podem entrar uma fileira mais perto da frente. */
export function entryOptions<T extends { r: number; label: string }>(e: Engine, p: number, id: string, opts: T[]): T[] {
  const d = def(id);
  if (d.type !== 'character' || d.level !== 4 || !isFaction(d, 'deverenian') || !e.units(p).some((x) => x.id === X.hellene)) return opts;
  const r = opts[0].r - 1;
  if (r < 0 || opts.some((o) => o.r === r)) return opts;
  return [...opts, { r, label: `Fileira ${r + 1} (High Acolyte Hellene)` } as T];
}

// ------------------------------------------------------------------ ordens dos personagens

const augTargets = (e: Engine, u: Unit): Unit[] => within(e, u, 2).concat([u]).filter((x) => x.items.length);
const estelleTargets = (e: Engine, u: Unit): Unit[] => e.foeUnits(u.owner).filter((x) => e.pos(x).r === 0 && e.level(x) < e.level(u) && targetable(e, x, u.owner));
const belascoTargets = (e: Engine, u: Unit): Unit[] =>
  e.units().filter((x) => e.level(x) <= e.level(u) && targetable(e, x, u.owner) && ((e.pos(x).r > 0 && legalMove(e, x, -1)) || legalMove(e, x, 1)));
const anvilTargets = (e: Engine, u: Unit): Unit[] => e.units(u.owner).filter((x) => e.dist(u, x) <= 2 && isFaction(def(x.id), 'forges') && e.canEquip(x, SHIELD));
const ottoTargets = (e: Engine, p: number): Unit[] =>
  (e.s.players[p].ranks[0] ?? []).filter((x) => !x.items.some((i) => def(i.id).traits.includes('Trap')) && e.canEquip(x, TRAP));
const flamePayers = (e: Engine, u: Unit): Unit[] => (e.s.players[u.owner].ranks[e.pos(u).r] ?? []).filter((x) => x.orient === 'ready' && !SN.firm(x) && e.inPlay(x));

export function orders(e: Engine, p: number, u: Unit, ab: Ab): void {
  const ready = u.orient === 'ready';
  switch (u.id) {
    case X.augustin:
      if (!has(u, 'n-x-aug') && (u.scribed ?? []).length && augTargets(e, u).length) ab('n-x-aug', 'descartar uma magia escrita: destruir um item a até duas fileiras');
      break;
    case X.estelle:
      if (!has(u, 'n-x-estelle') && estelleTargets(e, u).length) ab('n-x-estelle', 'teste de vontade (CD 15) de um personagem de nível menor na primeira fileira inimiga, ou fica gasto');
      break;
    case X.belasco:
      if (!has(u, 'n-x-belasco') && belascoTargets(e, u).length) ab('n-x-belasco', 'mover um personagem de nível igual ou menor uma fileira para a frente ou para trás');
      break;
    case X.anvil:
      if (!has(u, 'n-x-anvil') && e.s.players[p].hand.length && anvilTargets(e, u).length) ab('n-x-anvil', 'descartar uma carta: equipar um Escudo Simples num personagem das Forjas a até duas fileiras');
      break;
    case X.beacon:
      if (!has(u, 'n-x-bh') && e.adjacent(u).some((x) => !x.warlord && x.wounds > 0)) ab('n-x-bh', 'Beacon sofre um ferimento: curar um personagem não-Warlord adjacente');
      if (!has(u, 'n-x-bs') && u.wounds > 0 && e.meleeTargets(u).length) ab('n-x-bs', 'um golpe corpo a corpo por ferimento em Beacon, depois curar Beacon');
      break;
    case X.bilder:
      if (ready && within(e, u, 2).concat([u]).some(encumbered)) ab('n-x-bilder', 'gastar: preparar ou destruir um item de um personagem Sobrecarregado a até duas fileiras');
      break;
    case X.chovan:
      if (ready && within(e, u, 3).some((x) => e.level(x) < e.level(u))) ab('n-x-chovan', 'gastar: curar ou ferir um personagem de nível menor a até três fileiras');
      break;
    case X.otto:
      if (!has(u, 'n-x-otto') && ottoTargets(e, p).length) ab('n-x-otto', 'equipar uma Armadilha em cada personagem da primeira fileira que não tenha uma');
      break;
    case X.draljaca:
      if (ready && within(e, u, 1).length) ab('n-x-draljaca', 'gastar: um personagem a até uma fileira sofre -5 de CA neste turno');
      break;
    case X.mocan:
      if (ready && e.rangedTargets(u).length) ab('n-x-mocan', 'gastar: dois golpes à distância +4');
      break;
    case X.muddflek:
      if (e.rangedTargets(u).length) ab('n-x-muddflek', 'golpe à distância +8 e depois matar Muddflek');
      break;
    case X.flamefall:
      if (e.pos(u).r > 0 && flamePayers(e, u).length && (legalMove(e, u, -1) || legalMove(e, u, -2))) ab('n-x-flame', 'gastar um personagem seu desta fileira: avançar até duas fileiras');
      break;
    case X.green:
      if (!has(u, 'n-x-green') && (e.s.players[p].hand.length || e.s.players[p].deck.length)) ab('n-x-green', 'descartar uma carta da mão ou a do topo do deck');
      break;
  }
}

export async function ability(e: Engine, p: number, u: Unit, key: string): Promise<boolean | undefined> {
  if (!key.startsWith('n-x-')) return undefined;
  const pl = e.s.players[p];
  switch (key) {
    case 'n-x-aug': {
      const t = await e.pickUnit(p, augTargets(e, u), 'Archivist Augustin: destruir o item de quem?', 'enemyItem', { cancel: true, actor: u.uid });
      if (!t) return false;
      const k = t.items.length > 1 ? await e.pickOption(p, `Qual item de ${e.name(t)} é destruído?`, t.items.map((i) => e.name(i)), true, 'generic') : 0;
      if (k < 0) return false;
      const sp = u.scribed ?? [];
      const s = sp.length > 1 ? await e.pickOption(p, 'Augustin: qual magia escrita é descartada?', sp.map((c) => e.name(c)), true, 'generic') : 0;
      if (s < 0) return false;
      u.limited.push(key);
      const [card] = sp.splice(s, 1);
      pl.discard.push(card);
      await dropItem(e, t, t.items[k]);
      await say(e, u, 'Item destruído!');
      return true;
    }
    case 'n-x-estelle': {
      const t = await e.pickUnit(p, estelleTargets(e, u), 'Lady Estelle: quem faz o teste de vontade?', 'enemyStrikeTarget', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push(key);
      if (!(await e.save(t, 15, 'Teste de vontade (Lady Estelle)')) && e.inPlay(t) && t.orient === 'ready' && !SN.firm(t)) await orient(e, t, 'spent');
      return true;
    }
    case 'n-x-belasco': {
      const t = await e.pickUnit(p, belascoTargets(e, u), 'Lord Belasco: qual personagem se move?', 'move', { cancel: true, actor: u.uid });
      if (!t) return false;
      const dirs: number[] = [];
      if (e.pos(t).r > 0 && legalMove(e, t, -1)) dirs.push(-1);
      if (legalMove(e, t, 1)) dirs.push(1);
      const k = dirs.length > 1 ? await e.pickOption(p, `${e.name(t)} vai para...`, dirs.map((d) => (d < 0 ? 'A fileira da frente' : 'A fileira de trás')), true, 'generic') : 0;
      if (k < 0) return false;
      u.limited.push(key);
      await e.moveUnit(t, dirs[k], p);
      return true;
    }
    case 'n-x-anvil': {
      const t = await e.pickUnit(p, anvilTargets(e, u), 'Anvil: quem recebe o Escudo Simples?', 'equip', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push(key);
      await discardHand(e, p, 'Anvil: descarte uma carta');
      if (e.inPlay(t)) await e.doEquip(t, { uid: e.newUid(), id: SHIELD });
      return true;
    }
    case 'n-x-bh': {
      const t = await e.pickUnit(p, e.adjacent(u).filter((x) => !x.warlord && x.wounds > 0), 'Beacon: quem é curado?', 'heal', { cancel: true, actor: u.uid });
      if (!t) return false;
      u.limited.push(key);
      await e.applyWounds(u, 1, u);
      if (e.inPlay(u) && e.inPlay(t)) await e.heal(t);
      return true;
    }
    case 'n-x-bs': {
      const n = u.wounds;
      if (!n) return false;
      u.limited.push(key);
      for (let i = 0; i < n && e.inPlay(u) && e.canAct(u) && e.meleeTargets(u).length; i++) await e.strike(u, {});
      if (e.inPlay(u)) await e.heal(u);
      return true;
    }
    case 'n-x-bilder': {
      const t = await e.pickUnit(p, within(e, u, 2).concat([u]).filter(encumbered), 'Gadgeteer Bilder: qual personagem Sobrecarregado?', 'enemyItem', { cancel: true, actor: u.uid });
      if (!t) return false;
      const m = await e.pickOption(p, `Item de ${e.name(t)}: preparar ou destruir?`, ['Preparar um item', 'Destruir um item'], true, 'generic');
      if (m < 0) return false;
      const pool = m === 0 ? t.items.filter((i) => i.orient !== 'ready') : t.items;
      if (!pool.length) return false;
      const k = pool.length > 1 ? await e.pickOption(p, 'Qual item?', pool.map((i) => e.name(i)), true, 'generic') : 0;
      if (k < 0) return false;
      await orient(e, u, 'spent');
      if (m === 0) {
        pool[k].orient = 'ready';
        await e.emit({ t: 'orient', unit: t.uid });
        await say(e, t, 'Item pronto');
      } else await dropItem(e, t, pool[k]);
      return true;
    }
    case 'n-x-chovan': {
      const t = await e.pickUnit(p, within(e, u, 3).filter((x) => e.level(x) < e.level(u)), 'Chovan Voidcaller: curar ou ferir quem?', 'enemyStrikeTarget', { cancel: true, actor: u.uid });
      if (!t) return false;
      const m = await e.pickOption(p, `${e.name(t)}: curar ou ferir?`, ['Curar (tirar um ferimento)', 'Ferir (um ferimento)'], true, 'chovan');
      if (m < 0) return false;
      await orient(e, u, 'spent');
      if (m === 0) await e.heal(t);
      else await e.applyWounds(t, 1, u);
      return true;
    }
    case 'n-x-otto': {
      const ts = ottoTargets(e, p);
      if (!ts.length) return false;
      u.limited.push(key);
      for (const t of ts) if (e.inPlay(t)) await e.doEquip(t, { uid: e.newUid(), id: TRAP });
      return true;
    }
    case 'n-x-draljaca': {
      const t = await e.pickUnit(p, within(e, u, 1), 'Draljaca Tar: quem sofre -5 de CA?', 'enemyStrikeTarget', { cancel: true, actor: u.uid });
      if (!t) return false;
      await orient(e, u, 'spent');
      t.temp.ac -= 5;
      await say(e, t, '-5 CA neste turno');
      return true;
    }
    case 'n-x-mocan': {
      if (u.orient !== 'ready' || !e.rangedTargets(u).length) return false;
      await orient(e, u, 'spent');
      await e.strike(u, { ranged: true, base: 4 });
      if (e.inPlay(u) && e.canAct(u) && e.rangedTargets(u).length) await e.strike(u, { ranged: true, base: 4 });
      return true;
    }
    case 'n-x-muddflek': {
      if (!e.rangedTargets(u).length) return false;
      await e.strike(u, { ranged: true, base: 8 });
      if (e.inPlay(u)) await e.kill(u);
      return true;
    }
    case 'n-x-flame': {
      const dirs = [1, 2].filter((n) => legalMove(e, u, -n) && e.pos(u).r - n >= 0);
      const payers = flamePayers(e, u);
      if (!dirs.length || !payers.length) return false;
      const pay = payers.length > 1 ? await e.pickUnit(p, payers, 'Flamefall: qual personagem seu desta fileira é gasto?', 'spendCost', { cancel: true, actor: u.uid }) : payers[0];
      if (!pay) return false;
      const k = dirs.length > 1 ? await e.pickOption(p, 'Flamefall avança quantas fileiras?', dirs.map((n) => (n === 1 ? 'Uma fileira' : 'Duas fileiras')), true, 'generic') : 0;
      if (k < 0) return false;
      await orient(e, pay, 'spent');
      await e.moveUnit(u, -dirs[k], p);
      return true;
    }
    case 'n-x-green': {
      const hand = pl.hand.length > 0;
      const deck = pl.deck.length > 0;
      const opts = [...(hand ? ['Uma carta da mão'] : []), ...(deck ? ['A carta do topo do deck'] : [])];
      const k = opts.length > 1 ? await e.pickOption(p, 'Greenflower Warden: descartar...', opts, true, 'generic') : 0;
      if (k < 0) return false;
      u.limited.push(key);
      if (hand && k === 0) await discardHand(e, p, 'Greenflower Warden: descarte uma carta');
      else {
        pl.discard.push(pl.deck.pop()!);
        await e.emit({ t: 'sync' });
      }
      return true;
    }
  }
  return undefined;
}

// ------------------------------------------------------------------ reações

/** Quem for alvo de um golpe: Duke Richter cancela, Abd al-Rahiim redireciona, a ficha de Armadilha castiga. */
export async function afterTargeted(e: Engine, a: Unit, t: Unit, noRedirect: boolean): Promise<{ t: Unit; cancel: boolean }> {
  const q = t.owner;
  const sure = !!a.temp.trueStrike || noRedirect;
  // Duke Richter, Reação Limitada: depois de ser alvo de um golpe, cancele o golpe.
  if (t.id === X.duke && !a.temp.trueStrike && e.canAct(t) && !has(t, 'n-x-duke')) {
    const c = await e.askReact(q, `${e.name(a)} mira ${e.name(t)}. Reagir?`, [{ label: 'Duke Richter: cancelar o golpe', unitUid: t.uid }]);
    if (c === 0) {
      t.limited.push('n-x-duke');
      await say(e, t, 'Golpe cancelado');
      return { t, cancel: true };
    }
  }
  // Abd al-Rahiim, Reação de Gasto: o golpe contra um Deveren da fileira dele vai para um personagem adjacente ao alvo.
  if (!sure && isDev(t) && q !== a.owner) {
    const abds = e.units(q).filter((x) => x.id === X.abd && x.orient === 'ready' && e.canAct(x) && e.pos(x).r === e.pos(t).r);
    const alt = e.adjacent(t).filter((x) => x !== a && !NV.untargetable(x, a.owner));
    if (abds.length && alt.length) {
      const c = await e.askReact(q, `${e.name(a)} mira ${e.name(t)}. Reagir?`, abds.map((x) => ({ label: `Abd al-Rahiim (${e.name(x)} fica gasto): desviar o golpe para um adjacente ao alvo`, unitUid: x.uid })));
      if (c >= 0) {
        const abd = abds[c];
        await orient(e, abd, 'spent');
        const nt = await e.pickUnit(q, alt, 'Abd al-Rahiim: para quem vai o golpe?', 'generic', { auto: true });
        if (nt) {
          await say(e, abd, 'Desvia!');
          t = nt;
        }
      }
    }
  }
  // Ficha de Armadilha: Reação de Destruir, depois que um personagem mira este com um golpe, o atacante testa reflexos (CD 10) ou sofre um ferimento.
  const trap = t.items.find((i) => i.id === TRAP);
  if (trap && q !== a.owner && e.inPlay(a)) {
    const c = await e.askReact(q, `${e.name(a)} mira ${e.name(t)}. Reagir?`, [{ label: 'Armadilha: destruir a ficha; o atacante testa reflexos (CD 10) ou sofre um ferimento', unitUid: t.uid }]);
    if (c === 0) {
      await dropItem(e, t, trap);
      if (!(await e.save(a, 10, 'Teste de reflexos (Armadilha)')) && e.inPlay(a)) await e.applyWounds(a, 1, t);
      if (!e.inPlay(a)) return { t, cancel: true };
    }
  }
  return { t, cancel: false };
}

/** Hellene, Reação Limitada: depois de mirar um Deveren seu com uma magia, gaste um não-Warlord de uma primeira fileira oponente. */
export async function ownSpellTarget(e: Engine, by: Unit, x: Unit): Promise<void> {
  if (by.id !== X.hellene || !isDev(x) || !e.canAct(by) || has(by, 'n-x-hellene') || !e.inPlay(by)) return;
  const foes = e.foeUnits(by.owner).filter((f) => e.pos(f).r === 0 && !f.warlord && f.orient === 'ready' && targetable(e, f, by.owner) && !SN.firm(f));
  if (!foes.length) return;
  const c = await e.askReact(by.owner, `${e.name(by)} mirou ${e.name(x)} com uma magia. Reagir?`, [{ label: 'High Acolyte Hellene: gastar um não-Warlord de uma primeira fileira oponente', unitUid: by.uid }]);
  if (c !== 0) return;
  by.limited.push('n-x-hellene');
  const t = await e.pickUnit(by.owner, foes, 'Hellene: qual personagem oponente é gasto?', 'enemyStrikeTarget', { auto: true });
  if (t && e.inPlay(t) && t.orient === 'ready') await orient(e, t, 'spent');
}

/** Nog, Pog, and Snivels, Reação de Entrada: um golpe corpo a corpo. */
export async function onEnter(e: Engine, nu: Unit): Promise<void> {
  if (nu.id !== X.nog || !e.canAct(nu) || !e.meleeTargets(nu).length) return;
  const c = await e.askReact(nu.owner, 'Nog, Pog, and Snivels entrou. Reagir?', [{ label: 'Nog, Pog, and Snivels: fazer um golpe corpo a corpo', unitUid: nu.uid }]);
  if (c === 0) await e.strike(nu, {});
}

/** Reações de Morte: Bear Legion Recruit (um guerreiro avança) e Nog, Pog, and Snivels (golpe corpo a corpo e depois é banido). */
export async function beforeDeath(e: Engine, u: Unit): Promise<void> {
  if ((u.id !== X.bear && u.id !== X.nog) || !e.canAct(u) || has(u, 'x-dying')) return;
  u.limited.push('x-dying');
  const p = u.owner;
  if (u.id === X.bear) {
    const fs = e.units(p).filter((x) => x !== u && e.hasClass(x, 'fighter') && e.pos(x).r > 0 && legalMove(e, x, -1));
    if (!fs.length) return;
    const c = await e.askReact(p, 'Bear Legion Recruit vai morrer. Reagir?', [{ label: 'Bear Legion Recruit: um guerreiro seu avança uma fileira', unitUid: u.uid }]);
    if (c !== 0) return;
    const t = await e.pickUnit(p, fs, 'Bear Legion Recruit: qual guerreiro avança?', 'move', { auto: true });
    if (t) await e.moveUnit(t, -1, p);
    return;
  }
  const c = await e.askReact(p, 'Nog, Pog, and Snivels vai morrer. Reagir?', [{ label: 'Nog, Pog, and Snivels: golpe corpo a corpo e depois ser banido', unitUid: u.uid }]);
  if (c !== 0) return;
  if (e.meleeTargets(u).length) await e.strike(u, {});
  u.banish = true;
  await say(e, u, 'Sai do jogo!');
}

/** Mo'can, Reação Limitada: depois que um oponente se mover sem gastar nem atordoar, avance ou faça um golpe à distância +7. */
export async function afterMove(e: Engine, u: Unit): Promise<void> {
  if (!e.inPlay(u) || u.orient !== 'ready') return;
  for (const m of e.foeUnits(u.owner).filter((x) => x.id === X.mocan)) {
    if (!e.inPlay(u) || !e.inPlay(m) || !e.canAct(m) || has(m, 'n-x-mocan-r')) continue;
    const opts: string[] = [];
    const acts: (() => Promise<void>)[] = [];
    if (e.pos(m).r > 0 && legalMove(e, m, -1)) {
      opts.push('avança uma fileira');
      acts.push(async () => void (await e.moveUnit(m, -1, m.owner)));
    }
    if (e.rangedTargets(m).length) {
      opts.push('faz um golpe à distância +7');
      acts.push(() => e.strike(m, { ranged: true, base: 7 }));
    }
    if (!opts.length) continue;
    const c = await e.askReact(m.owner, `${e.name(u)} se moveu. Reagir?`, opts.map((label) => ({ label: `Mo'can ${label}`, unitUid: m.uid })));
    if (c < 0) continue;
    m.limited.push('n-x-mocan-r');
    await acts[c]();
  }
}

// ------------------------------------------------------------------ IA

export function aiAbility(e: Engine, u: Unit, key: string): number | undefined {
  if (!key.startsWith('n-x-')) return undefined;
  const p = u.owner;
  switch (key) {
    case 'n-x-aug':
      return within(e, u, 2).some((x) => x.owner !== p && x.items.length) ? 1.2 : -1;
    case 'n-x-estelle':
      return 1.7;
    case 'n-x-belasco':
      return -1;
    case 'n-x-anvil':
      return e.s.players[p].hand.length > 3 ? 1.0 : -1;
    case 'n-x-bh':
      return u.wounds + 1 < e.hp(u) ? 1.2 : -1;
    case 'n-x-bs':
      return u.wounds > 1 ? 2.2 : u.wounds === 1 && e.meleeTargets(u).length ? 1.4 : -1;
    case 'n-x-bilder':
      return within(e, u, 2).some((x) => x.owner !== p && encumbered(x)) ? 1.5 : -1;
    case 'n-x-chovan':
      return 1.8;
    case 'n-x-otto':
      return ottoTargets(e, p).length >= 2 ? 1.6 : 0.6;
    case 'n-x-draljaca':
      return within(e, u, 1).some((x) => x.owner !== p) ? 1.0 : -1;
    case 'n-x-mocan':
      return 2.6;
    case 'n-x-muddflek':
      return 1.2;
    case 'n-x-flame':
      return 0.5;
    case 'n-x-green':
      return -1;
  }
  return 0.5;
}
