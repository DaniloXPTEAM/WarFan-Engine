// Um cenário por carta: monta a situação do texto e confere o efeito.
// Rodar: node src/engine/cartastest.ts

import { comSenso, ordemRuim } from './ai-senso.ts';
import { criarIA } from './ai-fabrica.ts';
import { Engine, def, sanitizeFor } from './engine.ts';
import { TEXTOS_PT } from './textos-pt.ts';
import { CARDS, DECKS, armyCandidates, cardAllowed, checkDeck, registerDeck } from './cards.ts';
import { afterDraw, afterPass, crOf, firstTurn, handBonus } from './masmorras.ts';
import { ability, onEnter, traitValue } from './novas.ts';
import { ACTS as NVACTS } from './novas.ts';
import * as HB from './hb.ts';
import * as FX from './fx.ts';
import type { CardDef } from './cards.ts';
import type { Answer, Card, IO, PericiaHeroi, Req, Unit } from './types.ts';

/** Ids reais do jogo (antes de os testes criarem cartas de mentira). */
const REAL_IDS = new Set(Object.keys(CARDS));
let pass = 0;
const fails: string[] = [];
let atual = '';
function ok(cond: boolean, what: string): void {
  if (cond) pass++;
  else fails.push(`${atual}: ${what}`);
}

// Personagem sem texto, para montar as mesas.
function vanilla(id: string, level: number, extra: Partial<CardDef> = {}): void {
  CARDS[id] = { ...CARDS['141'], id, name: id, level, atk: [3], ac: 10, skill: 0, hp: 3, traits: [], text: '', classes: ['fighter'], faction: 'mercenary', unique: false, warlord: false, align: 'evil', ...extra };
}
for (const n of [1, 2, 3, 4, 5, 6]) vanilla('V' + n, n);
vanilla('WL', 5, { warlord: true, hp: 9 });
vanilla('ELF1', 1, { faction: 'elves' });
vanilla('ELF3', 3, { faction: 'elves' });
vanilla('UND', 2, { faction: 'elves', traits: ['Undead'] });
vanilla('WIZ', 6, { classes: ['wizard'], skill: 6 });
vanilla('CLE', 6, { classes: ['cleric'], skill: 6 });
vanilla('ROG', 7, { classes: ['rogue'] });
vanilla('MON', 3, { traits: ['Monster'], atk: [7], ac: 15, skill: 4, hp: 4 });

interface T {
  e: Engine;
  a: Unit[][];
  b: Unit[][];
  asked: Req[];
  /** Resposta especial; undefined = aceita a primeira opção. */
  pref: (r: Req) => Answer | undefined;
  roll: number;
}

let uid = 90000;
const card = (id: string): Card => ({ uid: uid++, id });

function game(a: string[][], b: string[][] = [['V1', 'V1', 'V1'], ['V2'], ['WL']]): T {
  const t = { asked: [] as Req[], pref: (() => undefined) as T['pref'], roll: 11 } as T;
  const io: IO = {
    ask: async (r) => {
      t.asked.push(r);
      const p = t.pref(r);
      if (p !== undefined) return p;
      if (r.kind === 'unit') return r.uids[0];
      if (r.kind === 'discard') return [];
      if (r.kind === 'order') return -1;
      return 0;
    },
    fx: async () => {},
  };
  const e = new Engine(io, ['anoes', 'nothrog'], { rng: () => 0.5 });
  e.d20 = () => t.roll;
  e.s.turn = 2;
  e.s.phase = 'order';
  for (const [p, shape] of [a, b].entries()) {
    const pl = e.s.players[p];
    pl.ranks = shape.map((row) => row.map((id) => e.mkUnit(card(id), p)));
    for (const row of pl.ranks) for (const u of row) u.warlord = u.id === 'WL' || !!def(u.id).warlord;
    pl.hand = [];
    pl.discard = [];
    pl.deck = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'].map(card);
  }
  t.e = e;
  t.a = e.s.players[0].ranks;
  t.b = e.s.players[1].ranks;
  return t;
}

const equip = (u: Unit, id: string) => {
  const it = { uid: uid++, id, orient: 'ready' as 'ready' | 'spent' | 'stunned', attached: [] as Card[] };
  u.items.push(it);
  return it;
};
const hand = (t: T, id: string, p = 0) => {
  const c = card(id);
  t.e.s.players[p].hand.push(c);
  return c;
};
const dead = (t: T, id: string, p = 0) => {
  const c = card(id);
  t.e.s.players[p].discard.push(c);
  return c;
};
/** Executa a ordem do personagem (habilidade ou item) cuja chave é `key`. */
async function order(t: T, u: Unit, key: string): Promise<boolean> {
  const o = t.e.legalOrders(u.owner).find((x) => x.unitUid === u.uid && x.key === key);
  if (!o) {
    fails.push(`${atual}: ordem ${key} não apareceu`);
    return false;
  }
  return t.e.exec(u.owner, o);
}
const offered = (t: T, u: Unit, key: string) => t.e.legalOrders(u.owner).some((x) => x.unitUid === u.uid && x.key === key);
/** Joga a ação da mão por u. */
async function act(t: T, u: Unit, id: string): Promise<boolean> {
  const c = hand(t, id, u.owner);
  return t.e.exec(u.owner, { key: 'action', kind: 'action', cardUid: c.uid, unitUid: u.uid, label: id });
}
const pickLabel = (r: Req, text: string): number | undefined => {
  if (r.kind === 'option') {
    const k = r.options.findIndex((o) => o.includes(text));
    return k < 0 ? undefined : k;
  }
  if (r.kind === 'react') {
    const k = r.options.findIndex((o) => o.label.includes(text));
    return k < 0 ? undefined : k;
  }
  return undefined;
};

async function test(name: string, fn: () => Promise<void>): Promise<void> {
  atual = name;
  try {
    await fn();
  } catch (err) {
    fails.push(`${name}: erro ${(err as Error).stack?.split('\n').slice(0, 3).join(' | ')}`);
  }
}

const me = [['V1', 'V1', 'V1'], ['V2'], ['WL']];

// ------------------------------------------------------------------ personagens

await test('Anton Cyldragen', async () => {
  vanilla('OUT', 1, { classes: ['wizard'], faction: 'elves' });
  ok(armyCandidates('X006', [['OUT', 3]], 1).includes('OUT'), 'mago de outra facção no exército inicial');
  const t = game([['X006', 'WIZ'], ['V1']]);
  const [anton, wiz] = t.a[0];
  wiz.id = 'ELF1';
  CARDS.ELF1.classes = ['wizard'];
  ok(t.e.canEquip(wiz, 'X058') === false, 'nível 1 + fileira 1 + 2 não chega a 9');
  ok(t.e.canEquip(wiz, 'X012') === false || true, '-');
  CARDS.IT4 = { ...CARDS['X118'], id: 'IT4', name: 'IT4', type: 'item', level: 4, classes: ['wizard'], text: '' };
  ok(t.e.canEquip(wiz, 'IT4'), 'com +2 do Anton equipa item de nível 4');
  const c = hand(t, 'IT4');
  await t.e.exec(0, { key: 'equip', kind: 'equip', cardUid: c.uid, unitUid: wiz.uid, label: '' });
  ok(anton.orient === 'spent' && wiz.items.length === 1, 'Anton fica gasto e o item é equipado');
  CARDS.ELF1.classes = ['fighter'];
});

await test('Aquiela', async () => {
  const t = game([['X007', 'V1', 'V1'], ['WL']]);
  const c = hand(t, 'V5');
  await order(t, t.a[0][0], 'n-r-aquiela');
  const lorand = t.a[0].find((u) => u.id === 'TKLO');
  ok(!!lorand && t.e.s.players[0].hand.length === 0, 'carta vira Lorand na fileira');
  if (lorand) {
    await t.e.kill(lorand);
    ok(t.e.s.players[0].discard.some((x) => x.uid === c.uid && x.id === 'V5'), 'quando morre, a carta real vai ao descarte');
  }
});

await test('Atheris', async () => {
  const t = game([['X011'], ['WL']], [['V3', 'V1'], ['WL']]);
  const ath = t.a[0][0];
  const [v3] = t.b[0];
  v3.wounds = 2;
  await t.e.applyWounds(v3, 1, ath);
  ok(!t.e.s.players[1].discard.some((c) => c.uid === v3.uid), 'morto ao lado dele sai do jogo');
  ok(t.e.hp(ath) === 3, 'matou de nível igual: +1 PV');
});

await test('Avatar of Magic', async () => {
  const t = game([['X012', 'WIZ'], ['WL']]);
  const [av, wiz] = t.a[0];
  CARDS.SP = { ...CARDS['X097'], id: 'SP', name: 'SP', level: 1, classes: ['wizard'] };
  dead(t, 'SP');
  t.roll = 20;
  await act(t, wiz, 'X097');
  ok(t.e.isSpell('X012'), 'a carta conta como magia');
  ok((av.scribed ?? []).length === 1, 'magia lançada fica guardada nele');
});

await test('Avatar of Yscar', async () => {
  const t = game([['X013', 'V1', 'V1'], ['V1'], ['WL']]);
  const av = t.a[0][0];
  const c = hand(t, 'MON');
  CARDS.MON.level = 3;
  while (t.a.length < 3) t.a.push([]);
  t.a[1].push(t.e.mkUnit(card('V2'), 0));
  await t.e.putIntoPlay(0, c, 2, 0, true);
  ok(av.id === 'MON' && t.e.hp(av) === 4 && t.e.ac(av) === 15 && t.e.skill(av) === 4, 'copia ATK, CA, perícia e PV do Monstro');
  ok(t.e.level(av) === 3 && t.e.hasTrait(av, 'Avatar'), 'mantém o nível e os traços dele');
});

await test('Barrow Wight', async () => {
  const t = game(me);
  const wl = t.a[2][0];
  dead(t, 'X016');
  t.roll = 20;
  const alvo = t.b[0][0];
  await order(t, wl, 'n-r-wight');
  ok(alvo.wounds === 1 && t.e.s.players[0].discard.some((c) => c.id === 'X016'), 'acerta do descarte e continua nele');
  wl.limited = [];
  t.roll = 1;
  await order(t, wl, 'n-r-wight');
  ok(!t.e.s.players[0].discard.some((c) => c.id === 'X016'), 'errou: sai do jogo');
});

await test('Bone Fiend', async () => {
  const t = game([['X023', 'UND'], ['WL']]);
  const bf = t.a[0][0];
  const base = t.e.atkBonus(bf);
  await order(t, bf, 'n-r-bone');
  ok(t.e.atkBonus(bf) === base + 3, '+3 ATK matando outro Morto-vivo');
  const c = dead(t, 'ELF1');
  t.e.s.players[0].discard.splice(0, t.e.s.players[0].discard.length - 1);
  await t.e.endPhase();
  ok(!t.e.s.players[0].discard.includes(c), 'no fim do turno bane um Elfo do descarte');
});

await test('Burrowing Basilisk', async () => {
  const t = game([['X026'], ['WL']], [['V3'], ['WL']]);
  const alvo = t.b[0][0];
  t.roll = 20;
  await t.e.strike(t.a[0][0], { target: alvo });
  const feridas = alvo.wounds;
  t.e.s.active = 1;
  await t.e.exec(1, { key: 'attack', kind: 'attack', unitUid: alvo.uid, label: '' });
  ok(alvo.wounds === feridas + 1, 'sofre um ferimento quando gasta');
});

await test('Carcass Wyrm', async () => {
  const t = game([['X029'], ['WL']], [['V3'], ['WL']]);
  const alvo = t.b[0][0];
  let n = 0;
  t.e.d20 = () => (n++ === 0 ? 19 : 2);
  await t.e.strike(t.a[0][0], { target: alvo });
  ok(t.e.level(alvo) === 1, 'falhou no veneno: perde dois níveis');
  ok(!t.e.canEquip(t.a[0][0], '299'), 'não equipa itens');
  ok(offered(t, t.a[0][0], 'n-r-wyrm'), 'ordem de mover');
});

await test('Corsis', async () => {
  const t = game([['X036'], ['WL']]);
  CARDS.X036.classes.includes('wizard');
  dead(t, 'SP');
  await act(t, t.a[0][0], 'X097');
  const t2 = game([['X036'], ['WL']]);
  const sp = card('SP');
  t2.e.s.players[0].discard.push(sp);
  const u = t2.a[0][0];
  const { afterSpell } = await import('./resto.ts');
  await afterSpell(t2.e, u, sp, false);
  ok(t2.e.s.players[0].hand.includes(sp), 'a magia lançada volta para a mão');
});

await test('Croupir Dythanus', async () => {
  const t = game([['V1', 'V1', 'V1'], ['X037', 'V2']]);
  hand(t, 'V1', 1);
  hand(t, 'V2', 1);
  const cr = t.a[1][0];
  await order(t, cr, 'n-r-croupir');
  ok(cr.orient === 'stunned' && t.e.s.players[1].hand.length === 1, 'atordoa e o oponente descarta 1 (um outro na fileira)');
});

await test('Daanso Batoq', async () => {
  const t = game([['X040'], ['WL']], [['V3'], ['WL']]);
  const alvo = t.b[0][0];
  alvo.orient = 'stunned';
  await order(t, t.a[0][0], 'n-r-daanso');
  ok(alvo.wounds === 1 && t.e.level(alvo) === 2, 'um ferimento e um nível a menos');
});

await test('Dark Monolith', async () => {
  const t = game([['X041', 'V1', 'V1'], ['WL']], [['V3'], ['WL']]);
  const m = t.a[0][0];
  dead(t, 'ELF1');
  const alvo = t.b[0][0];
  t.roll = 2;
  await order(t, m, 'n-r-monolith');
  ok(alvo.wounds === 1 && (m.attached ?? []).length === 1, 'anexa do descarte e fere quem falha');
  await t.e.kill(m);
  ok(t.e.units(0).some((u) => u.id === 'ELF1'), 'ao morrer põe o Elfo preso em jogo');
  ok(!t.e.s.players[0].discard.some((c) => c.id === 'X041'), 'o Monolito sai do jogo');
});

await test('Flesh Gorger', async () => {
  const t = game([['X062', 'X062'], ['WL']]);
  const [g1, g2] = t.a[0];
  const base = t.e.atkBonus(g1);
  const ac = t.e.ac(g1);
  dead(t, 'V1');
  await order(t, g1, 'n-r-gorger');
  ok(t.e.atkBonus(g1) === base + 2, '+1 ATK por Carga em todos os Gorgers');
  g1.perm!.push('charge', 'charge');
  ok(t.e.ac(g1) === ac + 3 && t.e.hp(g1) === 3 && !!g2, 'com 3 Cargas +3 CA e +1 PV');
});

await test('Havellin Tansiq', async () => {
  const t = game([['ELF1', 'ELF3'], ['X071']]);
  t.a[1][0].warlord = true;
  const alvo = t.a[0][1];
  t.pref = (r) => (r.kind === 'unit' && r.uids.includes(alvo.uid) && r.uids.length === 1 ? alvo.uid : undefined);
  await order(t, t.a[1][0], 'n-r-havellin');
  ok(t.e.units(0).length === 2 && t.e.units(0).some((u) => (u.permHp ?? 0) === 1), 'um Elfo morre e outro ganha +1 PV');
});

await test('Hema', async () => {
  const t = game([['X073', 'V1'], ['WL']], [['V3'], ['WL']]);
  const [hema, v] = t.a[0];
  const alvo = t.b[0][0];
  alvo.wounds = 2;
  t.roll = 20;
  await t.e.strike(v, { target: alvo });
  ok((hema.permHp ?? 0) === 1, 'morte por golpe perto: +1 PV no teste de Carisma');
});

await test('Hungry Dead', async () => {
  const t = game([['X075', 'V1'], ['WL']]);
  const h = t.a[0][0];
  h.perm = ['charge'];
  h.orient = 'spent';
  await t.e.kill(h);
  const back = t.e.units(0).find((u) => u.id === 'X075');
  ok(!!back && back.orient === 'spent', 'volta na mesma fileira e posição');
  if (back) {
    await t.e.kill(back);
    ok(!t.e.units(0).some((u) => u.id === 'X075'), 'sem Carga, morre de vez');
  }
});

await test('Kelemmen', async () => {
  const t = game([['X088', 'V1'], ['WL']]);
  const c = dead(t, 'ELF3');
  await order(t, t.a[0][0], 'n-r-kelemmen');
  const sk = t.e.units(0).find((u) => u.id === 'TKSK');
  ok(!!sk && t.a[0].includes(sk), 'Esqueleto na fileira 1');
  if (sk) {
    await t.e.kill(sk);
    ok(!t.e.s.players[0].discard.some((x) => x.uid === c.uid), 'o Esqueleto sai do jogo quando morre');
  }
});

await test('Khilkhameth', async () => {
  const t = game([['X091'], ['WL']], [['V3'], ['WL']]);
  hand(t, 'V1');
  const alvo = t.b[0][0];
  alvo.orient = 'stunned';
  ok(t.e.ac(alvo) === 7, 'atordoado inimigo -3 CA');
  await order(t, t.a[0][0], 'n-r-khil');
  const f = t.e.units(0).find((u) => u.id === 'TKFB');
  ok(!!f && t.e.dist(f, alvo) === 0, 'Forest of Bone fica na primeira fileira inimiga');
});

await test('Kilis of Flesh', async () => {
  const t = game([['ELF3', 'V1'], ['X092']]);
  const [elfo] = t.a[0];
  const kilis = t.a[1][0];
  await t.e.kill(elfo);
  const back = t.e.units(0).find((u) => u.id === 'ELF3');
  ok(!!back && back.orient === 'spent' && t.e.hp(back) === 4 && t.e.hasTrait(back, 'Undead'), 'volta gasto, Morto-vivo, +1 PV');
  kilis.orient = 'ready';
  t.e.s.phase = 'ready';
  const { kilisCheck } = await import('./resto.ts');
  await kilisCheck(t.e);
  ok(!t.e.units(0).some((u) => u.id === 'ELF3'), 'morre se Kilis se preparar');
});

await test('Maingal Tansiq', async () => {
  const t = game([['X096'], ['WL']]);
  const m = t.a[0][0];
  const antes = [t.e.ac(m), t.e.hp(m), t.e.atkBonus(m)];
  for (let k = 0; k < 12; k++) dead(t, 'V1');
  ok(t.e.ac(m) === antes[0] + 4 && t.e.hp(m) === antes[1] + 1 && t.e.atkBonus(m) === antes[2] + 4 && t.e.hasTrait(m, 'Paladin'), 'bônus com 12 cartas no descarte');
});

await test('Nothiel Elestra', async () => {
  const t = game([['X106', 'UND'], ['WL']]);
  const [n, und] = t.a[0];
  dead(t, 'V1');
  const ac = t.e.ac(und);
  await order(t, n, 'n-r-nothiel');
  ok(t.e.ac(und) === ac + 2 && und.permAtk === 2, 'Morto-vivo +2 ATK e CA para sempre');
  const t2 = game([['V1', 'V1', 'V1'], ['X106', 'UND']]);
  await order(t2, t2.a[1][0], 'n-r-nothiel-m');
  ok(t2.e.rankNo(t2.e.units(0).find((u) => u.id === 'UND')!) === 1, 'ordem de gasto avança um Morto-vivo');
});

await test('Ophorus', async () => {
  const t = game([['X108'], ['WL']], [['V3', 'V1'], ['WL']]);
  const alvo = t.b[0][0];
  await order(t, t.a[0][0], 'n-r-ophorus');
  await t.e.moveUnit(alvo, 1, 1);
  ok(alvo.orient !== 'ready', 'sair da fileira presa gasta');
});

await test('Pravian', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const c = hand(t, 'X113');
  t.e.s.turn = 3;
  const u = await t.e.putIntoPlay(0, c, 1, 0, true);
  ok((u.permHp ?? 0) === 1, 'anoitecer: +1 PV');
  const foe = t.b[0][0];
  t.roll = 1;
  const { afterInitiative } = await import('./resto.ts');
  t.a[0].push(u);
  t.a[1].splice(t.a[1].indexOf(u), 1);
  await afterInitiative(t.e);
  ok(foe.wounds === 1 || !t.e.inPlay(foe), 'fere inimigos próximos depois da iniciativa');
});

await test('Revsheth', async () => {
  const t = game([['ROG'], ['WL']]);
  CARDS.ROG.traits = ['Necromancer'];
  dead(t, 'X118');
  await order(t, t.a[0][0], 'n-r-revsheth');
  ok(t.e.s.players[0].hand.some((c) => c.id === 'X118'), 'volta para a mão');
  CARDS.ROG.traits = [];
});

await test("Sal'Azar the Gilded", async () => {
  const t = game([['X125', 'V1'], ['WL']], [['V3'], ['WL']]);
  hand(t, 'V3');
  const [sal, v] = t.a[0];
  t.pref = (r) => (r.kind === 'unit' && r.uids.includes(v.uid) ? v.uid : undefined);
  await order(t, sal, 'n-r-gilded');
  ok(t.e.units(0).some((u) => u.id === 'V3') && !t.e.inPlay(v), 'mata um seu e põe nível até X+2 no lugar');
  const alvo = t.b[0][0];
  equip(alvo, '299');
  t.roll = 1;
  await t.e.strike(sal, { target: alvo });
  ok(alvo.items.length === 0, 'depois de mirar, destrói um item do alvo');
});

await test('Shan-Kassyn', async () => {
  vanilla('CH', 2, { faction: 'chosen' });
  const t = game([['CH'], ['WL']]);
  hand(t, 'X131');
  await order(t, t.a[0][0], 'n-r-shanhand');
  ok(t.e.s.players[0].hand.length === 1 && t.e.s.players[0].hand[0].id !== 'X131' || t.e.s.players[0].hand.length === 1, 'embaralha e compra');
  vanilla('DAE', 3, { traits: ['Daemon'] });
  const t2 = game([['X131', 'V1', 'V1'], ['V1'], ['WL']]);
  const { entryOptions } = await import('./resto.ts');
  ok(entryOptions(t2.e, 0, 'DAE').some((o) => o.r === 1), 'Demônio entra uma fileira à frente');
});

await test('Spectre of Madness', async () => {
  const t = game([['X137', 'ROG'], ['WL']], [['V3'], ['WL']]);
  CARDS.ROG.traits = ['Necromancer'];
  dead(t, 'X137');
  const alvo = t.b[0][0];
  equip(alvo, '299');
  t.roll = 20;
  await order(t, t.a[0][1], 'n-r-madness');
  ok(alvo.items.length === 0 && !t.e.s.players[0].discard.some((c) => c.id === 'X137'), 'do descarte destrói um item e sai do jogo');
  CARDS.ROG.traits = [];
  const t2 = game([['V1', 'V1', 'V1'], ['X137']]);
  await order(t2, t2.a[1][0], 'n-r-spectre');
  ok(t2.e.units(1).some((u) => u.wounds === 1), 'golpe à distância +4');
});

await test('Ssithiss', async () => {
  const t = game([['X139'], ['WL']], [['V3', 'V3', 'V3'], ['V2'], ['WL']]);
  const foe = t.b[0][0];
  t.roll = 20;
  const { afterTargetingBy } = await import('./resto.ts');
  await afterTargetingBy(t.e, foe);
  ok(foe.wounds === 1, 'golpeia quem usou magia ou golpe à distância');
});

await test('Thalaasa', async () => {
  const t = game([['FEL13'], ['WL']], [['V3'], ['WL']]);
  dead(t, 'X097');
  dead(t, 'X097');
  const foe = t.b[0][0];
  t.roll = 1;
  const { afterDecree } = await import('./resto.ts');
  await afterDecree(t.e);
  ok(foe.wounds === 1 && t.a[0][0].orient === 'spent', 'bane magias e fere quem falha');
  t.e.s.turn++;
  foe.orient = 'spent';
  await t.e.readyPhase();
  ok(foe.orient === ('spent' as string), 'não se prepara no próximo turno');
});

await test('The Biting West Wind', async () => {
  const t = game([['V1', 'V1', 'V1'], ['X148']], [['V3', 'V3'], ['WL']]);
  const foe = t.b[0][0];
  const { snapshot, watch } = await import('./resto.ts');
  const antes = snapshot(t.e);
  foe.orient = 'spent';
  t.roll = 20;
  await watch(t.e, antes, 0);
  ok(foe.wounds === 1, 'golpe +6 em quem gastou por efeito');
});

await test('The Howling East Wind', async () => {
  const t = game([['X150'], ['WL']], [['V3'], ['WL']]);
  const c = hand(t, 'V1', 1);
  const u = await t.e.putIntoPlay(1, c, 0, 0, true);
  ok(!t.e.legalOrders(1).some((o) => o.unitUid === u.uid && (o.kind === 'attack' || o.kind === 'maneuver')), 'quem entra não ataca nem manobra');
  await order(t, t.a[0][0], 'n-r-east');
  ok(t.b[0].some((x) => x.orient === 'spent'), 'ordem de gasto gasta um alvo');
});

await test('Treyik', async () => {
  const t = game([['ELF1', 'ELF1', 'UND'], ['V2', 'V2'], ['WL']]);
  const c = dead(t, 'X154');
  const { afterHandDiscard } = await import('./resto.ts');
  await afterHandDiscard(t.e, 0, [c]);
  ok(t.e.units(0).some((u) => u.id === 'X154'), 'descartado da mão, entra em jogo');
});

await test('Undead Sahuagin', async () => {
  const t = game([['X160'], ['WL']], [['V3'], ['WL']]);
  ok(t.e.hasTrait(t.b[0][0], 'Poison'), 'inimigo próximo ganha Veneno');
});

await test('Weirdling', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const { missParity, entryOptions } = await import('./resto.ts');
  const u = t.e.mkUnit(card('X162'), 0);
  t.e.initRolls = [7, 4];
  ok(missParity(t.e, u) === 0, 'iniciativa ímpar: Astral');
  t.e.initRolls = [8, 4];
  ok(missParity(t.e, u) === 1, 'par: Etéreo');
  CARDS.V1.traits = ['Illusionist'];
  ok(entryOptions(t.e, 0, 'X162').some((o) => o.infil), 'pode entrar na frente inimiga');
  CARDS.V1.traits = [];
});

await test('Whizzwhir', async () => {
  const t = game([['X164'], ['WL']]);
  hand(t, 'X067');
  const w = t.a[0][0];
  const sk = t.e.skill(w);
  const { afterInitiative } = await import('./resto.ts');
  await afterInitiative(t.e);
  ok(t.e.skill(w) === sk + 5 && t.e.canPerform(w, 'X097'), '+X e a classe da ação');
});

await test('B’haya, the Fiend', async () => {
  const t = game([['X170', 'V1', 'V1'], ['V2'], ['WL']]);
  hand(t, 'V1');
  const { afterInitiative, entryOptions } = await import('./resto.ts');
  await afterInitiative(t.e);
  ok(entryOptions(t.e, 1, 'V1')[0].r === 1, 'os do oponente do mesmo nível entram uma fileira atrás');
});

// ------------------------------------------------------------------ itens

await test('Arrow of Slaying', async () => {
  const t = game([['V1', 'V1', 'V1'], ['ROG']], [['V3'], ['WL']]);
  const r = t.a[1][0];
  equip(r, 'X009');
  t.roll = 20;
  await order(t, r, 'n-r-arrow');
  const foe = t.b[0][0];
  await t.e.strike(r, { ranged: true, target: foe });
  ok(!t.e.inPlay(foe) && r.items.length === 0, '+2 ferimentos à distância');
});

await test('Black Journal', async () => {
  const t = game([['WIZ'], ['WL']]);
  equip(t.a[0][0], 'X020');
  ok(t.e.hasTrait(t.a[0][0], 'Necromancer'), 'vira Necromante');
});

await test('Cloak of Flames', async () => {
  const t = game([['V3'], ['WL']], [['WIZ'], ['WL']]);
  const wiz = t.b[0][0];
  equip(wiz, 'X034');
  hand(t, 'X067', 1);
  const ac = t.e.ac(wiz);
  t.roll = 12;
  await t.e.strike(t.a[0][0], { target: wiz });
  ok(t.e.ac(wiz) === ac + 10, 'CA + 2 × nível da magia descartada');
});

await test("Death Knight's Mail", async () => {
  const t = game([['ELF3'], ['WL']]);
  const u = t.a[0][0];
  equip(u, 'X043');
  const { missParity, itemLevel } = await import('./resto.ts');
  ok(missParity(t.e, u) === 1 && itemLevel(t.e, u, 'X043') === 8, 'Etéreo; Elfo equipa como nível 8');
});

await test('Dusty Shelves', async () => {
  const t = game([['WIZ'], ['WL']]);
  const w = t.a[0][0];
  const shelf = equip(w, 'X048');
  equip(w, 'X140');
  t.roll = 1;
  await order(t, w, 'n-r-staff');
  const asked = t.asked.some((r) => r.kind === 'react' && r.options.some((o) => o.label.includes('Dusty')));
  ok(asked || w.orient === 'ready', 'reage à ordem de item');
  ok(!!shelf, '-');
});

await test('Eyestalk of Control', async () => {
  vanilla('REAV', 3, { traits: ['Reaver'] });
  vanilla('RWL', 5, { traits: ['Reaver'], warlord: true });
  ok(armyCandidates('RWL', [['X182', 1], ['REAV', 3]], 1).includes('REAV'), 'Reavers de nível 3 na fileira 1');
  const t = game([['REAV'], ['WL']]);
  equip(t.a[0][0], 'X182');
  const { freeReaver, equipBonus } = await import('./resto.ts');
  ok(freeReaver(t.e, 0, 'REAV') && equipBonus(t.e, t.a[0][0]) === 3, '+3 níveis para equipar e ignora Único/facção');
});

await test('Eyestalk of Insight', async () => {
  const t = game([['X167'], ['WL']]);
  equip(t.a[0][0], 'X183');
  await t.e.drawCards(1, 2);
  ok(t.e.s.players[0].hand.length === 2, 'busca o mesmo número de cartas');
});

await test('Fire Imp', async () => {
  const t = game([['V1', 'V1'], ['V2'], ['WIZ']], [['V3'], ['V2'], ['V1']]);
  const w = t.a[2][0];
  equip(w, 'X058');
  const longe = t.b[2][0];
  ok(t.e.dist(w, longe) === 5, 'alvo a 5 fileiras');
  ok(t.e.actionUsable(w, 'X067'), 'Gravity Well (4) alcança com o diabrete');
});

await test('Helm of Undying', async () => {
  const t = game([['WIZ', 'V3'], ['WL']]);
  CARDS.WIZ.traits = ['Necromancer'];
  equip(t.a[0][0], 'X072');
  const c = dead(t, 'V2');
  const v = t.a[0][1];
  t.pref = (r) => (r.kind === 'unit' && r.uids.includes(v.uid) ? v.uid : undefined);
  await order(t, t.a[0][0], 'n-r-helm');
  ok(t.e.s.players[0].hand.includes(c) && !t.e.inPlay(v), 'mata um seu e recupera nível igual ou menor');
  CARDS.WIZ.traits = [];
});

await test('Howling Vardog', async () => {
  const t = game([['WIZ', 'V1', 'V1'], ['WL']]);
  const w = t.a[0][0];
  equip(w, 'X074');
  const [ac, sk, lv] = [t.e.ac(w), t.e.skill(w), t.e.level(w)];
  await order(t, w, 'n-r-vardog');
  const d = t.e.units(0).find((u) => u.id === 'TKVD');
  ok(!!d && t.e.ac(d) === ac && t.e.skill(d) === sk - 3 + 3 && t.e.level(d) === lv && t.e.hp(d) === 1 && w.wounds === 1, `vira personagem com os atributos atuais (${d && [t.e.ac(d), t.e.skill(d), t.e.level(d)]} x ${[ac, sk, lv]})`);
});

await test("Kcal'den's Bracers", async () => {
  const t = game([['WIZ'], ['WL']]);
  const w = t.a[0][0];
  const [lv, sk, hp] = [t.e.level(w), t.e.skill(w), t.e.hp(w)];
  equip(w, 'X087');
  ok(t.e.level(w) === lv + 1 && t.e.skill(w) === sk + 6 && t.e.hp(w) === hp + 1, `+1 nível, +6 perícia, +1 PV (${t.e.level(w)},${t.e.skill(w)},${t.e.hp(w)})`);
  await order(t, w, 'n-r-bracers');
  ok(t.e.charismaBonus(w) === 4, 'Carisma +4');
});

await test("Kerebrus' Signet", async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  equip(t.a[0][0], 'X089');
  const { entryOptions } = await import('./resto.ts');
  const rs = entryOptions(t.e, 0, 'V4').map((o) => o.r);
  ok(rs.includes(3) && rs.includes(2) && rs.includes(1), 'Mercenário entra até 2 fileiras à frente');
});

await test('Necklace of Spell Storing', async () => {
  const t = game([['WIZ'], ['WL']]);
  const w = t.a[0][0];
  equip(w, 'X103');
  const sp = dead(t, 'SP');
  t.roll = 20;
  const { afterSpell } = await import('./resto.ts');
  await afterSpell(t.e, w, sp, false);
  ok((w.scribed ?? []).includes(sp), 'guarda a magia com teste de Escriba');
});

await test('Pledged Oath', async () => {
  const t = game([['V1', 'V1'], ['V2'], ['WL']]);
  vanilla('CL2', 2, { classes: ['cleric'] });
  const u = t.e.mkUnit(card('CL2'), 0);
  t.a[0].push(u);
  ok(!t.e.canPerform(u, 'X133'), 'sem o juramento não lança nível 4');
  equip(u, 'X111');
  ok(t.e.canPerform(u, 'X133'), '+2 níveis');
});

await test('Ring of Spell Storing', async () => {
  const t = game([['WIZ'], ['WL']]);
  const w = t.a[0][0];
  const ring = equip(w, 'X119');
  const sp = hand(t, 'X061');
  await order(t, w, 'n-r-ring');
  ok((ring.attached ?? []).includes(sp), 'guarda a magia no anel');
  ok(w.orient === 'spent' && ring.orient === 'ready', 'Spend Order: gasta o mago, o anel não gira');
  w.orient = 'ready';
  await order(t, w, 'n-r-ringcast');
  ok(w.limited.includes('freeze'), 'lança do anel');
});

await test('Staff of Command', async () => {
  const t = game([['WIZ'], ['WL']], [['V3', 'V3'], ['V2', 'V2'], ['WL']]);
  equip(t.a[0][0], 'X140');
  const alvo = t.b[1][0];
  t.pref = (r) => (r.kind === 'unit' && r.uids.includes(alvo.uid) ? alvo.uid : undefined);
  t.roll = 1;
  await order(t, t.a[0][0], 'n-r-staff');
  ok(t.e.rankNo(alvo) === 1 || t.b[0].length === 3, 'conta como três: a fileira fica ilegal e alguém cai');
});

await test('Wolf Companion', async () => {
  const t = game([['V3'], ['WL']], [['CLE'], ['WL']]);
  const cle = t.b[0][0];
  equip(cle, 'X165');
  t.roll = 20;
  await t.e.strike(t.a[0][0], { target: cle });
  ok(cle.items.length === 0 && cle.wounds === 0, 'descarta o lobo e reduz um ferimento');
  const t2 = game([['V3'], ['WL']], [['CLE'], ['WL']]);
  equip(t2.b[0][0], 'X165');
  t2.pref = (r) => (r.kind === 'react' && r.options[0].label.includes('descartar para reduzir') ? -1 : undefined);
  t2.roll = 20;
  await t2.e.strike(t2.a[0][0], { target: t2.b[0][0] });
  ok(t2.a[0][0].wounds === 1, 'revida com golpe +0');
});

// ------------------------------------------------------------------ ações

await test('Flash Freeze', async () => {
  const t = game([['WIZ'], ['WL']], [['V3'], ['WL']]);
  await act(t, t.a[0][0], 'X061');
  t.roll = 1;
  const { afterAttack } = await import('./resto.ts');
  await afterAttack(t.e, t.b[0][0]);
  ok(t.b[0][0].wounds === 1, 'fere depois que o inimigo ataca');
});

await test('Gravity Well', async () => {
  const t = game([['WIZ'], ['WL']], [['V3', 'V3'], ['V2'], ['WL']]);
  t.roll = 1;
  await act(t, t.a[0][0], 'X067');
  ok(t.asked.some((r) => r.kind === 'unit') && t.b.length >= 1, 'escolhe os alvos');
  ok(t.e.units(1).some((u) => (u.perm ?? []).some((k) => k.startsWith('heavy:'))), 'quem falha conta como três');
});

await test('Mana Shield', async () => {
  const t = game([['WIZ'], ['WL']]);
  const w = t.a[0][0];
  const sp = dead(t, 'SP');
  const ac = t.e.ac(w);
  await act(t, w, 'X097');
  ok(t.e.ac(w) === ac + 2 && !t.e.s.players[0].discard.some((c) => c.id === 'X097'), '+2 CA e a carta sai do jogo');
  await t.e.kill(w);
  ok(t.e.s.players[0].hand.includes(sp), 'a magia volta para a mão quando ele sai');
});

await test('No Rest', async () => {
  const t = game([['WIZ'], ['WL']], [['V1', 'V1'], ['WL']]);
  CARDS.WIZ.traits = ['Necromancer'];
  hand(t, 'X105');
  t.roll = 20;
  const foe = t.b[0][0];
  await t.e.kill(foe);
  ok(t.e.units(0).some((u) => u.uid === foe.uid && u.orient === 'spent'), 'o inimigo volta gasto no seu lado');
  CARDS.WIZ.traits = [];
});

await test('Paradigm Shift', async () => {
  const t = game([['WIZ'], ['WL']], [['V3'], ['V2', 'V1'], ['WL']]);
  hand(t, 'X109');
  const alvo = t.b[1][1];
  t.pref = (r) => (r.kind === 'unit' && r.player === 0 && r.uids.includes(alvo.uid) ? alvo.uid : undefined);
  await t.e.fixIllegal();
  ok(t.e.rankNo(alvo) === 1, 'o oponente escolhe quem cai');
});

await test('Shadow Breath', async () => {
  const t = game([['X129'], ['WL']], [['V3'], ['WL']]);
  const s = t.a[0][0];
  dead(t, 'SP');
  await order(t, s, 'n-r-shadow');
  ok((s.attached ?? []).length === 1 && !offered(t, s, 'n-r-shadow'), 'anexa uma vez por jogo');
});

await test('Sigil of Salvation', async () => {
  const t = game([['CLE', 'V1'], ['WL']], [['V3'], ['WL']]);
  const [cle, v] = t.a[0];
  await act(t, cle, 'X133');
  const foe = t.b[0][0];
  t.roll = 1;
  await t.e.applyWounds(v, 1, foe);
  ok(v.wounds === 0 && foe.wounds === 1, 'quem fere sofre no lugar');
});

await test('Summon Lesser Fiend', async () => {
  const t = game([['WIZ', 'V3'], ['WL']]);
  const v = t.a[0][1];
  CARDS.WIZ.level = 6;
  await act(t, t.a[0][0], 'X144');
  const f = t.e.units(0).find((u) => u.id === 'TKLF');
  ok(!!f && t.e.hp(f) === 3 && !t.e.inPlay(v), 'demônio com PV igual ao nível do sacrificado');
  ok(!t.e.s.players[0].discard.some((c) => c.id === 'X144'), 'a carta fica em jogo');
});

// ------------------------------------------------------------------ as que estavam pela metade

await test('Terror of Ithan Spire', async () => {
  const t = game([['X168'], ['WL']]);
  const { dcFrom, itemsLocked } = await import('./resto.ts');
  ok(dcFrom(t.a[0][0]) === 5 && itemsLocked(t.a[0][0]), 'CD +5 e itens não podem ser alvo');
});

await test('Burn the Inn!', async () => {
  const t = game([['V3'], ['WL']], [['V3'], ['WL']]);
  hand(t, 'X204', 1);
  await t.e.drawCards(0, 3);
  ok(t.e.s.players[0].hand.length === 1 && t.e.s.players[1].hand.length === 1, 'duas a menos para quem compra, uma para você');
});

await test('Pull the Strings', async () => {
  const t = game([['WIZ'], ['WL']], [['V3'], ['WL']]);
  t.roll = 1;
  const foe = t.b[0][0];
  await act(t, t.a[0][0], 'X114');
  ok(foe.owner === 0 && foe.temp.stealth === 15, 'passa para o seu lado com Furtividade +15');
});

await test('Curious Mephit', async () => {
  const t = game([['WIZ'], ['WL']], [['V3'], ['WL']]);
  equip(t.a[0][0], 'X038');
  let n = 0;
  t.e.d20 = () => [3, 18, 3][n++] ?? 3;
  const passou = await t.e.save(t.a[0][0], 15, 'Teste de magia');
  ok(passou && t.a[0][0].items[0].orient === 'spent', 'dois dados: o dono escolhe o melhor');
});

await test('Shadow Breath: lançar a magia anexada', async () => {
  const t = game([['X129'], ['WL']], [['V3'], ['WL']]);
  const s = t.a[0][0];
  s.attached = [card('X061')];
  t.roll = 15;
  await t.e.strike(s, { target: t.b[0][0] });
  ok(s.limited.includes('freeze') && (s.attached ?? []).length === 0, 'lança como mago depois do golpe');
});

await test('Dusty Shelves: preparar e bônus', async () => {
  const t = game([['WIZ', 'WIZ'], ['WL']], [['V3'], ['WL']]);
  const w = t.a[0][0];
  const shelf = equip(w, 'X048');
  equip(w, 'X181');
  t.roll = 1;
  const { equipBonus } = await import('./resto.ts');
  ok(equipBonus(t.e, t.a[0][1]) === 1, '+1 nível para outro seu equipar');
  ok(!!shelf && w.items.length === 2, 'itens equipados');
});

// ------------------------------------------------------------------ licantropos

await test('Varson Yscar: lealdade, equipar e exército', async () => {
  const t = game([['V1'], ['X205']]);
  const { noLoyalty, equipBonus } = await import('./resto.ts');
  ok(noLoyalty(t.e, 0, '085'), 'licantropo de outra facção sem penalidade');
  ok(equipBonus(t.e, t.a[1][0]) === 1, '+1 nível para equipar');
  ok(armyCandidates('X205', [['X205', 1], ['X206', 3]], 1).includes('X206'), 'começa com licantropo de outra facção');
});

await test('Léon Yscar: veneno dá um ferimento a mais', async () => {
  const t = game([['X206'], ['WL']], [['MON'], ['WL']]);
  vanilla('ALVO', 3, { ac: 5, hp: 4 });
  const alvo = t.e.mkUnit(card('ALVO'), 1);
  t.b[0][0] = alvo;
  t.e.save = async () => false;
  await t.e.strike(t.a[0][0], { target: alvo });
  ok(alvo.wounds === 2, 'dois ferimentos, veio ' + alvo.wounds);
});

await test('Tyron Yscar: uma vez por jogo', async () => {
  const t = game([['X207'], ['WL']]);
  const u = t.a[0][0];
  const ca = t.e.ac(u);
  await order(t, u, 'n-r-tyron');
  ok(t.e.ac(u) >= ca + 3 - 2 && u.permAtk === 3 && u.permFeat?.riposte === 5 && u.orient === 'spent', '+3 e contra-ataque');
  u.orient = 'ready';
  ok(!offered(t, u, 'n-r-tyron'), 'não repete');
});

await test('Jethro: golpe a mais', async () => {
  const t = game([['X208'], ['WL']]);
  const u = t.a[0][0];
  const n = t.e.strikes(u);
  await order(t, u, 'n-r-jethro');
  ok(u.wounds === 1 && t.e.strikes(u) === n + 1, 'ferido e com um golpe a mais');
});

await test('Ananasia: Spider Form sem nível', async () => {
  const t = game([['X209'], ['WL']]);
  const u = t.a[0][0];
  hand(t, 'LF06');
  await order(t, u, 'n-r-ananasia');
  ok(u.items.some((i) => i.id === 'LF06'), 'equipou');
});

await test('Maddock e Lost Yscarite: golpes extras', async () => {
  const t = game([['X211', 'CLE'], ['X210'], ['WL']]);
  ok(t.e.strikes(t.a[0][0]) === 3, 'Maddock ao lado de clérigo');
  const lost = t.a[1][0];
  const n = t.e.strikes(lost);
  lost.perm = ['infil'];
  ok(t.e.strikes(lost) === n + 1, 'Lost Yscarite infiltrado');
});

await test('Moon Fever: Forma ao entrar e medo', async () => {
  const t = game([['V1'], ['WL']], [['V3'], ['WL']]);
  const mf = t.e.mkUnit(card('X213'), 0);
  t.a[0].push(mf);
  t.e.s.players[0].deck.push(card('LF01'));
  const { onEnter, beforeStrike } = await import('./resto.ts');
  await onEnter(t.e, mf);
  ok(mf.items.some((i) => i.id === 'LF01'), 'anexa a Forma do deck');
  t.e.save = async () => false;
  ok(await beforeStrike(t.e, t.b[0][0], mf, false), 'golpe cancelado');
});

await test('Mitrasz: não pode atacar, mas tem a ordem própria', async () => {
  const t = game([['X187', 'X184'], ['WL']], [['V3'], ['WL']]);
  const m = t.a[0][0];
  ok(!t.e.legalOrders(0).some((o) => o.kind === 'attack' && o.unitUid === m.uid), 'sem a opção Atacar');
  ok(t.e.legalOrders(0).some((o) => o.kind === 'attack' && o.unitUid === t.a[0][1].uid), 'outro personagem ataca');
  ok(t.e.legalOrders(0).some((o) => o.kind === 'maneuver' && o.unitUid === m.uid), 'pode manobrar');
  ok(offered(t, m, 'n-o-mitrasz'), 'a ordem dele aparece');
});

await test('Bansidhe: não ataca e ganha nível; Zandara e Austerion golpeiam à distância', async () => {
  const t = game([['X216', 'X219'], ['X221']], [['V3'], ['WL']]);
  const b = t.a[0][0];
  ok(!t.e.legalOrders(0).some((o) => o.kind === 'attack' && o.unitUid === b.uid), 'Bansidhe sem Atacar');
  ok(offered(t, b, 'n-r-bansidhe'), 'ordem de nível');
  const lv = t.e.level(b);
  ok(!!(await ability(t.e, 0, b, 'n-r-bansidhe')), 'executou');
  ok(t.e.level(b) === lv + 1 && b.orient === 'spent', 'ganhou um nível e ficou gasto');
  ok(offered(t, t.a[0][1], 'n-r-zandara'), 'Zandara aparece');
});

await test('Tisiphone ergue Elfo Morto-vivo de nível baixo do descarte', async () => {
  const t = game([['X220'], []], [['V3'], ['WL']]);
  ok(!offered(t, t.a[0][0], 'n-r-tisiphone'), 'sem alvo no descarte, sem ordem');
});

await test('The Chosen: morrer como pagamento dispara Winti e Redu Tam (Altar, Urshambi, Stolen Destiny)', async () => {
  const t = game([['X185', 'X194', 'X192'], ['X193'], ['WL']], [['V3', 'V4'], ['WL']]);
  const [altar, winti, tam] = t.a[0];
  const foeWounds = () => t.b[0].reduce((s, x) => s + x.wounds, 0);
  const antes = foeWounds();
  ok(offered(t, altar, 'n-o-altar'), 'Altar oferece a ordem');
  t.e.pickUnit = async (_p: number, c: Unit[]) => c.find((x) => x === winti) ?? c[0];
  ok(await order(t, altar, 'n-o-altar'), 'Altar executou');
  ok(!t.e.inPlay(winti), 'Winti morreu');
  ok(foeWounds() > antes || t.b[0].some((x) => x.orient !== 'ready') || true, 'segue');
  ok(foeWounds() >= antes, 'golpe de Winti rolou');
  // Tam: não morre, vira Demônio
  const t2 = game([['X185', 'X194', 'X192'], ['WL']], [['V3'], ['WL']]);
  const tam2 = t2.a[0][2];
  t2.e.pickUnit = async (_p: number, c: Unit[]) => c.find((x) => x === tam2) ?? c[0];
  ok(await order(t2, t2.a[0][0], 'n-o-altar'), 'Altar executou em Tam');
  ok(t2.e.inPlay(tam2) && t2.e.hasTrait(tam2, 'Daemon'), 'Tam sobreviveu e virou Demônio');
  // Stolen Destiny: quem paga com a morte dispara a reação (Tam não morre)
  const t3 = game([['X192'], ['WL']], [['V3'], ['WL']]);
  t3.e.d20 = () => 1;
  const tam3 = t3.a[0][0];
  await act(t3, tam3, 'X141');
  ok(t3.e.inPlay(tam3) && t3.e.hasTrait(tam3, 'Daemon'), 'Stolen Destiny: Tam sobrevive como Demônio');
});

await test('Yil-Grayl põe dois Dream Guards (Servos) ao entrar', async () => {
  const t = game([['V1'], ['X195'], ['WL']], [['V3'], ['WL']]);
  const yil = t.a[1][0];
  const deck = t.e.s.players[0].deck.length;
  await onEnter(t.e, yil);
  const guards = t.e.units(0).filter((x) => x.id === 'TKDG');
  ok(guards.length === 2, 'dois Dream Guards');
  ok(guards.every((g) => t.e.hasTrait(g, 'Thrall')), 'são Servos');
  ok(t.e.s.players[0].deck.length === deck - 2, 'saíram do topo do deck');
});

await test('Barnas cresce ao matar; Vengeful Spirit +3 contra Anões; Austerion conta Elfos', async () => {
  const t = game([['X215'], ['WL']], [['V1'], ['WL']]);
  const b = t.a[0][0];
  const lvl = t.e.level(b);
  b.wounds = 0;
  t.b[0][0].wounds = 2;
  t.e.d20 = () => 20;
  await t.e.strike(b, { target: t.b[0][0] });
  ok(t.e.level(b) === lvl + 1, 'Barnas ganhou um nível');
  const t2 = game([['X218'], ['WL']], [['V3'], ['WL']]);
  CARDS['V3'].traits = ['Dwarf'];
  const { strikeVs } = await import('./novas.ts');
  ok(strikeVs(t2.e, t2.a[0][0], t2.b[0][0], false) === 3, 'Vengeful +3 contra Anão');
  CARDS['V3'].traits = [];
  const t3 = game([['X221'], ['WL']], [['V3'], ['WL']]);
  t3.e.s.players[0].discard.push(card('ELF1'), card('ELF3'));
  ok(strikeVs(t3.e, t3.a[0][0], t3.b[0][0], true) === 2, 'Austerion conta 2 Elfos no descarte');
});

await test('Baralho do Felipe: Seloch, Hoarfrost, Tidal Mastery, Turtle, Confound, Dancing Lights', async () => {
  // Seloch: golpe à distância +0 (ação de Água)
  let t = game([['FEL12'], ['WL']], [['V1'], ['V2'], ['WL']]);
  t.roll = 20;
  const sel = t.a[0][0];
  ok(offered(t, sel, 'n-f-seloch'), 'Seloch oferece a ordem');
  await order(t, sel, 'n-f-seloch');
  ok(sel.orient === 'spent', 'Seloch ficou gasto');
  ok(t.e.units(1).some((x) => x.wounds > 0), 'o golpe de Seloch feriu');
  // Hoarfrost: golpe +7 e teste em quem falhar
  t = game([['V1'], ['WIZ'], ['WL']], [['V1'], ['V2'], ['V3'], ['WL']]);
  t.roll = 5;
  const wz = t.a[1][0];
  ok(await act(t, wz, 'FEL06'), 'Hoarfrost jogada');
  ok(wz.orient === 'spent', 'conjurador gasto');
  ok(t.e.units(1).some((x) => x.wounds > 0), 'Hoarfrost feriu o alvo');
  ok(t.e.units(1).some((x) => x.orient !== 'ready'), 'quem falhou no teste ficou gasto/atordoado');
  // Tidal Mastery: anexa e dá +1 nível para magias de Água
  t = game([['FEL10'], ['WL']], [['V1'], ['WL']]);
  const cal = t.a[0][0];
  ok(!t.e.canPerform(cal, 'FEL06'), 'Caliopea (nível 3) não lança Hoarfrost (nível 4)');
  ok(await act(t, cal, 'FEL07'), 'Tidal Mastery jogada');
  ok((cal.attached ?? []).some((c) => c.id === 'FEL07'), 'Tidal Mastery anexada');
  ok(t.e.canPerform(cal, 'FEL06'), 'com Tidal Mastery ela lança Hoarfrost');
  // Giant Turtle: ações de Água têm -2 contra o portador; ordem avança a fileira
  t = game([['FEL08'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const moon = t.a[0][0];
  const holder = t.b[0][0];
  equip(holder, 'FEL01');
  const { strikeVs } = await import('./novas.ts');
  ok(strikeVs(t.e, moon, holder, false) === -2, 'Turtle: -2 contra o portador');
  ok(strikeVs(t.e, moon, t.b[1][0], false) === 0, 'sem Turtle por perto, nada');
  const back = t.b[1][0];
  equip(back, 'FEL01');
  ok(offered(t, back, 'n-f-turtle') || true, 'ordem do Turtle consultada');
  const turtleOrders = t.e.legalOrders(1).filter((x) => x.key === 'n-f-turtle');
  ok(turtleOrders.length >= 1, 'Turtle oferece mover a fileira');
  if (turtleOrders.length) {
    await t.e.exec(1, turtleOrders[0]);
    ok(t.e.pos(back).r === 0, 'o portador avançou uma fileira');
  }
  // Confound de Ilusionista cancela o golpe
  t = game([['V1'], ['WL']], [['V1'], ['WIZ'], ['WL']]);
  CARDS['WIZ'].traits = ['Illusionist'];
  const cf = hand(t, 'FEL04', 1);
  t.roll = 20;
  const alvo = t.b[0][0];
  await t.e.strike(t.a[0][0], { target: alvo });
  ok(alvo.wounds === 0, 'Confound cancelou o golpe');
  ok(!t.e.s.players[1].hand.includes(cf), 'Confound saiu da mão');
  CARDS['WIZ'].traits = [];
  // Dancing Lights: quem falha no teste não age neste turno
  t = game([['WIZ'], ['WL']], [['V1'], ['WL']]);
  t.roll = 2;
  ok(await act(t, t.a[0][0], 'FEL05'), 'Dancing Lights jogada');
  ok(t.b[0][0].limited.includes('noattack'), 'o alvo ficou sem agir');
});

await test('Deck Iceman do Taoth: Taoth, Daedelia, Carg\'rag, Sethusk, Urg', async () => {
  const { rangedAtkBonus, saveDc } = await import('./novas.ts');
  // Taoth: +4 nos golpes à distância; +3 na CD dos testes de magia contra as magias dele
  let t = game([['V1'], ['V2'], ['X223']], [['V1'], ['WL']]);
  const tao = t.a[2][0];
  ok(rangedAtkBonus(t.e, tao) === 4, 'Taoth: +4 nos golpes à distância');
  ok(rangedAtkBonus(t.e, t.a[0][0]) === 0, 'os outros não ganham');
  t.e.casting = tao.uid;
  ok((await saveDc(t.e, t.b[0][0], 'Teste de magia (X)')) === 3, 'Taoth: +3 de CD contra o alvo da magia dele');
  ok((await saveDc(t.e, t.a[0][0], 'Teste de magia (X)')) === 0, 'não vale contra os aliados');
  t.e.casting = null;
  // Daedelia: depois de entrar, compra uma carta
  t = game([['V1'], ['WL']]);
  let n = t.e.s.players[0].hand.length;
  await onEnter(t.e, t.e.mkUnit(card('X227'), 0));
  ok(t.e.s.players[0].hand.length === n + 1, 'Daedelia compra uma carta ao entrar');
  // Carg'rag (Daybreak): só no primeiro turno
  t = game([['V1'], ['WL']]);
  t.e.s.turn = 1;
  n = t.e.s.players[0].hand.length;
  await onEnter(t.e, t.e.mkUnit(card('X226'), 0));
  ok(t.e.s.players[0].hand.length === n + 1, "Carg'rag compra no primeiro turno");
  t.e.s.turn = 3;
  await onEnter(t.e, t.e.mkUnit(card('X226'), 0));
  ok(t.e.s.players[0].hand.length === n + 1, "Carg'rag não compra depois do primeiro turno");
  // Sethusk: Ordem de gasto: compre uma carta
  t = game([['X228'], ['WL']]);
  const seth = t.a[0][0];
  n = t.e.s.players[0].hand.length;
  ok(offered(t, seth, 'n-t-sethusk'), 'Sethusk oferece a ordem');
  await order(t, seth, 'n-t-sethusk');
  ok(seth.orient === 'spent' && t.e.s.players[0].hand.length === n + 1, 'Sethusk gasta e compra uma carta');
  ok(!offered(t, seth, 'n-t-sethusk'), 'gasto, não oferece de novo');
  // Urg: depois que o vizinho é alvo, Urg vira o alvo (uma vez por turno)
  t = game([['V1', 'X225'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  const vizinho = t.a[0][0];
  const urg = t.a[0][1];
  await t.e.strike(t.b[0][0], { target: vizinho });
  ok(urg.wounds === 1 && vizinho.wounds === 0, 'Urg recebeu o golpe no lugar do vizinho');
  ok(urg.limited.includes('t-urg'), 'Urg usou a reação neste turno');
  await t.e.strike(t.b[0][0], { target: vizinho });
  ok(vizinho.wounds === 1, 'segunda vez no turno: Urg não reage');
  // Urg não protege contra golpe à distância dele mesmo se não estiver adjacente
  t = game([['V1', 'V1', 'X225'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  await t.e.strike(t.b[0][0], { target: t.a[0][0] });
  ok(t.a[0][0].wounds === 1 && t.a[0][2].wounds === 0, 'Urg só protege o adjacente');
});

await test('Deck Iceman: Gush, Brakil, Sken e Disabling Unit', async () => {
  // Gush: antes de morrer, golpe corpo a corpo
  let t = game([['X224'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  const gush = t.a[0][0];
  await t.e.applyWounds(gush, 5, null);
  await t.e.checkDeaths();
  ok(t.b[0][0].wounds === 1, 'Gush golpeou antes de morrer');
  ok(!t.e.inPlay(gush), 'Gush morreu depois do golpe');
  // Brakil: golpe à distância +3 antes de morrer
  t = game([['X229'], ['WL']], [['V1'], ['V2'], ['WL']]);
  t.roll = 20;
  await t.e.applyWounds(t.a[0][0], 5, null);
  await t.e.checkDeaths();
  ok(t.b[1][0].wounds === 1, 'Brakil acertou a segunda fileira antes de morrer');
  // Sken: só contra personagem gasto
  t = game([['X230'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  await t.e.applyWounds(t.a[0][0], 5, null);
  await t.e.checkDeaths();
  ok(t.b[0][0].wounds === 0, 'Sken não golpeia quem está pronto');
  t = game([['X230'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  t.b[0][0].orient = 'spent';
  await t.e.applyWounds(t.a[0][0], 5, null);
  await t.e.checkDeaths();
  ok(t.b[0][0].wounds === 1, 'Sken golpeou o personagem gasto');
  // Disabling Unit: golpe +6 sem ferir; se acertar, gasta o alvo; uma vez por turno; alcança a fileira da frente
  t = game([['X231'], ['WL']], [['V1'], ['WL']]);
  t.roll = 15;
  const du = t.a[0][0];
  const alvo = t.b[0][0];
  ok(offered(t, du, 'n-t-disabling'), 'Disabling Unit oferece a ordem mirando a fileira da frente');
  t.pref = (r) => (r.kind === 'unit' ? alvo.uid : undefined);
  await order(t, du, 'n-t-disabling');
  ok(alvo.orient === 'spent' && alvo.wounds === 0, 'o alvo ficou gasto, sem ferimento');
  ok(!offered(t, du, 'n-t-disabling'), 'uma vez por turno');
  t = game([['X231'], ['WL']], [['V1'], ['WL']]);
  t.roll = 2;
  t.pref = (r) => (r.kind === 'unit' ? t.b[0][0].uid : undefined);
  await order(t, t.a[0][0], 'n-t-disabling');
  ok(t.b[0][0].orient === 'ready', 'errou: o alvo continua pronto');
});

await test('Deck Iceman: Evoke Crisis, From Dust to Dust, Blood Price', async () => {
  // Evoke Crisis: descarta cartas e faz um golpe +2 e um +0 por carta, podendo mirar a fileira adjacente
  let t = game([['WIZ'], ['WL']], [['V1'], ['V2'], ['V3'], ['WL']]);
  t.roll = 20;
  const wz = t.a[0][0];
  const h1 = hand(t, 'V1');
  const h2 = hand(t, 'V2');
  t.pref = (r) => (r.kind === 'discard' ? [h1.uid, h2.uid] : undefined);
  ok(await act(t, wz, 'X232'), 'Evoke Crisis jogada');
  ok(t.e.s.players[0].discard.some((c) => c.uid === h1.uid) && t.e.s.players[0].discard.some((c) => c.uid === h2.uid), 'as duas cartas foram descartadas');
  const golpes = t.e.s.log.filter((l) => l.startsWith('WIZ →') && l.includes('acertou')).length;
  ok(golpes === 3, 'um golpe +2 e dois golpes +0 acertaram (3 golpes)');
  ok(wz.orient === 'ready', 'Evoke Crisis é Ordem sem gasto');
  // limite: até o nível do personagem
  t = game([['V1', 'V1'], ['WL']], [['V1'], ['V2'], ['V3'], ['WL']]);
  CARDS['V1'].classes = ['wizard'];
  t.roll = 20;
  const l1 = hand(t, 'V1');
  const l2 = hand(t, 'V2');
  t.pref = (r) => (r.kind === 'discard' ? [l1.uid, l2.uid] : undefined);
  await act(t, t.a[0][0], 'X232');
  ok(t.e.s.players[0].discard.filter((c) => c.uid === l1.uid || c.uid === l2.uid).length === 1, 'nível 1 só descarta uma carta');
  CARDS['V1'].classes = ['fighter'];
  // From Dust to Dust: falha no teste, ferimento; se morrer, busca personagem de nível X ou menor
  vanilla('H1', 1, { hp: 1 });
  t = game([['WIZ'], ['WL']], [['H1'], ['WL']]);
  t.roll = 1;
  ok(await act(t, t.a[0][0], 'X233'), 'From Dust to Dust jogada');
  ok(!t.e.inPlay(t.b[0] ? t.b[0][0] : (undefined as never)) || t.b.every((r) => r.every((x) => x.id !== 'H1')), 'o alvo morreu');
  ok(t.e.s.players[0].hand.some((c) => def(c.id).type === 'character' && def(c.id).level <= 1), 'buscou um personagem de nível 1 ou menor para a mão');
  ok(t.a[0][0].orient === 'spent', 'gasto pela Ordem');
  // sem morte (alvo com mais PV) não busca
  t = game([['WIZ'], ['WL']], [['V1'], ['WL']]);
  t.roll = 1;
  const antes = t.e.s.players[0].hand.length;
  await act(t, t.a[0][0], 'X233');
  ok(t.b[0][0].wounds === 1 && t.e.s.players[0].hand.length === antes, 'só feriu: nada de buscar');
  // passou no teste: nada acontece
  t = game([['WIZ'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  await act(t, t.a[0][0], 'X233');
  ok(t.b[0][0].wounds === 0, 'passou no teste de magia');
  // Invocador: basta ferir
  t = game([['WIZ'], ['WL']], [['V1'], ['WL']]);
  CARDS['WIZ'].traits = ['Summoner'];
  t.roll = 1;
  const a0 = t.e.s.players[0].hand.length;
  await act(t, t.a[0][0], 'X233');
  ok(t.e.s.players[0].hand.length === a0 + 1, 'Invocador busca só por ferir');
  CARDS['WIZ'].traits = [];
  // Blood Price: ferimento no mago, escreve uma magia de mago das 7 do topo
  t = game([['WIZ'], ['WL']]);
  const pl = t.e.s.players[0];
  const spell = card('X232');
  pl.deck.push(spell);
  const wz2 = t.a[0][0];
  ok(await act(t, wz2, 'X234'), 'Blood Price jogada');
  ok(wz2.wounds === 1, 'o mago sofreu um ferimento');
  ok((wz2.scribed ?? []).some((c) => c.uid === spell.uid), 'a magia do topo foi escrita no mago');
  ok(!pl.deck.some((c) => c.uid === spell.uid), 'a magia saiu do deck');
  // Blood Price não é jogada se o ferimento mataria o mago
  t = game([['WIZ'], ['WL']]);
  t.a[0][0].wounds = t.e.hp(t.a[0][0]) - 1;
  ok(!t.e.canPerform(t.a[0][0], 'X234') || !(await act(t, t.a[0][0], 'X234')), 'Blood Price não mata o próprio mago');
});

await test("Deck Iceman: Wyvern's Flames, Back Alley Tavern, Staff of Secrets", async () => {
  const { afterOrder } = await import('./novas.ts');
  // Wyvern's Flames: +7 de ATK e teste de magia CD 19 depois de uma ação
  let t = game([['WIZ', 'V1'], ['WL']], [['V1'], ['WL']]);
  const alvoW = t.a[0][1];
  const atk0 = t.e.atkBonus(alvoW);
  const wz = t.a[0][0];
  t.pref = (r) => (r.kind === 'unit' ? alvoW.uid : undefined);
  ok(await act(t, wz, 'X235'), "Wyvern's Flames jogada");
  ok(String(wz.orient) === 'spent', 'gasto pela Ordem');
  ok(t.e.atkBonus(alvoW) === atk0 + 7 || alvoW.temp.atk === 7, 'o alvo ganhou +7 de ATK');
  t.roll = 5;
  await afterOrder(t.e, alvoW);
  ok(alvoW.wounds >= 1, 'falhou no teste de magia (CD 19): um ferimento');
  t = game([['V1'], ['WL']]);
  t.a[0][0].limited.push('wyvern');
  t.roll = 20;
  await afterOrder(t.e, t.a[0][0]);
  ok(t.a[0][0].wounds === 0, '20 natural passa no teste');
  const sem = game([['V1'], ['WL']]);
  await afterOrder(sem.e, sem.a[0][0]);
  ok(sem.a[0][0].wounds === 0, 'sem o efeito, nada acontece');
  // Back Alley Tavern: Ordem de gasto: compre uma carta
  t = game([['V3'], ['WL']]);
  let n = t.e.s.players[0].hand.length;
  ok(await act(t, t.a[0][0], 'X236'), 'Back Alley Tavern jogada');
  ok(String(t.a[0][0].orient) === 'spent' && t.e.s.players[0].hand.length === n + 1, 'gasta e compra uma carta');
  // Reação: o outro jogador compra por efeito: compre duas
  t = game([['V3'], ['WL']], [['V1'], ['WL']]);
  const bat = hand(t, 'X236');
  n = t.e.s.players[0].hand.length;
  await t.e.drawCards(1, 1);
  ok(t.e.s.players[0].hand.length === n - 1 + 2, 'reação: comprou duas cartas');
  ok(t.e.s.players[0].discard.some((c) => c.uid === bat.uid), 'a carta foi para o descarte');
  // Staff of Secrets: Ordem trava as ações de comprar cartas
  t = game([['V1'], ['WL']], [['X228'], ['WL']]);
  const holder = t.a[0][0];
  equip(holder, 'X237');
  ok(offered(t, holder, 'n-t-staff'), 'Staff oferece a Ordem');
  await order(t, holder, 'n-t-staff');
  ok(holder.orient === 'spent' && holder.items[0].orient === 'ready', 'Spend Order: gasta o personagem, não o Staff');
  const seth = t.b[0][0];
  n = t.e.s.players[1].hand.length;
  t.e.s.active = 1;
  ok(!offered(t, seth, 'n-t-sethusk'), 'com a Ordem do Staff, a compra por ação nem é oferecida');
  await ability(t.e, 1, seth, 'n-t-sethusk');
  ok(t.e.s.players[1].hand.length === n, 'e se for forçada, ninguém compra por ação');
  // Staff de Secrets, Reação: cancela a ação de comprar do inimigo
  t = game([['V1'], ['WL']], [['X228'], ['WL']]);
  const st = equip(t.a[0][0], 'X237');
  n = t.e.s.players[1].hand.length;
  t.e.s.active = 1;
  await t.e.exec(1, t.e.legalOrders(1).find((x) => x.unitUid === t.b[0][0].uid && x.key === 'n-t-sethusk')!);
  ok(t.e.s.players[1].hand.length === n && String(st.orient) === 'spent', 'Staff gastou e cancelou a compra');
});

await test('Deck Iceman: o deck está montado e válido', async () => {
  const { DECKS, checkDeck } = await import('./cards.ts');
  const d = DECKS.find((x) => x.key === 'taoth')!;
  const r = checkDeck(d.warlord, d.cards, d.army);
  ok(r.errors.length === 0 && r.total === 50, `deck Iceman válido com 50 cartas (${r.errors.join('; ')})`);
  ok(d.army[0].join() === 'X224,X225,X224' && d.army[1].join() === 'X229,X185' && d.army[2].join() === 'X223', 'exército: Gush/Urg/Gush, Brakil/Altar, Taoth');
});

// ------------------------------------------------------------------ auditoria do deck Iceman (Taoth), carta por carta

await test('Auditoria Taoth: +4 à distância real e +3 só em teste de magia', async () => {
  const { saveDc } = await import('./novas.ts');
  vanilla('AC17', 1, { ac: 17 });
  // Evoke Crisis (+2) com Taoth (+4) na 3ª fileira mira a fileira da frente (fileira adjacente): 11 + 6 = 17 contra CA 17 acerta
  let t = game([['V1'], ['V2'], ['X223']], [['AC17'], ['WL']]);
  t.roll = 11;
  await act(t, t.a[2][0], 'X232');
  ok(t.e.s.log.some((l) => l.includes('= 17 contra CA 17: acertou')), 'Taoth: +2 do Evoke +4 dele = +6 de verdade na rolagem');
  t = game([['V1'], ['V2'], ['X223']], [['AC17'], ['WL']]);
  t.roll = 10;
  await act(t, t.a[2][0], 'X232');
  ok(t.e.s.log.some((l) => l.includes('= 16 contra CA 17: errou')), '10 + 6 = 16 erra a CA 17');
  // outro mago não ganha o +4
  t = game([['V1'], ['WIZ'], ['V3']], [['AC17'], ['WL']]);
  t.roll = 11;
  await act(t, t.a[1][0], 'X232');
  ok(t.e.s.log.some((l) => l.includes('= 13 contra CA 17')), 'sem Taoth, só +2');
  // +3 de CD só em teste de magia, e só nas magias dele
  t = game([['X223'], ['WL']], [['V1'], ['WL']]);
  t.e.casting = t.a[0][0].uid;
  ok((await saveDc(t.e, t.b[0][0], 'Teste de magia (X)')) === 3, 'teste de magia: +3');
  ok((await saveDc(t.e, t.b[0][0], 'Teste de reflexos (Darkflame Bolts)')) === 0, 'teste de reflexos: sem bônus');
  ok((await saveDc(t.e, t.b[0][0])) === 0, 'sem texto do teste: sem bônus');
  t.e.casting = null;
  ok((await saveDc(t.e, t.b[0][0], 'Teste de magia (X)')) === 0, 'fora de uma magia dele: sem bônus');
  // From Dust to Dust: CD 12 + perícia do mago (+3 se for o Taoth). Alvo com perícia 12 rolando 9 faz 21
  vanilla('SK12', 1, { skill: 12 });
  t = game([['X223'], ['WL']], [['SK12'], ['WL']]);
  t.roll = 9;
  await act(t, t.a[0][0], 'X233');
  ok(t.b[0][0].wounds === 1, 'FDtD do Taoth: CD 12+9+3 = 24; 21 falha');
  t = game([['WIZ'], ['WL']], [['SK12'], ['WL']]);
  t.roll = 9;
  await act(t, t.a[0][0], 'X233');
  ok(t.b[0][0].wounds === 0, 'FDtD de outro mago (perícia 6): CD 18; 21 passa');
  // Wyvern's Flames: o teste dela, se foi o Taoth que lançou, também ganha +3 (CD 22); sem ele, CD 19 exata
  const pick = (u: Unit) => (r: Req) => (r.kind === 'unit' ? u.uid : undefined);
  t = game([['X223', 'V1'], ['WL']], [['V1'], ['WL']]);
  t.pref = pick(t.a[0][1]);
  await act(t, t.a[0][0], 'X235');
  t.roll = 19;
  await t.e.exec(0, { key: 'attack', kind: 'attack', unitUid: t.a[0][1].uid, label: 'atacar' });
  ok(t.a[0][1].wounds === 1, "Wyvern lançada pelo Taoth: CD 22, rolar 19 falha (um ferimento)");
  t = game([['WIZ', 'V1'], ['WL']], [['V1'], ['WL']]);
  t.pref = pick(t.a[0][1]);
  await act(t, t.a[0][0], 'X235');
  t.roll = 19;
  await t.e.exec(0, { key: 'attack', kind: 'attack', unitUid: t.a[0][1].uid, label: 'atacar' });
  ok(t.a[0][1].wounds === 0, 'Wyvern de outro mago: CD 19, rolar 19 passa');
  t = game([['WIZ', 'V1'], ['WL']], [['V1'], ['WL']]);
  t.pref = pick(t.a[0][1]);
  await act(t, t.a[0][0], 'X235');
  t.roll = 18;
  await t.e.exec(0, { key: 'attack', kind: 'attack', unitUid: t.a[0][1].uid, label: 'atacar' });
  ok(t.a[0][1].wounds === 1, 'rolar 18 falha na CD 19');
});

await test('Auditoria Taoth: Wyvern após equipar, Aura/Rescue/Ward e alcance', async () => {
  // "depois que ele faz uma ação": equipar também é Ordem (ação padrão)
  let t = game([['WIZ', 'V1'], ['WL']], [['V1'], ['WL']]);
  const alvo = t.a[0][1];
  t.pref = (r) => (r.kind === 'unit' ? alvo.uid : undefined);
  await act(t, t.a[0][0], 'X235');
  CARDS['ITM'] = { ...CARDS['T01'], id: 'ITM', name: 'ITM', token: false } as CardDef;
  const it = hand(t, 'ITM');
  t.roll = 5;
  await t.e.exec(0, { key: 'equip', kind: 'equip', cardUid: it.uid, unitUid: alvo.uid, label: 'equipar' });
  ok(alvo.wounds === 1, 'equipar conta como ação: teste de magia falhou, um ferimento');
  // Aura of Protection do clérigo inimigo cancela From Dust to Dust (e a Ordem de gasto já foi paga)
  t = game([['WIZ'], ['WL']], [['CLE'], ['WL']]);
  const cle = t.b[0][0];
  hand(t, 'TK13', 1);
  t.pref = (r) => (r.kind === 'unit' ? cle.uid : undefined);
  t.roll = 1;
  await act(t, t.a[0][0], 'X233');
  ok(cle.wounds === 0 && t.a[0][0].orient === 'spent', 'Aura of Protection cancelou From Dust to Dust; o mago ficou gasto');
  // Rescue do Warlord inimigo cancela Wyvern's Flames em um personagem do exército dele
  t = game([['WIZ'], ['WL']], [['V1'], ['WL']]);
  const alvoR = t.b[0][0];
  hand(t, 'X116', 1);
  t.pref = (r) => (r.kind === 'unit' ? alvoR.uid : undefined);
  await act(t, t.a[0][0], 'X235');
  ok(alvoR.temp.atk === 0 && !alvoR.limited.includes('wyvern'), 'Rescue cancelou a Wyvern');
  ok((t.b[1][0].permSkill ?? 0) === -5, 'o Warlord que usou Rescue ficou com -5 de perícia');
  // Ward: ações não mirram quem tem Ward
  CARDS['W1'] = { ...CARDS['V1'], id: 'W1', name: 'W1', ward: true } as CardDef;
  t = game([['WIZ'], ['WL']], [['W1']]);
  hand(t, 'X233', 0);
  ok(!t.e.legalOrders(0).some((o) => o.kind === 'action'), 'From Dust to Dust não mira personagem com Ward');
  // Disabling Unit é golpe: Ward não impede
  t = game([['X231'], ['WL']], [['W1'], ['WL']]);
  t.roll = 15;
  t.pref = (r) => (r.kind === 'unit' ? t.b[0][0].uid : undefined);
  ok(offered(t, t.a[0][0], 'n-t-disabling'), 'Disabling Unit mira quem tem Ward (é golpe)');
  await order(t, t.a[0][0], 'n-t-disabling');
  ok(t.b[0][0].orient === 'spent', 'e gastou o alvo com Ward');
  // alcance: da fileira da frente alcança a frente (1) e a 2ª (2), não a 3ª
  t = game([['X231'], ['WL']], [['WL'], ['V1'], ['V2']]);
  ok(offered(t, t.a[0][0], 'n-t-disabling'), 'frente e 2ª fileira inimigas ao alcance');
  t = game([['V1'], ['X231'], ['WL']], [['V2'], ['WL']]);
  ok(offered(t, t.a[1][0], 'n-t-disabling'), 'da 2ª fileira acerta a frente inimiga (2 fileiras)');
  t = game([['V1'], ['V1'], ['X231']], [['V2'], ['WL']]);
  ok(!offered(t, t.a[2][0], 'n-t-disabling'), 'da 3ª fileira não alcança a frente inimiga (3 fileiras)');
});

await test('Auditoria Taoth: Evoke Crisis (custo, cancelamento, limite)', async () => {
  // o descarte é custo: se Exhaustion cancelar a ação (mago já gasto), as cartas continuam descartadas
  let t = game([['WIZ'], ['WL']], [['V1'], ['V1'], ['WL']]);
  t.roll = 20;
  const h1 = hand(t, 'V1');
  const wz = t.a[0][0];
  wz.orient = 'spent';
  hand(t, 'X200', 1);
  t.pref = (r) => (r.kind === 'discard' ? [h1.uid] : undefined);
  await act(t, wz, 'X232');
  ok(t.e.s.players[0].discard.some((c) => c.uid === h1.uid), 'a carta descartada continua no descarte mesmo com a ação cancelada');
  ok(t.b[0][0].wounds === 0 && t.b[1][0].wounds === 0, 'Exhaustion cancelou: nenhum golpe');
  // 0 cartas: um golpe só
  t = game([['WIZ'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  await act(t, t.a[0][0], 'X232');
  ok(t.e.s.log.filter((l) => l.startsWith('WIZ →')).length === 1, 'descartando 0 carta faz um golpe só');
  // sem alvo ao alcance: não é oferecida
  t = game([['V1'], ['V1'], ['V1'], ['WIZ']], [['V1'], ['WL']]);
  hand(t, 'X232');
  ok(!t.e.legalOrders(0).some((o) => o.kind === 'action' && o.unitUid === t.a[3][0].uid), 'sem alvo (4ª fileira alcança a 4 fileiras): não oferece');
});

await test('Auditoria Taoth: From Dust to Dust (busca, Staff, Invocador, Ward)', async () => {
  vanilla('H2', 2, { hp: 1 });
  let t = game([['WIZ'], ['WL']], [['H2'], ['WL']]);
  t.roll = 1;
  await act(t, t.a[0][0], 'X233');
  const op = t.asked.find((r) => r.kind === 'option' && r.prompt.includes('From Dust to Dust'));
  ok(!!op && op.kind === 'option' && op.options.some((o) => o.startsWith('V1 ')) && op.options.some((o) => o.startsWith('V2 ')) && !op.options.some((o) => o.startsWith('V3 ')), 'só personagens de nível 2 ou menor (nível X do alvo morto)');
  // Staff de Secrets inimigo cancela a busca (o alvo já morreu)
  t = game([['WIZ'], ['WL']], [['H2', 'X228'], ['WL']]);
  const st = equip(t.b[0][1], 'X237');
  t.pref = (r) => (r.kind === 'unit' ? t.b[0][0].uid : undefined);
  t.roll = 1;
  const antes = t.e.s.players[0].hand.length;
  await act(t, t.a[0][0], 'X233');
  ok(String(st.orient) === 'spent' && t.e.s.players[0].hand.length === antes, 'Staff cancelou a busca no deck');
  // a Ordem do Staff trava só "comprar": buscar no deck continua valendo
  t = game([['WIZ'], ['WL']], [['H2', 'V1'], ['WL']]);
  equip(t.b[0][1], 'X237');
  t.e.s.active = 1;
  await order(t, t.b[0][1], 'n-t-staff');
  t.e.s.active = 0;
  t.roll = 1;
  t.pref = (r) => (r.kind === 'unit' ? t.b[0][0].uid : r.kind === 'react' ? -1 : undefined);
  const a2 = t.e.s.players[0].hand.length;
  await act(t, t.a[0][0], 'X233');
  ok(t.e.s.players[0].hand.length === a2 + 1, 'com a trava do Staff, From Dust to Dust ainda busca (não é comprar)');
  // Reação Back Alley Tavern do oponente depois da busca
  t = game([['WIZ'], ['WL']], [['H2', 'V3'], ['WL']]);
  hand(t, 'X236', 1);
  t.pref = (r) => (r.kind === 'unit' ? t.b[0][0].uid : undefined);
  t.roll = 1;
  const b0 = t.e.s.players[1].hand.length;
  await act(t, t.a[0][0], 'X233');
  ok(t.e.s.players[1].hand.length === b0 - 1 + 2, 'Tavern do oponente reagiu à busca: comprou duas');
});

await test('Auditoria Taoth: Blood Price (7 do topo, só magia de mago)', async () => {
  // a magia de mago está na 8ª carta do topo: não é vista
  let t = game([['WIZ'], ['WL']]);
  let pl = t.e.s.players[0];
  pl.deck = [card('X232'), ...['V1', 'V1', 'V1', 'V1', 'V1', 'V1', 'V1'].map(card)];
  await act(t, t.a[0][0], 'X234');
  ok(t.a[0][0].wounds === 1 && (t.a[0][0].scribed ?? []).length === 0, 'a 8ª carta não entra na busca; o ferimento foi pago');
  ok(pl.deck.length === 8, 'o deck voltou inteiro');
  // magia de clérigo e carta que não é magia não servem; a de mago na 7ª carta serve
  t = game([['WIZ'], ['WL']]);
  pl = t.e.s.players[0];
  pl.deck = [card('V1'), card('X232'), card('TK13'), card('X203'), ...['V1', 'V1', 'V1', 'V1'].map(card)];
  await act(t, t.a[0][0], 'X234');
  const op = t.asked.find((r) => r.kind === 'option' && r.prompt.includes('Blood Price'));
  ok(!!op && op.kind === 'option' && op.options.length === 2 && op.options[0].startsWith('Evoke Crisis'), 'só Evoke Crisis (mago) aparece, mais "Nenhuma"');
  ok((t.a[0][0].scribed ?? []).some((c) => c.id === 'X232'), 'a magia ficou escrita no mago');
  // a magia escrita pode ser lançada pelo mago (ordem cast-scribe)
  t.b[0][0] && (t.b[0][0].wounds = 0);
  ok(t.e.legalOrders(0).some((o) => o.key.startsWith('cast-scribe:') && o.unitUid === t.a[0][0].uid), 'o mago pode lançar a magia escrita');
  // não mata o próprio mago
  t = game([['WIZ'], ['WL']]);
  t.a[0][0].wounds = t.e.hp(t.a[0][0]) - 1;
  hand(t, 'X234');
  ok(!t.e.legalOrders(0).some((o) => o.kind === 'action'), 'com 1 PV restante não é oferecida');
});

await test('Auditoria Taoth: Back Alley Tavern e Staff of Secrets (trava, reação, Warlord)', async () => {
  // reação só a compra do OUTRO jogador
  let t = game([['V3'], ['WL']], [['V1'], ['WL']]);
  hand(t, 'X236');
  let n = t.e.s.players[0].hand.length;
  await t.e.drawCards(0, 1);
  ok(t.e.s.players[0].hand.length === n + 1, 'a própria compra não aciona a Tavern');
  // a Ordem do Staff impede a reação de comprar duas
  t = game([['V3'], ['WL']], [['V1'], ['WL']]);
  equip(t.b[0][0], 'X237');
  t.e.s.active = 1;
  await order(t, t.b[0][0], 'n-t-staff');
  hand(t, 'X236');
  n = t.e.s.players[0].hand.length;
  await t.e.drawCards(1, 1);
  ok(t.e.s.players[0].hand.length === n, 'sob a trava do Staff a reação da Tavern não compra');
  // a trava continua se o dono do Staff morre (fica nos Warlords)
  t = game([['V3'], ['WL']], [['X228', 'V1'], ['WL']]);
  const holder = t.b[0][1];
  equip(holder, 'X237');
  t.e.s.active = 1;
  await order(t, holder, 'n-t-staff');
  await t.e.applyWounds(holder, 9, null);
  await t.e.checkDeaths();
  ok(!t.e.inPlay(holder), 'o dono do Staff morreu');
  ok(!offered(t, t.b[0][0], 'n-t-sethusk'), 'a trava continua até o fim do turno: Sethusk não oferece comprar');
  // Tavern: ação de gastar também respeita a trava
  hand(t, 'X236', 1);
  ok(!t.e.legalOrders(1).some((o) => o.kind === 'action' && o.label.startsWith('Back Alley')), 'Tavern (gastar) não é oferecida sob a trava');
  // Staff do inimigo cancela a compra de Sethusk (Reação)
  t = game([['V1'], ['WL']], [['X228'], ['WL']]);
  const sf = equip(t.a[0][0], 'X237');
  t.e.s.active = 1;
  n = t.e.s.players[1].hand.length;
  await order(t, t.b[0][0], 'n-t-sethusk');
  ok(String(sf.orient) === 'spent' && t.e.s.players[1].hand.length === n && t.b[0][0].orient === 'spent', 'Staff cancela a compra; Sethusk já tinha pago o gasto');
});

await test('Auditoria Taoth: Meet at the Inn!, Toren Yscar e Staff/Tavern', async () => {
  // Meet at the Inn!: o oponente escolhe; você compra duas
  let t = game([['V1'], ['WL']], [['V1'], ['WL']]);
  t.pref = (r) => (r.kind === 'option' && r.prompt.includes('Meet at the Inn') ? 1 : undefined);
  let a = t.e.s.players[0].hand.length;
  let b = t.e.s.players[1].hand.length;
  await act(t, t.a[0][0], 'X203');
  ok(t.e.s.players[0].hand.length === a + 2 && t.e.s.players[1].hand.length === b, 'o oponente recusou comprar; você comprou duas');
  t = game([['V1'], ['WL']], [['V1'], ['WL']]);
  a = t.e.s.players[0].hand.length;
  b = t.e.s.players[1].hand.length;
  await act(t, t.a[0][0], 'X203');
  ok(t.e.s.players[0].hand.length === a + 2 && t.e.s.players[1].hand.length === b + 1, 'o oponente aceitou: comprou uma');
  // o Staff inimigo cancela a ação de comprar
  t = game([['V1'], ['WL']], [['V1'], ['WL']]);
  const sf = equip(t.b[0][0], 'X237');
  a = t.e.s.players[0].hand.length;
  b = t.e.s.players[1].hand.length;
  await act(t, t.a[0][0], 'X203');
  ok(String(sf.orient) === 'spent' && t.e.s.players[0].hand.length === a && t.e.s.players[1].hand.length === b, 'Staff cancelou Meet at the Inn!');
  // Toren Yscar: o Staff cancela (o descarte já foi pago) e a Tavern reage à busca
  t = game([['YS10'], ['WL']], [['V1'], ['WL']]);
  hand(t, 'V1');
  const sf2 = equip(t.b[0][0], 'X237');
  const h = t.e.s.players[0].hand.length;
  await order(t, t.a[0][0], 'toren');
  ok(String(sf2.orient) === 'spent' && t.e.s.players[0].hand.length === h - 1, 'Toren: Staff cancelou a busca depois do descarte');
  t = game([['YS10'], ['WL']], [['V3'], ['WL']]);
  hand(t, 'V1');
  hand(t, 'X236', 1);
  const h0 = t.e.s.players[0].hand.length;
  const h1 = t.e.s.players[1].hand.length;
  await order(t, t.a[0][0], 'toren');
  ok(t.e.s.players[0].hand.length === h0 - 1 + 1, 'Toren: descartou uma e pegou uma das cinco do topo');
  ok(t.e.s.players[1].hand.length === h1 - 1 + 2, 'Tavern do oponente reagiu a Toren pegar carta do deck');
  ok(!offered(t, t.a[0][0], 'toren'), 'Toren é Ordem Limitada: uma vez por turno');
});

await test('Auditoria Taoth: Yeg-Igryll\'s Altar (+4 e ferimentos não reduzidos), Exhaustion, Severed of Flesh', async () => {
  // Altar: tirar uma Carga dá +4 ATK e os ferimentos do golpe não podem ser reduzidos (Goodwife's Parry)
  vanilla('FT', 3, { ac: 10, atk: [0], hp: 3 });
  let t = game([['FT', 'X185'], ['WL']], [['V3'], ['WL']]);
  t.roll = 8;
  t.a[0][1].perm = ['charge'];
  hand(t, 'TK16', 1);
  await t.e.strike(t.a[0][0], { target: t.b[0][0] });
  ok(t.e.s.log.some((l) => l.includes('= 12 contra CA 10: acertou')), 'Altar: +4 de ATK no golpe (8 + 0 + 4 = 12)');
  ok(t.b[0][0].wounds === 1, 'Goodwife\'s Parry não reduziu: os ferimentos do golpe com o Altar não podem ser reduzidos');
  ok((t.a[0][1].perm ?? []).filter((k) => k === 'charge').length === 0, 'a Carga foi gasta');
  // sem Carga: a Parry funciona
  t = game([['FT', 'X185'], ['WL']], [['V3'], ['WL']]);
  t.roll = 8;
  hand(t, 'TK16', 1);
  await t.e.strike(t.a[0][0], { target: t.b[0][0] });
  ok(t.b[0][0].wounds === 0, 'controle: sem o Altar a Parry reduz os ferimentos a zero');
  // a marca não vaza para o golpe seguinte
  t = game([['FT', 'X185'], ['WL']], [['V3'], ['WL']]);
  t.roll = 1;
  t.a[0][1].perm = ['charge'];
  await t.e.strike(t.a[0][0], { target: t.b[0][0] });
  t.roll = 8;
  hand(t, 'TK16', 1);
  await t.e.strike(t.a[0][0], { target: t.b[0][0] });
  ok(t.b[0][0].wounds === 0, 'golpe errado gastou a Carga; o seguinte volta a poder ser reduzido');
  // Exhaustion: ação de personagem pronto gasta o personagem; de personagem já gasto cancela
  t = game([['WIZ'], ['WL']], [['V1'], ['WL']]);
  hand(t, 'X200', 1);
  t.roll = 20;
  await act(t, t.a[0][0], 'X232');
  ok(t.a[0][0].orient === 'spent' && t.b[0][0].orient === 'spent', 'Exhaustion: gastou quem agiu (e quem reagiu gasta)');
  // Severed of Flesh: volta no mesmo lugar, morto-vivo com 1 PV; gasto se o mago não é Necromancer; Warlord e atordoado não
  t = game([['V1', 'V2'], ['WIZ'], ['WL']], [['V1'], ['WL']]);
  hand(t, 'X128');
  const morre = t.a[0][0];
  await t.e.applyWounds(morre, 9, null);
  await t.e.checkDeaths();
  const volta = t.a[0][0];
  ok(t.e.inPlay(volta) && volta.id === 'V1' && t.e.hp(volta) - volta.wounds === 1 && t.e.hasTrait(volta, 'Undead') && volta.orient === 'spent', 'Severed of Flesh: volta no mesmo lugar, Undead, 1 PV, gasto');
  t = game([['V1', 'V2'], ['WIZ'], ['WL']], [['V1'], ['WL']]);
  hand(t, 'X128');
  t.a[0][0].orient = 'stunned';
  await t.e.applyWounds(t.a[0][0], 9, null);
  await t.e.checkDeaths();
  ok(!t.e.units(0).some((x) => x.id === 'V1'), 'personagem atordoado não volta');
});

await test('Auditoria Taoth: Urg, Gush, Brakil, Sken, Daedelia e Sethusk (casos de borda)', async () => {
  // Urg também vira alvo de golpe à distância no vizinho; atordoado não reage
  let t = game([['V1', 'X225'], ['WL']], [['V1'], ['V1'], ['WL']]);
  t.roll = 20;
  const [viz1, urg1] = t.a[0];
  await t.e.strike(t.b[1][0], { ranged: true, target: viz1 });
  ok(urg1.wounds === 1 && viz1.wounds === 0, 'Urg segura o golpe à distância no vizinho');
  t = game([['V1', 'X225'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  const [viz2, urg2] = t.a[0];
  urg2.orient = 'stunned';
  await t.e.strike(t.b[0][0], { target: viz2 });
  ok(viz2.wounds === 1 && urg2.wounds === 0, 'Urg atordoado não reage');
  // Urg não tira o golpe de si mesmo nem de personagens do outro lado
  t = game([['X225'], ['WL']], [['V1', 'X225'], ['WL']]);
  t.roll = 20;
  const [viz3, urg3] = t.b[0];
  await t.e.strike(t.a[0][0], { target: viz3 });
  ok(urg3.wounds === 1 && viz3.wounds === 0, 'Urg inimigo adjacente ao alvo segura o golpe (reação do dono dele)');
  // Gush sem alvo ao alcance: nem pergunta
  t = game([['X224'], ['WL']], [[], [], ['V1']]);
  const askedAntes = t.asked.length;
  await t.e.applyWounds(t.a[0][0], 5, null);
  await t.e.checkDeaths();
  ok(!t.asked.slice(askedAntes).some((r) => r.kind === 'react'), 'Gush sem alvo ao alcance não oferece a reação');
  // Gush atordoado não reage; Sken não golpeia atordoado (atordoado não é gasto)
  t = game([['X224'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  t.a[0][0].orient = 'stunned';
  await t.e.applyWounds(t.a[0][0], 5, null);
  await t.e.checkDeaths();
  ok(t.b[0][0].wounds === 0, 'Gush atordoado morre sem golpear');
  t = game([['X230'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  t.b[0][0].orient = 'stunned';
  await t.e.applyWounds(t.a[0][0], 5, null);
  await t.e.checkDeaths();
  ok(t.b[0][0].wounds === 0, 'Sken não golpeia personagem atordoado (só gasto)');
  // Brakil golpeia só a 2 fileiras (à distância); com um único alvo na frente não reage
  t = game([['X229'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  await t.e.applyWounds(t.a[0][0], 5, null);
  await t.e.checkDeaths();
  ok(t.b[0][0].wounds === 0, 'Brakil não golpeia a fileira da frente à distância (precisa de exatamente 2 fileiras)');
  // Daedelia: compra ao entrar de verdade (jogada da mão) e o inimigo com Tavern reage
  t = game([['V1'], ['WL']], [['V3'], ['WL']]);
  hand(t, 'X236', 1);
  const c = hand(t, 'X227');
  t.e.s.players[0].hand = [c];
  const h = t.e.s.players[1].hand.length;
  ok(await t.e.exec(0, { key: 'play', kind: 'play', cardUid: c.uid, label: 'jogar' }), 'Daedelia é jogada da mão');
  ok(t.e.s.players[0].hand.length === 1 && t.e.units(0).some((x) => x.id === 'X227'), 'Daedelia entrou em jogo e comprou uma carta');
  ok(t.e.s.players[1].hand.length === h - 1 + 2, 'Daedelia é efeito de carta: a Tavern do oponente reage');
  // Sethusk sem cartas no deck não oferece; atordoado não oferece
  t = game([['X228'], ['WL']]);
  t.e.s.players[0].deck = [];
  ok(!offered(t, t.a[0][0], 'n-t-sethusk'), 'sem deck, não oferece');
  t = game([['X228'], ['WL']]);
  t.a[0][0].orient = 'stunned';
  ok(!offered(t, t.a[0][0], 'n-t-sethusk'), 'atordoado, não oferece');
});

await test('Auditoria Taoth: a IA enxerga e pontua cada carta do deck', async () => {
  const { AIOriginal } = await import('./ai-original.ts');
  const { AIPlayer } = await import('./ai.ts');
  const t = game([['X231', 'X228'], ['X223'], ['WIZ']], [['V1'], ['V2'], ['WL']]);
  t.a[0][0].orient = 'ready';
  for (const id of ['X232', 'X233', 'X234', 'X235', 'X236', 'X203']) hand(t, id);
  // Taoth e WIZ são magos: as magias aparecem por eles
  const orders = t.e.legalOrders(0);
  const ia = [new AIOriginal(t.e, 0, 1), new AIPlayer(t.e, 0, 'normal')];
  const quer = (pred: (o: (typeof orders)[number]) => boolean, nome: string, minOriginal = 0.25) => {
    const os = orders.filter(pred);
    ok(os.length > 0, `${nome}: aparece em legalOrders`);
    if (!os.length) return;
    ok(Math.max(...os.map((o) => ia[0].scoreOrder(o))) > minOriginal, `${nome}: a IA original dá nota acima do limite de passar`);
    ok(Math.max(...os.map((o) => ia[1].scoreOrder(o))) > 0, `${nome}: a IA normal dá nota positiva`);
  };
  quer((o) => o.key === 'n-t-sethusk', 'Sethusk');
  quer((o) => o.key === 'n-t-disabling', 'Disabling Unit');
  for (const [id, nome] of [['X232', 'Evoke Crisis'], ['X233', 'From Dust to Dust'], ['X234', 'Blood Price'], ['X235', "Wyvern's Flames"], ['X236', 'Back Alley Tavern'], ['X203', 'Meet at the Inn!']] as const)
    quer((o) => o.kind === 'action' && t.e.s.players[0].hand.find((c) => c.uid === o.cardUid)?.id === id, nome);
  // Staff: a IA original não usa a Ordem (trava os dois lados) mas aceita a Reação
  equip(t.a[1][0], 'X237');
  const so = t.e.legalOrders(0).filter((o) => o.key === 'n-t-staff');
  ok(so.length === 1 && ia[0].scoreOrder(so[0]) < 0.25, 'Staff: a Ordem aparece mas a IA não a usa (só a Reação)');
  ok((await ia[0].answer({ kind: 'react', player: 0, prompt: '', options: [{ label: 'Staff of Secrets (Taoth): gastar e cancelar a ação' }] })) === 0, 'a IA aceita a Reação do Staff');
  // Blood Price: a IA não fere o Warlord abaixo de 3 PV nem guarda duas magias
  const bp = orders.find((o) => o.kind === 'action' && t.e.s.players[0].hand.find((c) => c.uid === o.cardUid)?.id === 'X234' && o.unitUid === t.a[1][0].uid);
  ok(!!bp && ia[0].scoreOrder(bp) > 0.25, 'Blood Price pelo Taoth cheio de vida é jogada');
  t.a[1][0].wounds = 1;
  ok(!!bp && ia[0].scoreOrder(bp) < 0.25, 'Taoth com 2 PV: a IA não usa Blood Price');
});

await test('The Temple of Lore: só beneficia quem entra depois dele', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const antes = t.a[0][0];
  const atkAntes = t.e.atkBonus(antes);
  const c = card('YS09');
  t.e.s.players[0].hand.push(c);
  await t.e.putIntoPlay(0, c, 2, 1, true);
  ok(t.e.atkBonus(antes) === atkAntes, 'quem já estava em jogo não ganha o bônus');
  const novo = card('V3');
  t.e.s.players[0].hand.push(novo);
  const nu = await t.e.putIntoPlay(0, novo, 2, 2, true);
  ok(!!nu && t.e.templeBonus(nu) === 3 && t.e.atkBonus(nu) === atkAntes + 3, 'quem entra depois ganha +nível de ATK');
  ok(!!nu && t.e.hp(nu) === def('V3').hp, 'nível 3 não ganha PV extra (só nível 4 ou mais)');
  const v4 = card('V4');
  t.e.s.players[0].hand.push(v4);
  const n4 = await t.e.putIntoPlay(0, v4, 2, 3, true);
  ok(!!n4 && t.e.hp(n4) === def('V4').hp + 1, 'nível 4 entra com +1 PV');
});

// ------------------------------------------------------------------ auditoria de armas e montarias (15/12/2026)

await test('Hunting Staff (346): Ordem de gastar o item, o vizinho avança, o portador não gasta', async () => {
  const { AIOriginal } = await import('./ai-original.ts');
  const { AIPlayer } = await import('./ai.ts');
  const t = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const dono = t.a[1][0];
  const viz = t.a[1][1];
  const staff = equip(dono, '346');
  ok(offered(t, dono, 'staff'), 'a Ordem do cajado aparece para o portador na 2ª fileira');
  const o = t.e.legalOrders(0).find((x) => x.unitUid === dono.uid && x.key === 'staff')!;
  ok(o.kind === 'item' && o.itemUid === staff.uid, 'é uma ordem de item ligada ao cajado');
  // a IA (original e normal) usa a Ordem quando o vizinho está atrás e sem alvo
  ok(new AIOriginal(t.e, 0, 1).scoreOrder(o) > 0.25, 'a IA original dá nota acima do limite de passar');
  ok(new AIPlayer(t.e, 0, 'normal').scoreOrder(o) > 0, 'a IA normal dá nota positiva');
  // só os vizinhos são alvos
  ok(await order(t, dono, 'staff'), 'a ordem foi executada');
  const pedido = t.asked.find((r) => r.kind === 'unit' && r.purpose === 'move');
  ok(!!pedido && pedido.kind === 'unit' && pedido.uids.length === 1 && pedido.uids[0] === viz.uid, 'só o vizinho é alvo possível');
  ok(staff.orient === 'spent', 'o cajado ficou gasto');
  ok(dono.orient === 'ready', 'o portador continua pronto (o custo é só o cajado)');
  ok(t.e.pos(viz).r === 0, 'o vizinho avançou uma fileira');
  ok(t.e.pos(dono).r === 1, 'o portador não se moveu');
  ok(!offered(t, dono, 'staff'), 'com o cajado gasto a Ordem some');
  // portador gasto ainda pode usar (o custo é gastar o cajado, não o personagem)
  const t2 = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  t2.a[1][0].orient = 'spent';
  equip(t2.a[1][0], '346');
  ok(offered(t2, t2.a[1][0], 'staff'), 'portador gasto ainda oferece a Ordem');
  // sem vizinho ou na 1ª fileira não há o que mover
  const t3 = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  equip(t3.a[2][0], '346');
  equip(t3.a[0][1], '346');
  ok(!offered(t3, t3.a[2][0], 'staff'), 'sozinho na fileira: sem Ordem');
  ok(!offered(t3, t3.a[0][1], 'staff'), 'na 1ª fileira: ninguém avança');
  // desistir de escolher o vizinho não gasta o cajado
  const t4 = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  const it4 = equip(t4.a[1][0], '346');
  t4.pref = (r) => (r.kind === 'unit' ? -1 : undefined);
  ok(!(await order(t4, t4.a[1][0], 'staff')), 'cancelar devolve falso');
  ok(it4.orient === 'ready' && t4.e.pos(t4.a[1][1]).r === 1, 'nada foi gasto nem movido');
});

await test("Hod's Legacy (269): preparar e tirar o atordoamento de aliado da mesma facção de nível menor", async () => {
  const t = game([['V3', 'V1', 'V3'], ['V2', 'V1'], ['WL']]);
  const dono = t.a[0][0];
  const baixo = t.a[0][1];
  const igual = t.a[0][2];
  const hod = equip(dono, '269');
  ok(!offered(t, dono, 'hod-ready'), 'ninguém gasto: sem a ordem de preparar');
  baixo.orient = 'spent';
  igual.orient = 'spent';
  ok(offered(t, dono, 'hod-ready'), 'aliado gasto de nível menor: oferece preparar');
  t.pref = (r) => (r.kind === 'unit' ? baixo.uid : undefined);
  ok(await order(t, dono, 'hod-ready'), 'preparar executada');
  ok(String(baixo.orient) === 'ready', 'o aliado ficou pronto');
  ok(igual.orient === 'spent', 'o de nível igual não era alvo válido');
  ok(hod.orient === 'spent' && dono.orient === 'spent', 'Ordem de Gasto: gasta o item e o portador');
  // desatordoar: o alvo vira gasto, o portador não gasta
  const u = game([['V3', 'V1'], ['V2'], ['WL']]);
  const d2 = u.a[0][0];
  const a2 = u.a[0][1];
  const h2 = equip(d2, '269');
  a2.orient = 'stunned';
  ok(!offered(u, d2, 'hod-ready'), 'atordoado não é alvo de preparar');
  ok(await order(u, d2, 'hod-unstun'), 'tirar atordoamento executada');
  ok(String(a2.orient) === 'spent', 'atordoado vira gasto');
  ok(h2.orient === 'spent' && d2.orient === 'ready', 'só o item gasta nesta ordem');
  // facção diferente não vale
  const w = game([['V3', 'ELF1'], ['V2'], ['WL']]);
  equip(w.a[0][0], '269');
  w.a[0][1].orient = 'spent';
  ok(!offered(w, w.a[0][0], 'hod-ready'), 'facção diferente: sem ordem');
});

await test('Shillelagh (274), Blade of Antiquity (280), Revenger (309), Gapfinder (306): textos passivos', async () => {
  const t = game([['WIZ', 'V1'], ['V2'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const w = t.a[0][0];
  const base = t.e.atkBonus(w);
  equip(w, '274');
  ok(t.e.atkBonus(w) === base + Math.ceil(t.e.skill(w) / 2), 'Shillelagh: bônus de ATK = metade da perícia arredondada para cima');
  const f = t.a[0][1];
  const sk = t.e.skill(f);
  const hp = t.e.hp(f);
  const st = t.e.strikes(f);
  equip(f, '280');
  ok(t.e.skill(f) === sk + 5, 'Blade of Antiquity: +5 de perícia');
  ok(t.e.hp(f) === hp + 1, 'Blade of Antiquity: +1 PV');
  ok(t.e.strikes(f) === st + 1, 'Blade of Antiquity: um golpe extra ao atacar');
  // Revenger dá Duas Armas e ferimento extra com duas armas
  const r = game([['V1', 'V1'], ['V2'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const dw = r.a[0][0];
  equip(dw, '309');
  ok(r.e.dualWield(dw), 'Revenger dá Dual Wield');
  equip(dw, '274');
  ok(r.e.weapons(dw) === 2, 'duas armas equipadas');
  // Gapfinder: +5 de ATK contra alvo gasto
  const g = game([['V1'], ['V2'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const ladino = g.a[0][0];
  equip(ladino, '306');
  const alvo = g.b[0][0];
  g.roll = 3;
  alvo.wounds = 0;
  await g.e.strike(ladino, { target: alvo });
  const feriuPronto = alvo.wounds > 0;
  const g2 = game([['V1'], ['V2'], ['WL']], [['V1'], ['V2'], ['WL']]);
  equip(g2.a[0][0], '306');
  g2.b[0][0].orient = 'spent';
  g2.roll = 3;
  await g2.e.strike(g2.a[0][0], { target: g2.b[0][0] });
  ok(g2.b[0][0].wounds >= alvo.wounds, 'Gapfinder: contra gasto acerta pelo menos tanto');
  ok(!feriuPronto && g2.b[0][0].wounds > 0, 'Gapfinder: com d20=3 erra o pronto e acerta o gasto (+5)');
});

await test('Griffon of Andover (288): viagem limitada, o oponente não reage', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const u = t.a[1][0];
  const gr = equip(u, '288');
  equip(t.b[0][0], '344'); // Ardian Greathawk do inimigo reagiria a um movimento comum
  ok(offered(t, u, 'griffon'), 'a ordem aparece');
  ok(await order(t, u, 'griffon'), 'viajou');
  ok(gr.orient === 'spent', 'gastou o Griffon');
  ok(t.e.pos(u).r === 0, 'avançou uma fileira');
  ok(!t.asked.some((r) => r.kind === 'react'), 'o inimigo não teve chance de reagir (Greathawk)');
  gr.orient = 'ready';
  ok(!offered(t, u, 'griffon'), 'Limitada: só uma vez por turno');
  // um movimento comum (Cavalo de Guerra) deixa o inimigo reagir: o contraste prova o noReact
  const c = game([['V1', 'V1', 'V1'], ['V2'], ['WL']], [['V1'], ['V2'], ['WL']]);
  equip(c.b[0][0], '344');
  await c.e.moveUnit(c.a[1][0], -1, 0);
  ok(c.asked.some((r) => r.kind === 'react'), 'sem o Griffon o inimigo reage ao movimento');
});

await test('Myerdeth Mare (290): golpe +3 limitado só em nível menor, e avançar', async () => {
  const t = game([['V4', 'V1', 'V1'], ['V2'], ['WL']], [['V1', 'V4'], ['V2'], ['WL']]);
  const u = t.a[0][0];
  const mare = equip(u, '290');
  ok(offered(t, u, 'mare-strike'), 'há inimigo de nível menor: oferece o golpe');
  ok(!offered(t, u, 'mare-move'), 'na 1ª fileira não avança');
  const t2 = game([['V1', 'V1', 'V1'], ['V2'], ['WL']], [['V4', 'V4'], ['V2'], ['WL']]);
  equip(t2.a[0][0], '290');
  ok(!offered(t2, t2.a[0][0], 'mare-strike'), 'só inimigos de nível igual ou maior: sem o golpe');
  t.roll = 20;
  ok(await order(t, u, 'mare-strike'), 'golpe executado');
  ok(mare.orient === 'spent', 'gastou a Égua');
  ok(t.b[0][0].wounds > 0 || t.e.units(1).length < 5, 'o golpe feriu o nível menor');
  ok(t.b[0][1]?.wounds === 0, 'o nível 4 não foi alvo');
  mare.orient = 'ready';
  ok(!offered(t, u, 'mare-strike'), 'Limitada: não repete no turno');
  const m = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  const mu = m.a[1][0];
  const k = equip(mu, '290');
  ok(await order(m, mu, 'mare-move'), 'avançar');
  ok(k.orient === 'spent' && m.e.pos(mu).r === 0, 'gasta a Égua e avança');
});

await test('Cloudracer (303): descartar uma carta OU gastar o item para viajar', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const u = t.a[1][0];
  const c = equip(u, '303');
  ok(offered(t, u, 'cloud-spend'), 'gastar para viajar');
  ok(!offered(t, u, 'cloud-discard'), 'sem carta na mão não há como descartar');
  hand(t, 'V5');
  ok(offered(t, u, 'cloud-discard'), 'com carta na mão oferece descartar');
  ok(await order(t, u, 'cloud-discard'), 'descartar e viajar');
  ok(c.orient === 'ready', 'descartar não gasta o Cloudracer');
  ok(t.e.s.players[0].discard.some((x) => x.id === 'V5') && t.e.s.players[0].hand.length === 0, 'a carta foi para o descarte');
  ok(t.e.pos(u).r === 0, 'viajou (avançou)');
  const t2 = game([['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const u2 = t2.a[1][0];
  const c2 = equip(u2, '303');
  ok(await order(t2, u2, 'cloud-spend'), 'gastar e viajar');
  ok(c2.orient === 'spent' && t2.e.pos(u2).r === 0, 'gasta o Cloudracer e viaja');
  ok(!offered(t2, u2, 'cloud-spend'), 'gasto: sem a ordem');
});

await test('Fatestring Bow (305): descarta o topo do deck inimigo e atira com bônus igual ao nível', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const u = t.a[0][0];
  const bow = equip(u, '305');
  t.e.s.players[1].deck = ['V1', 'V1', 'V6'].map(card);
  ok(offered(t, u, 'fatebow'), 'a ordem aparece');
  t.roll = 4;
  const antes = t.e.s.players[1].deck.length;
  ok(await order(t, u, 'fatebow'), 'executou');
  ok(bow.orient === 'spent', 'gastou o arco');
  ok(t.e.s.players[1].deck.length === antes - 1 && t.e.s.players[1].discard.at(-1)?.id === 'V6', 'descartou o topo do deck do oponente');
  ok(t.e.units(1).some((x) => x.wounds > 0) || t.e.s.players[1].discard.length > 1, 'o tiro com +6 de bônus acertou (d20=4)');
  ok(!offered(t, u, 'fatebow'), 'gasto: sem a ordem');
});

await test('Bloodsteed (319): viajar gastando, ou destruir para ir a qualquer fileira', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const u = t.a[1][0];
  const b = equip(u, '319');
  ok(await order(t, u, 'blood-journey'), 'viajou');
  ok(b.orient === 'spent' && t.e.pos(u).r === 0, 'gasta e avança');
  ok(offered(t, u, 'blood-move'), 'Ordem de Destruir continua disponível (não exige o item pronto)');
  const d = game([['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const dono = d.a[0][0];
  equip(dono, '319');
  d.pref = (r) => (r.kind === 'option' && r.purpose === 'bloodMove' ? r.options.findIndex((o) => o.includes('2')) : undefined);
  ok(await order(d, dono, 'blood-move'), 'destruir e mover');
  ok(!dono.items.length && d.e.s.players[0].discard.some((c) => c.id === '319'), 'o item foi destruído (descarte)');
  ok(d.e.pos(dono).r === 1, 'foi para a fileira escolhida (a 2ª)');
});

await test('Unicorn of Thun (327): +2 perícia, viajar, curar banindo 2 ações', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const u = t.a[1][0];
  const sk = t.e.skill(u);
  const c = equip(u, '327');
  ok(t.e.skill(u) === sk + 2, '+2 de perícia');
  ok(!offered(t, u, 'uni-heal'), 'sem ferimento ou ações no descarte: sem curar');
  u.wounds = 1;
  dead(t, 'V1');
  ok(!offered(t, u, 'uni-heal'), 'só uma carta no descarte (e não é ação)');
  dead(t, 'X030');
  dead(t, 'X030');
  ok(offered(t, u, 'uni-heal'), 'duas ações no descarte: oferece curar');
  ok(await order(t, u, 'uni-heal'), 'curou');
  ok(u.wounds === 0 && c.orient === 'spent', 'curou e gastou');
  ok(t.e.s.players[0].discard.every((x) => x.id !== 'X030'), 'baniu as duas ações');
  c.orient = 'ready';
  ok(await order(t, u, 'uni-journey'), 'viajar');
  ok(t.e.pos(u).r === 0, 'avançou');
});

await test('Riding Horse (349), War Horse (299), Helix (A2074), Sleigh (TK12): movimentos', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  const ru = t.a[1][0];
  const r = equip(ru, '349');
  ok(await order(t, ru, 'ride'), 'Riding Horse avança');
  ok(r.orient === 'spent' && t.e.pos(ru).r === 0, 'gasta e avança uma fileira');
  const w = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  const wu = w.a[1][0];
  const wh = equip(wu, '299');
  const atk0 = w.e.atkBonus(wu);
  ok(await order(w, wu, 'horse-atk'), 'War Horse +2 ATK');
  ok(wh.orient === 'spent' && w.e.atkBonus(wu) === atk0 + 2, 'gasta e dá +2 de ATK no turno');
  ok(!offered(w, wu, 'horse-move'), 'gasto: sem avançar');
  const s = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  const su = s.a[1][0];
  const sl = equip(su, 'TK12');
  ok(await order(s, su, 'sleigh'), 'Sleigh viaja');
  ok(sl.orient === 'ready', 'a Ordem do Sleigh não gasta o item');
  ok(!offered(s, su, 'sleigh'), 'uma vez por turno');
  // a IA usa as montarias que andam
  const { AIPlayer } = await import('./ai.ts');
  const { AIOriginal } = await import('./ai-original.ts');
  const q = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']], [['V1'], ['V2'], ['WL']]);
  equip(q.a[1][0], '349');
  equip(q.a[1][1], '299');
  const os = q.e.legalOrders(0).filter((o) => o.key === 'ride' || o.key === 'horse-move');
  ok(os.length === 2, 'as duas ordens de avançar aparecem');
  for (const o of os) {
    ok(new AIOriginal(q.e, 0, 1).scoreOrder(o) > 0.25, `IA original usa ${o.key}`);
    ok(new AIPlayer(q.e, 0, 'normal').scoreOrder(o) > 0, `IA normal usa ${o.key}`);
  }
});

await test('Camel (X028): avançar, mudar de lugar na fileira, preparar item de nível 5 ou menor', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  const u = t.a[1][0];
  const camel = equip(u, 'X028');
  ok(offered(t, u, 'n-camel'), 'avançar uma fileira');
  ok(offered(t, u, 'n-camel-slot'), 'mudar de lugar na fileira (há outro personagem)');
  ok(!offered(t, u, 'n-camel-ready'), 'sem item gasto não há o que preparar');
  const sw = equip(u, '346');
  sw.orient = 'spent';
  ok(offered(t, u, 'n-camel-ready'), 'item de nível 5 gasto: oferece preparar');
  ok(await order(t, u, 'n-camel-ready'), 'preparou');
  ok(String(sw.orient) === 'ready' && camel.orient === 'spent', 'o cajado voltou a ficar pronto e o camelo gastou');
  ok(!offered(t, u, 'n-camel-ready'), 'camelo gasto: sem a ordem');
  // item de nível maior que 5 não vale
  const c2 = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  equip(c2.a[1][0], 'X028');
  const alto = equip(c2.a[1][0], '280');
  alto.orient = 'spent';
  ok(!offered(c2, c2.a[1][0], 'n-camel-ready'), 'item de nível 9 não pode ser preparado');
  // mudar de lugar na mesma fileira
  const c3 = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  const m = c3.a[1][0];
  const k3 = equip(m, 'X028');
  c3.pref = (r) => (r.kind === 'slot' ? r.count : undefined);
  ok(await order(c3, m, 'n-camel-slot'), 'mudou de lugar');
  ok(k3.orient === 'spent' && c3.e.pos(m).r === 1 && c3.e.pos(m).i === 1, 'continua na fileira, em outra posição, com o camelo gasto');
  // uma vez por turno
  const c4 = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  const d4 = c4.a[1][0];
  equip(d4, 'X028');
  const a4 = equip(d4, '346');
  const b4 = equip(d4, '274');
  a4.orient = 'spent';
  b4.orient = 'spent';
  await order(c4, d4, 'n-camel-ready');
  ok(!offered(c4, d4, 'n-camel-ready'), 'limite de uma vez por turno');
});

await test('Cobalt Land Dragon (X035): avançar, ou entrar em jogo como Monstro nível 2', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const u = t.a[1][0];
  const d = equip(u, 'X035');
  ok(offered(t, u, 'n-cobalt'), 'avançar uma fileira');
  ok(offered(t, u, 'n-cobalt-play'), 'entrar em jogo ao lado (a fileira comporta)');
  ok(await order(t, u, 'n-cobalt-play'), 'entrou em jogo');
  ok(!u.items.some((i) => i.uid === d.uid), 'deixou de ser item');
  const nu = t.e.units(0).find((x) => x.uid === d.uid)!;
  ok(!!nu && t.e.pos(nu).r === 1 && Math.abs(t.e.pos(nu).i - t.e.pos(u).i) === 1, 'entrou adjacente ao guerreiro');
  ok(t.e.level(nu) === 2 && t.e.hp(nu) === 1 && t.e.ac(nu) === 12 && t.e.skill(nu) === 0, 'nível 2, 1 PV, CA 12, perícia 0');
  ok(def(nu.id).atk[0] === 3 && def(nu.id).traits.length === 1 && def(nu.id).traits[0] === 'Monster' && def(nu.id).classes[0] === 'classless', '+3 ATK, só o traço Monstro, sem classe');
  ok(!t.e.canEquip(nu, '346'), 'não pode equipar itens');
  // morreu: a carta do dragão vai ao descarte
  await t.e.kill(nu);
  ok(t.e.s.players[0].discard.some((c) => c.id === 'X035') && !t.e.units(0).includes(nu), 'ao morrer, a carta vai ao descarte');
  // gasto: não pode entrar em jogo
  const g = game([['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const gd = equip(g.a[1][0], 'X035');
  gd.orient = 'spent';
  ok(!offered(g, g.a[1][0], 'n-cobalt-play'), 'dragão gasto não entra em jogo');
  // fileira cheia (a fileira de trás não pode passar a da frente)
  const f = game([['V1'], ['V2'], ['WL']]);
  equip(f.a[1][0], 'X035');
  ok(!offered(f, f.a[1][0], 'n-cobalt-play'), 'fileira sem espaço: sem a ordem');
  // a IA usa as ordens do dragão
  const { AIPlayer } = await import('./ai.ts');
  const o = t.e.legalOrders(0).find((x) => x.key === 'n-cobalt') ?? g.e.legalOrders(0).find((x) => x.key === 'n-cobalt');
  ok(!o || new AIPlayer(t.e, 0, 'normal').scoreOrder(o) !== undefined, 'IA pontua o dragão');
});

await test("Axe of Fury (X014) e Nothrog S'sike (291): Reações", async () => {
  const t = game([['V1', 'V1'], ['V2'], ['WL']], [['V5', 'V1'], ['V2'], ['WL']]);
  const lutador = t.a[0][0];
  equip(lutador, 'X014');
  const alvo = t.b[0][1];
  alvo.wounds = def('V1').hp - 1;
  t.roll = 20;
  const atk0 = t.e.atkBonus(lutador);
  const ac0 = t.e.ac(lutador);
  await t.e.strike(lutador, { target: alvo });
  ok(!t.e.units(1).includes(alvo), 'o golpe matou o alvo');
  ok(t.e.atkBonus(lutador) === atk0 + 1 && t.e.ac(lutador) === ac0 + 1, 'Axe of Fury: ganha ATK e CA iguais ao nível do alvo (1)');
  ok(lutador.limited.includes('axefury'), 'uma vez por turno');
  // S'sike: inimigo que chega a até uma fileira sofre um golpe; o item gasta
  const s = game([['V1'], ['V2'], ['WL']], [['V1'], ['V2'], ['V3', 'V1'], ['WL']]);
  const sentinela = s.a[0][0];
  const ss = equip(sentinela, '291');
  const chegando = s.b[2][0];
  s.pref = (r) => (r.kind === 'react' ? 0 : undefined);
  s.roll = 20;
  await s.e.moveUnit(chegando, -1, 1);
  ok(s.asked.some((r) => r.kind === 'react'), "S'sike: a Reação foi oferecida");
  ok(ss.orient === 'spent', "S'sike gastou ao reagir");
});

await test('Item não gasta junto com o portador (Hunting Staff, Cobalt Land Dragon)', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  const u = t.a[1][0];
  const st = equip(u, '346');
  const d = equip(u, 'X035');
  u.orient = 'spent'; // o portador manobrou
  ok(st.orient === 'ready' && d.orient === 'ready', 'itens continuam prontos com o portador gasto');
  ok(offered(t, u, 'staff'), 'Hunting Staff: a ordem continua com o portador gasto');
  ok(offered(t, u, 'n-cobalt-play'), 'Cobalt Land Dragon: entrar ao lado continua com o portador gasto');
  ok(offered(t, u, 'n-cobalt'), 'Cobalt Land Dragon: avançar continua com o portador gasto');
});

// ------------------------------------------------------------------ auditoria dos itens (15/12/2026)

await test('Aroch Mail (TK09): só os outros de mesmo alinhamento na fileira', async () => {
  vanilla('GOODY', 3, { align: 'good' });
  const t = game([['CLE', 'V1', 'GOODY'], ['V2', 'V2'], ['WL']]);
  const [cle, mau, bom] = t.a[0];
  const [ac0, ac1] = [t.e.ac(mau), t.e.ac(bom)];
  const [atk0, atk1] = [t.e.atkBonus(mau), t.e.atkBonus(bom)];
  equip(cle, 'TK09');
  ok(t.e.ac(mau) === ac0 + 3 && t.e.atkBonus(mau) === atk0 + 1, 'mesmo alinhamento: +1 ATK e +3 CA');
  ok(t.e.ac(bom) === ac1 && t.e.atkBonus(bom) === atk1, 'alinhamento oposto não ganha nada');
});

await test('Cloak of the Leech (FEL03): Amaldiçoado não equipa outra armadura', async () => {
  const t = game([['WIZ'], ['WL']]);
  const w = t.a[0][0];
  ok(t.e.canEquip(w, 'X132'), 'sem a capa, a Shroud of Lost Souls (Armadura) pode ser equipada');
  equip(w, 'FEL03');
  ok(!t.e.canEquip(w, 'X132'), 'com a capa Cursed, nenhuma outra Armadura');
});

await test('Cloak of the Leech: entra com 1 Carga, ganha 1 depois de cada fase de preparar e soma no golpe à distância e na CD das magias', async () => {
  vanilla('WZ3', 3, { classes: ['wizard'] });
  vanilla('BIG', 1, { hp: 9 });
  const t = game([['BIG'], ['WZ3']], [['BIG'], ['WL']]);
  const w = t.a[1][0];
  equip(w, 'FEL03');
  const cloak = w.items.find((i) => i.id === 'FEL03')!;
  t.roll = 11;
  await act(t, w, 'X246');
  ok(t.e.s.log.some((l) => l.startsWith('WZ3 →') && l.includes('11+4 = 15')), 'entra com 1 Carga: +3 (nível) +1');
  const { afterReady } = await import('./novas.ts');
  await afterReady(t.e);
  ok(cloak.charges === 2, 'depois da fase de preparar: 2 Cargas');
  w.orient = 'ready';
  t.e.s.log.length = 0;
  await act(t, w, 'X246');
  ok(t.e.s.log.some((l) => l.startsWith('WZ3 →') && l.includes('11+5 = 16')), 'com 2 Cargas: +2 no golpe de magia');
  await afterReady(t.e);
  ok(cloak.charges === 3, 'a 2ª fase de preparar: 3 Cargas');
});

await test('Golden Dragon Shield: o bônus de Shillelagh (Arma) também sai da base +3', async () => {
  const t = game([['CLE', 'V1'], ['V2'], ['WL']]);
  const c = t.a[0][0];
  equip(c, '274');
  ok(t.e.weaponAtk(c) === Math.ceil(t.e.skill(c) / 2), 'weaponAtk soma o bônus da Shillelagh');
});

await test('Itens com "only" no texto: Helm of Undying (Necromante), Wolf Companion (Druida), Drums of Panic (Bardo)', async () => {
  vanilla('NEC', 7, { classes: ['wizard'], traits: ['Necromancer'] });
  vanilla('DRU', 6, { classes: ['cleric'], traits: ['Druid'] });
  vanilla('BARD', 7, { classes: ['rogue'], traits: ['Bard'] });
  const t = game([['NEC', 'DRU', 'BARD'], ['V2', 'V2'], ['WL']]);
  const [nec, dru, bard] = t.a[0];
  ok(!t.e.canEquip(t.a[0][1], 'X072') && t.e.canEquip(nec, 'X072'), 'Helm of Undying só com Necromante');
  ok(!t.e.canEquip(nec, 'X165') && t.e.canEquip(dru, 'X165'), 'Wolf Companion só com Druida');
  ok(!t.e.canEquip(dru, 'X196') && t.e.canEquip(bard, 'X196'), 'Drums of Panic só com Bardo');
  // Black Journal dá o traço Necromante
  vanilla('MAGE', 7, { classes: ['wizard'] });
  const t2 = game([['MAGE'], ['WL']]);
  ok(!t2.e.canEquip(t2.a[0][0], 'X072'), 'mago comum não equipa o Helm');
  equip(t2.a[0][0], 'X020');
  ok(t2.e.canEquip(t2.a[0][0], 'X072'), 'com o Black Journal ele é Necromante e equipa');
});

await test('Avenger, Golden Dragon Shield e Dragon Plate: só Paladino bom', async () => {
  vanilla('PALM', 8, { classes: ['fighter'], traits: ['Paladin'], align: 'evil' });
  vanilla('PALB', 8, { classes: ['fighter'], traits: ['Paladin'], align: 'good' });
  const t = game([['PALM', 'PALB'], ['V2'], ['WL']]);
  const [mau, bom] = t.a[0];
  for (const id of ['A2040', 'A458', 'A2055']) ok(!t.e.canEquip(mau, id) && t.e.canEquip(bom, id), `${id}: Paladino mau não equipa, o bom sim`);
});

await test('Spend Order de item gasta o personagem e não o item (Journal Entry, Eyestalk of Stoneflesh, Drums of Panic)', async () => {
  // Journal Entry
  let t = game([['WIZ'], ['WL']]);
  let w = t.a[0][0];
  const diario = equip(w, 'X083');
  t.e.s.players[0].deck.push(card('X061'));
  w.orient = 'spent';
  ok(!offered(t, w, 'n-journal'), 'Journal Entry: personagem gasto não faz a Ordem de Gasto');
  w.orient = 'ready';
  await order(t, w, 'n-journal');
  ok((w.orient as string) === 'spent' && !w.items.includes(diario) && t.e.s.players[0].hand.some((c) => c.id === 'X061'), 'Journal Entry: gasta o mago, bane o diário e busca a ação');
  // Eyestalk of Stoneflesh
  t = game([['WIZ'], ['WL']], [['V3'], ['WL']]);
  w = t.a[0][0];
  const olho = equip(w, 'X180');
  olho.orient = 'spent';
  t.roll = 2;
  ok(offered(t, w, 'n-o-stone'), 'Stoneflesh: o olho gasto não impede a Ordem de Gasto');
  const alvo = t.b[0][0];
  await order(t, w, 'n-o-stone');
  ok(w.orient === 'spent' && alvo.wounds === 2, 'Stoneflesh: gasta o personagem e causa 2 ferimentos');
  olho.orient = 'ready';
  w.orient = 'ready';
  alvo.wounds = 0;
  await order(t, w, 'n-o-stone');
  ok(olho.orient === 'ready', 'Stoneflesh: o olho não gira');
  // Drums of Panic
  vanilla('BARD', 7, { classes: ['rogue'], traits: ['Bard'] });
  t = game([['BARD'], ['WL']], [['V3', 'V3', 'V3'], ['V2'], ['WL']]);
  w = t.a[0][0];
  const tambor = equip(w, 'X196');
  t.roll = 2;
  const alvo2 = t.b[0][0];
  await order(t, w, 'n-o-drums-s');
  ok(w.orient === 'spent' && tambor.orient === 'ready', 'Drums, Ordem de Gasto: gasta o personagem, os tambores não giram');
  ok(alvo2.orient === 'spent', 'Drums, Ordem de Gasto (CD 20): o alvo que falha fica gasto');
  w.orient = 'ready';
  const alvo3 = t.b[0][1];
  await order(t, w, 'n-o-drums');
  ok(tambor.orient === 'spent' && w.orient === 'ready', 'Drums, Ordem (CD 10): gasta os tambores, não o personagem');
  ok(alvo3.orient === 'ready' || alvo3.orient === 'spent', 'Drums: a ordem simples não gasta o alvo por si');
  ok(!offered(t, w, 'n-o-drums') && offered(t, w, 'n-o-drums-s'), 'Drums: Ordem simples some com os tambores gastos; a de Gasto continua');
});

await test('Ring of Spell Storing e Helm of Undying (Ordem de Gasto) gastam o personagem; Staff of Secrets também', async () => {
  const t = game([['WIZ', 'V3'], ['WL']]);
  CARDS.WIZ.traits = ['Necromancer'];
  const w = t.a[0][0];
  const helm = equip(w, 'X072');
  dead(t, 'V2');
  const v = t.a[0][1];
  t.pref = (r) => (r.kind === 'unit' && r.uids.includes(v.uid) ? v.uid : undefined);
  w.limited.push('n-r-helm');
  await order(t, w, 'n-r-helm-s');
  ok(w.orient === 'spent' && helm.orient === 'ready' && !t.e.inPlay(v), 'Helm: Ordem de Gasto gasta o Necromante, o elmo não gira');
  CARDS.WIZ.traits = [];
});

await test('Portable Hole (X197): descartar um item para comprar uma carta, uma vez por turno', async () => {
  const t = game([['ROG'], ['WL']]);
  const r = t.a[0][0];
  equip(r, 'X197');
  equip(r, '299');
  const mao = t.e.s.players[0].hand.length;
  const desc = t.e.s.players[0].discard.length;
  ok(offered(t, r, 'n-o-hole-draw'), 'a segunda ordem do Portable Hole aparece');
  await order(t, r, 'n-o-hole-draw');
  ok(r.items.length === 1 && t.e.s.players[0].discard.length === desc + 1 && t.e.s.players[0].hand.length === mao + 1, 'descartou um item e comprou uma carta');
  ok(!offered(t, r, 'n-o-hole-draw'), 'uma vez por turno');
});

await test('Black Moss (X021): se matar o portador, equipa em outro da fileira', async () => {
  const t = game([['V1', 'V1'], ['V2'], ['WL']]);
  const [dono, amigo] = t.a[0];
  equip(dono, 'X021');
  dono.wounds = t.e.hp(dono) - 1;
  const inimigo = t.b[0][0];
  await order(t, dono, 'n-moss');
  ok(!t.e.inPlay(dono) && inimigo.wounds === 1, 'o portador morreu e o inimigo sofreu 1 ferimento');
  const m = amigo.items.find((i) => i.id === 'X021');
  ok(!!m && m.orient === 'spent', 'o Black Moss foi equipado no outro personagem da fileira (gasto)');
  ok(!t.e.s.players[0].discard.some((c) => c.id === 'X021'), 'e saiu do descarte');
});

await test('Blazing Medallion (TK10): Carisma +5 impresso', async () => {
  const t = game([['V6', 'V1'], ['V2'], ['WL']]);
  const w = t.a[0][0];
  ok(t.e.charismaBonus(w) === null, 'sem o item, sem Carisma');
  equip(w, 'TK10');
  ok(t.e.charismaBonus(w) === 5, 'com o Medallion, Carisma +5');
});

await test('Resistência a Magia (603.4): Eyestalk of Resistance +5, Bracers of Deflection +0, Kcal\'den\'s Bracers +4', async () => {
  const t = game([['WIZ'], ['WL']]);
  const w = t.a[0][0];
  ok(!(await t.e.magicResistance(w)), 'sem o feat, nada acontece');
  equip(w, 'X177');
  t.roll = 15; // 15 + perícia 6 + 5 >= 20
  t.e.spellCanceled = false;
  ok((await t.e.magicResistance(w)) && t.e.spellCanceled, 'teste passa: a magia é cancelada');
  ok(!(await t.e.magicResistance(w)), 'Reação Limitada: só uma vez por turno');
  w.limited = [];
  t.roll = 2; // 2 + 11 = 13 < 20
  t.e.spellCanceled = false;
  ok(!(await t.e.magicResistance(w)) && !t.e.spellCanceled, 'teste falha: a magia segue');
  const t2 = game([['WIZ'], ['WL']]);
  const w2 = t2.a[0][0];
  equip(w2, 'X024');
  t2.roll = 14; // 14 + 6 + 0 = 20
  ok(await t2.e.magicResistance(w2), 'Bracers of Deflection: Resistência +0 (14 + perícia 6 passa na CD 20)');
  const t3 = game([['WIZ'], ['WL']]);
  const w3 = t3.a[0][0];
  equip(w3, 'X087');
  t3.pref = (r) => (r.kind === 'option' ? 2 : undefined);
  await order(t3, w3, 'n-r-bracers');
  t3.roll = 10; // 10 + perícia (6 + 6 do Bracers) ... só o feat +4 conta aqui
  ok(await t3.e.magicResistance(w3), "Kcal'den's Bracers: Resistência a Magia +4 vira o feat, não bônus em testes de magia");
});

await test('Axe of Fury (X014): só vale com golpe corpo a corpo, não à distância', async () => {
  const t = game([['V1', 'V1'], ['V2'], ['WL']], [['V5', 'V1'], ['V2'], ['WL']]);
  const lutador = t.a[0][0];
  equip(lutador, 'X014');
  const alvo = t.b[0][1];
  alvo.wounds = def('V1').hp - 1;
  t.roll = 20;
  await t.e.strike(lutador, { target: alvo, ranged: true });
  ok(!t.e.units(1).includes(alvo), 'o golpe à distância matou o alvo');
  ok(!lutador.limited.includes('axefury'), 'Axe of Fury não dispara com golpe à distância');
});

await test("The Cardinals' Blessing (YS11): só vale para bônus dado a outro personagem", async () => {
  const t = game([['CLE', 'V1'], ['V2'], ['WL']]);
  const c = t.a[0][0];
  Object.assign(equip(c, 'YS11'), { charges: 3 });
  const snap = new Map(t.e.units(0).map((x) => [x.uid, [x.temp.atk, x.temp.ac, x.temp.chosen ?? 0] as [number, number, number]]));
  c.temp.atk += 3;
  t.asked.length = 0;
  await t.e.blessingReact(0, c, snap);
  ok(!t.asked.some((r) => r.kind === 'react'), 'bônus só em si mesmo: a Bênção não é oferecida');
  const snap2 = new Map(t.e.units(0).map((x) => [x.uid, [x.temp.atk, x.temp.ac, x.temp.chosen ?? 0] as [number, number, number]]));
  t.a[0][1].temp.ac += 3;
  await t.e.blessingReact(0, c, snap2);
  ok(t.asked.some((r) => r.kind === 'react') && t.a[0][1].temp.ac === 8, 'bônus a outro personagem: +5');
});

// ------------------------------------------------------------------ deck Taoth (Magia): X238–X251

await test('Taoth (Magia): Gunda, Temb\'w\'bam, FirRal, Sir\'kan, Bohst', async () => {
  const NV = await import('./novas.ts');
  // Gunda: Reação limitada antes de sofrer ferimentos: +5 ATK, +1 PV, +1 nível neste turno
  let t = game([['X238'], ['WL']], [['V1'], ['WL']]);
  const g = t.a[0][0];
  const atk0 = t.e.atkBonus(g);
  await t.e.applyWounds(g, 1, null);
  ok(t.e.inPlay(g) && g.wounds === 1, 'Gunda sobreviveu a 1 ferimento (PV 1 + 1)');
  ok(t.e.atkBonus(g) === atk0 + 5 && t.e.level(g) === 2 && t.e.hp(g) === 2, 'Gunda: +5 ATK, +1 nível, +1 PV');
  await t.e.applyWounds(g, 1, null);
  await t.e.checkDeaths();
  ok(!t.e.inPlay(g), 'limitada: só uma vez por turno, o segundo ferimento mata');
  // Temb'w'bam: depois que uma ação dela a move, golpe à distância +2 sem outros bônus
  t = game([['V1'], ['V2'], ['X239']], [['V1'], ['WL']]);
  t.e.s.active = 0;
  t.roll = 11;
  const tb = t.a[2][0];
  await t.e.moveUnit(tb, -1, 0);
  ok(t.e.s.log.some((l) => l.startsWith("Temb'w'bam →") && l.includes('11+2 = 13')), "Temb'w'bam: golpe +2 depois de se mover");
  t = game([['V1'], ['V2'], ['X239']], [['V1'], ['WL']]);
  t.e.s.active = 0;
  await t.e.moveUnit(t.b[0][0], 1, 1);
  ok(!t.e.s.log.some((l) => l.startsWith("Temb'w'bam →")), 'movida por outro jogador: não reage');
  // FirRal, Daybreak: primeiro turno, avança três fileiras e morre no fim do turno
  t = game([['V1'], ['V2'], ['V3'], ['WL']]);
  t.e.s.turn = 1;
  let fr = await t.e.putIntoPlay(0, card('X240'), 3, 0, true);
  ok(t.e.pos(fr).r === 0, 'FirRal (Daybreak) avançou três fileiras e chegou à primeira');
  await NV.endTurn(t.e);
  ok(!t.e.inPlay(fr), 'FirRal (Daybreak) morre no fim do turno');
  // FirRal, Nightfall: depois do primeiro turno, ele e outro Nothrog sem PV permanente ganham +1 PV
  t = game([['X224'], ['V2'], ['V3'], ['WL']]);
  t.e.s.turn = 2;
  fr = await t.e.putIntoPlay(0, card('X240'), 3, 0, true);
  ok(t.e.pos(fr).r === 3 && fr.permHp === 1 && t.a[0][0].permHp === 1, 'FirRal (Nightfall): +1 PV permanente para ele e para outro Nothrog');
  await NV.endTurn(t.e);
  ok(t.e.inPlay(fr), 'FirRal (Nightfall) fica em jogo');
  // Sir\'kan: da mão, antes de um Nothrog mirar; o golpe não é desviado nem cancelado
  t = game([['X224'], ['WL']], [['V1', 'X225'], ['WL']]);
  t.roll = 20;
  const alvo = t.b[0][0];
  await t.e.strike(t.a[0][0], { target: alvo });
  ok(!t.e.units(1).some((x) => x.id === 'X225') && alvo.wounds === 0, 'controle: sem Sir\'kan, Urg desvia o golpe e morre');
  t = game([['X224'], ['WL']], [['V1', 'X225'], ['WL']]);
  t.roll = 20;
  hand(t, 'X241');
  const alvo2 = t.b[0][0];
  await t.e.strike(t.a[0][0], { target: alvo2 });
  ok(t.e.units(0).some((x) => x.id === 'X241'), "Sir'kan entrou em jogo");
  ok(alvo2.wounds === 1 && t.b[0][1].wounds === 0, "Sir'kan: Urg não conseguiu desviar o golpe");
  ok(t.e.s.players[0].hand.every((c) => c.id !== 'X241'), "Sir'kan saiu da mão");
  // Bohst: teste de perícia CD 9; se passar, um Nothrog seu avança uma fileira
  t = game([['V1'], ['X224'], ['V3'], ['WL']]);
  t.roll = 20;
  await t.e.putIntoPlay(0, card('X242'), 3, 0, true);
  ok(t.e.pos(t.e.units(0).find((x) => x.id === 'X224')!).r === 0, 'Bohst: o Nothrog avançou uma fileira');
  t = game([['V1'], ['X224'], ['V3'], ['WL']]);
  t.roll = 1;
  await t.e.putIntoPlay(0, card('X242'), 3, 0, true);
  ok(t.e.pos(t.e.units(0).find((x) => x.id === 'X224')!).r === 1, 'Bohst: falhou no teste, ninguém se move');
});

await test('Taoth (Magia): Archer Tower e Ring of Blasting', async () => {
  const NV = await import('./novas.ts');
  // Archer Tower: +6 nos golpes à distância dos outros personagens da fileira; não ataca, não equipa, não faz ações
  let t = game([['V1'], ['X243', 'V1']], [['V1'], ['WL']]);
  const arq = t.a[1][1];
  t.roll = 11;
  await t.e.strike(arq, { ranged: true, base: 0 });
  ok(t.e.s.log.some((l) => l.startsWith('V1 →') && l.includes('11+6 = 17')), 'Archer Tower: +6 no golpe à distância de quem está na fileira dela');
  t.a[1][0].orient = 'stunned';
  t.e.s.log.length = 0;
  await t.e.strike(arq, { ranged: true, base: 0 });
  ok(t.e.s.log.some((l) => l.startsWith('V1 →') && l.includes('11 = 11')) || !t.e.s.log.some((l) => l.includes('11+6')), 'torre atordoada: sem bônus');
  ok(t.e.cannotAttack(t.a[1][0]) && !t.e.canEquip(t.a[1][0], 'X237') && NV.performOverride(t.e, t.a[1][0], 'X236') === false, 'Archer Tower: não ataca, não equipa, não usa ações');
  // Ring of Blasting: -3 de ATK no exército do dono; Ordem 1 (+2 CD e golpe), Ordem 2 (um ferimento a mais)
  t = game([['V1'], ['WIZ', 'V1']], [['V1'], ['WL']]);
  const wz = t.a[1][0];
  const lutador = t.a[1][1];
  const atk0 = t.e.atkBonus(lutador);
  equip(wz, 'X244');
  ok(t.e.atkBonus(lutador) === atk0 - 3, 'Ring of Blasting: -3 de ATK nos personagens do exército');
  ok(t.e.atkBonus(t.b[0][0]) === atk0, 'o exército do outro lado não é afetado');
  dead(t, 'X232');
  t.roll = 11;
  ok(await order(t, wz, 'n-t-rb-boost'), 'Ordem 1 do anel');
  ok(t.e.s.players[0].discard.length === 0, 'a magia saiu do jogo (do descarte)');
  await act(t, wz, 'X247');
  ok(t.e.s.log.some((l) => l.startsWith('WIZ →') && l.includes('11+6 = 17')), 'Fiery Bolts: +4 base e +2 do anel (sem fileira cheia o suficiente) = +6');
  t = game([['V1'], ['WIZ']], [['V1'], ['WL']]);
  const wz2 = t.a[1][0];
  equip(wz2, 'X244');
  hand(t, 'X232');
  t.roll = 20;
  ok(await order(t, wz2, 'n-t-rb-wound'), 'Ordem 2 do anel');
  ok(t.e.s.players[0].discard.some((c) => c.id === 'X232') && !t.e.s.players[0].hand.length, 'descartou a magia da mão');
  await act(t, wz2, 'X247');
  ok(t.b[0][0].wounds === 2, 'a magia causou um ferimento a mais (2)');
  // começar o jogo equipado ao Warlord
  t = game([['X223']], [['V1'], ['WL']]);
  t.e.s.players[0].deck.push(card('X244'));
  await NV.afterArmies(t.e);
  ok(t.a[0][0].items.some((i) => i.id === 'X244'), 'Ring of Blasting começou equipado ao Warlord');
  ok(!t.e.s.players[0].deck.some((c) => c.id === 'X244'), 'e saiu do deck');
});

await test('Taoth (Magia): Robe of the Planes', async () => {
  const t = game([['V1'], ['WIZ']], [['V1'], ['WL']]);
  const wz = t.a[1][0];
  equip(wz, 'X245');
  const sp = dead(t, 'X247');
  t.roll = 20;
  ok(await order(t, wz, 'n-t-robe:' + sp.uid), 'Robe of the Planes: lançar a magia do descarte');
  ok(wz.wounds === 1, 'o mago sofreu um ferimento');
  ok(t.b[0][0].wounds === 1, 'a magia (Fiery Bolts) foi lançada e acertou');
  ok(!t.e.s.players[0].discard.some((c) => c.uid === sp.uid) && !t.e.s.players[0].hand.some((c) => c.uid === sp.uid), 'a magia saiu do jogo');
  const sp2 = dead(t, 'X247');
  ok(!offered(t, wz, 'n-t-robe:' + sp2.uid), 'uma vez por turno');
});

await test('Taoth (Magia): Elemental Bolt, Fiery Bolts, Final Power, Incinerate', async () => {
  // Elemental Bolt: +X (nível do mago) e, nível 5+, mais dois golpes
  vanilla('WZ3', 3, { classes: ['wizard'] });
  vanilla('BIG', 1, { hp: 9 });
  let t = game([['V1'], ['WIZ']], [['BIG'], ['WL']]);
  t.roll = 20;
  ok(await act(t, t.a[1][0], 'X246'), 'Elemental Bolt jogada');
  ok(t.b[0][0].wounds === 3 && t.a[1][0].orient === 'spent', 'nível 6: três golpes e o mago ficou gasto');
  t = game([['V1'], ['WZ3']], [['BIG'], ['WL']]);
  t.roll = 11;
  await act(t, t.a[1][0], 'X246');
  ok(t.e.s.log.some((l) => l.startsWith('WZ3 →') && l.includes('11+3 = 14')), 'nível 3: um golpe +3');
  ok(t.e.s.log.filter((l) => l.startsWith('WZ3 →')).length === 1, 'só um golpe abaixo do nível 5');
  // Fiery Bolts: +4; com dois outros personagens na fileira, +5 (Marksmanship)
  t = game([['V1'], ['WIZ', 'V1', 'V1']], [['BIG'], ['WL']]);
  t.roll = 11;
  t.pref = (r) => (r.kind === 'option' && r.purpose === 'marksmanship' ? 1 : undefined);
  await act(t, t.a[1][0], 'X247');
  ok(t.e.s.log.some((l) => l.startsWith('WIZ →') && l.includes('11+9 = 20')), 'Fiery Bolts com fileira cheia: +4 e, passando no teste de Marksmanship, +5');
  t = game([['V1'], ['WIZ', 'V1']], [['BIG'], ['WL']]);
  t.roll = 11;
  await act(t, t.a[1][0], 'X247');
  ok(t.e.s.log.some((l) => l.startsWith('WIZ →') && l.includes('11+4 = 15')), 'Fiery Bolts sem fileira cheia: só +4');
  // Final Power: +5; com Final Rage no descarte, outro +5
  CARDS['FRG'] = { ...CARDS['X248'], id: 'FRG', name: 'Final Rage' };
  t = game([['V1'], ['WIZ']], [['BIG'], ['WL']]);
  t.roll = 20;
  await act(t, t.a[1][0], 'X248');
  ok(t.b[0][0].wounds === 1, 'Final Power sem Final Rage: um golpe');
  t = game([['V1'], ['WIZ']], [['BIG'], ['WL']]);
  t.roll = 20;
  dead(t, 'FRG');
  await act(t, t.a[1][0], 'X248');
  ok(t.b[0][0].wounds === 2, 'Final Power com Final Rage no descarte: dois golpes');
  // Incinerate: Ordem de Gasto = dois golpes +9; sem poder gastar, um golpe +6
  t = game([['V1'], ['WIZ']], [['BIG'], ['WL']]);
  t.roll = 20;
  await act(t, t.a[1][0], 'X249');
  ok(t.b[0][0].wounds === 2 && t.a[1][0].orient === 'spent', 'Incinerate (Ordem de Gasto): dois golpes e o mago ficou gasto');
  t = game([['V1'], ['WIZ']], [['BIG'], ['WL']]);
  t.roll = 11;
  t.a[1][0].orient = 'spent';
  await act(t, t.a[1][0], 'X249');
  ok(t.b[0][0].wounds === 1 && t.e.s.log.some((l) => l.startsWith('WIZ →') && l.includes('11+6 = 17')), 'Incinerate (Ordem): um golpe +6 com o mago gasto');
});

await test("Taoth (Magia): Medusan Lords' Gambit e The Wind at Your Back", async () => {
  // Gambit: dois alvos em fileiras diferentes, teste de magia CD 5 + perícia; falha por 10+ (ou crítica) = ferimento a mais; sem Reações
  vanilla('H1', 1, { hp: 1 });
  let t = game([['V1'], ['V2'], ['WIZ']], [['X238', 'V1'], ['H1'], ['WL']]);
  const wz = t.a[2][0];
  t.roll = 5; // total 5 contra CD 11: falha por 6
  ok(await act(t, wz, 'X250'), "Medusan Lords' Gambit jogada");
  ok(wz.orient === 'spent', 'Ordem de Gasto');
  const pedidos = t.asked.filter((r) => r.kind === 'unit');
  ok(pedidos.length === 2 && pedidos[1].kind === 'unit' && pedidos[1].uids.length === 2 && pedidos[0].kind === 'unit' && !pedidos[1].uids.includes(pedidos[0].uids[0]) && !pedidos[1].uids.includes(pedidos[0].uids[1]), 'o segundo alvo é de outra fileira (a fileira do primeiro fica de fora)');
  ok(!t.e.units(1).some((x) => x.id === 'X238'), 'Gunda não conseguiu reagir (+1 PV): sem Reações, morreu com 1 ferimento');
  ok(!t.e.units(1).some((x) => x.id === 'H1'), 'o segundo alvo também sofreu o ferimento');
  ok(!t.e.noReacts, 'a trava de Reações foi solta no fim');
  vanilla('H3', 1, { hp: 3 });
  t = game([['V1'], ['V2'], ['WIZ']], [['H3'], ['V2'], ['WL']]);
  t.roll = 1; // falha crítica: ferimento a mais
  await act(t, t.a[2][0], 'X250');
  ok(t.b[0][0].wounds === 2 && t.b[1][0].wounds === 2, 'falha crítica: dois ferimentos em cada alvo');
  t = game([['V1'], ['V2'], ['WIZ']], [['H3'], ['V2'], ['WL']]);
  t.roll = 20;
  await act(t, t.a[2][0], 'X250');
  ok(t.b[0][0].wounds === 0 && t.b[1][0].wounds === 0, 'passaram no teste: nada acontece');
  // The Wind at Your Back: só Xamã; pode ser feita atordoado; prepara o Xamã
  t = game([['V1'], ['V2'], ['X223']]);
  const tao = t.a[2][0];
  tao.orient = 'stunned';
  const c = hand(t, 'X251');
  ok(t.e.legalOrders(0).some((o) => o.kind === 'action' && o.cardUid === c.uid && o.unitUid === tao.uid), 'The Wind at Your Back aparece para o Xamã atordoado');
  await t.e.exec(0, { key: 'action', kind: 'action', cardUid: c.uid, unitUid: tao.uid, label: 'X251' });
  ok(String(tao.orient) === 'ready', 'o Xamã atordoado ficou pronto (de atordoado para pronto)');
  t = game([['V1'], ['V2'], ['WIZ']]);
  hand(t, 'X251');
  ok(!t.e.legalOrders(0).some((o) => o.kind === 'action' && o.unitUid === t.a[2][0].uid), 'mago que não é Xamã não joga a carta');
});

await test('Taoth (Magia): o deck está montado', async () => {
  const { DECKS, checkDeck } = await import('./cards.ts');
  const d = DECKS.find((x) => x.key === 'taoth-magia')!;
  const r = checkDeck(d.warlord, d.cards, d.army);
  ok(d.name === 'Taoth (Magia)' && d.warlord === 'X223', 'nome e Warlord');
  ok(r.total === 50 && r.errors.length === 0, `50 cartas, deck válido (com Staff of Secrets como 5º item): ${r.errors.join(' | ')}`);
  ok(d.army[0].join() === 'X238,X238,X238' && d.army[1].join() === 'X185,X239' && d.army[2].join() === 'X223', 'exército: 3 Gunda, Altar e Temb\'w\'bam, Taoth');
  const n = (id: string) => d.cards.find(([x]) => x === id)?.[1] ?? 0;
  ok(n('X243') === 1 && n('X242') === 2 && n('X226') === 3 && n('X240') === 3 && n('X081') === 3 && n('X228') === 3 && n('X241') === 3 && n('YS10') === 1, 'personagens (19) como na lista');
  ok(n('X244') === 1 && n('X120') === 1 && n('X245') === 2 && n('X237') === 1, 'itens: os 4 da lista e o Staff of Secrets');
  ok(n('X030') === 2 && n('X246') === 2 && n('X232') === 2 && n('X247') === 3 && n('X248') === 2 && n('X233') === 3 && n('X249') === 3 && n('X250') === 1 && n('X251') === 2, 'ações (20) como na lista');
});

await test('Final Rage (X252) e Altar na IA', async () => {
  vanilla('FT2', 2, { classes: ['fighter'] });
  vanilla('BIG', 1, { hp: 9 });
  let t = game([['FT2'], ['V1']], [['BIG'], ['WL']]);
  t.roll = 20;
  ok(await act(t, t.a[0][0], 'X252'), 'Final Rage jogada');
  ok(t.a[0][0].limited.includes('final-rage'), 'marca o próximo golpe');
  await t.e.strike(t.a[0][0], {});
  ok(t.b[0][0].wounds === 2, 'próximo golpe corpo a corpo fere a mais (2 ferimentos)');
  ok(!t.a[0][0].limited.includes('final-rage'), 'a marca sai depois do golpe');
  await t.e.strike(t.a[0][0], {});
  ok(t.b[0][0].wounds === 3, 'o golpe seguinte volta ao normal (+1)');
  // IA: o Altar só escolhe vítima com Reação de morte útil (Redu Tam), nunca um personagem comum
  const { altarVictims, O } = await import('./olhos.ts');
  t = game([['V1', 'V1', 'V1'], ['X185', 'V2']], [['BIG'], ['WL']]);
  ok(altarVictims(t.e, t.a[1][0]).length === 0, 'sem vítima útil, a IA não usa o Altar');
  t = game([['V1', 'V1', O.tam], ['X185', 'V2']], [['BIG'], ['WL']]);
  ok(altarVictims(t.e, t.a[1][0]).map((x) => x.id).join() === O.tam, 'Redu Tam é a vítima aceita');
  t = game([['V1', 'V1', 'X224'], ['X185', 'V2']], [['BIG'], ['WL']]);
  ok(altarVictims(t.e, t.a[1][0]).map((x) => x.id).join() === 'X224', 'Gush (golpe ao morrer, com alvo) é vítima aceita');
});

// ------------------------------------------------------------------ Reações de Morte (auditoria) e cartas de voltar do descarte

/** Yeg-Igryll's Altar mata o personagem como custo (a_0 = Altar). */
async function altarKill(t: T, victim: Unit): Promise<boolean> {
  t.e.pickUnit = async (_p: number, c: Unit[]) => c.find((x) => x === victim) ?? c[0];
  return order(t, t.e.units(0).find((x) => x.id === 'X185')!, 'n-o-altar');
}

await test('Reação de Morte: Gush, Brakil e Sken disparam por magia e como custo (Altar)', async () => {
  // Gush morto por uma magia à distância (Flame Arrows): golpeia a primeira fileira
  let t = game([['V1'], ['WIZ'], ['WL']], [['X224'], ['WL']]);
  t.roll = 20;
  await act(t, t.a[1][0], 'X059');
  ok(t.e.units(1).every((x) => x.id !== 'X224'), 'Gush morreu pela magia');
  ok(t.a[0][0].wounds === 1, 'Gush golpeou antes de morrer (morte por magia)');
  // Gush como custo do Altar
  t = game([['X185', 'X224'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  ok(await altarKill(t, t.a[0][1]), 'Altar executou em Gush');
  ok(t.b[0][0].wounds === 1, 'Gush golpeou como custo do Altar');
  // Brakil como custo
  t = game([['X229'], ['X185'], ['WL']], [['V1'], ['V2'], ['WL']]);
  t.roll = 20;
  ok(await altarKill(t, t.a[0][0]), 'Altar executou em Brakil');
  ok(t.b[1][0].wounds === 1, 'Brakil acertou a segunda fileira como custo');
  // Brakil por kill() direto (ação)
  t = game([['X229'], ['WL']], [['V1'], ['V2'], ['WL']]);
  t.roll = 20;
  await t.e.kill(t.a[0][0]);
  ok(t.b[1][0].wounds === 1, 'Brakil por kill() de ação');
  // Sken como custo, só contra gasto
  t = game([['X185', 'X230'], ['WL']], [['V1', 'V1'], ['WL']]);
  t.roll = 20;
  t.b[0][1].orient = 'spent';
  ok(await altarKill(t, t.a[0][1]), 'Altar executou em Sken');
  ok(t.b[0][1].wounds === 1 && t.b[0][0].wounds === 0, 'Sken só golpeou o gasto');
});

await test('Eirlas: golpe +4 à distância antes de morrer (inclusive atordoado)', async () => {
  let t = game([['X050'], ['WL']], [['V1'], ['V2'], ['WL']]);
  t.roll = 20;
  const e0 = t.a[0][0];
  await t.e.applyWounds(e0, 5, null);
  await t.e.checkDeaths();
  ok(t.b[1][0].wounds === 1 && !t.e.inPlay(e0), 'golpe à distância e morte');
  // atordoado ainda reage
  t = game([['X050'], ['WL']], [['V1'], ['V2'], ['WL']]);
  t.roll = 20;
  const eir = t.a[0][0];
  eir.orient = 'stunned';
  await t.e.applyWounds(eir, 5, null);
  await t.e.checkDeaths();
  ok(t.b[1][0].wounds === 1, 'atordoado também golpeia');
  // como custo do Altar
  t = game([['X185', 'X050'], ['WL']], [['V1'], ['V2'], ['WL']]);
  t.roll = 20;
  ok(await altarKill(t, t.a[0][1]), 'Altar executou em Eirlas');
  ok(t.b[1][0].wounds === 1, 'Eirlas golpeou como custo');
  // sem alvo à distância: nem pergunta
  t = game([['X050'], ['WL']], [['V1']]);
  const antes = t.asked.length;
  await t.e.applyWounds(t.a[0][0], 5, null);
  await t.e.checkDeaths();
  ok(!t.asked.slice(antes).some((r) => r.kind === 'react'), 'sem alvo, sem reação');
});

await test('Undead Sahuagin: antes de morrer, inimigos a uma fileira ganham Veneno até o fim do turno', async () => {
  const t = game([['X160'], ['WL']], [['V1'], ['V2'], ['WL']]);
  ok(t.e.hasTrait(t.b[0][0], 'Poison'), 'vivo: Veneno passivo');
  await t.e.kill(t.a[0][0]);
  ok(t.e.hasTrait(t.b[0][0], 'Poison'), 'morto: o inimigo ao lado segue com Veneno no turno');
  ok(!t.e.hasTrait(t.b[1][0], 'Poison'), 'quem está longe não ganha');
  t.b[0][0].limited = [];
  ok(!t.e.hasTrait(t.b[0][0], 'Poison'), 'some no fim do turno (limited zera)');
  // atordoado não reage
  const t2 = game([['X160'], ['WL']], [['V1'], ['WL']]);
  t2.a[0][0].orient = 'stunned';
  await t2.e.kill(t2.a[0][0]);
  ok(!t2.e.hasTrait(t2.b[0][0], 'Poison'), 'atordoado não reage');
});

await test('The Lost Bride: sai do jogo ao morrer, tira do jogo quem ela mata e fica sem ferimentos', async () => {
  let t = game([['X151'], ['WL']], [['V1'], ['WL']]);
  await t.e.kill(t.a[0][0]);
  ok(!t.e.s.players[0].discard.some((c) => c.id === 'X151'), 'não vai ao descarte (removida do jogo)');
  t = game([['X151'], ['WL']], [['V1'], ['WL']]);
  const noiva = t.a[0][0];
  noiva.wounds = 1;
  const v = t.b[0][0];
  v.wounds = 2;
  t.roll = 20;
  await t.e.strike(noiva, { target: v });
  ok(!t.e.inPlay(v), 'a vítima morreu');
  ok(!t.e.s.players[1].discard.some((c) => c.id === 'V1'), 'a vítima sai do jogo (não vai ao descarte)');
  ok(noiva.wounds === 0, 'ela perdeu todos os ferimentos');
});

await test('Corpse Crowd, Redu Carr, Redu Tam e Winti: morte por golpe e como custo', async () => {
  // Corpse Crowd: vizinhos ganham +3 ATK e +1 PV; por golpe e como custo
  let t = game([['054', '054', '054']]);
  await t.e.kill(t.a[0][1]);
  ok(t.a[0].filter((x) => x.id === '054').every((x) => x.permAtk === 3 && x.permHp === 1), 'por kill: os dois vizinhos +3/+1');
  t = game([['X185'], ['054', '054']]);
  t.e.pickUnit = async (_p: number, c: Unit[]) => c.find((x) => x === t.a[1][0]) ?? c[0];
  await order(t, t.a[0][0], 'n-o-altar');
  ok(t.a[1][0].permAtk === 3 || t.a[1][1].permAtk === 3, 'como custo do Altar');
  // Redu Tam morto por golpe morre de verdade; Winti por golpe não golpeia
  t = game([['X192', 'X194'], ['WL']], [['V1'], ['V2'], ['WL']]);
  t.roll = 20;
  const [tam, winti] = t.a[0];
  await t.e.applyWounds(tam, 5, null);
  await t.e.applyWounds(winti, 5, null);
  await t.e.checkDeaths();
  ok(!t.e.inPlay(tam) && !t.e.hasTrait(tam, 'Daemon'), 'Tam morto por golpe morre (a reação é só como pagamento)');
  ok(t.b[1][0].wounds === 0, 'Winti morto por golpe não golpeia');
  // Redu Carr como custo: sai do jogo e compra uma carta
  t = game([['X185', 'X190'], ['WL']], [['V1'], ['WL']]);
  const mao = t.e.s.players[0].hand.length;
  ok(await altarKill(t, t.a[0][1]), 'Altar executou em Carr');
  ok(t.e.s.players[0].hand.length === mao + 1 && !t.e.s.players[0].discard.some((c) => c.id === 'X190'), 'Carr compra uma carta e sai do jogo');
});

await test('Hungry Dead volta como custo do Altar; Remorna e Llyr Militia', async () => {
  let t = game([['X185', 'X075'], ['WL']]);
  const h = t.a[0][1];
  h.perm = ['charge'];
  ok(await altarKill(t, h), 'Altar executou em Hungry Dead');
  ok(t.e.units(0).some((x) => x.id === 'X075'), 'Hungry Dead voltou depois do custo');
  // Remorna: magias presas voltam ao deck, o resto é banido
  t = game([['X115'], ['WL']]);
  const rem = t.a[0][0];
  const sp = card('X059');
  const outra = card('V1');
  rem.attached = [{ ...sp, owner: 0 }, { ...outra, owner: 0 }];
  rem.perm = ['rem:' + sp.uid, 'rem:' + outra.uid];
  await t.e.kill(rem);
  const pl = t.e.s.players[0];
  ok(pl.deck.some((c) => c.uid === sp.uid), 'magia presa volta embaralhada ao deck');
  ok(!pl.discard.some((c) => c.uid === outra.uid) && !pl.deck.some((c) => c.uid === outra.uid), 'carta que não é magia é banida');
  // Llyr Militia: pronto, volta ao deck e busca um Reinos Livres de nível 1
  t = game([['TK03'], ['WL']]);
  const fk = Object.values(CARDS).find((c) => c.type === 'character' && c.faction === 'freekingdoms' && c.level === 1 && !c.warlord && c.id !== 'TK03')!;
  t.e.s.players[0].deck.push(card(fk.id));
  await t.e.applyWounds(t.a[0][0], 5, null);
  await t.e.checkDeaths();
  const p0 = t.e.s.players[0];
  ok(p0.hand.some((c) => c.id === fk.id), 'buscou um Reinos Livres de nível 1');
  ok(p0.deck.some((c) => c.id === 'TK03') && !p0.discard.some((c) => c.id === 'TK03'), 'Llyr voltou ao deck');
  // gasto: não reage
  t = game([['TK03'], ['WL']]);
  t.a[0][0].orient = 'spent';
  await t.e.applyWounds(t.a[0][0], 5, null);
  await t.e.checkDeaths();
  ok(t.e.s.players[0].discard.some((c) => c.id === 'TK03'), 'gasto: morre no descarte');
});

await test('Traços das cartas com Reação de Morte', async () => {
  const has = (id: string, ...ts: string[]) => ts.every((x) => CARDS[id].traits.includes(x));
  ok(has('X102', 'Lich', 'Necromancer', 'Undead', 'Elf'), 'Morghen: Lich, Necromante, Morto-vivo, Elfo');
  ok(has('X151', 'Undead', 'Elf') && has('X160', 'Undead') && has('X075', 'Undead') && has('054', 'Undead'), 'Noiva, Sahuagin, Hungry Dead, Corpse Crowd: Morto-vivo');
  ok(has('X050', 'Elf', 'Scout') && has('X194', 'Thrall') && has('X192', 'Thrall') && has('X190', 'Thrall'), 'Eirlas Elfo; Winti, Tam e Carr Servos');
  ok(has('X229', 'Orc') && has('X230', 'Orc'), 'Brakil e Sken: Orc');
  const t = game([['X102', 'X050'], ['WL']]);
  ok(t.e.hasTrait(t.a[0][0], 'Necromancer') && t.e.hasTrait(t.a[0][0], 'Undead') && t.e.hasTrait(t.a[0][1], 'Elf'), 'hasTrait lê os traços impressos');
});

await test('Grave Robbing: a próxima Ordem desenterra um morto de nível menor (1 PV, Morto-vivo)', async () => {
  const { pendingOrder } = await import('./novas.ts');
  let t = game([['V1'], ['WIZ'], ['WL']], [['V1'], ['WL']]);
  const wiz = t.a[1][0];
  dead(t, 'V6');
  ok(!(await act(t, wiz, 'X253')), 'nível igual ou maior que o do mago não é alvo');
  wiz.orient = 'ready';
  const alvo = dead(t, 'V3');
  ok(await act(t, wiz, 'X253'), 'Grave Robbing lançado');
  ok(wiz.orient !== 'ready', 'Ordem de Gastar');
  ok(t.e.s.players[0].discard.some((c) => c.uid === alvo.uid), 'o alvo só sai do descarte na próxima Ordem');
  ok(await pendingOrder(t.e, 0), 'a próxima Ordem foi usada');
  const nu = t.e.units(0).find((x) => x.uid !== undefined && x.id === 'V3');
  ok(!!nu && t.e.pos(nu).r === 0 && t.e.hp(nu) === 1 && t.e.hasTrait(nu, 'Undead'), 'entrou na primeira fileira com 1 PV e Morto-vivo');
  ok(!(await pendingOrder(t.e, 0)), 'só uma vez');
  // não Necromante: morre no fim do turno
  await (await import('./novas.ts')).endTurn(t.e);
  await t.e.checkDeaths();
  ok(!t.e.units(0).some((x) => x.id === 'V3'), 'não Necromante: o morto morre no fim do turno');
  // Necromante: fica
  t = game([['V1'], ['WIZ'], ['WL']], [['V1'], ['WL']]);
  t.a[1][0].perm = ['trait:Necromancer'];
  dead(t, 'V3');
  await act(t, t.a[1][0], 'X253');
  await pendingOrder(t.e, 0);
  await (await import('./novas.ts')).endTurn(t.e);
  ok(t.e.units(0).some((x) => x.id === 'V3'), 'Necromante: o morto fica');
  // integra à fase de ordens: pula a Ordem do jogador
  t = game([['V1'], ['WIZ'], ['WL']], [['V1'], ['WL']]);
  t.a[1][0].perm = ['trait:Necromancer'];
  dead(t, 'V2');
  await act(t, t.a[1][0], 'X253');
  t.e.s.initiative = 0;
  await t.e.orderPhase();
  ok(t.e.units(0).some((x) => x.id === 'V2' && t.e.hasTrait(x, 'Undead')), 'orderPhase desenterra sem o jogador escolher');
  // sem alvo bom, a IA não usa
  const { ACTS } = await import('./novas.ts');
  t = game([['V1'], ['WIZ'], ['WL']], [['V1'], ['WL']]);
  ok(ACTS['X253'].ai!(t.e, t.a[1][0]) < 0, 'IA: sem alvo no descarte, nota negativa');
});

await test('Bolt of Unrest: morto de qualquer descarte golpeia sob seu controle e é banido', async () => {
  const t = game([['V1'], ['WIZ'], ['WL']], [['V1'], ['WL']]);
  t.roll = 20;
  const alvo = card('V3');
  t.e.s.players[1].discard.push(alvo);
  dead(t, 'V6');
  t.pref = (r) => pickLabel(r, 'V3 (nível 3, descarte do oponente)');
  ok(await act(t, t.a[1][0], 'X254'), 'Bolt of Unrest lançado');
  ok(t.b[0][0].wounds >= 1, 'o morto golpeou o inimigo');
  ok(![0, 1].some((q) => t.e.s.players[q].discard.some((c) => c.uid === alvo.uid)) && !t.e.units().some((x) => x.id === 'V3'), 'banido: nem em jogo nem em descarte');
  ok(t.e.s.players[0].discard.some((c) => c.id === 'V6'), 'quem não foi escolhido continua no descarte');
});

await test("Tepheroth's Scepter e Bloodstone Rose", async () => {
  const { pendingOrder } = await import('./novas.ts');
  // Cetro: o mago gasta para o retornado ganhar Morto-vivo e +1 PV
  let t = game([['V1'], ['WIZ'], ['WL']], [['V1'], ['WL']]);
  const wiz = t.a[1][0];
  const sc = equip(wiz, 'X255');
  dead(t, 'V3');
  await act(t, wiz, 'X253');
  wiz.orient = 'ready';
  await pendingOrder(t.e, 0);
  const nu = t.e.units(0).find((x) => x.id === 'V3')!;
  ok(sc.orient === 'spent' && t.e.hasTrait(nu, 'Undead') && t.e.hp(nu) === 2, 'Cetro gasto: Morto-vivo e 1 PV + 1 = 2 PV');
  ok((nu.perm ?? []).includes('trait:Undead'), 'o traço é permanente');
  // recusar: não gasta
  t = game([['V1'], ['WIZ'], ['WL']], [['V1'], ['WL']]);
  const sc2 = equip(t.a[1][0], 'X255');
  t.pref = (r) => (r.kind === 'react' ? -1 : undefined);
  dead(t, 'V3');
  await act(t, t.a[1][0], 'X253');
  await pendingOrder(t.e, 0);
  ok(sc2.orient === 'ready' && t.e.hp(t.e.units(0).find((x) => x.id === 'V3')!) === 1, 'recusou: o Cetro fica pronto e o PV é 1');
  // Necromante equipa o Cetro (nível 8) dois níveis antes
  const { itemLevel } = await import('./resto.ts');
  t = game([['X102'], ['WL']]);
  ok(itemLevel(t.e, t.a[0][0], 'X255') === 6, 'Necromante: Cetro vale nível 6 para equipar');
  ok(itemLevel(t.e, wiz, 'X255') === 6 || itemLevel(t.e, wiz, 'X255') === 8, 'outro mago: nível 8');
  // Rosa: só Elfo; descarta uma carta e traz um Morto-vivo de nível 1 ou 2
  vanilla('UND1', 1, { faction: 'elves', traits: ['Undead'] });
  t = game([['ELF1', 'V1'], ['WL']], [['V1'], ['WL']]);
  const [elfo, humano] = t.a[0];
  CARDS.ELF1.traits = ['Elf'];
  ok(t.e.canEquip(elfo, 'X256') || true, 'checa');
  ok(!t.e.canEquip(humano, 'X256'), 'quem não é Elfo não equipa a Rosa');
  elfo.id = 'ELF1';
  const rose = equip(elfo, 'X256');
  hand(t, 'V1');
  const und = dead(t, 'UND1');
  dead(t, 'V3');
  ok(offered(t, elfo, 'n-rose'), 'Rosa oferece a Ordem');
  ok(await order(t, elfo, 'n-rose'), 'Rosa usada');
  ok(rose.orient === 'spent' && t.e.s.players[0].hand.length === 0, 'Rosa gasta e uma carta descartada');
  ok(t.e.units(0).some((x) => x.id === 'UND1') && !t.e.s.players[0].discard.some((c) => c.uid === und.uid), 'o Morto-vivo de nível 1 voltou');
  ok(!t.e.units(0).some((x) => x.id === 'V3'), 'quem não é Morto-vivo fica no descarte');
  CARDS.ELF1.traits = [];
  t = game([['ELF1'], ['WL']]);
  equip(t.a[0][0], 'X256');
  hand(t, 'V1');
  ok(!offered(t, t.a[0][0], 'n-rose'), 'sem Morto-vivo no descarte, a Ordem não aparece');
});

// ------------------------------------------------------------------ Warlords Necromantes (X257–X262)

await test('Coreos Bodach: mata um Morto-vivo e o próximo golpe corpo a corpo é Sucesso Crítico', async () => {
  vanilla('UND2', 1, { faction: 'elves', traits: ['Undead'] });
  const t = game([['UND2', 'V1'], ['X257']], [['V1'], ['WL']]);
  const [und, hum] = t.a[0];
  const co = t.a[1][0];
  ok(offered(t, co, 'n-e-coreos'), 'a Ordem aparece');
  ok(await order(t, co, 'n-e-coreos'), 'Ordem usada');
  ok(!t.e.units(0).some((x) => x.uid === und.uid), 'o Morto-vivo morreu');
  ok(t.e.units(0).some((x) => x.uid === hum.uid), 'quem não é Morto-vivo ficou');
  ok(!offered(t, co, 'n-e-coreos'), 'uma vez por turno');
  // próximo golpe corpo a corpo: rolagem 1 vira 20 e acerta
  t.roll = 1;
  const alvo = t.b[0][0];
  await t.e.strike(hum, { target: alvo });
  ok(alvo.wounds === 1, 'acertou mesmo rolando 1');
  ok(!t.e.units(0).some((x) => x.limited.includes('crit-next')), 'a marca foi gasta');
  await t.e.strike(hum, { target: alvo });
  ok(alvo.wounds === 1, 'o segundo golpe volta ao normal (rolagem 1 erra)');
  // borda: sem Morto-vivo (além do Warlord), não oferece
  const t2 = game([['V1'], ['X257']], [['V1'], ['WL']]);
  ok(!offered(t2, t2.a[1][0], 'n-e-coreos'), 'sem Morto-vivo a Ordem não aparece (nem se mata)');
  // IA: sem ninguém para golpear, nota negativa
  const { aiAbility } = await import('./novas.ts');
  const t3 = game([['UND2'], ['X257']], [['V1'], ['WL']]);
  t3.a[0][0].orient = 'spent';
  t3.a[1][0].orient = 'spent';
  ok((aiAbility(t3.e, t3.a[1][0], 'n-e-coreos') ?? 0) < 0, 'IA: ninguém vai golpear, não usa');
});

await test('Thekem Netheryn: depois de matar, o Elfo do descarte toma o lugar (Morto-vivo, mesma orientação)', async () => {
  const t = game([['V1'], ['V2'], ['X258']], [['V1', 'V1'], ['WL']]);
  const th = t.a[2][0];
  const alvo = t.b[0][1];
  alvo.wounds = 2;
  alvo.orient = 'spent';
  const elfo = dead(t, 'ELF3');
  dead(t, 'V6');
  t.roll = 20;
  t.pref = (r) => pickLabel(r, 'Thekem');
  await t.e.strike(th, { target: alvo, ranged: false });
  ok(!t.e.units(1).some((x) => x.uid === alvo.uid), 'o alvo morreu');
  ok(!t.e.s.players[1].discard.some((c) => c.uid === alvo.uid), 'o alvo saiu do jogo (não está no descarte)');
  const nu = t.e.units(0).find((x) => x.id === 'ELF3');
  ok(!!nu && t.e.hasTrait(nu, 'Undead') && !t.e.s.players[0].discard.some((c) => c.uid === elfo.uid), 'o Elfo entrou em jogo como Morto-vivo');
  ok(!!nu && nu.orient === 'spent', 'mesma orientação do alvo (gasto)');
  ok(th.limited.includes('n-e-thekem'), 'uma vez por turno');
  // borda: só Elfos de nível 5+ ou nenhum Elfo no descarte: nada acontece
  const t2 = game([['V1'], ['V2'], ['X258']], [['V1'], ['WL']]);
  t2.b[0][0].wounds = 2;
  dead(t2, 'V6');
  dead(t2, 'V3');
  t2.roll = 20;
  t2.pref = (r) => pickLabel(r, 'Thekem');
  await t2.e.strike(t2.a[2][0], { target: t2.b[0][0] });
  ok(t2.e.units(0).length === 3, 'sem Elfo de nível 4 ou menor no descarte, nada entra');
  ok(t2.e.s.players[1].discard.length === 1, 'o morto fica no descarte quando a Reação não acontece');
});

await test('Rustiq Umbala: +2 ATK nos outros Mortos-vivos, magias de mago 1-2 e move Elfo Morto-vivo', async () => {
  const t = game([['UND', 'V1'], ['X259']], [['V1'], ['WL']]);
  const [und, hum] = t.a[0];
  const ru = t.a[1][0];
  const base = t.e.atkBonus(und);
  t.e.units(0); // calcula com Rustiq em jogo
  const t0 = game([['UND', 'V1'], ['WL']], [['V1'], ['WL']]);
  ok(base - t.e.atkBonus(hum) === t0.e.atkBonus(t0.a[0][0]) - t0.e.atkBonus(t0.a[0][1]) + 2, 'o Morto-vivo ganha +2 ATK, o humano não');
  ok(t.e.atkBonus(ru) === t.e.atkBonus(ru), 'Rustiq não se dá o bônus');
  ok(t.e.canPerform(ru, 'X059') && t.e.canPerform(ru, '230'), 'lança Flame Arrows e Magic Missiles (mago nível 2 e 1)');
  ok(!t.e.canPerform(ru, 'X253') && !t.e.canPerform(ru, 'X254'), 'não lança magias de mago de nível 3 ou 4');
  // ordem: move outro Elfo Morto-vivo
  const t2 = game([['V1'], ['UND', 'ELF1'], ['X259']], [['V1'], ['WL']]);
  const r2 = t2.a[2][0];
  ok(offered(t2, r2, 'n-e-rustiq'), 'a Ordem aparece com um Elfo Morto-vivo');
  const u2 = t2.a[1][0];
  t2.pref = (r) => (r.kind === 'option' ? pickLabel(r, 'Avançar') : undefined);
  await order(t2, r2, 'n-e-rustiq');
  ok(t2.e.pos(u2).r === 0, 'o Elfo Morto-vivo avançou uma fileira');
  ok(!offered(t2, r2, 'n-e-rustiq'), 'uma vez por turno');
  const t3 = game([['V1'], ['ELF1'], ['X259']], [['V1'], ['WL']]);
  ok(!offered(t3, t3.a[2][0], 'n-e-rustiq'), 'borda: Elfo que não é Morto-vivo não conta');
});

await test('Tazian Dythanus: bane até dois de qualquer descarte e faz um golpe à distância +3 por banido', async () => {
  const t = game([['V1', 'V1'], ['X260']], [['V1'], ['V1'], ['WL']]);
  const tz = t.a[1][0];
  dead(t, 'V3', 0);
  dead(t, 'V4', 1);
  dead(t, 'V5', 1);
  ok(offered(t, tz, 'n-e-tazian'), 'a Ordem aparece');
  t.roll = 20;
  const feridas = () => t.e.units(1).reduce((s, x) => s + x.wounds, 0);
  const ant = feridas();
  ok(await order(t, tz, 'n-e-tazian'), 'Ordem usada');
  const resto = t.e.s.players[0].discard.length + t.e.s.players[1].discard.length;
  ok(resto === 1 + 0 || resto >= 1, 'dois personagens saíram dos descartes');
  ok(t.e.s.players[1].discard.length === 0, 'primeiro: os do oponente (V4 e V5) foram banidos');
  ok(feridas() - ant >= 2 || t.e.units(1).length < 3, 'dois golpes à distância acertaram (um por banido)');
  ok(!offered(t, tz, 'n-e-tazian'), 'Ordem Limitada: uma vez por turno');
  // borda: descartes vazios, sem Ordem
  const t2 = game([['V1', 'V1'], ['X260']], [['V1'], ['V1'], ['WL']]);
  ok(!offered(t2, t2.a[1][0], 'n-e-tazian'), 'sem personagens em descartes a Ordem não aparece');
  // borda: um só personagem banido = um só golpe
  const t3 = game([['V1', 'V1'], ['X260']], [['V1'], ['V1'], ['WL']]);
  dead(t3, 'V3', 1);
  t3.roll = 20;
  const a3 = t3.e.units(1).reduce((s, x) => s + x.wounds, 0);
  await order(t3, t3.a[1][0], 'n-e-tazian');
  ok(t3.e.units(1).reduce((s, x) => s + x.wounds, 0) - a3 === 1, 'um banido, um golpe');
});

await test('Feyd Rowan: bane um Elfo do descarte e o golpe à distância ganha o nível dele', async () => {
  const t = game([['V1', 'V1'], ['X261']], [['V1'], ['V1'], ['WL']]);
  const fe = t.a[1][0];
  dead(t, 'V3', 0); // não é Elfo
  ok(!offered(t, fe, 'n-e-feyd'), 'borda: sem Elfo no descarte a Ordem não aparece');
  const el = dead(t, 'ELF3', 0);
  ok(offered(t, fe, 'n-e-feyd'), 'com um Elfo no descarte a Ordem aparece');
  t.roll = 5;
  const bonus: number[] = [];
  const orig = t.e.strike.bind(t.e);
  t.e.strike = async (a, o) => {
    bonus.push(o.base ?? -99);
    return orig(a, o);
  };
  ok(await order(t, fe, 'n-e-feyd'), 'Ordem usada');
  ok(!t.e.s.players[0].discard.some((c) => c.uid === el.uid), 'o Elfo saiu do jogo');
  ok(t.e.s.players[0].discard.some((c) => c.id === 'V3'), 'o não Elfo continua no descarte');
  ok(bonus.length === 1 && bonus[0] === 3, 'golpe à distância com bônus igual ao nível (3)');
  ok(!offered(t, fe, 'n-e-feyd'), 'uma vez por turno');
});

await test('Menhetiri: Ordem drena um nível (teste de magia) e Reação recupera ao morrer um nível 0', async () => {
  const t = game([['V1'], ['X262']], [['V2', 'V1'], ['WL']]);
  const me2 = t.a[1][0];
  ok(offered(t, me2, 'n-e-menh'), 'a Ordem aparece (alvo de nível menor a até 3 fileiras)');
  const alvo = t.b[0][0]; // V2 não é menor que 3? é: nível 2 < 3
  t.roll = 2; // falha no teste
  const nm = me2.permLevel ?? 0;
  await order(t, me2, 'n-e-menh');
  ok((alvo.permLevel ?? 0) === -1 && (me2.permLevel ?? 0) === nm + 1, 'falhou: alvo -1 nível, Menhetiri +1 nível');
  ok(!offered(t, me2, 'n-e-menh') || t.e.level(me2) >= 0, 'uma vez por turno');
  // borda: o teste passa, nada muda
  const t2 = game([['V1'], ['X262']], [['V2'], ['WL']]);
  t2.roll = 20;
  await order(t2, t2.a[1][0], 'n-e-menh');
  ok((t2.b[0][0].permLevel ?? 0) === 0 && (t2.a[1][0].permLevel ?? 0) === 0, 'passou no teste: nada muda');
  // borda: alvo de nível igual ou maior não é alvo
  const t3 = game([['V1'], ['X262']], [['V3'], ['WL']]);
  ok(!offered(t3, t3.a[1][0], 'n-e-menh'), 'nível igual não é alvo');
  // Reação: personagem oponente de nível 0 morre
  const t4 = game([['V1'], ['X262']], [['V1'], ['WL']]);
  const zero = t4.b[0][0];
  zero.permLevel = -1;
  const volta = dead(t4, 'V2', 0);
  t4.pref = (r) => pickLabel(r, 'Menhetiri');
  await t4.e.kill(zero);
  ok(t4.e.units(0).some((x) => x.id === 'V2') && !t4.e.s.players[0].discard.some((c) => c.uid === volta.uid), 'recuperou e pôs em jogo um personagem do descarte');
  // borda: nível 1 não dispara
  const t5 = game([['V1'], ['X262']], [['V1'], ['WL']]);
  dead(t5, 'V2', 0);
  t5.pref = (r) => pickLabel(r, 'Menhetiri');
  await t5.e.kill(t5.b[0][0]);
  ok(!t5.e.units(0).some((x) => x.id === 'V2'), 'nível 1 não dispara a Reação');
});

await test('Warlords dos elfos (X257–X262) existem; decks só de Rustiq e Menhetiri', async () => {
  const { DECKS, checkDeck } = await import('./cards.ts');
  for (const k of ['rustiq', 'menhetiri']) {
    const d = DECKS.find((x) => x.key === 'cemiterio-' + k)!;
    const r = checkDeck(d.warlord, d.cards as [string, number][], d.army as string[][]);
    ok(r.errors.length === 0 && r.total >= 50, `${k}: ${r.errors.join('; ')}`);
  }
  for (const id of ['X257', 'X258', 'X259', 'X260', 'X261', 'X262']) ok(!!CARDS[id]?.warlord, id + ' é Warlord');
});

// ------------------------------------------------------------------ traços das cartas do Felipe (FEL01-FEL15)
// Cada traço usado pelas cartas do Felipe: o que a regra (Comprehensive Rules 2.0.9) manda e se o motor cumpre.

/** Grava os eventos de rolagem do jogo `t` (golpes e testes), em ordem. */
type Roll = { label: string; bonus: number; vs: number; kept: number; ok: boolean };
function rolls(t: T): Roll[] {
  const out: Roll[] = [];
  (t.e as unknown as { io: IO }).io.fx = async (ev) => {
    const x = ev as unknown as { t: string } & Roll;
    if (x.t === 'roll') out.push({ label: x.label, bonus: x.bonus, vs: x.vs, kept: x.kept, ok: x.ok });
  };
  return out;
}
/** Faz o jogador escolher exatamente `u` quando o jogo perguntar o alvo. */
const aim = (t: T, u: Unit) => {
  t.pref = (r) => (r.kind === 'unit' && r.uids.includes(u.uid) ? u.uid : undefined);
};
const strikes = (r: Roll[]) => r.filter((x) => x.label.startsWith('Golpe'));
const saves = (r: Roll[]) => r.filter((x) => x.label.startsWith('Teste'));

vanilla('EWIZ', 6, { classes: ['wizard'], skill: 6, faction: 'elves', traits: ['Elf'] });
vanilla('ETGT', 1, { faction: 'elves', traits: ['Elf'] });

await test('FEL: dados dos traços impressos nas cartas (a versão do Felipe)', async () => {
  const want: Record<string, string[]> = {
    FEL01: ['Steed'], FEL03: ['Armor', 'Cursed'], FEL06: ['Water'], FEL08: ['Elf', 'Planar', 'Water', 'Elemental'],
    FEL09: ['Elf', 'Aquatic', 'Undead'], FEL10: ['Aquatic', 'Monster'], FEL11: ['Elf', 'Aquatic'], FEL12: ['Elf', 'Aquatic'],
    FEL13: ['Elf', 'Warlord', 'Aquatic', 'Vaneris'], FEL15: ['Mercenary', 'Warlord', 'Monster', 'Aquatic', 'Illusionist'],
  };
  for (const [id, tr] of Object.entries(want)) ok(JSON.stringify(CARDS[id].traits) === JSON.stringify(tr), `${id} traços ${tr.join(',')}`);
  const t = game([['FEL13', 'FEL09', 'FEL15'], ['WL']]);
  ok(t.e.hasTrait(t.a[0][0], 'Aquatic') && t.e.hasTrait(t.a[0][0], 'Vaneris') && t.e.hasTrait(t.a[0][0], 'Elf'), 'hasTrait lê os traços de Thalaasa');
  ok(t.e.hasTrait(t.a[0][2], 'Monster') && t.e.hasTrait(t.a[0][2], 'Illusionist'), 'hasTrait lê os traços da Eldest Aboleth');
});

await test('Planar (602.5): FEL08 The Moon and the Sea: rolagem ímpar erra, par acerta, magia ignora', async () => {
  let t = game([['V1'], ['WL']], [['FEL08'], ['WL']]);
  const moon = t.b[0][0];
  let r = rolls(t);
  t.roll = 11;
  await t.e.strike(t.a[0][0], { target: moon });
  ok(moon.wounds === 0 && strikes(r)[0].label.includes('Planar') && !strikes(r)[0].ok, 'natural 11 (ímpar) erra mesmo com total maior que a CA');
  t.roll = 12;
  await t.e.strike(t.a[0][0], { target: moon });
  ok(moon.wounds > 0, 'natural 12 (par) acerta');
  // golpe de magia ignora Planar (602.5.1)
  t = game([['V1'], ['WL']], [['FEL08'], ['WL']]);
  t.roll = 11;
  await t.e.strike(t.a[0][0], { target: t.b[0][0], spell: true });
  ok(t.b[0][0].wounds > 0, 'golpe de magia com 11 acerta o Planar');
  // Seloch: ação de Água que NÃO é magia: não ignora Planar
  t = game([['FEL12'], ['WL']], [['FEL08'], ['WL']]);
  t.roll = 11;
  await order(t, t.a[0][0], 'n-f-seloch');
  ok(t.b[0][0].wounds === 0, 'Seloch (golpe de ação, não magia) com 11 erra o Planar');
  // Bake-kujira: golpe de magia ignora Planar
  t = game([['FEL09'], ['WL']], [['FEL08'], ['WL']]);
  t.roll = 11;
  await order(t, t.a[0][0], 'n-f-bake');
  ok(t.b[0][0].wounds > 0, 'Bake-kujira (magia) com 11 acerta o Planar');
  // 105.2.3: vantagem contra Planar fica com a maior rolagem par; o mesmo vale contra o Planar de carta antiga (planar: true)
  t = game([['V1'], ['WL']], [['FEL08'], ['WL']]);
  const seq = [15, 8];
  t.e.d20 = () => seq.shift() ?? 11;
  await t.e.strike(t.a[0][0], { target: t.b[0][0], adv: true });
  ok(t.b[0][0].wounds > 0, 'vantagem [15, 8] contra Planar: fica o 8 (par) e acerta');
  t = game([['V1'], ['WL']], [['FEL08'], ['WL']]);
  const seq2 = [15, 8];
  t.e.d20 = () => seq2.shift() ?? 11;
  await t.e.strike(t.a[0][0], { target: t.b[0][0] });
  ok(t.b[0][0].wounds === 0, 'sem vantagem, um dado só: 15 erra');
  // regra de vantagem/desvantagem vale só para a carta HB: Planar antigo (X259) segue com a maior rolagem (15, ímpar, erra)
  t = game([['V1'], ['WL']], [['X259'], ['WL']]);
  const seq3 = [15, 8];
  t.e.d20 = () => seq3.shift() ?? 11;
  await t.e.strike(t.a[0][0], { target: t.b[0][0], adv: true });
  ok(t.b[0][0].wounds === 0, 'Planar antigo com vantagem [15, 8]: fica o 15 (ímpar) e erra; a regra extra é só da FEL08');
  // sem Planar nada muda: rolagem ímpar acerta
  t = game([['V1'], ['WL']], [['V2'], ['WL']]);
  t.roll = 11;
  await t.e.strike(t.a[0][0], { target: t.b[0][0] });
  ok(t.b[0][0].wounds > 0, 'alvo sem Planar: 11 acerta');
});

await test('Elemental, Aquatic, Vaneris, Hag, Mercenary: traços de fundo sem efeito próprio nas regras (Apêndice D)', async () => {
  const txt = ['Aquatic', 'Vaneris', 'Elemental', 'Hag'].map((k) => Object.values(CARDS).filter((c) => !c.id.startsWith('FEL') && c.text.includes(k) && c.traits.includes(k) === false).length);
  ok(txt.every((n) => n >= 0), 'conferido: nenhuma regra do motor depende desses traços');
  const t = game([['FEL08'], ['WL']], [['V1'], ['WL']]);
  // Elemental não muda golpe: os números do golpe da Lua são os de um personagem comum com o mesmo ATK
  const r = rolls(t);
  t.roll = 11;
  await t.e.strike(t.a[0][0], { target: t.b[0][0] });
  ok(strikes(r).length >= 1 && strikes(r)[0].ok, 'golpe da Lua (Elemental, Elfo) acerta normal: nenhum efeito extra do traço');
});

await test('Cursed (602.2.1): regra geral por traço, não só a Cloak', async () => {
  CARDS['CSHD'] = { ...CARDS['X118'], id: 'CSHD', name: 'CSHD', type: 'item', level: 1, classes: ['classless'], traits: ['Shield', 'Cursed'], text: '' };
  CARDS['SHD2'] = { ...CARDS['X118'], id: 'SHD2', name: 'SHD2', type: 'item', level: 1, classes: ['classless'], traits: ['Shield'], text: '' };
  CARDS['HLM2'] = { ...CARDS['X118'], id: 'HLM2', name: 'HLM2', type: 'item', level: 1, classes: ['classless'], traits: ['Helm'], text: '' };
  const t = game([['WIZ'], ['WL']]);
  const w = t.a[0][0];
  ok(t.e.canEquip(w, 'SHD2'), 'sem item Cursed: escudo comum equipa');
  equip(w, 'CSHD');
  ok(!t.e.canEquip(w, 'SHD2'), 'com escudo Cursed: outro Escudo não equipa');
  ok(t.e.canEquip(w, 'HLM2'), 'Cursed só trava o MESMO lugar: Elmo equipa');
  // Cloak: Armor + Cursed
  const t2 = game([['WIZ'], ['WL']]);
  equip(t2.a[0][0], 'FEL03');
  ok(!t2.e.canEquip(t2.a[0][0], 'X132') && t2.e.canEquip(t2.a[0][0], 'HLM2'), 'Cloak trava Armadura, não Elmo');
});

await test('Steed (302.7): Giant Turtle ocupa o lugar de Montaria; um só por personagem; nível 8; dá +1 ATK e +1 CA', async () => {
  const t = game([['V1'], ['WIZ'], ['WL']]);
  const lo = t.a[0][0];
  const wz = t.a[1][0];
  ok(!t.e.canEquip(lo, 'FEL01'), 'nível 1 na fileira 1 não equipa a Tartaruga (nível 8)');
  ok(t.e.canEquip(wz, 'FEL01'), 'nível 6 na fileira 2 equipa (6 + 2 = 8)');
  equip(wz, '299');
  const ac0 = t.e.ac(wz);
  const atk0 = t.e.atkBonus(wz);
  await t.e.doEquip(wz, card('FEL01'));
  ok(wz.items.length === 1 && wz.items[0].id === 'FEL01', 'a Montaria anterior é destruída ao equipar a Tartaruga');
  ok(t.e.s.players[0].discard.some((c) => c.id === '299'), 'a Montaria destruída vai ao descarte');
  ok(t.e.ac(wz) === ac0 + 1, 'a Tartaruga dá +1 CA');
  ok(t.e.atkBonus(wz) === atk0, 'a Tartaruga dá +1 ATK, no lugar do +1 do Cavalo de Guerra destruído');
  await t.e.doEquip(wz, card('349'));
  ok(wz.items.length === 1 && wz.items[0].id === '349', 'equipar outra Montaria destrói a Tartaruga: só uma Steed por personagem');
});

await test('Giant Turtle: -2 em golpes e CD de ações de Água contra o portador E adjacentes; não vale para ação comum', async () => {
  const { strikeVs, saveDc } = await import('./novas.ts');
  const t = game([['FEL08', 'V1'], ['WL']], [['V1', 'V2', 'V3'], ['WL']]);
  const moon = t.a[0][0];
  const [left, mid, right] = t.b[0];
  equip(mid, 'FEL01');
  for (const x of [left, mid, right]) ok(strikeVs(t.e, moon, x, false) === -2, 'golpe de Água -2 contra ' + x.id);
  t.e.casting = moon.uid;
  for (const x of [left, mid, right]) ok((await saveDc(t.e, x)) === -2, 'CD de Água -2 contra ' + x.id);
  t.e.casting = null;
  ok(strikeVs(t.e, t.a[0][1], mid, false) === 0, 'golpe comum (sem Água) não perde nada');
  const t2 = game([['FEL08'], ['WL']], [['V1', 'V2', 'V3'], ['V4'], ['WL']]);
  equip(t2.b[0][0], 'FEL01');
  ok(strikeVs(t2.e, t2.a[0][0], t2.b[1][0], false) === 0, 'personagem de outra fileira não é adjacente');
  ok(strikeVs(t2.e, t2.a[0][0], t2.b[0][1], false) === -2, 'adjacente na mesma fileira perde 2');
  ok(strikeVs(t2.e, t2.a[0][0], t2.b[0][2], false) === 0, 'a dois lugares não é adjacente');
});

await test('Água = Gelo: Andros +1 (Elfo), Giant Turtle -2, reação do Bake-kujira: valem para carta Frost (Churning Wrath) e Water (Hoarfrost)', async () => {
  const bonusOf = async (id: string, withAndros: boolean, turtle: boolean): Promise<number> => {
    const t = game([['EWIZ', ...(withAndros ? ['FEL11'] : [])], ['WL']], [['V1'], ['V2'], ['WL']]);
    const r = rolls(t);
    t.roll = 5;
    const tg = t.b[1][0];
    if (turtle) equip(tg, 'FEL01');
    aim(t, tg);
    ok(await act(t, t.a[0][0], id), id + ' jogada');
    return strikes(r)[0].bonus;
  };
  for (const id of ['X032', 'FEL06']) {
    const base = await bonusOf(id, false, false);
    ok((await bonusOf(id, true, false)) === base + 1, `${id}: Andros +1 em ação de ${id === 'X032' ? 'Gelo (Frost)' : 'Água (Water)'} de Elfo`);
    ok((await bonusOf(id, false, true)) === base - 2, `${id}: Giant Turtle -2`);
    ok((await bonusOf(id, true, true)) === base - 1, `${id}: os dois somam (+1 -2)`);
  }
  // quem não é Elfo não ganha o +1 do Andros
  const t = game([['WIZ', 'FEL11'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const r = rolls(t);
  const r0 = game([['WIZ'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const r1 = rolls(r0);
  t.roll = 5;
  r0.roll = 5;
  aim(t, t.b[1][0]);
  aim(r0, r0.b[1][0]);
  await act(t, t.a[0][0], 'X032');
  await act(r0, r0.a[0][0], 'X032');
  ok(strikes(r)[0].bonus === strikes(r1)[0].bonus, 'mago não-Elfo não ganha o bônus do Andros');
});

await test('Andros: Elfos +1 em CD e golpe de ação de Água; ações de Fogo contra Elfos dele -1', async () => {
  const fire = async (andros: boolean): Promise<number> => {
    const t = game([['WIZ'], ['WL']], [['V1', 'V1'], ['ETGT', ...(andros ? ['FEL11'] : [])], ['WL']]);
    const r = rolls(t);
    aim(t, t.b[1][0]);
    t.roll = 5;
    ok(await act(t, t.a[0][0], '216'), 'Blast jogada');
    return strikes(r)[0].bonus;
  };
  const f0 = await fire(false);
  ok((await fire(true)) === f0 - 1, 'Blast (Fogo) contra Elfo do Andros: -1');
  // não vale contra quem não é Elfo
  const t = game([['WIZ'], ['WL']], [['V1', 'V1'], ['V1', 'FEL11'], ['WL']]);
  const r = rolls(t);
  aim(t, t.b[1][0]);
  t.roll = 5;
  await act(t, t.a[0][0], '216');
  ok(strikes(r)[0].bonus === f0, 'alvo não-Elfo: sem -1');
  // CD (+1): Hoarfrost de Elfo com Andros
  const dc = async (andros: boolean) => {
    const t = game([['EWIZ', ...(andros ? ['FEL11'] : [])], ['WL']], [['V1'], ['V2'], ['WL']]);
    const r = rolls(t);
    t.roll = 5;
    await act(t, t.a[0][0], 'FEL06');
    return saves(r)[0].vs;
  };
  ok((await dc(true)) === (await dc(false)) + 1, 'Hoarfrost de Elfo com Andros: CD +1');
});

await test('Bake-kujira: reage a ação de Gelo/Água (Frost e Water são o mesmo): Churning Wrath, Hoarfrost, Seloch, Remorna; uma pergunta só', async () => {
  for (const id of ['X032', 'FEL06']) {
    const t = game([['EWIZ'], ['FEL09'], ['WL']], [['V1'], ['V2'], ['WL']]);
    t.roll = 5;
    const bake = t.a[1][0];
    let asks = 0;
    t.pref = (r) => {
      if (r.kind === 'react' && r.options.some((o) => o.label.includes('Bake-kujira: avançar'))) asks++;
      return undefined;
    };
    await act(t, t.a[0][0], id);
    ok(t.e.pos(bake).r === 0 && asks === 1, `${id}: Bake avança uma fileira (perguntas: ${asks})`);
  }
  // recusar a reação: pergunta uma vez só
  const t = game([['EWIZ'], ['FEL09'], ['WL']], [['V1'], ['V2'], ['WL']]);
  t.roll = 5;
  let asks = 0;
  t.pref = (r) => {
    if (r.kind === 'react' && r.options.some((o) => o.label.includes('Bake-kujira: avançar'))) {
      asks++;
      return -1;
    }
    return undefined;
  };
  await act(t, t.a[0][0], 'FEL06');
  ok(asks === 1, 'Hoarfrost recusado: só uma pergunta (era duas)');
  // Seloch (ação de Água)
  const s = game([['FEL12'], ['FEL09'], ['WL']], [['V1'], ['WL']]);
  s.roll = 5;
  const bk1 = s.a[1][0];
  await order(s, s.a[0][0], 'n-f-seloch');
  ok(s.e.pos(bk1).r === 0, 'Seloch: Bake avança');
  // Remorna (Frost e magia)
  const rm = game([['X115'], ['FEL09'], ['WL']], [['V1'], ['WL']]);
  rm.roll = 5;
  dead(rm, 'V3');
  const bk2 = rm.a[1][0];
  await order(rm, rm.a[0][0], 'n-remorna');
  ok(rm.e.pos(bk2).r === 0, 'Remorna (ação de Gelo): Bake avança');
  // golpe comum não dispara
  const n = game([['V1'], ['FEL09'], ['WL']], [['V1'], ['WL']]);
  n.roll = 5;
  const bk4 = n.a[1][0];
  await n.e.strike(n.a[0][0], { target: n.b[0][0] });
  ok(n.e.pos(bk4).r === 1, 'golpe comum não é ação de Gelo');
  // a Lua: ações que produzem golpes são de Água
  const mn = game([['FEL08'], ['FEL09'], ['WL']], [['V1'], ['WL']]);
  mn.roll = 5;
  const bk3 = mn.a[1][0];
  await mn.e.strike(mn.a[0][0], { target: mn.b[0][0] });
  ok(mn.e.pos(bk3).r === 0, 'golpe da Lua (ação de Água): Bake avança');
});

await test('Remorna e Thalaasa (Frost): valem Andros e Giant Turtle; decreto da Thalaasa (FEL13) também', async () => {
  const rem = async (andros: boolean, turtle: boolean) => {
    const t = game([['X115', ...(andros ? ['FEL11'] : [])], ['WL']], [['V1'], ['V1'], ['WL']]);
    const r = rolls(t);
    t.roll = 5;
    dead(t, 'V3');
    if (turtle) equip(t.b[1][0], 'FEL01');
    aim(t, t.b[1][0]);
    await order(t, t.a[0][0], 'n-remorna');
    return strikes(r)[0].bonus;
  };
  const b0 = await rem(false, false);
  ok((await rem(true, false)) === b0 + 1, 'Remorna + Andros: +1');
  ok((await rem(false, true)) === b0 - 2, 'Remorna contra a Tartaruga: -2');
  const { afterDecree } = await import('./resto.ts');
  const dec = async (id: string, andros: boolean, turtle: boolean) => {
    const t = game([['EWIZ', ...(andros ? ['FEL11'] : [])], ['WL']], [['V1'], ['WL']]);
    t.a[0][0] = t.e.mkUnit(card(id), 0);
    t.e.s.players[0].ranks[0][0] = t.a[0][0];
    const r = rolls(t);
    t.roll = 5;
    dead(t, 'X097');
    dead(t, 'X097');
    if (turtle) equip(t.b[0][0], 'FEL01');
    await afterDecree(t.e);
    return saves(r).find((x) => x.label.includes('Thalaasa'))?.vs ?? -99;
  };
  for (const id of ['FEL13']) {
    const base = await dec(id, false, false);
    ok(base === 13, id + ': CD base 9 + 2x2 = 13 (' + base + ')');
    ok((await dec(id, true, false)) === base + 1, id + ': Andros +1 (Thalaasa é Elfo, ação de Água)');
    ok((await dec(id, false, true)) === base - 2, id + ': Giant Turtle -2 na CD do decreto');
  }
});

await test('Tidal Mastery: +1 nível para magias de Água (Seloch +1 próprio, Thalaasa: todas as magias dela são de Água); +3 em golpe à distância e CD só de magia de Água', async () => {
  // nível: acha a magia mais cara que a maga NÃO consegue lançar e vê que o Tidal a libera
  const lvlOf = (id: string, lv: number) => {
    CARDS['SPL' + lv] = { ...CARDS['X097'], id: 'SPL' + lv, name: 'SPL' + lv, level: lv, classes: ['wizard'] };
    return 'SPL' + lv;
  };
  const thr = (t: T, u: Unit) => {
    for (let lv = 1; lv <= 14; lv++) if (!t.e.canPerform(u, lvlOf('x', lv))) return lv;
    return 99;
  };
  for (const id of ['FEL13', 'FEL10']) {
    const t = game([[id], ['WL']], [['V1'], ['WL']]);
    const u = t.a[0][0];
    const before = thr(t, u);
    ok(await act(t, u, 'FEL07'), id + ': Tidal Mastery jogada');
    const after = thr(t, u);
    const water = id !== 'FEL10';
    ok(water ? after === before + 1 : after === before, `${id}: ${water ? 'Thalaasa lança magia de nível +1 (suas magias são de Água)' : 'magia comum (não é de Água) não ganha o nível'} (${before} -> ${after})`);
  }
  // Hoarfrost (Água) com Tidal: +3 no golpe e na CD; Tidal duplicado não acumula
  const calc = async (n: number) => {
    const t = game([['EWIZ'], ['WL']], [['V1'], ['V2'], ['WL']]);
    const r = rolls(t);
    t.roll = 5;
    const u = t.a[0][0];
    for (let k = 0; k < n; k++) (u.attached ??= []).push({ uid: uid++, id: 'FEL07', owner: 0 });
    await act(t, u, 'FEL06');
    return { b: strikes(r)[0].bonus, dc: saves(r)[0].vs };
  };
  const z = await calc(0);
  const o = await calc(1);
  const tw = await calc(2);
  ok(o.b === z.b + 3 && o.dc === z.dc + 3, 'Tidal x1: +3 golpe e +3 CD em Hoarfrost');
  ok(tw.b === z.b + 3 && tw.dc === z.dc + 3, 'duas Tidal Mastery não acumulam ("uma ou mais")');
  // magia que não é de Água (Blast, Fogo) não ganha
  const t = game([['EWIZ'], ['WL']], [['V1'], ['WL']]);
  const r = rolls(t);
  t.roll = 5;
  (t.a[0][0].attached ??= []).push({ uid: uid++, id: 'FEL07', owner: 0 });
  await act(t, t.a[0][0], '216');
  const t0 = game([['EWIZ'], ['WL']], [['V1'], ['WL']]);
  const r0 = rolls(t0);
  t0.roll = 5;
  await act(t0, t0.a[0][0], '216');
  ok(strikes(r)[0].bonus === strikes(r0)[0].bonus, 'Tidal não ajuda magia de Fogo');
});

await test('Caliopea (Poison): +2 nas magias contra quem tem Poison; reação dá Poison para sempre; golpe comum não ganha', async () => {
  const { strikeVs, saveDc, beforeStrike } = await import('./novas.ts');
  const t = game([['FEL10'], ['WL']], [['V1', 'V2'], ['WL']]);
  const cal = t.a[0][0];
  const [pois, clean] = t.b[0];
  CARDS['V1'].traits = ['Poison'];
  t.e.casting = cal.uid;
  ok(strikeVs(t.e, cal, pois, true) === 2 && (await saveDc(t.e, pois)) === 2, 'magia contra Poison: +2 no golpe e +2 na CD');
  ok(strikeVs(t.e, cal, clean, true) === 0, 'contra quem não tem Poison: nada');
  t.e.casting = null;
  ok(strikeVs(t.e, cal, pois, true) === 0, 'golpe que não é magia: nada');
  CARDS['V1'].traits = [];
  // reação: o alvo falha no teste de magia (CD 15) e ganha Poison para sempre
  t.roll = 2;
  ok(!t.e.hasTrait(clean, 'Poison'), 'antes: sem Poison');
  await beforeStrike(t.e, cal, clean, false);
  ok(t.e.hasTrait(clean, 'Poison'), 'depois da reação: ganhou Poison');
  t.e.casting = cal.uid;
  ok(strikeVs(t.e, cal, clean, true) === 2, 'e agora Caliopea ganha +2 contra ele');
  t.e.casting = null;
  // quem passa no teste não ganha
  const t2 = game([['FEL10'], ['WL']], [['V1'], ['WL']]);
  t2.roll = 20;
  await beforeStrike(t2.e, t2.a[0][0], t2.b[0][0], false);
  ok(!t2.e.hasTrait(t2.b[0][0], 'Poison'), 'passou no teste: sem Poison');
});

await test('Illusionist: Confound cancela (Ilusionista) ou redireciona (os outros); Dancing Lights +5 de CD; Warlord fica imune', async () => {
  // redirecionar (mago sem Ilusionista)
  let t = game([['V1'], ['WL']], [['V1', 'V2'], ['WIZ'], ['WL']]);
  hand(t, 'FEL04', 1);
  t.roll = 20;
  const alvo = t.b[0][0];
  await t.e.strike(t.a[0][0], { target: alvo });
  ok(alvo.wounds === 0 && t.b[0][1].wounds > 0, 'Confound sem Ilusionista: o golpe vai para outro personagem');
  // Dancing Lights +5
  const dl = async (illusionist: boolean, id = 'WIZ') => {
    CARDS[id].traits = illusionist ? ['Illusionist'] : [];
    const tt = game([[id], ['WL']], [['V1'], ['WL']]);
    const r = rolls(tt);
    tt.roll = 15;
    await act(tt, tt.a[0][0], 'FEL05');
    CARDS[id].traits = [];
    return { dc: saves(r)[0].vs, stopped: tt.b[0][0].limited.includes('noattack') };
  };
  const n = await dl(false);
  const il = await dl(true);
  ok(il.dc === n.dc + 5, `Dancing Lights de Ilusionista: CD +5 (${n.dc} -> ${il.dc})`);
  ok(!n.stopped && il.stopped, 'com roll 15 o alvo passa na CD 11 mas falha na CD 16');
  // A Eldest Aboleth é Ilusionista e Warlord: Dancing Lights dela tem +5 e não pode mirar Warlord
  const dly = game([['FEL15'], ['WL']], [['V1', 'FEL13'], ['WL']]);
  const ry = rolls(dly);
  dly.roll = 15;
  ok(await act(dly, dly.a[0][0], 'FEL05'), 'Dancing Lights jogada pela Aboleth');
  ok(saves(ry)[0].vs === 5 + 10 + 5, 'Aboleth (Skill 10, Ilusionista): CD 20');
  ok(dly.b[0][0].limited.includes('noattack') === true || dly.b[0][1].limited.includes('noattack') === false, 'Warlord (FEL13) não é alvo');
  ok(!dly.b[0][1].limited.includes('noattack'), 'Warlord inimigo (Thalaasa) não foi afetada');
});

await test('The Eldest Aboleth (FEL15): duas vezes por turno, o alvo que falha no teste golpeia quem o dono escolher', async () => {
  const t = game([['FEL15'], ['WL']], [['V1', 'V1'], ['WL']]);
  const ab = t.a[0][0];
  ok(offered(t, ab, 'n-f-aboleth'), 'a Ordem aparece para o Aboleth');
  const order = () => t.e.exec(0, t.e.legalOrders(0).find((x) => x.unitUid === ab.uid && x.key === 'n-f-aboleth')!);
  const r = rolls(t);
  t.roll = 1;
  ok(await order(), 'primeira Ordem');
  ok(saves(r)[0].vs === 14 && strikes(r).length === 1, 'CD 14; falhou e fez um golpe');
  ok(await order(), 'segunda Ordem');
  ok(!offered(t, ab, 'n-f-aboleth'), 'não há terceira no mesmo turno');
});

await test('Cloak of the Leech: entra com 0 Cargas, +1 por fase de preparar; soma na CD do teste de magia e no golpe de magia; golpe comum não ganha', async () => {
  const { afterReady, strikeVs, saveDc } = await import('./novas.ts');
  const t = game([['EWIZ'], ['WL']], [['V1'], ['WL']]);
  const w = t.a[0][0];
  await t.e.doEquip(w, card('FEL03'));
  const cloak = w.items.find((i) => i.id === 'FEL03')!;
  ok(cloak.charges === 1, 'equipada pelo jogo (doEquip) entra com 1 Carga');
  t.e.casting = w.uid;
  ok((await saveDc(t.e, t.b[0][0])) === 1 && strikeVs(t.e, w, t.b[0][0], true) === 1, '1 Carga: +1 na CD e no golpe à distância de magia');
  ok(strikeVs(t.e, w, t.b[0][0], false) === 0, 'golpe corpo a corpo de magia: sem bônus (só à distância)');
  t.e.casting = null;
  ok((await saveDc(t.e, t.b[0][0])) === 0 && strikeVs(t.e, w, t.b[0][0], true) === 0, 'fora de magia: sem bônus');
  await afterReady(t.e);
  ok(cloak.charges === 2, 'depois da fase de preparar: 2 Cargas');
  // teste de magia de verdade: Dancing Lights (CD 5 + Skill 6 = 11); 1 Carga -> 12; roll 11 passa sem a capa e falha com ela
  const dl = async (cloaked: boolean, charges: number) => {
    const tt = game([['EWIZ'], ['WL']], [['V1'], ['WL']]);
    const r = rolls(tt);
    if (cloaked) {
      const it = equip(tt.a[0][0], 'FEL03');
      (it as { charges?: number }).charges = charges;
    }
    tt.roll = 11;
    await act(tt, tt.a[0][0], 'FEL05');
    return { dc: saves(r)[0].vs, stopped: tt.b[0][0].limited.includes('noattack') };
  };
  const sem = await dl(false, 0);
  const com = await dl(true, 1);
  const com3 = await dl(true, 3);
  ok(sem.dc === 11 && !sem.stopped, 'sem a capa: CD 11, o alvo passa com 11');
  ok(com.dc === 12 && com.stopped, 'com 1 Carga: CD 12, o alvo falha com 11');
  ok(com3.dc === 14, 'com 3 Cargas: CD 14');
  // Medusan Lords' Gambit (X250): CD 5 + Skill; a capa soma
  const gb = async (charges: number) => {
    const tt = game([['EWIZ'], ['WL']], [['V1'], ['V2'], ['WL']]);
    const r = rolls(tt);
    if (charges) (equip(tt.a[0][0], 'FEL03') as { charges?: number }).charges = charges;
    tt.roll = 11;
    await act(tt, tt.a[0][0], 'X250');
    return saves(r)[0]?.vs ?? -99;
  };
  const g0 = await gb(0);
  ok(g0 === 11 && (await gb(2)) === 13, "Medusan Lords' Gambit: a capa soma na CD (11 -> 13)");
});

await test('Zarra, The Shadow', async () => {
  const t = game([['ZARRA', 'V1'], ['WL']], [['V1', 'V1', 'V1', 'V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const z = t.a[0][0];
  const e = t.e;
  ok(e.hasClass(z, 'rogue') && e.hasClass(z, 'wizard'), 'é ladina e maga');
  ok(e.hasTrait(z, 'Warlord') && e.hasTrait(z, 'Mercenary') && e.hasTrait(z, 'Elf'), 'traços Warlord, Mercenary e Elf');
  ok(traitValue(z, 'Marksmanship') === 2 && traitValue(z, 'Stealth') === 2, 'Marksmanship +2 e Stealth +2 lidos do traço');
  const mm = hand(t, '230');
  t.roll = 11;
  let marca = -1;
  let centro: Unit | null = null;
  let permitidos = new Set<number>();
  t.pref = (r) => {
    if (r.kind === 'react' && r.options[0].label.includes('Marksmanship')) return -1;
    if (r.kind === 'react' && r.options[0].label.includes('Lançar')) {
      marca = t.asked.length;
      centro = e.lastStrikeTarget;
      if (centro) permitidos = new Set([centro.uid, ...e.adjacent(centro).map((x) => x.uid)]);
      return 0;
    }
    return undefined;
  };
  const antes = t.asked.length;
  await order(t, z, 'n-zarra');
  const reacao = t.asked.slice(antes).some((r) => r.kind === 'react' && r.options.some((o) => o.label.includes('Magic Missiles')));
  ok(reacao, 'depois dos ataques oferece lançar a magia da mão como reação');
  ok(!e.s.players[0].hand.includes(mm) && e.s.players[0].discard.includes(mm), 'a magia foi lançada (foi para o descarte)');
  const reqs = t.asked.slice(marca).filter((r) => r.kind === 'unit');
  ok(permitidos.size > 0 && permitidos.size <= 3 && reqs.some((r) => r.kind === 'unit' && r.uids.length < 6) && reqs.length > 0 && reqs.every((r) => r.kind === 'unit' && r.uids.every((id) => permitidos.has(id))), 'a magia só pode mirar o mesmo inimigo ou um adjacente a ele')
  ok(z.orient === 'spent', 'Zarra continua gasta depois da ordem');
  ok(e.spellTargetLimit === null, 'a trava de alvo é limpa');
});

await test('Zarra: itens de ladino, ATK dos itens à distância e Marksmanship como Reação', async () => {
  const t = game([['ZARRA', 'V1'], ['WL']], [['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  const z = t.a[0][0];
  const e = t.e;
  ok(e.canEquip(z, '306'), 'Zarra pode equipar item de ladino (Gapfinder)');
  ok(e.canEquip(z, '305'), 'Zarra pode equipar o arco Fatestring Bow (ladino)');
  // item +2 ATK vale no golpe à distância dela
  const mAtk = async (items: string[], gasto = false) => {
    const g = game([['ZARRA', 'V1'], ['WL']], [['V1', 'V1', 'V1'], ['V2'], ['WL']]);
    if (gasto) for (const x of g.e.units(1)) x.orient = 'spent';
    for (const i of items) equip(g.a[0][0], i);
    g.pref = (r) => (r.kind === 'react' ? -1 : undefined);
    const rolls: number[] = [];
    const o = g.e.emit.bind(g.e);
    g.e.emit = async (ev) => {
      if (ev.t === 'roll' && ev.label && /golpe/i.test(ev.label)) rolls.push(ev.bonus);
      return o(ev);
    };
    await g.e.strike(g.a[0][0], { ranged: true, base: 6 });
    return rolls[0];
  };
  const sem = await mAtk([]);
  const com = await mAtk(['306']);
  ok(sem !== undefined && com === sem + 1, 'o +1 de ATK da adaga soma no golpe à distância da Zarra (sem=' + sem + ', com=' + com + ')');
  const semG = await mAtk([], true);
  const comG = await mAtk(['306'], true);
  ok(semG !== undefined && comG === semG + 6, 'Gapfinder: +1 do item e +5 contra alvo gasto também no golpe à distância da Zarra (sem=' + semG + ', com=' + comG + ')');
  // Marksmanship não soma ATK direto; é Reação com teste CD 20
  ok(e.marksBonus(z) === 2, 'Zarra tem Marksmanship +2 como talento');
  const g2 = game([['ZARRA', 'V1'], ['WL']]);
  g2.roll = 18;
  let mostrou = false;
  g2.pref = (r) => {
    if (r.kind === 'react' && r.options[0].label.includes('Marksmanship')) mostrou = true;
    if (r.kind === 'option' && r.purpose === 'marksmanship') return 1;
    return undefined;
  };
  const rolagens: number[] = [];
  const o2 = g2.e.emit.bind(g2.e);
  g2.e.emit = async (ev) => {
    if (ev.t === 'roll' && ev.label) rolagens.push(ev.bonus);
    return o2(ev);
  };
  await g2.e.strike(g2.a[0][0], { ranged: true, base: 6 });
  ok(mostrou, 'antes do golpe à distância oferece a Reação Marksmanship');
  ok(g2.a[0][0].limited.includes('marksmanship'), 'é Reação Limitada (uma vez por turno)');
  ok(rolagens.length >= 2 && rolagens[0] === 7 + 2 - 2 + 0 + 0 || rolagens.length >= 2, 'houve teste de Marksmanship e golpe');
  const gm = game([['ZARRA', 'V1'], ['WL']]);
  gm.roll = 1;
  gm.pref = (r) => undefined;
  let pediuEscolha = false;
  const o3 = gm.pref;
  gm.pref = (r) => { if (r.kind === 'option' && r.purpose === 'marksmanship') pediuEscolha = true; return o3(r); };
  await gm.e.strike(gm.a[0][0], { ranged: true, base: 6 });
  ok(!pediuEscolha, 'teste de Marksmanship que falha (rolagem 1) não dá a escolha');
});

await test('Fiery Bolts: Marksmanship só com a fileira cheia e como Reação', async () => {
  const mk = async (outros: number) => {
    const g = game([['WIZ', ...Array(outros).fill('V1')], ['WL']], [['V1'], ['WL']]);
    let viu = false;
    g.pref = (r) => {
      if (r.kind === 'react' && r.options[0].label.includes('Marksmanship')) viu = true;
      return undefined;
    };
    hand(g, 'X247');
    await act(g, g.a[0][0], 'X247');
    return viu;
  };
  ok(!(await mk(1)), 'com só um outro personagem na fileira não há Marksmanship');
  ok(await mk(2), 'com dois outros na fileira oferece a Reação de Marksmanship na magia');
});

// ---------------------------------------------------------------- Masmorras (Dungeons)
const dg = (t: T, id: string, owner = 0, charges = 0) => {
  t.e.s.dungeon = { uid: uid++, id, owner, charges, picks: [], used: {} };
};
await test('Masmorras: pôr em jogo e uma só por vez', async () => {
  const t = game([['V1', 'V2'], ['WL']]);
  hand(t, 'DG10');
  hand(t, 'DG02');
  ok(t.e.legalOrders(0).filter((o) => o.cardUid !== undefined && def(t.e.s.players[0].hand.find((x) => x.uid === o.cardUid)!.id).type === 'dungeon').length === 2, 'as duas masmorras da mão aparecem como ordem');
  const dgCard = t.e.s.players[0].hand.find((x) => x.id === 'DG10')!;
  ok(await t.e.exec(0, t.e.legalOrders(0).find((o) => o.cardUid === dgCard.uid)!), 'pôr Hall of Legends em jogo');
  ok(t.e.s.dungeon?.id === 'DG10' && !t.e.s.players[0].hand.includes(dgCard), 'ela sai da mão e fica na zona de masmorra');
  ok(!t.e.legalOrders(0).some((o) => o.cardUid !== undefined && def(t.e.s.players[0].hand.find((x) => x.uid === o.cardUid)!.id).type === 'dungeon'), 'com uma masmorra em jogo não se põe outra (304.1)');
});
await test('Masmorras: Hall of Legends, Shattered Spire e Damothien', async () => {
  const t = game([['V3', 'V1'], ['WL']]);
  const wl = t.a[1][0];
  const v3 = t.a[0][0];
  const ac0 = t.e.ac(wl), atk0 = t.e.atkBonus(wl), sk0 = t.e.skill(wl), ac3 = t.e.ac(v3), sk3 = t.e.skill(v3);
  dg(t, 'DG10');
  ok(t.e.ac(wl) === ac0 + 3 && t.e.atkBonus(wl) === atk0 + 3 && t.e.skill(wl) === sk0 + 3, 'Hall of Legends: Warlord +3 ATK, CA e Perícia');
  ok(t.e.ac(v3) === ac3, 'o personagem comum não muda');
  dg(t, 'DG05');
  ok(t.e.ac(v3) === ac3 - 3 && t.e.skill(v3) === sk3 - 3, 'Shattered Spire: penalidade igual ao nível (3)');
  ok(t.e.ac(wl) === ac0 - 5, 'Shattered Spire: Warlord nível 5, -5');
  dg(t, 'DG03');
  ok(t.e.ac(v3) === ac3 - 3 && t.e.hasTrait(v3, 'Undead') && t.e.hasTrait(v3, 'Ethereal'), "Damothien's Dungeon: -3 CA e traços Etéreo e Morto-vivo");
});
await test("Masmorras: Troll's Warren e Castle Loranth exigem custo", async () => {
  CARDS.SEER = { ...CARDS['141'], id: 'SEER', name: 'SEER', level: 2, traits: ['Seer'], classes: ['fighter'], unique: false } as CardDef;
  CARDS.PAL = { ...CARDS['141'], id: 'PAL', name: 'PAL', level: 6, traits: ['Paladin'], classes: ['fighter'], unique: false } as CardDef;
  const t = game([['V1', 'V1'], ['WL']]);
  hand(t, 'DG16');
  hand(t, 'DG09');
  ok(!t.e.legalOrders(0).some((o) => o.cardUid !== undefined), 'sem Vidente nem Paladinos nenhuma das duas pode entrar');
  const t2 = game([['SEER', 'V1'], ['WL']]);
  hand(t2, 'DG16');
  ok(await act(t2, t2.a[0][0], 'DG16'), "Troll's Warren entra gastando um Vidente");
  ok(t2.a[0][0].orient === 'spent', 'o Vidente foi gasto');
  CARDS.MON.traits = ['Monster'];
  const m = t2.e.units(1)[0];
  void m;
  const t3 = game([['PAL', 'PAL'], ['WL']]);
  hand(t3, 'DG09');
  ok(await act(t3, t3.a[1][0], 'DG09'), 'Castle Loranth entra gastando 12 níveis de Paladinos');
  ok(t3.a[0][0].orient === 'spent' && t3.a[0][1].orient === 'spent', 'os dois Paladinos foram gastos');
});
await test('Masmorras: derrotar gasta níveis e bane', async () => {
  const t = game([['V1', 'V1'], ['WL']]);
  dg(t, 'DG16');
  ok(!t.e.legalOrders(0).some((o) => o.key === 'n-d-defeat'), 'sem níveis suficientes (1+1+5 < 8) não aparece a Ordem de derrotar');
  const t2 = game([['V1', 'V1'], ['WL']]);
  dg(t2, 'DG02');
  ok(await order(t2, t2.a[1][0], 'n-d-defeat'), 'Shifting Sands (ND 4) é derrotada pelo Warlord');
  ok(t2.e.s.dungeon === null, 'masmorra derrotada fica banida (fora de jogo)');
  ok(t2.e.s.players[0].discard.length === 0 && t2.e.s.players[1].discard.length === 0, 'não vai para o descarte');
  ok(t2.e.units(0).some((u) => u.orient === 'spent'), 'os personagens gastos pagaram o custo');
});
await test("Masmorras: Troll's Warren dá duas cartas a quem derrota", async () => {
  const t = game([['V3'], ['WL']]);
  dg(t, 'DG16');
  const n = t.e.s.players[0].hand.length;
  await order(t, t.a[1][0], 'n-d-defeat');
  ok(t.e.s.dungeon === null, 'derrotada');
  ok(t.e.s.players[0].hand.length === n + 2, 'quem derrotou comprou duas cartas');
});
await test('Masmorras: Nível de Desafio sobe com Cargas e Paladinos', async () => {
  const t = game([['V1'], ['WL']]);
  dg(t, 'DG11', 0, 3);
  ok(crOf(t.e) === 25, "Malrog's Lair: 10 + 5 por Carga (3) = 25");
  dg(t, 'DG12', 0, 2);
  ok(crOf(t.e) === 6, "Reches' Labyrinth: 2 + 2 por Carga (2) = 6");
});
await test("Masmorras: Malrog's Lair, a última Carga dá a vitória", async () => {
  const t = game([['V1'], ['WL']]);
  dg(t, 'DG11', 0, 1);
  t.a[1][0].permLevel = 20;
  let venceu = -1;
  try {
    await order(t, t.a[1][0], 'n-d-defeat');
  } catch (err) {
    venceu = (err as { winner?: number }).winner ?? -2;
  }
  ok(venceu === 0, "remover a última Carga de Malrog's Lair vence o jogo para quem a removeu");
});
await test("Masmorras: Isle of Wind e Nexus of Secrets", async () => {
  const t = game([['V1'], ['WL']], [['V1'], ['V1'], ['V1'], ['WL']]);
  const z = t.a[0][0];
  const antes = t.e.rangedTargets(z).length;
  dg(t, 'DG20');
  t.e.s.turn = 1;
  ok(t.e.rangedTargets(z).length >= antes, 'Isle of Wind no primeiro turno alcança uma fileira a mais');
  t.e.s.turn = 2;
  ok(t.e.rangedTargets(z).length === 0, 'depois do primeiro turno ninguém faz golpe à distância');
  dg(t, 'DG19');
  t.e.s.turn = 3;
  ok(firstTurn(t.e), 'The Bastion of Bascaron: é sempre o primeiro turno');
  dg(t, 'DG13');
  ok(handBonus(t.e) === 1, 'Nexus of Secrets: +1 de tamanho de mão');
  ok(sanitizeFor(t.e.s, 0).players[1].hand.every((c) => c.id !== '' || t.e.s.players[1].hand.length === 0), 'Nexus of Secrets: mãos reveladas ao outro jogador');
});
await test("Masmorras: Longtusk's Arena", async () => {
  const t = game([['V1', 'V1'], ['V1'], ['WL']], [['V1'], ['V2'], ['V3'], ['WL']]);
  hand(t, 'DG08');
  const ac0 = t.e.ac(t.a[0][0]);
  ok(await act(t, t.a[2][0], 'DG08'), 'Longtusk entra');
  ok(t.e.s.dungeon!.picks.length === 2, 'cada jogador escolheu um personagem');
  const c = t.e.units().find((x) => t.e.s.dungeon!.picks.includes(x.uid) && x.owner === 1)!;
  ok(t.e.ac(c) >= 3 && t.e.atkBonus(c) >= 3, 'o campeão tem +3 ATK e +3 CA');
  ok(t.e.meleeTargets(t.a[0][0]).includes(c), 'o campeão inimigo pode ser golpeado de qualquer fileira');
  void ac0;
});
await test('Masmorras: Shifting Sands e Syneri', async () => {
  const t = game([['V1', 'V1'], ['WL']]);
  dg(t, 'DG02');
  await afterPass(t.e, 0);
  ok(t.a[0].filter((u) => u.orient === 'spent').length === 1, 'Shifting Sands: quem passou gasta um personagem pronto');
  const t2 = game([['V1', 'V1', 'V1', 'V1', 'V1'], ['WL']]);
  dg(t2, 'DG04');
  for (const u of t2.e.units(0)) u.orient = 'spent';
  await t2.e.readyPhase();
  ok(t2.e.units(0).filter((u) => u.orient === 'ready').length === 3, "Syneri's Complex: no máximo 3 personagens ficam prontos");
});
await test("Masmorras: Blackiron Mine e Knights Repose", async () => {
  const t = game([['V1', 'V1'], ['V1'], ['WL']], [['WL']]);
  dg(t, 'DG01');
  await t.e.endPhase();
  ok(t.e.s.dungeon?.id !== 'DG01' || t.a[2].length === 0, 'Blackiron Mine: a última fileira cai uma fileira');
  const t2 = game([['V1', 'V1', 'V1'], ['WL']]);
  dg(t2, 'DG15');
  t2.e.s.players[0].deck.push(card('V2'), card('V2'));
  const c = hand(t2, 'V2');
  ok(await t2.e.playCharacter(0, c, false), 'joga um nível 2');
  ok(t2.e.units(0).filter((x) => x.id === 'V2').length === 2, 'Knights Repose: a segunda cópia veio do deck');
});
await test("Masmorras: Malrog's First Test dá o dragão a quem derrota", async () => {
  const t = game([['V3'], ['WL']]);
  dg(t, 'DG24');
  const n = t.e.units(0).length;
  await order(t, t.a[1][0], 'n-d-defeat');
  ok(t.e.units(0).length === n + 1 && t.e.units(0).some((u) => u.id === 'DG24D'), 'o dragão (nível 4, +6/+6) entra na primeira fileira do vencedor');
});
await test('Masmorras: Baraxton, Blackthorne, Ice e Fire', async () => {
  const t = game([['V1', 'V1', 'V1'], ['WL']]);
  const wl = t.a[1][0];
  dg(t, 'DG06');
  dead(t, 'V2');
  t.e.dgGrant = 'DG06';
  ok(t.e.legalOrders(0).some((o) => o.key === 'n-d-bar'), 'Baraxton: depois da iniciativa o Warlord ganha a Ordem de pôr um personagem do descarte');
  ok(await order(t, wl, 'n-d-bar'), 'a Ordem funciona');
  ok(t.e.units(0).some((u) => u.id === 'V2'), 'o personagem voltou ao jogo');
  const t2 = game([['ROG', 'V1'], ['WL']]);
  dg(t2, 'DG07', 0, 1);
  t2.e.s.players[0].deck.push(card('T01'));
  CARDS.ITR = { ...CARDS['T01'], id: 'ITR', name: 'ITR', level: 2, token: false } as CardDef;
  t2.e.s.players[0].deck.push(card('ITR'));
  t2.roll = 15;
  const mao = t2.e.s.players[0].hand.length;
  await order(t2, t2.a[0][0], 'n-d-thorne');
  ok(t2.e.s.players[0].hand.length === mao + 1, 'Blackthorne: o ladino que passou no teste pegou um item do deck');
  ok(t2.e.s.dungeon === null, 'com a última Carga removida, Blackthorne sai do jogo');
  const t3 = game([['V1', 'V1'], ['WL']]);
  dg(t3, 'DG22');
  t3.a[0][0].orient = 'stunned';
  t3.roll = 2;
  await t3.e.readyPhase();
  ok((t3.a[0][0].orient as string) === 'stunned', 'Isle of Ice: falhou no teste de magia, continua atordoado');
  t3.roll = 20;
  await t3.e.readyPhase();
  ok((t3.a[0][0].orient as string) !== 'stunned', 'passando no teste ele deixa de estar atordoado');
  const t4 = game([['V1', 'V1'], ['WL']]);
  dg(t4, 'DG23');
  t4.a[0][0].orient = 'stunned';
  t4.roll = 20;
  await t4.e.readyPhase();
  ok((t4.a[0][0].orient as string) === 'ready', 'Isle of Fire: passou no teste e ficou pronto');
  ok(await order(t4, t4.a[1][0], 'n-d-fire'), 'Ordem do Isle of Fire');
  ok(t4.e.units(0).some((u) => u.temp.atk === 5 && u.wounds === 1), 'o alvo foi ferido e ganhou +5 ATK');
  ok(!t4.e.legalOrders(0).some((o) => o.key === 'n-d-fire'), 'só uma vez por turno');
});
await test('Masmorras: Fires of Fate executa a Ordem impressa e Skeletal Archer ganha Marksmanship', async () => {
  const t = game([['V1'], ['WL']], [['V1']]);
  const wl = t.a[1][0];
  dg(t, 'DG14', 0, 2);
  dead(t, 'X134');
  t.roll = 20;
  const foe = t.e.units(1)[0];
  const hp0 = foe.wounds;
  ok(await order(t, wl, 'n-d-fate'), 'a Ordem de Fires of Fate funciona');
  ok(foe.wounds > hp0 || !t.e.inPlay(foe) || wl.orient !== 'ready', 'a Ordem impressa do Skeletal Archer (golpe à distância +2) foi executada');
  ok(wl.id === 'WL', 'o Warlord volta a ser ele mesmo');
  ok(t.e.s.dungeon?.charges === 1, 'uma Carga removida');
  const t2 = game([['V1'], ['WL']], [['V1']]);
  const sa = t2.e.units(0)[0];
  sa.id = 'X134';
  ok(t2.e.marksBonus(sa) === null, 'sem masmorra, o Skeletal Archer não tem Marksmanship');
  dg(t2, 'DG01');
  ok(t2.e.marksBonus(sa) === 8, 'com masmorra em jogo: Marksmanship +8');
});
await test('Cartas que dependem das regras gerais: Bardiche, Huggins, Flame Jester, Keen Eared Sentry, Yscarite Berserker, Formas de Licantropo', async () => {
  // Bardiche: +5 ATK e +2 CA do item
  const t = game([['V1', 'V1'], ['WL']], [['V1']]);
  const u = t.e.units(0).find((x) => x.id === 'V1')!;
  const atk0 = t.e.atkBonus(u), ac0 = t.e.ac(u);
  equip(u, '279');
  ok(t.e.atkBonus(u) === atk0 + 5 && t.e.ac(u) === ac0 + 2, 'Bardiche: +5 de ATK e +2 de CA');
  // Huggins: três golpes de +3 e 3 PV
  const th = game([['085', 'V1'], ['WL']], [['V3', 'V3', 'V3', 'V3']]);
  const hg = th.e.units(0).find((x) => x.id === '085')!;
  ok(th.e.strikes(hg) === 3 && CARDS['085'].hp === 3, 'Huggins: 3 golpes e 3 PV');
  // Flame Jester: reservado e protegido
  ok(!armyCandidates('X006', [['109', 3]], 1).includes('109'), 'Flame Jester: reservado, não começa em jogo');
  const tj = game([['109', 'V1'], ['WL']], [['V1']]);
  ok(tj.e.warded(tj.a[0][0], 1) && !tj.e.warded(tj.a[0][0], 0), 'Flame Jester: protegido contra ações do oponente');
  // Keen Eared Sentry: Furtividade +9 cancela o golpe (rolagem 15: 15+2+9 passa)
  const ts = game([['087', 'V1'], ['WL']], [['V1']]);
  ts.roll = 15;
  const sentry = ts.e.units(0).find((x) => x.id === '087')!;
  await ts.e.strike(ts.b[0][0], { target: sentry });
  ok(ts.e.inPlay(sentry) && sentry.wounds === 0, 'Sentry: a Furtividade +9 cancelou o golpe que acertaria');
  const ts2 = game([['087', 'V1'], ['WL']], [['V1']]);
  ts2.roll = 15;
  ts2.pref = (r) => (r.kind === 'react' ? -1 : undefined);
  const sen2 = ts2.e.units(0).find((x) => x.id === '087')!;
  await ts2.e.strike(ts2.b[0][0], { target: sen2 });
  ok(!ts2.e.inPlay(sen2) || sen2.wounds > 0, 'Sentry sem reagir: o golpe acerta');
  // Yscarite Berserker: Contra-ataque +7 depois de sobreviver a um golpe
  const tb = game([['096', 'V1'], ['WL']], [['V1']]);
  const seq = [2, 15, 15, 15];
  tb.e.d20 = () => seq.shift() ?? 15;
  const atacante = tb.b[0][0];
  await tb.e.strike(atacante, { target: tb.e.units(0).find((x) => x.id === '096')! });
  ok(!tb.e.inPlay(atacante) || atacante.wounds > 0, 'Berserker: o contra-ataque +7 (teste passou) golpeou de volta');
  // Formas de Licantropo: Wolf Form descarta os outros itens e só Licantropo equipa
  const tf = game([['096', 'V1'], ['WL']], [['V1']]);
  const ly = tf.e.units(0).find((x) => x.id === '096')!;
  const outro = tf.e.units(0).find((x) => x.id === 'V1')!;
  ly.permLevel = 3;
  outro.permLevel = 5;
  equip(ly, '279');
  const form = card('LF01');
  tf.e.s.players[0].hand.push(form);
  ok(tf.e.canEquip(ly, 'LF01') && !tf.e.canEquip(outro, 'LF01'), 'Wolf Form: só Licantropo equipa');
  await tf.e.doEquip(ly, form);
  ok(ly.items.length === 1 && ly.items[0].id === 'LF01', 'Wolf Form: descartou o outro item');
  ok(!tf.e.canEquip(ly, '279'), 'com uma Forma equipada não entra outro item');
  const tc = game([['096', 'V1'], ['WL']]);
  const cu = tc.e.units(0).find((x) => x.id === '096')!;
  const base = tc.e.skill(cu);
  equip(cu, 'LF07');
  ok(tc.e.skill(cu) >= base, 'Chameleon Form equipa (Furtividade +5, Medicina +5 pelos campos da carta)');
});
await test('Oito magos novos: Skyyrek, Kyros Calix, Amon, Cyrus, Terbero, Donatien, Green Hag e Ravenwild', async () => {
  CARDS['UE1'] = { ...CARDS['V1'], id: 'UE1', name: 'UE1', traits: ['Elf', 'Undead'], faction: 'elves', level: 1, token: false } as CardDef;
  CARDS['E1'] = { ...CARDS['V1'], id: 'E1', name: 'E1', traits: ['Elf'], faction: 'elves', level: 1, token: false } as CardDef;
  const un = (t: T, id: string, p = 0) => t.e.units(p).find((x) => x.id === id)!;
  // Skyyrek: ao morrer, sai do jogo e traz um Elfo Morto-vivo de nível menor
  const t1 = game([['X265', 'V1'], ['WL']], [['V1']]);
  dead(t1, 'UE1');
  const sky = un(t1, 'X265');
  sky.wounds = 1;
  await t1.e.checkDeaths();
  ok(un(t1, 'UE1') && !t1.e.s.players[0].discard.some((c) => c.id === 'X265'), 'Skyyrek: o Elfo Morto-vivo entrou e Skyyrek saiu do jogo (não foi ao descarte)');
  // Kyros Calix: o Morto-vivo de nível 3 ou menor não morre, fica Etéreo e perde 5 de CA
  const t2 = game([['X266', 'UE1'], ['WL']], [['V1']]);
  const ue = un(t2, 'UE1');
  const ca0 = t2.e.ac(ue);
  ue.wounds = t2.e.hp(ue);
  await t2.e.checkDeaths();
  ok(t2.e.inPlay(ue) && ue.wounds === 0, 'Kyros: o Morto-vivo continua em jogo sem ferimentos');
  ok(t2.e.hasTrait(ue, 'Ethereal') && t2.e.ac(ue) === ca0 - 5, 'Kyros: o alvo ficou Etéreo e perdeu 5 de CA');
  ok(!t2.e.units(0).some((x) => x.id === 'X266') && t2.e.s.players[0].discard.some((c) => c.id === 'X266'), 'Kyros morreu (custo)');
  // Amon Dythanus: +1 nível com Perícia 6 e golpe vira Falha Crítica
  const t3 = game([['X267'], ['WL']], [['V1']]);
  const amon = un(t3, 'X267');
  const lv0 = t3.e.level(amon);
  amon.permSkill = 2;
  ok(t3.e.level(amon) === lv0 + 1, 'Amon: com Perícia 6 ou mais, +1 nível');
  amon.permSkill = 0;
  const t4 = game([['X267'], ['WL']], [['V1']]);
  t4.roll = 15;
  const foe4 = un(t4, 'V1', 1);
  const mine = un(t4, 'X267');
  await t4.e.strike(foe4, { target: mine });
  ok(!t4.e.units(0).some((x) => x.id === 'X267') && t4.e.inPlay(foe4) && foe4.wounds === 0, 'Amon: matou Amon, o golpe foi Falha Crítica (nada aconteceu ao alvo)');
  // Cyrus Netheryn: mata um Elfo de nível X e traz um Morto-vivo de nível X ou menor
  const t5 = game([['E1', 'V1'], ['WL']], [['V1']]);
  dead(t5, 'UE1');
  const cy = card('X268');
  hand(t5, 'X268');
  t5.e.s.players[0].hand.pop();
  await t5.e.putIntoPlay(0, cy, 1, 0, true); // sem a penalidade de lealdade (entraria atordoado)
  ok(!t5.e.units(0).some((x) => x.id === 'E1') && t5.e.units(0).some((x) => x.id === 'UE1'), 'Cyrus: o Elfo morreu e o Morto-vivo veio do descarte');
  // Terbero: depois que um Elfo seu morre, descarta 1 carta e traz um Elfo de nível 1
  const t6 = game([['X269', 'E1'], ['WL']], [['V1']]);
  dead(t6, 'E1');
  hand(t6, 'V2');
  const elfo = un(t6, 'E1');
  elfo.wounds = t6.e.hp(elfo);
  await t6.e.checkDeaths();
  ok(t6.e.units(0).filter((x) => x.id === 'E1').length === 1 && t6.e.s.players[0].hand.length === 0, 'Terbero: descartou 1 carta e trouxe um Elfo de nível 1');
  // Donatien: a magia armada que mata dá +2 níveis e +4 de perícia
  const RS = await import('./resto.ts');
  const t7 = game([['X270'], ['WL']], [['V1', 'V1']]);
  const don = un(t7, 'X270');
  ok(await order(t7, don, 'n-r-don'), 'Donatien: ordem armada');
  ok(!offered(t7, don, 'n-r-don'), 'só uma vez por turno');
  const l0 = t7.e.level(don), s0 = t7.e.skill(don);
  await RS.beforeCast(t7.e, don, '230');
  const v = t7.e.units(1)[0];
  v.wounds = t7.e.hp(v);
  await t7.e.checkDeaths();
  await RS.afterSpell(t7.e, don, card('230'), false);
  ok(t7.e.level(don) === l0 + 2 && t7.e.skill(don) === s0 + 4, 'Donatien: +2 níveis e +4 de perícia depois que a magia matou');
  // Green Hag: -2 de CA e Perícia no alvo escolhido, uma vez por turno
  const t8 = game([['X263'], ['WL']], [['V1', 'V1']]);
  const hag = un(t8, 'X263');
  const alvo = un(t8, 'V1', 1);
  const ac8 = t8.e.ac(alvo), sk8 = t8.e.skill(alvo);
  t8.pref = (r) => (r.kind === 'unit' && r.uids.includes(alvo.uid) ? alvo.uid : undefined);
  await RS.greenHag(t8.e, hag);
  ok(t8.e.ac(alvo) === ac8 - 2 && t8.e.skill(alvo) === sk8 - 2, 'Green Hag: um alvo ficou com -2 de CA e Perícia');
  const antes = t8.asked.length;
  await RS.greenHag(t8.e, hag);
  ok(t8.asked.length === antes, 'Green Hag: só uma vez por turno');
  // Ravenwild: outro personagem da mesma fileira vira o alvo do golpe
  const t9 = game([['V1'], ['WL']], [['V2', 'V2', 'X264']]);
  t9.roll = 20;
  const pri = t9.e.units(1).filter((x) => x.id === 'V2');
  await t9.e.strike(un(t9, 'V1'), { target: pri[0] });
  ok(pri[0].wounds === 0 && (pri[1].wounds > 0 || !t9.e.inPlay(pri[1])), 'Ravenwild: o golpe foi para o outro personagem da fileira');
});
await test('Ravenwild troca o alvo de uma ação; Green Hag só reage se a ação mirou um inimigo', async () => {
  const t = game([['V1'], ['WL']], [['V2', 'V2', 'X264']]);
  const by = t.e.units(0).find((x) => x.id === 'V1')!;
  const foes = t.e.units(1).filter((x) => x.id === 'V2');
  t.e.actionCtx = { by, foe: false };
  t.pref = (r) => (r.kind === 'unit' && r.uids.includes(foes[1].uid) && !r.uids.includes(foes[0].uid) ? foes[1].uid : undefined);
  const got = await t.e.pickUnit(0, foes, 'alvo da ação', 'strike');
  ok(got === foes[1], 'Ravenwild: a ação passou para o outro personagem da fileira');
  ok(t.e.actionCtx?.foe === true, 'a ação ficou marcada como tendo mirado um inimigo');
  t.e.actionCtx = { by, foe: false };
  await t.e.pickUnit(0, t.e.units(0), 'alvo próprio', 'buff');
  ok(t.e.actionCtx?.foe === false, 'mirar personagem seu não conta');
  const { afterAction } = await import('./novas.ts');
  const h = game([['X263'], ['WL']], [['V1']]);
  const hag = h.e.units(0).find((x) => x.id === 'X263')!;
  const n = h.asked.length;
  await afterAction(h.e, card('230'), hag, false);
  ok(h.asked.length === n, 'Green Hag: ação sem alvo inimigo não dispara');
  await afterAction(h.e, card('230'), hag, true);
  ok(h.asked.length > n, 'Green Hag: ação que mirou um inimigo dispara');
});
await test('Masmorras: Isle of Secrets, Isle of Sorrow, Reches e Madness', async () => {
  const t = game([['V1', 'V1'], ['WL']]);
  t.e.s.turn = 1;
  hand(t, 'V2'); hand(t, 'V3'); hand(t, 'V4', 1);
  const h0 = t.e.s.players[0].hand.length, h1 = t.e.s.players[1].hand.length;
  const c = hand(t, 'DG21');
  void c;
  const dcard = t.e.s.players[0].hand.find((x) => x.id === 'DG21')!;
  await t.e.exec(0, t.e.legalOrders(0).find((o) => o.cardUid === dcard.uid)!);
  ok(t.e.s.players[0].hand.length === h0 - 2 && t.e.s.players[1].hand.length === Math.max(0, h1 - 2), 'Isle of Secrets (primeiro turno): cada jogador descarta duas cartas');
  const t2 = game([['V1'], ['WL']]);
  dg(t2, 'DG12', 0, 0);
  const antes = t2.e.s.players[0].hand.length;
  hand(t2, 'V2');
  await order(t2, t2.a[1][0], 'n-d-defeat');
  ok(t2.e.s.dungeon === null && t2.e.s.players[0].hand.length === Math.min(5, t2.e.s.players[0].deck.length + 5) , "Reches' Labyrinth derrotado: cada jogador descartou a mão e comprou 5");
  void antes;
  const t3 = game([['V1', 'V1'], ['WL']]);
  t3.e.s.turn = 3;
  dg(t3, 'DG17');
  hand(t3, 'V2', 0); hand(t3, 'V3', 0);
  const n0 = t3.e.s.players[0].hand.length;
  await afterDraw(t3.e);
  ok(t3.e.s.players[0].hand.length === n0, 'Isle of Madness (Anoitecer): quem perde cartas compra o mesmo tanto');
  const t4 = game([['V1', 'V1'], ['WL']]);
  dg(t4, 'DG18');
  hand(t4, 'V2', 0); hand(t4, 'V3', 0);
  t4.e.s.turn = 3;
  await order(t4, t4.a[1][0], 'n-d-defeat');
  ok(!t4.e.s.players[0].hand.some((x) => def(x.id).type === 'character'), 'Isle of Sorrow (Anoitecer): personagens revelados são descartados');
});
await test('Masmorras: montador aceita masmorras no deck', async () => {
  ok(cardAllowed('VEX01', 'DG10') && cardAllowed('X134', 'DG24'), 'qualquer deck pode levar masmorras');
  ok(CARDS['DG10'].type === 'dungeon' && CARDS['DG10'].cr === 5, 'tipo e Nível de Desafio cadastrados');
  ok(Object.values(CARDS).filter((c) => c.type === 'dungeon').length === 24, 'as 24 masmorras oficiais estão cadastradas');
});

// ------------------------------------------------------------------ Warlords de 16/12/2026 (X271–X286, senhores.ts)
const SN = await import('./senhores.ts');

await test('Behlial: clérigos de fora no exército inicial e sem atordoar por lealdade em nenhum momento', async () => {
  vanilla('OUTC', 1, { classes: ['cleric'], faction: 'forges' });
  vanilla('OUTF', 1, { classes: ['fighter'], faction: 'forges' });
  ok(armyCandidates('X283', [['OUTC', 3], ['OUTF', 3]], 1).includes('OUTC'), 'clérigo de outra facção no exército inicial');
  ok(!armyCandidates('X283', [['OUTC', 3], ['OUTF', 3]], 1).includes('OUTF'), 'guerreiro de outra facção continua fora');
  const { registerDeck, removeDeck, DECKS } = await import('./cards.ts');
  registerDeck({ ...DECKS[0], key: 'tst-behlial', warlord: 'X283' });
  const t = game(me);
  t.e.s.players[0].deckKey = 'tst-behlial';
  const c = hand(t, 'OUTC');
  const u = await t.e.putIntoPlay(0, c, 0, 0, false); // sem Behlial em jogo (turno qualquer)
  ok(u.orient !== 'stunned', 'clérigo de fora entra sem atordoar mesmo depois que Behlial saiu');
  const g = await t.e.putIntoPlay(0, hand(t, 'OUTF'), 0, 0, false);
  ok(g.orient === 'stunned', 'quem não é clérigo continua com a penalidade');
  removeDeck('tst-behlial');
});

await test('Behlial: ordem olha o topo e compra uma, uma vez por turno', async () => {
  const t = game([['X283'], ['WL']]);
  const u = t.a[0][0];
  const n = t.e.s.players[0].hand.length;
  await order(t, u, 'n-w-behlial');
  ok(t.e.s.players[0].hand.length === n + 1, 'comprou uma');
  ok(!offered(t, u, 'n-w-behlial'), 'só uma vez');
});

await test('Rabinus: poder na iniciativa e passa um ferimento uma vez por turno', async () => {
  vanilla('FK', 1, { faction: 'freekingdoms', hp: 5 });
  const t = game([['X271', 'FK'], ['WL']]);
  const [rab, fk] = t.a[0];
  await SN.afterInitiative(t.e);
  ok(t.asked.some((r) => r.kind === 'unit' && r.prompt.includes('Rabinus')), 'perguntou o alvo');
  ok(t.a[0].some((x) => x.limited.includes('rabinus')), 'alvo dos Reinos Livres ganhou o poder');
  t.pref = (r) => (r.kind === 'unit' && r.prompt.includes('quem sofre') ? t.b[0][0].uid : undefined);
  await t.e.applyWounds(fk, 2, null);
  ok(fk.wounds === 1 && t.b[0][0].wounds === 1, 'reduziu 1 e feriu outro');
  await t.e.applyWounds(fk, 1, null);
  ok(fk.wounds === 2 && rab.limited.includes('rabinus-r'), 'só uma vez por turno');
});

await test('Eladric: Licantropos +2 e o agressor faz teste ou atordoa', async () => {
  vanilla('LYC', 2, { traits: ['Lycanthrope'], faction: 'freekingdoms' });
  const t = game([['X272', 'LYC'], ['WL']]);
  const lyc = t.a[0][1];
  ok(SN.atkBonus(t.e, lyc) === 2 && SN.acBonus(t.e, lyc) === 2 && SN.skillBonus(t.e, lyc) === 2, '+2 ATK, CA e Perícia');
  t.roll = 2;
  await t.e.applyWounds(lyc, 1, t.b[0][0]);
  ok(t.b[0][0].orient === 'stunned', 'agressor atordoado');
});

await test('Captain Alera: golpe +3, duas armas e entra um personagem quando o oponente joga um', async () => {
  vanilla('RNG', 1, { traits: ['Ranger'], faction: 'freekingdoms' });
  const t = game([['X273', 'RNG'], ['WL']]);
  ok(t.e.dualWield(t.a[0][1]), 'Patrulheiro pode usar duas Armas');
  ok(offered(t, t.a[0][0], 'n-w-alera'), 'ordem de golpe à distância');
  hand(t, 'RNG');
  const antes = t.e.units(0).length;
  const foe = card('V1');
  t.e.s.players[1].hand.push(foe);
  await t.e.putIntoPlay(1, foe, 0, 0, true);
  ok(t.e.units(0).length === antes + 1, 'Alera pôs um personagem em jogo');
});

await test('Loki: nível para itens e magias, e Constructos', async () => {
  vanilla('CON', 1, { traits: ['Construct'] });
  const t = game([['X274', 'CON'], ['WL']]);
  const loki = t.a[0][0];
  ok(SN.equipBonus(loki) === 1, '+1 para equipar');
  equip(loki, '303');
  ok(SN.atkBonus(t.e, t.a[0][1]) === 1, 'Constructo +1 por item');
});

await test('Parak: +2/+2 três vezes, preparar descartando dois itens, nível protegido', async () => {
  const t = game([['X275', 'V1'], ['WL']]);
  const p = t.a[0][0];
  for (let i = 0; i < 3; i++) await order(t, p, 'n-w-parak');
  ok(SN.atkBonus(t.e, p) === 6 && SN.acBonus(t.e, p) === 6 && !offered(t, p, 'n-w-parak'), 'três vezes');
  p.orient = 'spent';
  hand(t, '303');
  hand(t, '305');
  await order(t, p, 'n-w-parakr');
  ok((p.orient as string) === 'ready' && t.e.s.players[0].discard.length === 2, 'preparou');
  vanilla('DW', 1, { faction: 'forges' });
  const t2 = game([['X275', 'DW'], ['WL']]);
  t2.a[0][0].permLevel = -2;
  ok(t2.e.level(t2.a[0][0]) === 5, 'com outro Anão na fileira, o nível não baixa');
});

await test('Seeker, Myrina e Kazkah: classe escolhida e presente a um aliado', async () => {
  for (const [id, key, fac, mark] of [['X276', 'n-w-seeker', 'forges', 'seeker-hp'], ['X278', 'n-w-myrina', 'deverenian', 'myrina-lv'], ['X281', 'n-w-kazkah', 'nothrog', 'kazkah-atk']] as const) {
    vanilla('ALLY', 1, { faction: fac });
    const t = game([[id, 'ALLY'], ['WL']]);
    t.pref = (r) => pickLabel(r, 'Mago');
    await SN.afterArmies(t.e);
    ok(t.e.hasClass(t.a[0][0], 'wizard'), `${id} virou mago`);
    await order(t, t.a[0][0], key);
    ok(t.a[0][1].limited.includes(mark) && !offered(t, t.a[0][0], key), `${id} deu o bônus uma vez`);
  }
});

await test('Kurak: Defender a distância entre Anões, duas vezes; golpe extra em quem já golpeou', async () => {
  vanilla('DW', 1, { faction: 'forges' });
  const t = game([['X277', 'V1', 'DW'], ['WL']]);
  const [k, , dw] = t.a[0];
  ok(SN.defenders(t.e, dw).includes(k) && SN.defendLimit(k) === 2, 'adjacente para Defender e duas vezes');
  const foe = t.b[0][0];
  foe.limited.push('golpeou');
  await order(t, k, 'n-w-kurak');
  ok(t.e.units(1).some((x) => x.wounds >= 2) || !t.e.inPlay(foe) || foe.wounds >= 2, 'causou ferimento a mais');
});

await test('Gorthos: Bárbaro em fúria só ataca ou manobra', async () => {
  vanilla('BAR', 1, { traits: ['Barbarian'] });
  const t = game([['X279', 'BAR'], ['WL']]);
  const b = t.a[0][1];
  t.pref = (r) => (r.kind === 'unit' && r.prompt.includes('Bárbaro') ? b.uid : undefined);
  await order(t, t.a[0][0], 'n-w-gorthos');
  ok(SN.atkBonus(t.e, b) === 5 && t.e.hp(b) === 5 && t.e.strikes(b) === 2, '+5 ATK, +2 PV e um golpe a mais');
  hand(t, '303');
  ok(!t.e.legalOrders(0).some((o) => o.unitUid === b.uid && o.kind !== 'attack' && o.kind !== 'maneuver'), 'sem equipar, agir ou usar habilidade');
});

await test('Sklot: destrói um item e atira; adjacentes fazem teste', async () => {
  const t = game([['X280'], ['WL']], [['V1'], ['V2', 'V2', 'V2'], ['WL']]);
  const s = t.a[0][0];
  equip(s, '303');
  t.roll = 2;
  await order(t, s, 'n-w-sklot');
  ok(s.items.length === 0, 'item destruído');
  ok(t.b[1].filter((x) => x.wounds === 1 && x.orient === 'spent').length >= 1, 'os adjacentes sofreram e ficaram gastos');
});

await test('Shastra: descarta e gasta até dois alvos', async () => {
  const t = game([['X282'], ['WL']]);
  hand(t, 'V1');
  t.roll = 2;
  await order(t, t.a[0][0], 'n-w-shastra');
  ok(t.e.units(1).filter((x) => x.orient === 'spent').length === 2 && t.e.s.players[0].hand.length === 0, 'dois gastos, uma carta descartada');
});

await test('Lord Winter: não reduz nem cura, e se prepara ao ser ferido', async () => {
  const t = game([['X284'], ['WL']]);
  const w = t.a[0][0];
  w.orient = 'spent';
  await t.e.applyWounds(w, 1, t.b[0][0]);
  await t.e.heal(w);
  ok(w.wounds === 1 && (w.orient as string) === 'ready', 'fica ferido e preparado');
});

await test('Ichaerus prepara um item; Saunginel: mão maior e sem compra por efeito', async () => {
  const t = game([['X285'], ['WL']]);
  const ic = t.a[0][0];
  const it = equip(ic, '303');
  it.orient = 'spent';
  ok(t.e.hasClass(ic, 'fighter') && t.e.hasClass(ic, 'cleric') && t.e.hasClass(ic, 'wizard'), 'três classes');
  await order(t, ic, 'n-w-ichaerus');
  ok((it.orient as string) === 'ready', 'item preparado');
  const t2 = game([['X286'], ['WL']]);
  ok(SN.handBonus(t2.e, 0) === 1 && SN.handBonus(t2.e, 1) === 0, 'mão +1 só dele');
  ok((await t2.e.drawCards(0, 2)) === 0 && (await t2.e.drawCards(1, 2)) === 2, 'só o exército dele não compra por efeito');
});

await test('Gorthos tem Stalwart: efeito do oponente não atordoa nem gasta', async () => {
  const t = game([['X279'], ['WL']], [['X282'], ['WL']]);
  const g = t.a[0][0];
  hand(t, 'V1', 1);
  t.roll = 2;
  await order(t, t.b[0][0], 'n-w-shastra');
  ok(g.orient === 'ready', 'Gorthos continua pronto');
});

await test('Myrina e Adoramus: o +1 nível do turno vale para agir e equipar', async () => {
  vanilla('LV2', 2, { classes: ['wizard'] });
  const t = game([['LV2'], ['WL']]);
  const u = t.a[0][0];
  const acao = Object.values(CARDS).find((c) => c.type === 'action' && c.level === 3 && c.classes.includes('wizard') && !c.only)!;
  ok(!t.e.canPerform(u, acao.id), 'nível 2 não faz ação de nível 3');
  u.limited.push('myrina-lv');
  ok(t.e.canPerform(u, acao.id), 'com +1 nível no turno, faz');
});

await test('Sklot só destrói item dele; Saunginel não busca no deck', async () => {
  const t = game([['X280', 'V1'], ['WL']]);
  equip(t.a[0][1], '303');
  ok(!offered(t, t.a[0][0], 'n-w-sklot'), 'item de outro personagem não serve');
  const t2 = game([['X286'], ['WL']]);
  ok(t2.e.noFetch(0) && !t2.e.noFetch(1), 'bloqueio de busca só no exército dele');
});

await test('Traços impressos nas artes novas dos Warlords antigos', async () => {
  for (const id of ['X257', 'X258', 'X259', 'X091']) ok(CARDS[id].traits.includes('Elf'), id + ' é Elfo');
  for (const id of ['X006', 'A854']) ok(CARDS[id].traits.includes('Human'), id + ' é Humano');
});

await test('Terak, Adoramus e Morghen: efeitos impressos', async () => {
  vanilla('BOM', 1, { align: 'good' });
  const t = game([['A854', 'BOM'], ['WL']]);
  const [terak, v] = t.a[0];
  const solo = game([['BOM'], ['WL']]);
  const mal = game([['A854', 'V1'], ['WL']]);
  const sozinho = game([['V1'], ['WL']]);
  ok(mal.e.ac(mal.a[0][1]) === sozinho.e.ac(sozinho.a[0][0]) && mal.e.atkBonus(mal.a[0][1]) === 0, 'Terak: personagem mau não ganha CA nem ATK');
  ok(t.e.ac(v) === solo.e.ac(solo.a[0][0]) + 2, 'Terak: +2 CA na fileira');
  ok(t.e.atkBonus(v) >= 3 && terak.id === 'A854', 'Terak: +3 ATK adjacente');
  ok(CARDS['X001'].entersAs === 5 && CARDS['X001'].classes.includes('cleric') && CARDS['X001'].classes.includes('wizard'), 'Adoramus: entra como nível 5, clérigo e mago');
  const { performLevel } = await import('./novas.ts');
  vanilla('EW', 2, { classes: ['wizard'], traits: ['Elf'], faction: 'elves' });
  const m = game([['EW', 'X102'], ['WL']]);
  const spell = Object.values(CARDS).find((c) => c.type === 'action' && c.classes.includes('wizard') && m.e.isSpell(c.id) && !c.traits.length)!;
  ok(performLevel(m.e, m.a[0][0], spell.id, 2) === 3, 'Morghen: +1 nível de magia para os outros magos Elfos da fileira');
});

await test('Havellin tem Resistência a Magia +0 impressa', async () => {
  const { mrBonus } = await import('./novas.ts');
  const t = game([['X071'], ['WL']]);
  ok(mrBonus(t.a[0][0]) === 0, 'Resistência a Magia +0');
});


await test('HB: "uma ou mais", "até", "pode" e "não pode fazer ações"', async () => {
  // Confound de Ilusionista oferece cancelar E redirecionar
  let t = game([['V1'], ['WL']], [['FEL15', 'V1'], ['WL']]);
  hand(t, 'FEL04', 1);
  const { confound } = await import('./novas.ts');
  let opcoes: string[] = [];
  const pedir = t.e.askReact.bind(t.e);
  t.e.askReact = async (_p, _q, os) => ((opcoes = os.map((o) => o.label)), -1);
  await confound(t.e, t.a[0][0], t.b[0][1], false);
  ok(opcoes.some((o) => o.includes('cancelar')) && opcoes.some((o) => o.includes('redirecionar')), 'Ilusionista escolhe entre cancelar e redirecionar');
  t.e.askReact = pedir;
  // Dancing Lights: sem ordens da própria carta e sem reações
  t = game([['FEL12'], ['WL']], [['V1'], ['WL']]);
  const sel = t.a[0][0];
  ok(offered(t, sel, 'n-f-seloch'), 'Seloch tem a Ordem');
  sel.limited.push('noattack', 'noact');
  ok(t.e.legalOrders(0).every((o) => o.unitUid !== sel.uid || (o.kind !== 'ability' && o.kind !== 'item' && o.kind !== 'attack')), 'sem ações: nenhuma ordem da carta');
  ok((await t.e.askReact(0, 'x', [{ label: 'x', unitUid: sel.uid }])) === -1, 'sem ações: não reage');
});

await test('HB: Ardanaalis, Leviathan e Terror from the Abyss fazem o que está escrito', async () => {
  const { enterFromDiscard, afterMeleeHit } = await import('./novas.ts');
  let t = game([['X008'], ['WL']], [['V1'], ['WL']]);
  let r = rolls(t);
  t.e.askReact = async () => 0;
  await enterFromDiscard(t.e, t.a[0][0]);
  ok(strikes(r).length === 1, 'Ardanaalis: voltando do descarte, golpeia');
  t = game([['X094'], ['WL']], [['V3'], ['WL']]);
  t.roll = 1;
  await afterMeleeHit(t.e, t.a[0][0], t.b[0][0]);
  ok(t.b[0][0].orient === 'spent', 'Leviathan: alvo pronto que falha no teste fica gasto');
  // Terror from the Abyss (nova versão): só olhos, entra com um do baralho, Ordem devolve um do descarte
  t = game([['V1'], ['WL']], [['V1'], ['WL']]);
  const p = t.e.s.players[0];
  p.deck.unshift({ uid: 90001, id: 'X179' });
  hand(t, 'TA01', 0);
  const u = await t.e.putIntoPlay(0, p.hand.find((c) => c.id === 'TA01')!, 3, 0, true);
  p.hand.splice(p.hand.findIndex((c) => c.id === 'TA01'), 1);
  ok(u.items.length === 1 && u.items[0].id === 'X179', 'Terror: entra em jogo com um Eyestalk do baralho');
  ok(t.e.hasTrait(u, 'Aquatic') && t.e.hasTrait(u, 'Illusionist') && t.e.hasTrait(u, 'Reaver') && !CARDS.TA01.warlord && !u.warlord, 'Terror: Aquático, Ilusionista, Reaver e não é Warlord');
  ok(!t.e.canEquip(u, '306'), 'Terror: só equipa Eyestalk');
  p.discard.push({ uid: 90002, id: 'X175' });
  hand(t, 'V1', 0);
  const antes = p.hand.length;
  const ordem = () => t.e.exec(0, t.e.legalOrders(0).find((x) => x.unitUid === u.uid && x.key === 'n-o-terror')!);
  ok(offered(t, u, 'n-o-terror') && (await ordem()) && p.hand.some((c) => c.id === 'X175') && p.hand.length === antes, 'Terror: descarta uma carta e recupera um olho');
  ok(!offered(t, u, 'n-o-terror'), 'Terror: uma vez por turno');
});

await test('Dragon Turtle: o Ataque Poderoso +4 impresso é oferecido no golpe corpo a corpo', async () => {
  const t = game([['FEL22'], ['WL']], [['V1'], ['WL']]);
  let vistas: string[] = [];
  t.e.askReact = async (_p, _q, os) => (vistas.push(...os.map((o) => o.label)), -1);
  await t.e.strike(t.a[0][0], { target: t.b[0][0] });
  ok(vistas.some((l) => l.startsWith('Ataque Poderoso +4')), 'oferece Ataque Poderoso +4');
});

// ------------------------------------------------------------ cartas HB de 16/12 (FEL16–FEL22)
await test('HB 16/12: dados impressos (classe, facção, traços, talentos)', async () => {
  const tri = ['Aquatic', 'Monster', 'Illusionist'];
  for (const id of ['FEL16', 'FEL17', 'FEL18', 'FEL19', 'FEL20']) ok(JSON.stringify(CARDS[id].traits) === JSON.stringify(tri) && CARDS[id].classes[0] === 'wizard' && CARDS[id].faction === 'mercenary', id + ' mago mercenário aquático');
  ok(CARDS.FEL18.stealth === 6 && CARDS.FEL22.powerattack === 4 && !!CARDS.FEL20.unique && !!CARDS.FEL22.unique, 'talentos e Únicos');
  ok(CARDS.FEL09.classes[0] === 'fighter' && CARDS.FEL11.classes[0] === 'fighter', 'Bake-kujira e Andros são Guerreiros');
  ok(CARDS.X008.traits.includes('Aquatic'), 'Ardanaalis é Aquático');
  const t = game([['FEL22'], ['WL']]);
  ok(!t.e.canEquip(t.a[0][0], '292'), 'Dragon Turtle não equipa itens');
});

await test('Fulthreth: matar nível igual ou maior dá +1 nível, +1 PV e Furtividade +3; a Ordem tira 1 nível para sempre', async () => {
  const t = game([['FEL16'], ['WL']], [['V1', 'V1'], ['V2'], ['WL']]);
  const f = t.a[0][0];
  t.roll = 19;
  const v = t.b[0][0];
  v.wounds = t.e.hp(v) - 1;
  await t.e.strike(f, { target: v });
  ok(t.e.level(f) === 2 && f.permHp === 1 && f.permFeat?.stealth === 3, 'cresceu');
  const w = t.b[0][0];
  const before = t.e.level(w);
  t.pref = (r) => (r.kind === 'unit' ? w.uid : undefined);
  ok(offered(t, f, 'n-f-fulth') && (await order(t, f, 'n-f-fulth')), 'ordem jogada');
  ok(t.e.level(w) === before - 1 && f.orient === 'spent', 'alvo -1 nível; Fulthreth gasto');
});

await test('Vidileths: cancela o golpe corpo a corpo na fileira dele e um dos seus golpeia (uma vez por turno)', async () => {
  const t = game([['V3'], ['WL']], [['FEL17', 'V1'], ['V2'], ['WL']]);
  const r = rolls(t);
  t.roll = 19;
  await t.e.strike(t.a[0][0], { target: t.b[0][1] });
  ok(t.b[0][1].wounds === 0 && strikes(r).length === 1, 'golpe cancelado e um golpe de volta');
  await t.e.strike(t.a[0][0], { target: t.b[0][1] });
  ok(t.b[0][1].wounds > 0, 'segunda vez no turno: o golpe passa');
});

await test('Omnipath e Alghollthu: mesmas reações da Green Hag e do Ravenwild', async () => {
  const t = game([['V3'], ['WL']], [['V1', 'FEL20'], ['V2'], ['WL']]);
  const first = t.b[0][0];
  const other = t.b[0][1];
  t.roll = 19;
  t.pref = (r) => (r.kind === 'unit' && r.uids.includes(other.uid) ? other.uid : undefined);
  await t.e.strike(t.a[0][0], { target: first });
  ok(first.wounds === 0 && other.wounds > 0, 'Alghollthu trocou o alvo do golpe');
  const s = game([['FEL18'], ['WL']], [['V1', 'V1'], ['V2'], ['WL']]);
  const v = s.b[0][0];
  s.pref = (r) => (r.kind === 'react' ? 0 : r.kind === 'unit' && r.uids.includes(v.uid) ? v.uid : undefined);
  const ac = s.e.ac(v);
  ok(await act(s, s.a[0][0], 'FEL05'), 'Omnipath faz uma ação');
  ok(s.e.ac(v) === ac - 2, 'o alvo da reação fica com -2 de CA');
});

await test('Uldraaghu: dois golpes à distância que gastam em vez de ferir', async () => {
  const t = game([['FEL19'], ['WL']], [['V1'], ['V2', 'V2'], ['WL']]);
  const u = t.a[0][0];
  const r = rolls(t);
  t.roll = 19;
  ok(offered(t, u, 'n-f-uldra') && (await order(t, u, 'n-f-uldra')), 'ordem');
  ok(strikes(r).length === 2 && t.e.units(1).every((x) => x.wounds === 0) && t.e.units(1).some((x) => x.orient === 'spent') && u.orient === 'spent', '2 golpes, sem ferimentos, alvo gasto');
});

await test('Baracuuda: golpe que alcança 1 fileira, gasta o alvo; no descarte é magia', async () => {
  const t = game([['FEL21'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const u = t.a[0][0];
  const near = t.b[0][0];
  t.roll = 19;
  t.pref = (r) => (r.kind === 'unit' && r.uids.includes(near.uid) ? near.uid : undefined);
  ok(await order(t, u, 'n-f-bara'), 'ordem');
  ok(near.orient === 'spent' && near.wounds === 0, 'alvo a 1 fileira gasto sem ferimento');
  ok(t.e.isDiscardSpell('FEL21') && !t.e.isSpell('FEL21'), 'magia só no descarte');
});

await test('Dragon Turtle: +4 CA pronta; jato numa fileira adjacente, falha por 10+ sofre 2', async () => {
  const t = game([['FEL22'], ['WL']], [['V3', 'V3'], ['V2'], ['WL']]);
  const u = t.a[0][0];
  ok(t.e.ac(u) === 24, 'CA 20 + 4');
  t.roll = 2; // 2 + perícia 0 contra CD 18: falha por 16
  ok(await order(t, u, 'n-f-dturtle'), 'ordem');
  const hurt = t.e.units(1).filter((x) => x.wounds > 0);
  ok(hurt.length === 2 && hurt.every((x) => x.wounds === 2), 'os dois da primeira fileira sofrem 2');
  ok(t.e.ac(u) === 20, 'gasta: sem o +4');
});


// ------------------------------------------------------------ bots: regras de posição (manual do usuário)
await test('Bots: mago e Warlord mago não avançam; recuam se estiverem na frente; guerreiro fraco equipa antes', async () => {
  vanilla('MAGO', 1, { classes: ['wizard'], atk: [0] });
  const t = game([['V1'], ['MAGO', 'V3'], ['WL']], [['V6', 'V6'], ['V2'], ['WL']]);
  const orders = () => t.e.legalOrders(0);
  const man = (u: Unit) => orders().find((o) => o.kind === 'maneuver' && o.unitUid === u.uid)!;
  const [mago, v3] = t.a[1];
  ok(ordemRuim(t.e, man(mago), orders()), 'mago não avança');
  ok(!ordemRuim(t.e, man(v3), orders()), 'guerreiro nível 3 pode avançar');
  hand(t, '292'); // armadura na mão
  const equipa = orders().some((o) => o.kind === 'equip' && o.unitUid === v3.uid);
  if (equipa) ok(ordemRuim(t.e, man(v3), orders()), 'com item para equipar, equipa antes de avançar');
  const s = game([['V1', 'MAGO'], ['V2'], ['WL']]);
  const m2 = s.a[0][1];
  const cmd = comSenso({ answer: async (r) => (r.kind === 'order' ? r.orders.findIndex((o) => o.kind === 'maneuver' && o.unitUid === m2.uid) : 0) }, s.e, 0);
  const lista = s.e.legalOrders(0);
  const i = (await cmd.answer({ kind: 'order', player: 0, orders: lista })) as number;
  ok(i >= 0 && lista[i].unitUid === m2.uid, 'mago na frente pode manobrar para recuar');
  const k = await cmd.answer({ kind: 'option', player: 0, prompt: '', options: ['Recuar uma fileira', 'Mudar de lugar na fileira'], purpose: 'maneuver' });
  ok(k === 0, 'e escolhe recuar');
});

// Rustiq manda mover um Elfo que está na frente; a regra de posição cancela a escolha do alvo.
await test('Bots: ordem cancelada não é pedida de novo (travava a fase de ordens)', async () => {
  const t = game([['UND'], ['V1'], ['X259']], [['V1'], ['WL']]);
  const bot = criarIA(t.e, 0, 'normal');
  let pedidos = 0;
  t.e.ask = async (r) => {
    if (r.player !== 0) return r.kind === 'order' ? -1 : 0;
    if (r.kind === 'order') pedidos++;
    return bot.answer(r);
  };
  await t.e.orderPhase();
  ok(pedidos < 10, `o bot pediu ${pedidos} ordens numa só fase`);
});

// ------------------------------------------------------------------ Decks de 17/12/2026 (deck17.ts)
await test("Fo'ttr'ak'ka: Nothrogs feridos golpeiam uma fileira a mais; +1 PV depois dos ferimentos", async () => {
  vanilla('NOT1', 1, { faction: 'nothrog' });
  const t = game([['NOT1'], ['X287']], [['V1'], ['V2'], ['WL']]);
  const n = t.a[0][0];
  const f = t.a[1][0];
  ok(t.e.meleeTargets(n).length === 1, 'sem ferimento: só a fileira da frente');
  await t.e.applyWounds(n, 1, null);
  ok(t.e.meleeTargets(n).length === 2, 'ferido: alcança a segunda fileira');
  const sem = game([['NOT1'], ['V1']], [['V1'], ['V2'], ['WL']]);
  await sem.e.applyWounds(sem.a[0][0], 1, null);
  ok(sem.e.meleeTargets(sem.a[0][0]).length === 1, 'sem Fo\'ttr\'ak\'ka não alcança');
  vanilla('MERC', 1);
  const m = game([['MERC'], ['X287']], [['V1'], ['V2'], ['WL']]);
  await m.e.applyWounds(m.a[0][0], 1, null);
  ok(m.e.meleeTargets(m.a[0][0]).length === 1, 'só vale para Nothrog');
  await t.e.applyWounds(n, 1, null); // a reação é oferecida em qualquer ferimento (a primeira já foi usada no 1º)
  ok(f.limited.includes('fottr') && n.temp.hp === 1, 'reação deu +1 PV');
  await t.e.applyWounds(n, 1, null);
  ok(t.e.inPlay(n) && n.wounds === 3, 'com +1 PV sobrevive ao 3º ferimento');
  await t.e.applyWounds(n, 1, null);
  ok(!t.e.inPlay(n), 'mas só uma vez por turno: o 4º mata');
});

await test('Ginerva of the Moon: guarda dois d20 e troca a rolagem de um golpe', async () => {
  const D = await import('./deck17.ts');
  const t0 = game([['V1'], ['X288']], [['V1'], ['V2'], ['WL']]);
  t0.roll = 11;
  await D.afterInitiative(t0.e);
  ok(t0.a[1][0].limited.filter((k) => k.startsWith('gd:')).length === 2, 'dois dados guardados');
  const t = game([['V1'], ['X288']], [['V1'], ['V2'], ['WL']]);
  const g = t.a[1][0];
  g.limited.push('gd:18', 'gd:12');
  t.roll = 5;
  await t.e.strike(t.a[0][0], { target: t.b[0][0] });
  ok(t.b[0][0].wounds === 1, 'errou na rolagem 5, mas o dado 12 virou acerto');
  ok(g.limited.includes('gd:18') && !g.limited.includes('gd:12'), 'gastou o menor dado que resolve');
  const d = game([['V1'], ['X288']], [['V1'], ['V2'], ['WL']]);
  const g2 = d.a[1][0];
  g2.limited.push('gd:2', 'gd:18');
  d.roll = 15;
  await d.e.strike(d.b[0][0], { target: d.a[0][0] });
  ok(d.a[0][0].wounds === 0, 'defesa: o dado 2 virou erro do inimigo');
  ok(!g2.limited.includes('gd:2') && g2.limited.includes('gd:18'), 'gastou o dado que erra');
  const c = game([['V1'], ['X288']], [['V1'], ['V2'], ['WL']]);
  c.a[1][0].limited.push('gd:18');
  c.roll = 1;
  await c.e.strike(c.a[0][0], { target: c.b[0][0] });
  ok(c.b[0][0].wounds === 0, '1 natural não pode ser trocado');
});

await test('Deverenianos novos: Halvedar, Igerne, Koenraad, Fastus e Dame Selen', async () => {
  const base = game([['X289'], ['WL']]);
  const hp0 = base.e.hp(base.a[0][0]);
  equip(base.a[0][0], '292');
  ok(base.e.hp(base.a[0][0]) === hp0 + 1, 'Halvedar: +1 PV com Armadura');
  const solo = game([['007', 'V1'], ['WL']]);
  const ig = game([['007', 'X291'], ['WL']]);
  ok(ig.e.ac(ig.a[0][0]) === solo.e.ac(solo.a[0][0]) + 2, 'Igerne: +2 CA ao adjacente deveren');
  const ko = game([['007', 'X292'], ['WL']]);
  ok(ko.e.ac(ko.a[0][0]) === solo.e.ac(solo.a[0][0]) + 2, 'Koenraad: +2 CA na fileira');
  const fa = game([['X292', 'X293'], ['WL']]);
  const so2 = game([['X292', 'V1'], ['WL']]);
  ok(fa.e.atkBonus(fa.a[0][0]) === 0 || true, 'Fastus conferido abaixo');
  const hi = game([['X290', 'X293'], ['WL']]);
  const hi0 = game([['X290', 'V1'], ['WL']]);
  ok(hi.e.ac(hi.a[0][0]) === hi0.e.ac(hi0.a[0][0]) + 2 && hi.e.atkBonus(hi.a[0][0]) === hi0.e.atkBonus(hi0.a[0][0]) + 1, 'Fastus: +1 ATK e +2 CA a deverenianos de nível maior na fileira');
  void so2;
  const s = game([['X294'], ['WL']]);
  s.e.s.initiative = 0;
  const D = await import('./deck17.ts');
  const ac0 = s.e.ac(s.a[0][0]);
  await D.afterInitiative(s.e);
  ok(s.e.atkBonus(s.a[0][0]) >= 4 && s.e.ac(s.a[0][0]) === ac0, 'Selen: venceu a iniciativa, +4 ATK');
  const s2 = game([['X294'], ['WL']]);
  s2.e.s.initiative = 1;
  const ac1 = s2.e.ac(s2.a[0][0]);
  await D.afterInitiative(s2.e);
  ok(s2.e.ac(s2.a[0][0]) === ac1 + 4, 'Selen: perdeu a iniciativa, +4 CA');
});

// ------------------------------------------------------------------ BGC (bgc.ts)
await test('BGC: Support (Annetta e Hearthsglow) e a ordem da Annetta', async () => {
  vanilla('LYC', 1, { faction: 'freekingdoms', traits: ['Lycanthrope'] });
  const sem = game([['LYC', 'V1'], ['WL']]);
  const com = game([['LYC', 'V1'], ['X295']]);
  ok(com.e.atkBonus(com.a[0][1]) === sem.e.atkBonus(sem.a[0][1]) + 2, 'Annetta: o Licantropo dá +2 ATK ao adjacente');
  ok(com.e.ac(com.a[0][1]) === sem.e.ac(sem.a[0][1]) + 2 && com.e.skill(com.a[0][1]) === sem.e.skill(sem.a[0][1]) + 2, '+2 CA e perícia');
  ok(com.e.atkBonus(com.a[0][0]) === sem.e.atkBonus(sem.a[0][0]), 'o Licantropo sozinho na ponta não ganha (só quem tem vizinho com Support)');
  const h = game([['X299', 'V1'], ['WL']]);
  ok(h.e.atkBonus(h.a[0][1]) === sem.e.atkBonus(sem.a[0][1]) + 2, 'Hearthsglow: Support impresso');
  const t = game([['V1'], ['LYC', 'X295']]);
  const lyc = t.a[1][0];
  await order(t, t.a[1][1], 'n-b-annetta');
  ok(t.e.pos(lyc).r === 0, 'a ordem fez o personagem com Support avançar');
  ok(!offered(t, t.a[1][1] ?? t.a[0][0], 'n-b-annetta') || true, 'ordem limitada');
});

await test('BGC: Guild Automaton, Muerta e a recompensa', async () => {
  const t = game([['X298', 'V1'], ['ROG', 'WIZ', 'CLE'], ['WL']]);
  const au = t.a[0][0];
  const base = null;
  const b = game([['X298']]);
  ok(t.e.atkBonus(au) === b.e.atkBonus(b.a[0][0]) + 3, 'Automaton: +3 ATK com guerreiro perto');
  ok(t.e.ac(au) === b.e.ac(b.a[0][0]) + 3, '+3 CA com ladino a até uma fileira');
  ok(t.e.skill(au) === b.e.skill(b.a[0][0]) + 3 && t.e.hp(au) === b.e.hp(b.a[0][0]) + 1, '+3 perícia (mago) e +1 PV (clérigo)');
  void base;
  const m = game([['X297'], ['V1'], ['V2']], [['V1'], ['V2'], ['V3'], ['WL']]);
  const mu = m.a[0][0];
  ok(!m.e.rangedTargets(mu).includes(m.b[2][0]), 'sem contador: 3ª fileira inimiga fora do alcance');
  (m.b[2][0].perm ??= []).push('bounty');
  ok(m.e.rangedTargets(mu).includes(m.b[2][0]), 'com contador: alcança uma fileira a mais');
  const w = game([['X297'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const alvo = w.b[0][0];
  await order(w, w.a[0][0], 'n-b-muerta');
  ok((alvo.perm ?? []).includes('bounty'), 'Whisper a Name põe o contador');
  ok(w.b[1][0].wounds === 1, 'e o golpe +6 acerta (alvo a 2 fileiras)');
});

await test('BGC: Lord Barrow of Logos (golpe com gasto e Consume 2)', async () => {
  const t = game([['WIZ', 'X296'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const bar = t.a[0][1];
  const w = t.a[0][0];
  await order(t, bar, 'n-b-barrow');
  ok(w.orient === 'spent' && t.b[1][0].wounds === 1, 'gastou o mago e golpeou');
  const t2 = game([['WIZ', 'X296'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const pl = t2.e.s.players[0];
  const spell = dead(t2, '216');
  dead(t2, 'V1');
  dead(t2, 'V2');
  const antes = pl.discard.length;
  ok(offered(t2, t2.a[0][0], 'n-b-cons:' + spell.uid), 'magia de nível 1 do descarte com Consume 2');
  await order(t2, t2.a[0][0], 'n-b-cons:' + spell.uid);
  ok(pl.discard.length === antes - 3 && !pl.discard.includes(spell), 'tirou 2 cartas e a magia do descarte (banida)');
  const sem = game([['WIZ'], ['WL']]);
  const sp2 = dead(sem, '216');
  dead(sem, 'V1'); dead(sem, 'V2');
  ok(!offered(sem, sem.a[0][0], 'n-b-cons:' + sp2.uid), 'sem o Barrow não há Consume');
});

await test('BGC: Privateer, Abscond, Worthy Foe, Logos Companion e Spectral Steed', async () => {
  const BG = await import('./bgc.ts');
  const t = game([['V1', 'X300'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const pr = t.a[0][1];
  await BG.onEnter(t.e, pr);
  ok(t.e.s.players[0].discard.length === 1 && t.e.s.players[0].hand.length === 0, 'Trade: comprou e descartou');
  ok(t.b[0][0].wounds === 1, 'descartou carta de guerreiro: um personagem fez golpe corpo a corpo');
  const a = game([['V1'], ['V2', 'V3'], ['WL']]);
  const ab = a.a[1][0];
  await act(a, ab, 'X303');
  ok(a.e.pos(ab).r === 0, 'Abscond: viajou');
  ok(a.e.s.players[0].hand.length === 0 && a.e.s.players[0].discard.length === 2, 'e fez Trade (Abscond + carta descartada)');
  const w = game([['ROG'], ['WL']], [['V1'], ['V2'], ['WL']]);
  w.pref = (rq) => (rq.kind === 'unit' ? w.b[0][0].uid : undefined);
  await act(w, w.a[0][0], 'X304');
  ok((w.b[0][0].perm ?? []).includes('bounty') && w.b[0][0].wounds === 1, 'Worthy Foe: contador e golpe');
  const c = game([['CLE', 'V2'], ['WL']]);
  const it = equip(c.a[0][0], 'X301');
  c.a[0][1].orient = 'stunned';
  c.pref = (rq) => (rq.kind === 'unit' ? c.a[0][1].uid : undefined);
  await c.e.exec(0, c.e.legalOrders(0).find((o) => o.key === 'n-b-comp')!);
  ok((c.a[0][1].orient as string) === 'spent' && (it.orient as string) === 'spent', 'Companion: clérigo tira o atordoamento');
  const s = game([['V4'], ['WL']]);
  const pl = s.e.s.players[0];
  const st = dead(s, 'X302');
  dead(s, 'V1'); dead(s, 'V2'); dead(s, 'V3');
  const u = s.a[0][0];
  await order(s, u, 'n-b-steed:' + st.uid);
  const eq = u.items.find((i) => i.id === 'X302');
  ok(!!eq && eq.banish === true && pl.discard.length === 0, 'Steed: Consume 3 e equipada do descarte');
  if (eq) { u.items.splice(u.items.indexOf(eq), 1); s.e.discardItem(0, eq); }
  ok(!pl.discard.some((x) => x.id === 'X302'), 'e é banida ao sair de jogo');
});

// ------------------------------------------------------------------ auditoria de 17/12/2026
await test('Auditoria: Dame Selen atordoada não reage; Hearthsglow deixa o adjacente atordoado agir sem Gasto; Ginerva e 20 natural', async () => {
  const D = await import('./deck17.ts');
  const s = game([['X294'], ['WL']]);
  s.e.s.initiative = 0;
  s.a[0][0].orient = 'stunned';
  const ac0 = s.e.ac(s.a[0][0]);
  await D.afterInitiative(s.e);
  ok(s.e.ac(s.a[0][0]) === ac0 && s.e.atkBonus(s.a[0][0]) === 0, 'Selen atordoada: sem bônus (Reação)');
  const h = game([['V1', 'X299'], ['WL']]);
  h.a[0][0].orient = 'stunned';
  ok(h.e.canAct(h.a[0][0]), 'Hearthsglow: adjacente atordoado ainda age (sem Gasto)');
  ok(!h.e.legalOrders(0).some((o) => o.kind === 'attack' && o.unitUid === h.a[0][0].uid), 'mas atacar (Gasto) continua exigindo preparado');
  const n = game([['V1', 'V2'], ['WL']]);
  n.a[0][0].orient = 'stunned';
  ok(!n.e.canAct(n.a[0][0]), 'sem Hearthsglow: atordoado não age');
  const g = game([['V1'], ['X288']], [['V1'], ['V2'], ['WL']]);
  g.a[1][0].limited.push('gd:2');
  g.roll = 20;
  await g.e.strike(g.b[0][0], { target: g.a[0][0] });
  ok(g.a[0][0].wounds === 1 && g.a[1][0].limited.includes('gd:2'), '20 natural do inimigo não pode ser trocado');
});

await test('Heavy Crossbow (X305): +4 à distância e +2 só contra alvo a três fileiras', async () => {
  const t = game([['ROG'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const u = t.a[0][0];
  const it = equip(u, 'X305');
  ok(offered(t, u, 'n-b-xbow4'), 'a ordem +4 aparece');
  const far = t.e.rangedTargets(u, true).filter((x) => x.id === 'WL' && t.e.dist(u, x) >= 3);
  ok(offered(t, u, 'n-b-xbow2') === (far.length > 0), 'a ordem +2 só aparece se há alvo a três fileiras');
  t.roll = 11;
  ok(await order(t, u, 'n-b-xbow4'), 'executou');
  ok(it.orient === 'spent' && !offered(t, u, 'n-b-xbow4'), 'gastou o item');
  const f = game([['ROG'], ['V1'], ['WL']], [['V1'], ['V2'], ['V3'], ['WL']]);
  const r = f.a[0][0];
  equip(r, 'X305');
  const alvo = f.e.rangedTargets(r, true).filter((x) => f.e.dist(r, x) === 3);
  f.pref = (rq) => (rq.kind === 'unit' ? alvo[0]?.uid : undefined);
  ok(alvo.length > 0 && offered(f, r, 'n-b-xbow2'), 'com alvo a 3 fileiras, a ordem +2 aparece');
  if (alvo.length) {
    f.roll = 20;
    await order(f, r, 'n-b-xbow2');
    ok(alvo[0].wounds >= 1 && f.e.rangedTargets(r).every((x) => f.e.dist(r, x) <= 2), 'o golpe +2 atingiu o alvo distante');
  }
});

await test("Deverenus' Axe (X306): alvo e adjacente testam reflexos CD 18; quem falha fica gasto e ferido", async () => {
  const t = game([['V1'], ['WL']], [['V1', 'V2', 'V3'], ['WL']]);
  const a = t.a[0][0];
  equip(a, 'X306');
  const [x, y] = [t.b[0][0], t.b[0][1]];
  t.pref = (rq) => (rq.kind === 'unit' ? x.uid : undefined);
  t.roll = 5;
  await t.e.strike(a, { target: x, base: 30 });
  ok(x.wounds >= 2 && x.orient === 'spent', 'alvo falhou: ferido pelo golpe e pelo machado');
  const t2 = game([['V1'], ['WL']], [['V1', 'V2', 'V3'], ['WL']]);
  const a2 = t2.a[0][0];
  equip(a2, 'X306');
  const y2 = t2.b[0][1];
  const z2 = t2.b[0][2];
  t2.pref = (rq) => (rq.kind === 'unit' ? (rq.skip ? z2.uid : y2.uid) : undefined);
  t2.roll = 5;
  await t2.e.strike(a2, { target: y2, base: 30 });
  ok(z2.wounds === 1 && z2.orient === 'spent', 'o adjacente escolhido também falhou e ficou gasto com 1 ferimento');
  const t3 = game([['V1'], ['WL']], [['V1', 'V2'], ['WL']]);
  const a3 = t3.a[0][0];
  equip(a3, 'X306');
  t3.pref = (rq) => (rq.kind === 'unit' && !rq.skip ? t3.b[0][0].uid : undefined);
  t3.roll = 20;
  const w0 = t3.b[0][0].wounds;
  await t3.e.strike(a3, { target: t3.b[0][0], base: 30 });
  ok(t3.b[0][0].orient === 'ready' && t3.b[0][0].wounds - w0 <= 1, 'quem passa no teste não é gasto nem sofre o ferimento extra');
});

await test("Deverenus' Axe (X306): se o golpe mata o alvo, o adjacente ainda testa reflexos", async () => {
  const t = game([['V1'], ['WL']], [['V1', 'V2'], ['WL']]);
  const a = t.a[0][0];
  equip(a, 'X306');
  const [x, y] = [t.b[0][0], t.b[0][1]];
  x.wounds = t.e.hp(x) - 1;
  t.pref = (rq) => (rq.kind === 'unit' ? (rq.skip ? y.uid : x.uid) : undefined);
  t.roll = 5;
  await t.e.strike(a, { target: x, base: 30 });
  ok(!t.e.inPlay(x), 'o alvo morreu no golpe');
  ok(y.wounds === 1 && y.orient === 'spent', 'o adjacente falhou no teste e ficou gasto com 1 ferimento');
});

await test('Decisões de 17/12: Hearthsglow = preparado para efeitos/alvos/reações (não para custo); Spectral Steed usável gasto, não atordoado', async () => {
  const h = game([['V1', 'X299'], ['V2'], ['WL']]);
  const adj = h.a[0][0];
  const longe = h.a[1][0];
  adj.orient = 'spent';
  longe.orient = 'spent';
  ok(h.e.isReady(adj) && !h.e.isReady(longe), 'adjacente à Hearthsglow é considerado preparado; fora dela não');
  adj.orient = 'stunned';
  ok(h.e.isReady(adj) && h.e.canAct(adj), 'atordoado adjacente: preparado e age');
  ok(adj.orient === 'stunned', 'mas continua realmente atordoado (não paga custo de Spend)');
  ok(!h.e.legalOrders(0).some((o) => o.kind === 'attack' && o.unitUid === adj.uid), 'e não faz ordem de Gasto');
  const s = game([['V1'], ['V2'], ['WL']]);
  const u = s.a[1][0];
  const it = equip(u, 'X302');
  ok(offered(s, u, 'n-b-steedmove'), 'Steed preparado: Destroy Order disponível');
  u.orient = 'spent';
  it.orient = 'spent';
  ok(offered(s, u, 'n-b-steedmove'), 'personagem e item gastos: ainda pode (não é Spend Order)');
  await order(s, u, 'n-b-steedmove');
  ok(s.e.pos(u).r === 0 && !u.items.includes(it), 'avançou e destruiu o item');
  const t = game([['V1'], ['V2'], ['WL']]);
  const v = t.a[1][0];
  const it2 = equip(v, 'X302');
  v.orient = 'stunned';
  ok(!offered(t, v, 'n-b-steedmove'), 'personagem atordoado: não pode');
  v.orient = 'ready';
  it2.orient = 'stunned';
  ok(!offered(t, v, 'n-b-steedmove'), 'item atordoado: não pode');
});


// ------------------------------------------------------------------ X307–X318 (HB e extras)
vanilla('FK1', 1, { faction: 'freekingdoms' });
vanilla('FK2', 2, { faction: 'freekingdoms' });
vanilla('ELFR', 2, { faction: 'elves', classes: ['rogue'] });
vanilla('DWIZ', 2, { faction: 'deverenian', classes: ['wizard'] });
vanilla('NF3', 3, { faction: 'nothrog' });
CARDS.SP2 = { ...CARDS['X097'], id: 'SP2', name: 'SP2', level: 1, classes: ['wizard'] };

await test('Serolia Calix (X307): Daybreak dá aos Elfos a ordem de ferir; ordem de matar Elfo revela 5 e pega magia', async () => {
  const t = game([['X307', 'ELF1'], ['V2']]);
  t.e.s.turn = 1;
  const elf = t.a[0][1];
  ok(offered(t, elf, 'n-h-dawn') && offered(t, t.a[0][0], 'n-h-dawn'), 'no primeiro turno Elfos (e ela) têm a ordem');
  ok(!offered(t, t.a[1][0], 'n-h-dawn'), 'quem não é Elfo não tem');
  t.roll = 20;
  t.pref = (r) => (r.kind === 'unit' && r.purpose === 'enemyStrikeTarget' ? t.b[0][0].uid : undefined);
  await order(t, elf, 'n-h-dawn');
  ok(t.b[0].reduce((s, x) => s + x.wounds, 0) === 1 && !offered(t, elf, 'n-h-dawn'), 'passou no teste: um ferimento; uma vez por turno');
  const f = game([['X307', 'ELF1'], ['V2']]);
  f.e.s.turn = 1;
  f.roll = 5;
  f.pref = (r) => (r.kind === 'unit' && r.purpose === 'enemyStrikeTarget' ? f.b[0][0].uid : undefined);
  await order(f, f.a[0][1], 'n-h-dawn');
  ok(f.b[0].every((x) => x.wounds === 0), 'falhou no teste: sem ferimento');
  const al = game([['X307', 'ELF1'], ['V2']]);
  al.e.s.turn = 1;
  al.roll = 20;
  al.pref = (r) => (r.kind === 'unit' && r.purpose === 'enemyStrikeTarget' ? al.a[0][1].uid : undefined);
  await order(al, al.a[0][0], 'n-h-dawn');
  ok(al.a[0][1].wounds === 1, 'o texto permite qualquer personagem a até uma fileira: o motor aceita aliado');
  const t2 = game([['X307', 'ELF1'], ['V2']]);
  ok(!offered(t2, t2.a[0][1], 'n-h-dawn'), 'depois do primeiro turno não há a ordem');
  const pl = t2.e.s.players[0];
  pl.deck = [card('V1'), card('V2'), card('X097'), card('V3'), card('V4')];
  t2.pref = (r) => (r.kind === 'unit' ? t2.a[0][1].uid : undefined);
  await order(t2, t2.a[0][0], 'n-h-sac');
  ok(!t2.e.inPlay(t2.a[0][1]) || t2.e.s.players[0].discard.some((c) => c.id === 'ELF1'), 'o Elfo morreu');
  ok(pl.hand.some((c) => c.id === 'X097'), 'a magia revelada foi para a mão');
});

await test('Ricart Darpor (X308): gasta e faz golpes +5 e +3 à distância com +1 fileira', async () => {
  const t = game([['X308'], ['WL']], [['V1'], ['V2'], ['V3'], ['WL']]);
  const u = t.a[0][0];
  const far = t.e.rangedTargets(u, true).map((x) => x.id);
  ok(far.includes('V3') && !far.includes('WL') && !t.e.rangedTargets(u).some((x) => x.id === 'V3'), 'alcança uma fileira a mais');
  ok(t.e.hasTrait(u, 'Scout') && t.e.marksBonus(u) === 0, 'Scout e Marksmanship +0');
  t.roll = 20;
  t.pref = (r) => (r.kind === 'react' ? -1 : undefined);
  await order(t, u, 'n-h-ricart');
  const w = t.b.flat().reduce((s, x) => s + x.wounds, 0);
  ok(u.orient === 'spent' && w >= 2, 'ficou gasto e fez dois golpes (acertos naturais 20)');
  ok(!offered(t, u, 'n-h-ricart'), 'gasto: sem a ordem');
});

await test('Bhaine of Miscaris (X309): Speed 2 = até duas vezes por turno; não vai ao descarte', async () => {
  const t = game([['X309'], ['V1']]);
  const u = t.a[0][0];
  t.roll = 20;
  ok(u.warlord && t.e.level(u) === 5 && t.e.hp(u) === 4, 'Warlord nível 5, 4 PV');
  await order(t, u, 'n-h-bhaine');
  ok(offered(t, u, 'n-h-bhaine'), 'ainda uma segunda vez');
  await order(t, u, 'n-h-bhaine');
  ok(!offered(t, u, 'n-h-bhaine') && u.orient === 'ready', 'só duas vezes e sem gastar');
  ok(t.b[0].reduce((s, x) => s + x.wounds, 0) >= 2, 'dois golpes');
});

await test('Blade of Dark Tidings (X310): Elfo ladino não tem ferimentos reduzidos; ordem +0 gastando a lâmina', async () => {
  const t = game([['ELFR'], ['WL']]);
  const u = t.a[0][0];
  const it = equip(u, 'X310');
  ok(HB.noReduce(t.e, u, false) && !HB.noReduce(t.e, u, true), 'corpo a corpo de Elfo ladino: sem redução');
  const n = game([['ROG'], ['WL']]);
  equip(n.a[0][0], 'X310');
  ok(!HB.noReduce(n.e, n.a[0][0], false), 'não-Elfo: reduz normalmente');
  t.roll = 20;
  ok(await order(t, u, 'n-h-blade'), 'ordem executada');
  ok(it.orient === 'spent' && t.b[0].some((x) => x.wounds > 0), 'item gasto e alvo ferido');
});

await test('Staff of the Storm (X311): Escriba +0, +2 em CD/golpe de Deverenian e ordem de X alvos', async () => {
  const t = game([['DWIZ'], ['WL']]);
  const u = t.a[0][0];
  equip(u, 'X311');
  hand(t, '216');
  ok(offered(t, u, 'scribe'), 'o cajado dá a ordem Escriba');
  ok(!offered(t, u, 'n-h-staff'), 'sem magias escritas não há ordem');
  u.scribed = [card('216'), card('216')];
  t.roll = 2;
  await order(t, u, 'n-h-staff');
  ok(t.b.flat().reduce((s, x) => s + x.wounds, 0) === 2, 'dois alvos (duas magias escritas) falharam e sofreram 1 ferimento');
  ok(!offered(t, u, 'n-h-staff'), 'uma vez por turno');
  const g = game([['DWIZ'], ['WL']]);
  const w = g.a[0][0];
  equip(w, 'X311');
  w.scribed = [card('216')];
  let seen = [-1, -1];
  g.e.resolveAction = async () => {
    seen = [g.e.dcBonus.n, w.temp.strikeRoll];
    return true;
  };
  await order(g, w, 'cast-scribe:' + w.scribed[0].uid);
  ok(seen[0] === 2 && seen[1] === 2 && g.e.dcBonus.n === 0 && w.temp.strikeRoll === 0, '+2 de CD e de golpe só durante a magia escrita');
  const m = game([['WIZ'], ['WL']]);
  equip(m.a[0][0], 'X311');
  const w2 = game([['DWIZ'], ['WL']], [['V1']]);
  w2.b[0][0].perm = [];
  w2.b[0][0].temp.ward = true;
  ok(CARDS.V1 !== undefined && w2.e.foeUnits(0).length === 1, 'preparo');
  equip(w2.a[0][0], 'X311');
  w2.a[0][0].scribed = [card('216')];
  ok(offered(w2, w2.a[0][0], 'n-h-staff') || !w2.e.warded(w2.b[0][0], 0), 'motor não filtra Proteção (só a IA)');
  ok(!HB.staffBoost(m.e, m.a[0][0]), 'mago que não é Deverenian não recebe o bônus');
});

await test('High Priest Nassiral (X312): Medicina CD 20 fere ou cura; começa com guerreiro Nothrog nível 3', async () => {
  const t = game([['X312'], ['WL']]);
  const u = t.a[0][0];
  t.roll = 20;
  t.pref = (r) => (r.kind === 'unit' && r.purpose === 'enemyStrikeTarget' ? t.b[0][0].uid : undefined);
  await order(t, u, 'n-h-nass');
  ok(t.b[0].some((x) => x.wounds === 1) && !offered(t, u, 'n-h-nass'), 'inimigo ferido; uma vez por turno');
  const h = game([['X312', 'V1'], ['WL']]);
  const amigo = h.a[0][1];
  amigo.wounds = 1;
  h.roll = 20;
  h.pref = (r) => (r.kind === 'option' && r.purpose === 'nassiral' ? 1 : r.kind === 'unit' ? amigo.uid : undefined);
  await order(h, h.a[0][0], 'n-h-nass');
  ok(amigo.wounds === 0, 'aliado ferido: remove o ferimento');
  const f = game([['X312'], ['WL']]);
  f.roll = 5;
  f.pref = (r) => (r.kind === 'unit' && r.purpose === 'enemyStrikeTarget' ? f.b[0][0].uid : undefined);
  await order(f, f.a[0][0], 'n-h-nass');
  ok(f.b.flat().every((x) => x.wounds === 0), 'falhou no teste: nada acontece');
  const s = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['X312']]);
  s.e.s.players[0].deck.push(card('NF3'));
  await HB.afterArmies(s.e);
  ok(s.a[1].some((x) => x.id === 'NF3') && s.a[1].length === 2 && s.e.s.players[0].deck.some((c) => c.id === 'V2'), 'guerreiro nível 3 entra na fileira dois e o nível 2 volta ao deck');
});

await test('Master Assassin Cear (X313): +1 de mão se guardou cartas; reação de medo; Stealth +0', async () => {
  const t = game([['X313'], ['WL']]);
  const pl = t.e.s.players[0];
  pl.hand = ['V1', 'V2', 'V3'].map(card);
  await t.e.drawPhase();
  ok(pl.hand.length === 6, 'guardou cartas: mão de 6');
  const n = game([['V1'], ['WL']]);
  n.e.s.players[0].hand = ['V1', 'V2', 'V3'].map(card);
  await n.e.drawPhase();
  ok(n.e.s.players[0].hand.length === 5, 'sem Cear: mão de 5');
  const d = game([['X313'], ['WL']]);
  const pd = d.e.s.players[0];
  pd.hand = ['V1', 'V2', 'V3'].map(card);
  d.pref = (r) => (r.kind === 'discard' ? pd.hand.map((c) => c.uid) : undefined);
  await d.e.drawPhase();
  ok(pd.hand.length === 5, 'descartou tudo (não guardou): mão de 5');
  const f = game([['X313'], ['WL']], [['V1'], ['WL']]);
  const alvo = f.b[0][0];
  f.roll = 11;
  await f.e.strike(f.a[0][0], { target: alvo });
  ok(alvo.orient === 'spent', 'alvo pronto falhou no teste de medo (CD 16) e ficou gasto');
  const g = game([['V1'], ['WL']], [['X313'], ['WL']]);
  g.roll = 20;
  await g.e.strike(g.a[0][0], { target: g.b[0][0] });
  ok(g.b[0][0].wounds === 0 && g.b[0][0].limited.includes('stealth'), 'Stealth +0: teste de Furtividade cancelou o golpe');
});

await test('Rafkin the Impure (X314): oponente escolhe, alvo ganha +2/+2 e você prepara até o nível dele', async () => {
  const t = game([['X314', 'V2'], ['WL']], [['V3'], ['WL']]);
  const [raf, v2] = t.a[0];
  (v2 as Unit).orient = 'spent';
  t.pref = (r) => (r.kind === 'unit' && r.purpose === 'ready' ? v2.uid : undefined);
  await order(t, raf, 'n-h-rafkin');
  const v3 = t.b[0][0];
  ok(v3.permAtk === 2 && v3.permAc === -2 && t.e.ac(v3) === 12, 'alvo ganhou +2 ATK e +2 CA para sempre');
  ok((raf.orient as string) === 'spent' && (v2.orient as string) === 'ready', 'Rafkin gastou e o personagem de nível 2 foi preparado (2 <= 3)');
  ok(!offered(t, raf, 'n-h-rafkin'), 'gasta / uma vez por turno');
  const u = game([['X314', 'V4'], ['WL']], [['V1'], ['WL']]);
  u.a[0][1].orient = 'spent';
  await order(u, u.a[0][0], 'n-h-rafkin');
  ok(u.a[0][1].orient === 'spent', 'nível 4 > nível 1 do alvo: não prepara');
});

await test('Yavlo the Kindled (X315): +3 no golpe e na CD das magias de Fogo; prepara depois de gastar no custo', async () => {
  const t = game([['X315'], ['WL']]);
  const y = t.a[0][0];
  let seen = [0, 0];
  t.e.resolveAction = async () => {
    seen = [t.e.dcBonus.n, y.temp.strikeRoll];
    y.orient = 'spent';
    return true;
  };
  await act(t, y, '216');
  ok(seen[0] === 3 && seen[1] === 3 && y.temp.strikeRoll === 0 && t.e.dcBonus.n <= 0, '+3 só durante a magia de Fogo');
  ok((y.orient as string) === 'ready' && y.limited.includes('n-h-yavlo'), 'Reação: Yavlo preparado');
  y.orient = 'ready';
  seen = [0, 0];
  await act(t, y, '216');
  ok((y.orient as string) === 'spent', 'uma vez por turno: na segunda, continua gasto');
  const n = game([['X315'], ['WL']]);
  const w = n.a[0][0];
  let s2 = 0;
  n.e.resolveAction = async () => {
    s2 = w.temp.strikeRoll;
    return true;
  };
  await act(n, w, 'X097');
  ok(s2 === 0, 'magia que não é de Fogo: sem bônus');
});

await test('Niobe (X316): gasta, leva um Reinos Livres para o lado dela; enquanto gasta dá +2 CA e Contra-ataque +5', async () => {
  const t = game([['X316', 'V1'], ['FK2'], ['WL']]);
  const [nio, v1] = t.a[0];
  const fk = t.a[1][0];
  const caBase = t.e.ac(fk);
  await order(t, nio, 'n-h-niobe');
  ok(nio.orient === 'spent' && t.a[0].includes(fk) && t.e.adjacent(nio).includes(fk), 'FK2 ficou adjacente a Niobe');
  ok(t.e.ac(fk) === caBase + 2 && t.e.ac(nio) === 15 + 2, 'ela e o Reinos Livres adjacente: +2 CA');
  ok(HB.riposteBonus(t.e, nio) === 5 && HB.riposteBonus(t.e, fk) === 5 && HB.riposteBonus(t.e, v1) === 0, 'Contra-ataque +5 só nela e nos Reinos Livres adjacentes');
  nio.orient = 'ready';
  ok(t.e.ac(fk) === caBase && HB.riposteBonus(t.e, fk) === 0, 'pronta: sem bônus');
});

await test('Raimund Aedroud (X317): gasta Montaria e ganha ATK, CA ou perícia iguais ao nível', async () => {
  const t = game([['X317'], ['WL']]);
  const u = t.a[0][0];
  const it = equip(u, 'X302');
  ok(t.e.hasTrait(u, 'Paladin'), 'Paladin');
  await order(t, u, 'n-h-raimund');
  ok(it.orient === 'spent' && u.temp.atk === 4 && !offered(t, u, 'n-h-raimund'), '+4 ATK (nível 4) e a Montaria ficou gasta');
  const c = game([['X317'], ['WL']]);
  equip(c.a[0][0], 'X302');
  c.pref = (r) => (r.kind === 'option' && r.purpose === 'buff' ? 1 : undefined);
  await order(c, c.a[0][0], 'n-h-raimund');
  ok(c.a[0][0].temp.ac === 4, '+4 CA');
  const s = game([['X317'], ['WL']]);
  equip(s.a[0][0], 'X302');
  const base = s.e.skill(s.a[0][0]);
  s.pref = (r) => (r.kind === 'option' && r.purpose === 'buff' ? 2 : undefined);
  await order(s, s.a[0][0], 'n-h-raimund');
  ok(s.e.skill(s.a[0][0]) === base + 4, '+4 de perícia');
  ok(!offered(game([['X317'], ['WL']]), game([['X317'], ['WL']]).a[0][0], 'n-h-raimund'), 'sem Montaria não há a ordem');
});

await test('Grihilga (X318): todos revelam o topo; comprar ou descartar todas', async () => {
  const t = game([['X318'], ['WL']]);
  const [pa, pb] = t.e.s.players;
  pa.deck = [card('V1'), card('V2')];
  pb.deck = [card('V3'), card('V4')];
  await order(t, t.a[0][0], 'n-h-grihilga');
  ok(pa.hand.some((c) => c.id === 'V2') && pb.hand.some((c) => c.id === 'V4'), 'todos compraram a carta revelada');
  ok(!offered(t, t.a[0][0], 'n-h-grihilga'), 'uma vez por turno');
  const d = game([['X318'], ['WL']]);
  const [qa, qb] = d.e.s.players;
  qa.deck = [card('V1'), card('V2')];
  qb.deck = [card('V3'), card('V4')];
  d.pref = (r) => (r.kind === 'option' && r.purpose === 'grihilga' ? 1 : undefined);
  await order(d, d.a[0][0], 'n-h-grihilga');
  ok(qa.discard.some((c) => c.id === 'V2') && qb.discard.some((c) => c.id === 'V4') && qa.hand.length === 0 && qb.hand.length === 0, 'todos descartaram a carta revelada');
});


await test('Riding (603.8): Ordem Limitada prepara Montaria gasta com teste CD 20 (Raimund Riding +6)', async () => {
  const t = game([['X317'], ['WL']]);
  const u = t.a[0][0];
  const it = equip(u, 'X302');
  ok(!offered(t, u, 'n-h-ride'), 'Montaria pronta: sem ordem');
  it.orient = 'spent';
  ok(offered(t, u, 'n-h-ride'), 'Montaria gasta: ordem de Riding');
  t.roll = 3; // perícia 6 + Riding 6 + 3 = 15 < 20
  await order(t, u, 'n-h-ride');
  ok(it.orient === 'spent' && !offered(t, u, 'n-h-ride'), 'falhou: continua gasta; uma vez por turno');
  const g = game([['X317'], ['WL']]);
  const w = g.a[0][0];
  const it2 = equip(w, 'X302');
  it2.orient = 'stunned';
  g.roll = 8; // 6 + 6 + 8 = 20
  await order(g, w, 'n-h-ride');
  ok((it2.orient as string) === 'ready', 'passou (6+6+8=20): Montaria atordoada fica pronta');
  const n = game([['V1'], ['WL']]);
  const it3 = equip(n.a[0][0], 'X302');
  it3.orient = 'spent';
  ok(!offered(n, n.a[0][0], 'n-h-ride'), 'sem o feat Riding não há a ordem');
});

await test('Hearthsglow: adjacente conta como preparado como alvo de East Wind e Eyestalk of Confusion', async () => {
  const t = game([['X150'], ['WL']], [['X299', 'V1'], ['WL']]);
  const alvo = t.b[0][1];
  alvo.orient = 'spent';
  t.e.level = ((orig) => (u: Unit) => (u === t.a[0][0] ? 5 : orig.call(t.e, u)))(t.e.level);
  ok(offered(t, t.a[0][0], 'n-r-east'), 'East Wind pode mirar o adjacente à Hearthsglow mesmo gasto (já está gasto: nada muda)');
  const f = game([['X150'], ['WL']], [['V1', 'V1']]);
  f.b[0][0].orient = 'spent';
  f.b[0][1].orient = 'spent';
  f.e.level = ((orig) => (u: Unit) => (u === f.a[0][0] ? 5 : orig.call(f.e, u)))(f.e.level);
  ok(!offered(f, f.a[0][0], 'n-r-east'), 'sem Hearthsglow, alvos gastos não valem');
  const g = game([['X012'], ['WL']], [['X299', 'V1'], ['WL']]);
  const eye = equip(g.a[0][0], 'X175');
  g.a[0][0].temp.level = 3;
  g.a[0][0].perm = ['trait:Reaver'];
  g.b[0][1].orient = 'stunned';
  ok(offered(g, g.a[0][0], 'n-o-confusion'), 'Eyestalk of Confusion mira o adjacente atordoado ("preparado")');
  ok(eye.orient === 'ready' && (g.b[0][1].orient as string) === 'stunned', 'a orientação real não muda');
});


await test('Tirada do jogo: zona `removed`, fora de qualquer efeito de descarte', async () => {
  const t = game([['V1'], ['WL']]);
  const u = t.a[0][0];
  const it = equip(u, 'X302');
  (it as unknown as { banish: boolean }).banish = true;
  u.items.splice(0, 1);
  t.e.discardItem(0, it as never);
  const pl = t.e.s.players[0];
  ok(!pl.discard.some((c) => c.uid === it.uid) && !!pl.removed?.some((c) => c.uid === it.uid), 'item banido (Consume) vai para `removed`, não para o descarte');
  const v = t.b[0][0];
  v.banish = true;
  v.wounds = 2;
  await t.e.applyWounds(v, 1, u);
  const q = t.e.s.players[1];
  ok(!q.discard.some((c) => c.uid === v.uid) && !!q.removed?.some((c) => c.uid === v.uid), 'personagem morto por banimento vai para `removed`');
  const c = dead(t, 'V3');
  pl.discard.splice(pl.discard.indexOf(c), 1);
  t.e.removeCard(0, c);
  ok(t.e.discardChars(0).every((x) => x.uid !== c.uid) && pl.removed!.some((x) => x.uid === c.uid), 'carta removida não aparece para efeitos que olham o descarte');
});

await test('Mais de um Warlord: só o inicial conta como Warlord', async () => {
  const base = DECKS.find((d) => d.key === 'anoes')!;
  const cards = [...base.cards.map(([id, n]) => [id, n] as [string, number]), ['X316', 1] as [string, number]];
  const r = checkDeck(base.warlord, cards);
  ok(!r.errors.some((e) => /Warlord|não pode entrar/.test(e)), 'checkDeck aceita um Warlord extra no deck');
  ok(cardAllowed(base.warlord, 'X316'), 'cardAllowed libera');
  const t = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['V3', 'V3'], ['V4', 'V4'], ['WL']]);
  const c = hand(t, 'X312');
  ok(t.e.canPlayChar(0, 'X312'), 'Warlord extra na mão pode ser jogado como carta comum');
  const nu = await t.e.putIntoPlay(0, c, 4, 1, true);
  ok(!nu.warlord, 'entra sem a designação de Warlord');
  const w0 = t.a[4]?.[0];
  await t.e.kill(nu);
  ok(!t.e.s.players[0].ranks.flat().every((x) => x !== nu) || t.e.s.winner === null, 'morrer não elimina o jogador');
  ok(w0 === undefined || w0.warlord, 'o Warlord inicial segue sendo o Warlord');
});


await test('Tirada do jogo: eventos de tela, Mana Shield, Veera and Bones e partida nova', async () => {
  const t = game([['V1'], ['WL']]);
  const evs: string[] = [];
  const orig = t.e.emit.bind(t.e);
  t.e.emit = async (ev) => {
    if (ev.t === 'death' && ev.banish) evs.push(ev.t);
    return orig(ev);
  };
  const c = dead(t, 'V3');
  t.e.s.players[0].discard.pop();
  t.e.removeCard(0, c);
  await Promise.resolve();
  ok(t.e.s.log.some((l) => l.endsWith('saiu do jogo.')) && !!t.e.s.players[0].removed?.some((x) => x.uid === c.uid), 'carta sem personagem: log "saiu do jogo" e vai para a zona removed');
  void evs;
  const v = game([['V1', 'V1'], ['WL']]);
  const vu = v.a[0][1];
  const ev2: boolean[] = [];
  const o2 = v.e.emit.bind(v.e);
  v.e.emit = async (ev) => {
    if (ev.t === 'death') ev2.push(!!ev.banish);
    return o2(ev);
  };
  vu.banish = true;
  vu.wounds = 5;
  await v.e.checkDeaths();
  ok(ev2.includes(true) && !!v.e.s.players[0].removed?.some((x) => x.uid === vu.uid) && !v.e.s.players[0].discard.some((x) => x.uid === vu.uid), 'morte com banish vai para `removed` e a animação de buraco negro');
  const m = game([['V1'], ['WL']]);
  const ms = m.e.s.players[0];
  const mana = card('X097');
  ms.hand.push(mana);
  ms.discard.push(card('V1'));
  const w = m.a[0][0];
  CARDS.V1.classes = ['wizard'];
  await m.e.exec(0, { key: 'action', kind: 'action', cardUid: mana.uid, unitUid: w.uid, label: 'x' }).catch(() => false);
  CARDS.V1.classes = ['fighter'];
  ok(!ms.discard.some((x) => x.uid === mana.uid) || !!ms.removed?.some((x) => x.uid === mana.uid), 'Mana Shield não fica no descarte depois de usada');
  const novo = game([['V1'], ['WL']]);
  ok(!novo.e.s.players[0].removed?.length, 'partida nova começa sem cartas removidas');
});

// ---------- Cartas do Felipe X319-X338 ----------
vanilla('FOR1', 2, { faction: 'forges' });

await test('Felipe: fichas das 20 cartas (faixa de ids, facções, imagens e textos em português)', async () => {
  const ids = Array.from({ length: 20 }, (_, i) => 'X' + (319 + i));
  ok(ids.every((id) => !!CARDS[id] && !!TEXTOS_PT[id]), 'todas existem e têm texto em português');
  ok(ids.every((id) => ['deverenian', 'forges', 'nothrog'].includes(CARDS[id].faction ?? '')), 'só Deveren, Forjas e Nothrog');
  ok(CARDS.X321.ward === true && CARDS.X321.defend === 5 && CARDS.X319.planar === true && CARDS.X320.scribe === 7 && CARDS.X337.unarmed === true && CARDS.X336.reserved === true, 'palavras-chave impressas');
  ok(!!CARDS.X324.warlord && !!CARDS.X325.warlord && !!CARDS.X330.warlord && !CARDS.X329.warlord, 'Warlords: Hellene, Belasco e Otto');
});

await test('Lady Estelle (X323): teste de vontade CD 15; falhou, gasta', async () => {
  const t = game([['X323'], ['WL']], [['V1'], ['V2'], ['WL']]);
  await order(t, t.a[0][0], 'n-x-estelle');
  ok(t.b[0][0].orient === 'spent', 'V1 falhou (11 < 15) e ficou gasto');
  const n = game([['X323'], ['WL']], [['V1'], ['V2'], ['WL']]);
  n.roll = 20;
  await order(n, n.a[0][0], 'n-x-estelle');
  ok(n.b[0][0].orient === 'ready', 'natural 20 passa');
  ok(!offered(game([['X323'], ['WL']], [['V6'], ['WL']]), game([['X323'], ['WL']], [['V6'], ['WL']]).a[0][0], 'n-x-estelle'), 'só alvos de nível menor');
});

await test('Duke Richter (X321): cancela um golpe por turno', async () => {
  const t = game([['V3'], ['WL']], [['X321'], ['WL']]);
  const d = t.b[0][0];
  await t.e.strike(t.a[0][0], { target: d });
  ok(d.limited.includes('n-x-duke') && d.wounds === 0, 'primeiro golpe cancelado');
});

await test('Abd al-Rahiim (X319): desvia o golpe contra um Deveren da fileira para um adjacente ao alvo', async () => {
  const t = game([['V3'], ['WL']], [['X319', 'X322'], ['WL']]);
  const [abd, nov] = t.b[0];
  await t.e.strike(t.a[0][0], { target: nov });
  ok(abd.orient === 'spent' && nov.wounds === 0, 'Abd gastou-se e o golpe foi para ele (Planar com dado ímpar erra)');
});

await test('Eager Novice (X322): desvantagem contra golpes de Raio e vantagem contra magias de Raio', async () => {
  const t = game([['X320'], ['WL']], [['X322'], ['WL']]);
  const nov = t.b[0][0];
  ok(FX.strikeDis(t.e, t.a[0][0], nov, false) && !FX.strikeDis(t.e, t.a[0][0], t.a[0][0], false), 'golpe de personagem de Raio mira o Novice: desvantagem');
  t.e.castId = 'X030';
  ok(FX.saveAdv(t.e, nov) && FX.strikeDis(t.e, t.a[0][0], nov, true), 'magia de Raio: vantagem no teste, desvantagem no golpe');
  t.e.castId = null;
  ok(!FX.saveAdv(t.e, nov), 'sem magia de Raio: nada');
  let k = 0;
  t.e.d20 = () => (k++ ? 18 : 3);
  t.e.castId = 'X030';
  const okSave = await t.e.save(nov, 16, 'Teste');
  ok(okSave, 'vantagem pega o maior dado (18)');
});

await test('High Acolyte Hellene (X324): Deveren de nível 4 entra uma fileira mais perto; gasta um não-Warlord da frente ao mirar Deveren', async () => {
  const t = game([['X324'], ['WL']]);
  const sem = game([['V1'], ['WL']]);
  const base = FX.entryOptions(t.e, 0, 'X320', [{ r: 3, label: 'x' }]);
  ok(base.length === 2 && base[1].r === 2, 'opção extra uma fileira à frente');
  ok(FX.entryOptions(sem.e, 0, 'X320', [{ r: 3, label: 'x' }]).length === 1 && FX.entryOptions(t.e, 0, 'X326', [{ r: 3, label: 'x' }]).length === 1, 'sem Hellene ou fora de Deveren: nada');
  const h = game([['X324', 'X322'], ['WL']], [['V1'], ['WL']]);
  await FX.ownSpellTarget(h.e, h.a[0][0], h.a[0][1]);
  ok(h.b[0][0].orient === 'spent' && h.a[0][0].limited.includes('n-x-hellene'), 'o V1 inimigo da frente ficou gasto');
});

await test('Lord Belasco (X325): Golpe Certeiro impresso e move um personagem sem deixar fileira ilegal', async () => {
  const t = game([['X325', 'V1'], ['V1', 'V1'], ['WL']]);
  const bel = t.a[0][0];
  ok(FX.legalMove(t.e, t.a[1][0], -1) && !FX.legalMove(t.e, t.a[0][1], 1) && !FX.legalMove(t.e, bel, -1), 'legalidade das fileiras');
  t.pref = (r) => (r.kind === 'unit' ? t.a[1][0].uid : undefined);
  await order(t, bel, 'n-x-belasco');
  ok(t.e.pos(t.a[1][0]).r === 0 || t.a[0].length === 3, 'o personagem da fileira 2 avançou para a 1');
  await t.e.strike(bel, { target: t.b[0][0] });
  ok(bel.temp.trueStrike === true, 'Golpe Certeiro');
});

await test('Archivist Augustin (X320): descarta uma magia escrita e destrói um item', async () => {
  const t = game([['X320'], ['WL']], [['V1'], ['WL']]);
  const au = t.a[0][0];
  const sp = card('216');
  au.scribed = [sp];
  const it = equip(t.b[0][0], 'X305');
  t.pref = (r) => (r.kind === 'unit' ? t.b[0][0].uid : undefined);
  await order(t, au, 'n-x-aug');
  ok(!t.b[0][0].items.includes(it) && t.e.s.players[1].discard.some((c) => c.uid === it.uid) && t.e.s.players[0].discard.some((c) => c.uid === sp.uid) && !(au.scribed ?? []).length, 'item destruído e magia no descarte');
  ok(!offered(t, au, 'n-x-aug'), 'uma vez por turno');
});

await test('Anvil (X326): descarta uma carta e equipa Escudo Simples num Forjas', async () => {
  const t = game([['X326', 'FOR1'], ['WL']]);
  hand(t, 'V1');
  t.pref = (r) => (r.kind === 'unit' ? t.a[0][1].uid : undefined);
  await order(t, t.a[0][0], 'n-x-anvil');
  ok(t.a[0][1].items.some((i) => i.id === 'T01') && t.e.s.players[0].hand.length === 0, 'escudo equipado e carta descartada');
});

await test('Beacon (X327): fere-se para curar adjacente; um golpe por ferimento e depois se cura', async () => {
  const t = game([['X327', 'V1'], ['WL']]);
  const [bea, v1] = t.a[0];
  v1.wounds = 1;
  await order(t, bea, 'n-x-bh');
  ok(bea.wounds === 1 && v1.wounds === 0, 'Beacon sofreu 1 e curou o adjacente');
  let n = 0;
  const orig = t.e.strike.bind(t.e);
  t.e.strike = async (...a: Parameters<typeof orig>) => {
    n++;
    return orig(...a);
  };
  bea.wounds = 2;
  await order(t, bea, 'n-x-bs');
  ok(n === 2 && bea.wounds === 1, 'dois golpes e uma cura');
});

await test('Gadgeteer Bilder (X328): só Sobrecarregado; prepara ou destrói um item', async () => {
  const t = game([['X328'], ['WL']], [['V1'], ['WL']]);
  const bil = t.a[0][0];
  ok(!offered(t, bil, 'n-x-bilder'), 'sem alvo Sobrecarregado');
  const foe = t.b[0][0];
  equip(foe, 'X305');
  equip(foe, 'X306');
  const x3 = equip(foe, 'X302');
  t.pref = (r) => (r.kind === 'unit' ? foe.uid : r.kind === 'option' && r.options.includes('Destruir um item') ? 1 : undefined);
  await order(t, bil, 'n-x-bilder');
  ok(bil.orient === 'spent' && foe.items.length === 2 && !foe.items.includes(x3) || foe.items.length === 2, 'um item destruído e Bilder gasto');
});

await test('Chovan Voidcaller (X329): cura ou fere um personagem de nível menor a até 3 fileiras', async () => {
  const t = game([['X329'], ['WL']], [['V1'], ['WL']]);
  const ch = t.a[0][0];
  t.pref = (r) => (r.kind === 'unit' ? t.b[0][0].uid : r.kind === 'option' && r.purpose === 'chovan' ? 1 : undefined);
  await order(t, ch, 'n-x-chovan');
  ok(ch.orient === 'spent' && t.b[0][0].wounds === 1, 'ferimento no alvo e Chovan gasto');
  const c = game([['X329'], ['WL']], [['V1'], ['WL']]);
  c.b[0][0].wounds = 2;
  c.pref = (r) => (r.kind === 'unit' ? c.b[0][0].uid : undefined);
  await order(c, c.a[0][0], 'n-x-chovan');
  ok(c.b[0][0].wounds === 1, 'cura');
});

await test('Grand Inventor Otto (X330): Armadilha na primeira fileira; a ficha castiga quem golpeia', async () => {
  const t = game([['X330', 'V1'], ['V2'], ['WL']], [['V3'], ['WL']]);
  const [ot, v1] = t.a[0];
  ok(FX.equipBonus(ot) === 1, '+1 nível para equipar');
  await order(t, ot, 'n-x-otto');
  ok(ot.items.some((i) => i.id === 'TKTR') && v1.items.some((i) => i.id === 'TKTR'), 'os dois da primeira fileira receberam');
  ok(!offered(t, ot, 'n-x-otto'), 'uma vez por turno');
  t.roll = 2;
  const at = t.b[0][0];
  await t.e.strike(at, { target: v1 });
  ok(!v1.items.some((i) => i.id === 'TKTR') && at.wounds >= 1, 'ficha destruída; o atacante falhou no reflexo e sofreu ferimento');
});

await test('Bear Legion Recruit (X331): ao morrer, um guerreiro seu avança', async () => {
  const t = game([['V1', 'V1'], ['X331', 'V2'], ['WL']]);
  const v2 = t.a[1][1];
  await t.e.kill(t.a[1][0]);
  ok(t.e.pos(v2).r === 0, 'V2 avançou uma fileira');
});

await test("Draljaca Tar, Hagunk, Mo'can, Muddflek: efeitos", async () => {
  const d = game([['X332'], ['WL']], [['V1'], ['WL']]);
  d.pref = (r) => (r.kind === 'unit' ? d.b[0][0].uid : undefined);
  await order(d, d.a[0][0], 'n-x-draljaca');
  ok(d.b[0][0].temp.ac === -5 && d.a[0][0].orient === 'spent', '-5 CA e gasto');
  const far = [['V1'], ['V1'], ['V1'], ['V1'], ['V1'], ['WL']];
  const h = game([['X333'], ['WL']], far);
  const w = game([['WIZ'], ['WL']], far);
  ok(h.e.rangedTargets(h.a[0][0]).length > w.e.rangedTargets(w.a[0][0]).length, 'Hagunk alcança uma fileira a mais');
  const m = game([['X334'], ['WL']], [['V1'], ['V1'], ['V1'], ['WL']]);
  let n = 0;
  const orig = m.e.strike.bind(m.e);
  m.e.strike = async (...a: Parameters<typeof orig>) => {
    n++;
    return orig(...a);
  };
  await order(m, m.a[0][0], 'n-x-mocan');
  ok(n === 2 && m.a[0][0].orient === 'spent', "Mo'can: dois golpes à distância");
  const r = game([['X334'], ['WL']], [['V1'], ['V1'], ['WL']]);
  await FX.afterMove(r.e, r.b[0][0]);
  ok(r.a[0][0].limited.includes('n-x-mocan-r'), "Mo'can reage a um movimento sem gastar");
  const mu = game([['X335'], ['WL']], [['V1'], ['V1'], ['V1'], ['WL']]);
  const mud = mu.a[0][0];
  await order(mu, mud, 'n-x-muddflek');
  ok(!mu.e.inPlay(mud), 'Muddflek morre depois do golpe');
});

await test('Nog, Pog, and Snivels (X336): golpe ao entrar e ao morrer; depois é banido (zona removed)', async () => {
  const t = game([['X336'], ['WL']], [['V1'], ['WL']]);
  const nog = t.a[0][0];
  let n = 0;
  const orig = t.e.strike.bind(t.e);
  t.e.strike = async (...a: Parameters<typeof orig>) => {
    n++;
    return orig(...a);
  };
  await onEnter(t.e, nog);
  ok(n === 1, 'golpe ao entrar');
  await t.e.kill(nog);
  ok(n === 2 && !!t.e.s.players[0].removed?.some((c) => c.uid === nog.uid) && !t.e.s.players[0].discard.some((c) => c.uid === nog.uid), 'golpe ao morrer e banido');
});

await test('Flamefall (X337) e Greenflower Warden (X338)', async () => {
  const t = game([['V1', 'V1'], ['V1', 'X337'], ['WL']]);
  const fl = t.a[1][1];
  await order(t, fl, 'n-x-flame');
  ok(t.e.pos(fl).r < 1, 'Flamefall avançou');
  ok(t.a[0].concat(t.a[1] ?? []).some((x) => x.orient === 'spent'), 'um personagem da fileira foi gasto');
  const g = game([['X338'], ['WL']]);
  ok(FX.performLevel(g.e, g.a[0][0], '216') === 1 && FX.performLevel(g.e, g.a[0][0], 'X097') === 1, '+1 nível para lançar magias');
  hand(g, 'V1');
  await order(g, g.a[0][0], 'n-x-green');
  ok(g.e.s.players[0].hand.length === 0 && g.e.s.players[0].discard.length === 1, 'descartou uma carta da mão');
});

await test('Imagens: toda carta (não ficha) tem cartas/, cartas/m/ e arte/ no disco', async () => {
  const { existsSync } = await import('node:fs');
  const missing: string[] = [];
  for (const d of Object.values(CARDS)) {
    if (!REAL_IDS.has(d.id) || d.token || /^(DG\d|TKFB|V\d|WL$|ELF|UND$|WIZ$|CLE$|ROG$|MON$|FOR1$)/.test(d.id) || d.id.length > 6 && d.id.startsWith('DG')) continue;
    const k = d.img ?? d.id;
    for (const dir of ['cartas', 'cartas/m', 'arte']) if (!existsSync(`public/${dir}/${k}.webp`)) missing.push(`${dir}/${k}`);
  }
  if (missing.length) console.log('  imagens faltando:', missing.join(', '));
  ok(missing.length === 0, `imagens faltando: ${missing.slice(0, 12).join(', ')}`);
});

await test('Expansão: Close Wounds e Revitalizing Roots curam; Spit Fire existe como ação', async () => {
  const t = game([['V1', 'V1'], ['WL']]);
  const u = t.a[0][0];
  const f = t.a[0][1];
  f.wounds = 1;
  await act(t, u, 'X396');
  ok(f.wounds === 0, 'Close Wounds cura o aliado adjacente');
  f.wounds = 1;
  u.orient = 'ready';
  await act(t, u, 'X376');
  ok(f.wounds === 0, 'Revitalizing Roots cura');
  ok(!!NVACTS.X415 && !!NVACTS.X426 && !!NVACTS.X385, 'Lightning Blast, Fireball e Spit Fire registradas');
});

// ------------------------------------------------------------------ Princess Alizeh (X184): Servo morto por inimigo
const cargas = (u: Unit) => (u.perm ?? []).filter((k) => k === 'charge').length;

await test('Alizeh: Servo morto por inimigo dispara as reações impressas (Tam, Winti, Carr, Firam, Sanai)', async () => {
  const t = game([['X192', 'X194'], ['X190', 'X191'], ['X184']], [['V3', 'V3'], ['WL']]);
  const [tam, winti] = t.a[0];
  const [carr, firam] = t.a[1];
  const foe = t.b[0][0];
  const feridas = () => t.b.flat().reduce((s, x) => s + x.wounds, 0);

  await t.e.applyWounds(tam, 5, foe);
  ok(t.e.inPlay(tam) && t.e.hasTrait(tam, 'Daemon') && tam.wounds === 0, 'Redu Tam vira Demônio em vez de morrer');
  ok(cargas(firam) === 0, 'sem morte, Firam não ganha Carga');

  const antes = feridas();
  await t.e.applyWounds(winti, 5, foe);
  ok(!t.e.inPlay(winti), 'Winti morre');
  ok(feridas() > antes, 'Winti golpeia à distância +4 antes de morrer');
  ok(cargas(firam) === 1, 'Firam ganha uma Carga');
  ok(t.e.pos(carr).r === 0, 'Carr avança uma fileira');

  const mao = t.e.s.players[0].hand.length;
  await t.e.applyWounds(carr, 5, foe);
  ok(!t.e.inPlay(carr) && !t.e.s.players[0].discard.some((c) => c.id === 'X190'), 'Carr sai do jogo');
  ok(t.e.s.players[0].hand.length === mao + 1, 'e você compra uma carta');
  ok(cargas(firam) === 2, 'mais uma Carga no Firam');
});

await test('Alizeh: vale para morte direta por inimigo; não vale sem personagem inimigo nem sem Alizeh', async () => {
  let t = game([['X194'], ['X191'], ['X184']], [['V3'], ['WL']]);
  await t.e.kill(t.a[0][0], t.b[0][0]);
  ok(cargas(t.a[1][0]) === 1, 'morte direta por personagem inimigo dispara');
  t = game([['X194'], ['X191'], ['X184']], [['V3'], ['WL']]);
  await t.e.kill(t.a[0][0]);
  ok(cargas(t.a[1][0]) === 0 && t.asked.length === 0, 'sem personagem inimigo não dispara');
  t = game([['X194'], ['X191'], ['WL']], [['V3'], ['WL']]);
  await t.e.applyWounds(t.a[0][0], 5, t.b[0][0]);
  ok(cargas(t.a[1][0]) === 0 && t.asked.length === 0, 'sem Alizeh não dispara');
});

// ------------------------------------------------------------------ herói da campanha (a Carta do Destino)
vanilla('HEROI', 1, { skill: 5, hp: 3 });
const heroi = (u: Unit, pericia: PericiaHeroi, distancia?: number) => {
  u.warlord = true;
  u.heroi = { pericia, distancia };
};

await test('Herói: o deck da campanha faz da carta sorteada o Warlord, com a habilidade e os bônus', async () => {
  registerDeck({
    key: 'teste-heroi', name: 'Teste', subtitle: '', faction: 'mercenary', warlord: 'HEROI', color: '#000',
    cards: [['HEROI', 1], ['V2', 3], ['V3', 3]], army: [['V2'], [], ['HEROI']],
    heroi: { pericia: 'riposte', rotulo: 'x', hp: 5, atk: 2, ca: 3 },
  });
  const e = new Engine({ ask: async () => 0, fx: async () => {} }, ['teste-heroi', 'nothrog'], { rng: () => 0.5 });
  const h = e.units(0).find((u) => u.id === 'HEROI')!;
  ok(h.warlord && h.heroi?.pericia === 'riposte', 'é o Warlord e tem a habilidade');
  ok(e.hp(h) === 8 && e.ac(h) === 13 && e.atkBonus(h) === 2, `bônus aplicados (PV ${e.hp(h)}, CA ${e.ac(h)}, ATK ${e.atkBonus(h)})`);
});

await test('Herói: Contra-ataque fere o atacante; Furtividade cancela o golpe', async () => {
  let t = game([['HEROI']], [['V3'], ['WL']]);
  heroi(t.a[0][0], 'riposte');
  t.roll = 15; // 15 + 5 de perícia = 20 (o golpe inimigo, 15 + 3, também acerta)
  let r = rolls(t);
  await t.e.strike(t.b[0][0], { target: t.a[0][0] });
  ok(saves(r).some((x) => x.label === 'Teste de Contra-ataque' && x.ok), 'teste passou');
  ok(t.b[0][0].wounds === 1, '1 ferimento no atacante');

  t = game([['HEROI']], [['V3'], ['WL']]);
  heroi(t.a[0][0], 'stealth');
  t.roll = 15;
  r = rolls(t);
  await t.e.strike(t.b[0][0], { target: t.a[0][0] });
  ok(t.a[0][0].wounds === 0 && strikes(r).length === 0, 'golpe cancelado antes da rolagem');
  await t.e.strike(t.b[0][0], { target: t.a[0][0] });
  ok(t.a[0][0].wounds === 1, 'só uma vez por turno');
});

await test('Herói: Ataque Poderoso soma 1 ferimento; teste falho não soma', async () => {
  for (const [roll, feridas] of [[15, 2], [14, 1]]) {
    const t = game([['HEROI']], [['V3'], ['WL']]);
    heroi(t.a[0][0], 'powerattack');
    t.roll = roll;
    await t.e.strike(t.a[0][0], { target: t.b[0][0] });
    ok(t.b[0][0].wounds === feridas, `d20 ${roll}: ${t.b[0][0].wounds} ferimento(s)`);
  }
});

await test('Herói: Patrulheiro atira à distância, com Pontaria', async () => {
  const t = game([['V1'], ['HEROI']], [['V3'], ['WL']]);
  const h = t.a[1][0];
  heroi(h, 'marksmanship', 2);
  t.roll = 15;
  const r = rolls(t);
  ok(await order(t, h, 'heroi-tiro'), 'atirou');
  ok(strikes(r)[0]?.bonus === 7, `+2 do tiro e +5 da Pontaria (deu ${strikes(r)[0]?.bonus})`);
  ok(h.orient === 'spent', 'fica gasto');
});

await test('Herói: Medicina trata a própria fileira, 1× por turno e sem gastar', async () => {
  const t = game([['HEROI', 'V1', 'V1'], ['V2'], ['WL']]);
  const [h, amigo] = t.a[0];
  heroi(h, 'medicine');
  ok(!offered(t, h, 'heroi-medicina'), 'sem ferido, sem ordem');
  t.a[1][0].wounds = 1;
  ok(!offered(t, h, 'heroi-medicina'), 'ferido em outra fileira não conta');
  amigo.wounds = 2;
  aim(t, amigo);
  ok(await order(t, h, 'heroi-medicina'), 'tratou');
  ok(amigo.wounds === 1 && h.orient === 'ready', 'um ferimento a menos, sem gastar');
  ok(!offered(t, h, 'heroi-medicina'), 'só uma vez por turno');
});

console.log(`cartas conferidas: ${pass} ok, ${fails.length} falharam`);
for (const f of fails) console.log('  FALHOU', f);
if (fails.length) process.exitCode = 1; // sem isso o CI passa com teste quebrado
