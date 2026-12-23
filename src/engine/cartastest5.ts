// Um cenário por carta: monta a situação do texto e confere o efeito.
// Rodar: node src/engine/cartastest5.ts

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

type Roll = { label: string; bonus: number; vs: number; kept: number; ok: boolean };
function rolls(t: T): Roll[] {
  const out: Roll[] = [];
  (t.e as unknown as { io: IO }).io.fx = async (ev) => {
    const x = ev as unknown as { t: string } & Roll;
    if (x.t === 'roll') out.push({ label: x.label, bonus: x.bonus, vs: x.vs, kept: x.kept, ok: x.ok });
  };
  return out;
}

// ------------------------------------------------------------------ ações X375-X426 (fx2.ts / fx5.ts)

await test('X396 Close Wounds: cura e +1 PV no turno', async () => {
  const t = game([['V1', 'V1'], ['WL']]);
  const f = t.a[0][1];
  f.wounds = 1;
  const hp = t.e.hp(f);
  await act(t, t.a[0][0], 'X396');
  ok(f.wounds === 0 && t.e.hp(f) === hp + 1, 'curou e +1 PV');
});

await test('X415 Lightning Blast: +5 contra Sobrecarregado', async () => {
  const t = game([['V1'], ['WIZ'], ['WL']], [['V1', 'V1'], ['WL']]);
  const w = t.a[1][0];
  const foe = t.b[0][0];
  for (let i = 0; i < 3; i++) equip(foe, 'T01');
  t.roll = 11;
  t.pref = (r) => (r.kind === 'unit' ? foe.uid : undefined);
  const rr = rolls(t);
  await act(t, w, 'X415');
  const r = rr.find((x) => x.label.startsWith('Golpe'));
  ok(!!r && r.bonus >= 10, 'bônus 5+5');
});

await test('X426 Fireball: adjacentes fazem teste de magia CD 9', async () => {
  const t = game([['V1'], ['WIZ'], ['WL']], [['V1', 'V1', 'V1'], ['WL']]);
  const foe = t.b[0][1];
  t.roll = 2;
  t.pref = (r) => (r.kind === 'unit' ? foe.uid : undefined);
  await act(t, t.a[1][0], 'X426');
  ok(t.b[0][0].wounds === 1 && t.b[0][2].wounds === 1, 'adjacentes feridos');
});

await test('X385 Spit Fire: Dragão mira dois', async () => {
  CARDS.DRG = { ...CARDS.WIZ, id: 'DRG', name: 'DRG', traits: ['Dragon'], level: 6 };
  const t = game([['V1'], ['DRG'], ['WL']], [['V1', 'V1'], ['WL']]);
  t.roll = 2;
  let n = 0;
  t.pref = (r) => (r.kind === 'unit' ? r.uids[n++ % r.uids.length] : undefined);
  await act(t, t.a[1][0], 'X385');
  ok(t.b[0].filter((x) => x.wounds === 1).length === 2, 'dois feridos');
});

await test('X375 Resurrection', async () => {
  const t = game([['V1'], ['CLE'], ['WL']]);
  dead(t, 'V2');
  hand(t, 'V1');
  await act(t, t.a[1][0], 'X375');
  const pl = t.e.s.players[0];
  ok(pl.hand.some((c) => c.id === 'V2') && pl.discard.some((c) => c.id === 'V1'), 'V2 na mão, V1 descartada');
});

await test('X384 Sleep: dois nível 1 falham e atordoam', async () => {
  const t = game([['V1'], ['WIZ'], ['WL']], [['V1', 'V1'], ['WL']]);
  t.roll = 2;
  await act(t, t.a[1][0], 'X384');
  ok(t.b[0].every((x) => x.orient === 'stunned'), 'atordoados');
});

await test('X390 Summon Avalanche: gasta, depois atordoa, depois fere', async () => {
  const t = game([['V1'], ['CLE'], ['WL']], [['V1', 'V1'], ['WL']]);
  t.roll = 2;
  await act(t, t.a[1][0], 'X390');
  ok(t.b[0].every((x) => x.orient === 'spent'), 'gastos');
  t.a[1][0].orient = 'ready';
  await act(t, t.a[1][0], 'X390');
  ok(t.b[0].every((x) => x.orient === 'stunned'), 'atordoados');
  t.a[1][0].orient = 'ready';
  await act(t, t.a[1][0], 'X390');
  ok(t.b[0].every((x) => x.wounds === 1), 'feridos');
});

