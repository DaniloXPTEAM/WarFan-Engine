// Efeitos das cartas de 17/12/2026: Fo'ttr'ak'ka (X287), Ginerva of the Moon (X288) e os Deverenianos X289-X294.
import { CARDS, isFaction } from './cards.ts';
import type { Unit } from './types.ts';
import type { Engine } from './engine.ts';

export const D17 = {
  fottr: 'X287', ginerva: 'X288', halvedar: 'X289', damien: 'X290', igerne: 'X291', koenraad: 'X292', fastus: 'X293', selen: 'X294',
} as const;

const has = (u: Unit, k: string) => u.limited.includes(k);
const isNothrog = (u: Unit) => isFaction(CARDS[u.id], 'nothrog');
const isDev = (u: Unit) => isFaction(CARDS[u.id], 'deverenian');
/** Fo'ttr'ak'ka em jogo do lado de `p` (ou de um aliado). */
const fottrOf = (e: Engine, p: number): Unit | undefined => e.friendUnits(p).find((x) => x.id === D17.fottr);

// ------------------------------------------------------------------ bônus fixos

/** Fo'ttr'ak'ka: golpes corpo a corpo dos Nothrogs feridos miram uma fileira a mais. */
export const meleeReach = (e: Engine, u: Unit): number => (u.wounds > 0 && isNothrog(u) && !!fottrOf(e, u.owner) ? 1 : 0);

/** Fastus: Deverenianos de nível maior na fileira dele ganham +1 de ATK e +2 de CA. */
const fastusHere = (e: Engine, u: Unit): number => {
  if (!isDev(u)) return 0;
  const { r } = e.pos(u);
  if (r < 0) return 0;
  return e.s.players[u.owner].ranks[r].filter((x) => x !== u && x.id === D17.fastus && e.level(u) > e.level(x)).length;
};

export function atkBonus(e: Engine, u: Unit): number {
  return fastusHere(e, u) + (has(u, 'selen-atk') ? 4 : 0);
}

export function acBonus(e: Engine, u: Unit): number {
  let v = 2 * fastusHere(e, u) + (has(u, 'selen-ac') ? 4 : 0);
  if (isDev(u)) {
    v += 2 * e.adjacent(u).filter((x) => x.id === D17.igerne).length;
    const { r } = e.pos(u);
    if (r >= 0) v += 2 * e.s.players[u.owner].ranks[r].filter((x) => x !== u && x.id === D17.koenraad).length;
  }
  return v;
}

/** Halvedar: +1 PV com Armadura equipada. */
export const hpBonus = (u: Unit): number => (u.id === D17.halvedar && u.items.some((i) => CARDS[i.id].traits.includes('Armor')) ? 1 : 0);

// ------------------------------------------------------------------ reações

/** Depois da iniciativa: Ginerva rola 2 d20 e guarda; Dame Selen ganha +4 ATK (venceu) ou +4 CA (perdeu). */
export async function afterInitiative(e: Engine): Promise<void> {
  for (const g of e.units().filter((x) => x.id === D17.ginerva)) {
    const a = e.d20();
    const b = e.d20();
    g.limited = g.limited.filter((k) => !k.startsWith('gd:'));
    g.limited.push('gd:' + a, 'gd:' + b);
    e.log(`Ginerva of the Moon guarda dois d20: ${a} e ${b}.`);
    await e.emit({ t: 'ability', unit: g.uid, text: `Dados: ${a} e ${b}` });
  }
  for (const s of e.units().filter((x) => x.id === D17.selen && e.canAct(x))) { // Reação: atordoada não reage
    s.limited.push(e.isFoe(s.owner, e.s.initiative) ? 'selen-ac' : 'selen-atk');
    await e.emit({ t: 'ability', unit: s.uid, text: e.isFoe(s.owner, e.s.initiative) ? '+4 CA' : '+4 ATK' });
  }
}

/** Fo'ttr'ak'ka (Reação, uma vez por turno): depois que um Nothrog sofre ferimentos, ele ganha +1 PV até o fim do turno.
 *  Oferecida sempre que um Nothrog sofre ferimentos; o PV entra antes da checagem de morte e some no fim do turno (aí ele morre se ainda tiver ferimentos demais). */
export async function woundReact(e: Engine, t: Unit): Promise<void> {
  if (!isNothrog(t)) return;
  const f = fottrOf(e, t.owner);
  if (!f || !e.canAct(f) || has(f, 'fottr')) return;
  const c = await e.askReact(f.owner, `${e.name(t)} sofreu ferimentos. Reagir?`, [{ label: `Fo'ttr'ak'ka: ${e.name(t)} ganha +1 PV até o fim do turno`, unitUid: f.uid }]);
  if (c !== 0) return;
  f.limited.push('fottr');
  t.temp.hp += 1;
  await e.emit({ t: 'ability', unit: t.uid, text: '+1 PV!' });
  await e.emit({ t: 'sync' });
}

/**
 * Ginerva of the Moon (Reação): depois de uma rolagem de golpe, gaste um d20 dela e troque a rolagem pelo valor dele.
 * Não troca 1 nem 20 naturais. Só é oferecida quando a troca vira o resultado a favor do dono dela.
 * `hitOf(k)` diz se a rolagem k acertaria. Devolve a rolagem final.
 */
export async function rollReact(e: Engine, a: Unit, t: Unit, kept: number, hitOf: (k: number) => boolean): Promise<number> {
  if (kept === 1 || kept === 20) return kept;
  for (const g of e.units().filter((x) => x.id === D17.ginerva)) {
    const dice = g.limited.filter((k) => k.startsWith('gd:')).map((k) => Number(k.slice(3)));
    if (!dice.length || !e.canAct(g)) continue;
    const attackSide = !e.isFoe(g.owner, a.owner);
    const cur = hitOf(kept);
    // quem ataca quer acertar; quem defende quer errar
    const ok = dice.filter((d) => hitOf(d) === attackSide);
    if (cur === attackSide || !ok.length) continue;
    // gasta o dado menos valioso que resolve: o menor que acerta ou o maior que erra
    ok.sort((x, y) => (attackSide ? x - y : y - x));
    const c = await e.askReact(g.owner, `${e.name(a)} golpeou ${e.name(t)} (rolagem ${kept}). Reagir?`, ok.map((d) => ({ label: `Ginerva: trocar a rolagem por ${d}`, unitUid: g.uid })));
    if (c < 0) continue;
    const d = ok[c];
    g.limited.splice(g.limited.indexOf('gd:' + d), 1);
    e.log(`Ginerva of the Moon troca a rolagem ${kept} por ${d}.`);
    await e.emit({ t: 'ability', unit: g.uid, text: `Rolagem vira ${d}` });
    kept = d;
    if (kept === 1 || kept === 20) break;
  }
  return kept;
}
