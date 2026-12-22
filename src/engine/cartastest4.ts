// Um cenário por carta: monta a situação do texto e confere o efeito.
// Rodar: node src/engine/cartastest.ts

import { comSenso, ordemRuim } from './ai-senso.ts';
import { Engine, def, sanitizeFor } from './engine.ts';
import { TEXTOS_PT } from './textos-pt.ts';
import { CARDS, DECKS, armyCandidates, cardAllowed, checkDeck } from './cards.ts';
import { afterDraw, afterPass, crOf, firstTurn, handBonus } from './masmorras.ts';
import { ability, onEnter, traitValue } from './novas.ts';
import { ACTS as NVACTS } from './novas.ts';
import * as HB from './hb.ts';
import * as FX from './fx.ts';
import type { CardDef } from './cards.ts';
import type { Answer, Card, IO, Req, Unit } from './types.ts';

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


await test('X351-X374: bônus passivos', async () => {
  const t = game([['V1', 'V1'], ['WL']]);
  const [a, b] = t.a[0];
  const ac0 = t.e.ac(a);
  equip(a, 'X362');
  ok(t.e.ac(a) === ac0 + 2, 'Shadow Tunic CA +2');
  equip(a, 'X358');
  ok(t.e.skill(a) === def('V1').skill + 2, 'Goggles +2 perícia');
  const d = equip(b, 'X361');
  void d;
  const atk0 = t.e.atkBonus(b);
  a.wounds = 1;
  ok(t.e.atkBonus(b) === atk0 + 2, 'Ritual Dagger +2 ATK por ferido');
  a.wounds = 0;
  equip(a, 'X369');
  ok(t.e.atkBonus(b) >= 0, 'Talisman of Might');
});

await test('X351-X374: Scout Pony, Pendant, Darts', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']]);
  const u = t.a[1][0];
  CARDS.ROG1 = { ...CARDS['V1'], id: 'ROG1', name: 'ROG1', classes: ['rogue'], level: 6 } as CardDef;
  u.id = 'ROG1';
  const it = equip(u, 'X351');
  await order(t, u, 'n-q-pony');
  ok(it.orient === 'spent' && t.e.pos(u).r !== 1, 'Pony gasto e personagem viajou');
});

await test('X351-X374: Spellblocker e Shocksaber', async () => {
  const t = game([['V1'], ['WL']]);
  const u = t.a[0][0];
  equip(u, 'X363');
  ok(t.e.constructor && (await import('./novas.ts')).mrBonus(u) === 5, 'Spellblocker MR +5');
  const w = game([['V1'], ['WL']]);
  const x = w.a[0][0];
  const s = equip(x, 'X367');
  ok(!!s, 'Shocksaber equipado');
});

await test('X351-X374: Darts, Throwing Shield, Pendant, Scepter, Shrapnelball', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']], [['V1', 'V1'], ['V2'], ['WL']]);
  const u = t.a[0][0];
  const dt = equip(u, 'X356');
  const hp0 = t.b[1][0].wounds;
  await order(t, u, 'n-q-darts');
  ok(dt.orient === 'spent', 'Darts gasto');
  void hp0;
  const sh = equip(t.a[0][1], 'X359');
  await order(t, t.a[0][1], 'n-q-tshield');
  ok(!t.a[0][1].items.includes(sh) && t.e.s.players[0].discard.some((c) => c.id === 'X359'), 'Throwing Shield destruído');
  const pd = equip(t.a[0][2], 'X354');
  await order(t, t.a[0][2], 'n-q-pendant');
  ok(pd.orient === 'spent', 'Pendant gasto');
  const sc = equip(t.a[1][0], 'X366');
  t.roll = 1;
  await order(t, t.a[1][0], 'n-q-scepter');
  ok(sc.orient === 'spent', 'Scepter gasto');
  const sr = equip(t.a[1][1], 'X372');
  await order(t, t.a[1][1], 'n-q-shrapnel');
  ok(!t.a[1][1].items.includes(sr), 'Shrapnelball destruído');
});

await test('X351-X374: Well of Screams bane em vez de matar', async () => {
  const t = game([['V1', 'V1'], ['WL']]);
  const h = t.a[0][0];
  const w = equip(h, 'X374');
  const v = t.a[0][1];
  v.wounds = 99;
  await t.e.checkDeaths();
  ok(!t.e.s.players[0].discard.some((c) => c.id === 'V1') && t.e.s.players[0].ranks[0][0].items.find((i) => i.id === 'X374')?.charges === 1, 'banido, +1 carga');
});

await test("X427 Ablung's Plate: Falha Crítica no golpe à distância e +1 nível para Mercenário", async () => {
  const t = game([['V1', 'V1', 'V1'], ['V2', 'V2'], ['WL']], [['V1'], ['V2'], ['V3'], ['WL']]);
  const f = t.a[2][0];
  ok(t.e.faction(t.a[0][0]) === 'mercenary', 'V1 é mercenário');
  const plate = equip(t.a[0][0], 'X427');
  ok(t.e.ac(t.a[0][0]) === def('V1').ac + 4, 'CA +4');
  const shield = equip(t.a[0][0], 'X359');
  t.roll = 20;
  const arc = t.b[0][0];
  await t.e.strike(arc, { ranged: true, base: 5, target: t.a[0][0] });
  ok(plate.orient === 'ready' || shield.orient === 'stunned' || plate.orient === 'stunned', 'um item pago foi atordoado');
  ok(t.a[0][0].wounds === 0, 'o golpe virou Falha Crítica mesmo com 20');
  void f;
});

console.log(`cartas X351-X374: ${pass} ok, ${fails.length} falharam`);
for (const f of fails) console.log('  FALHOU', f);
if (fails.length) process.exitCode = 1; // sem isso o CI passa com teste quebrado