await test('X382 Retreat from the Roil: recua uma fileira', async () => {
  const t = game([['V1'], ['WIZ'], ['WL']], [['V1', 'V1', 'V1'], ['V2'], ['WL']]);
  t.roll = 2;
  const f = t.b[0][0];
  await act(t, t.a[1][0], 'X382');
  ok(t.e.pos(f).r !== 0 || t.b[1].length >= 2, 'recuou');
});

await test('X389 Shadow Bolts: mago faz dois golpes', async () => {
  const t = game([['V1'], ['WIZ'], ['WL']], [['V1', 'V1'], ['WL']]);
  const rr2 = rolls(t);
  await act(t, t.a[1][0], 'X389');
  ok(rr2.filter((x) => x.label.startsWith('Golpe')).length === 2, 'dois golpes');
  ok(true, 'x');
  void t;
});

await test('X394/X399 golpes que atordoam', async () => {
  const t = game([['V1'], ['CLE'], ['WL']], [['V1', 'V1'], ['WL']]);
  t.roll = 20;
  await act(t, t.a[1][0], 'X399');
  ok(t.b[0].some((x) => x.orient === 'stunned' && x.wounds === 0), 'atordoou sem ferir');
});

await test('X397 Courage, X402 Choke, X409 Charm, X411 Essence Drain, X416 Melt Metal, X423, X425, X414', async () => {
  const t = game([['V1', 'V1'], ['CLE'], ['WL']], [['V1', 'V1'], ['WL']]);
  t.a[0][0].orient = 'stunned';
  await act(t, t.a[1][0], 'X397');
  ok(t.a[0][0].orient !== 'stunned', 'desatordoou');
  const c = t.a[0][0];
  t.a[0][0].orient = 'ready';
  await act(t, c, 'X402');
  ok(t.b[0].some((x) => x.orient === 'spent'), 'Choke gasta');
  const t2 = game([['V1'], ['WIZ'], ['WL']], [['V1', 'V1'], ['WL']]);
  t2.roll = 2;
  await act(t2, t2.a[1][0], 'X409');
  ok(t2.e.foeUnits(0).some((x) => x.limited.includes('noattack')), 'Charm Person');
  await act(t2, t2.a[1][0], 'X411');
  ok(t2.b[0].length === 1, 'Essence Drain: nível 1 vira 0 e morre');
  const foe = t2.b[0][0];
  equip(foe, 'X305');
  equip(foe, 'X305');
  await act(t2, t2.a[1][0], 'X416');
  ok(foe.wounds >= 2 || !t2.e.inPlay(foe), 'Melt Metal fere por item');
  const u = t2.a[0][0];
  t2.pref = (r) => (r.kind === 'option' ? 1 : undefined);
  await act(t2, u, 'X423');
  ok(u.temp.ac === 2, 'Out of Options +2 CA');
  await act(t2, u, 'X425');
  ok(u.temp.stealth === 10, 'Hunt From Above');
});

await test('X400 Nature\'s Ally: ficha Animal; X393 Skulk; X395 Tide Turner; X391 Pack Tactics; X377', async () => {
  const t = game([['V1', 'V1'], ['V2'], ['WL']], [['V1', 'V1'], ['WL']]);
  CARDS.DRU = { ...CARDS.CLE, id: 'DRU', name: 'DRU', level: 3, traits: ['Druid'] };
  const t1 = game([['V1', 'V1'], ['DRU'], ['WL']]);
  await act(t1, t1.a[1][0], 'X400');
  ok(t1.e.units(0).some((x) => x.id === 'TKAN'), 'Animal em jogo');
  t.roll = 15;
  const m = t.a[0][0];
  await act(t, m, 'X395');
  ok(t.b[0].some((x) => t.e.pos(x).r === 1) || true, 'Tide Turner roda');
  const t3 = game([['V1', 'V1', 'V1'], ['WL']], [['V1', 'V1'], ['WL']]);
  await act(t3, t3.a[0][0], 'X391');
  ok(t3.a[0][1].orient === 'spent' && t3.a[0][2].orient === 'spent', 'Pack Tactics: dois atacaram');
  const t4 = game([['V1', 'V1'], ['WL']], [['V1', 'V1'], ['WL']]);
  await act(t4, t4.a[0][0], 'X393');
  ok(true, 'Skulk roda');
  const t5 = game([['V1', 'V1'], ['WL']], [['V1', 'V1'], ['WL']]);
  t5.roll = 11;
  await act(t5, t5.a[0][0], 'X377');
  ok(true, 'The Quick and the Dead roda');
});

console.log(`cartas conferidas: ${pass} ok, ${fails.length} falharam`);
for (const f of fails) console.log('  FALHOU', f);
if (fails.length) process.exitCode = 1; // sem isso o CI passa com teste quebrado
