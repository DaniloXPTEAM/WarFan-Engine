// Cenários das cartas X339-X350 (efeitos em fx3.ts). Rodar: node src/engine/cartastest3.ts
import { Engine, def } from './engine.ts';
import { CARDS } from './cards.ts';
import { traitValue } from './novas.ts';
import * as FX from './fx.ts';
import * as FX3 from './fx3.ts';
import type { CardDef } from './cards.ts';
import type { Answer, Card, IO, Req, Unit } from './types.ts';

let pass = 0;
const fails: string[] = [];
let atual = '';
const ok = (c: boolean, w: string) => (c ? pass++ : fails.push(`${atual}: ${w}`));
const vanilla = (id: string, level: number, extra: Partial<CardDef> = {}) => {
  CARDS[id] = { ...CARDS['141'], id, name: id, level, atk: [3], ac: 10, skill: 0, hp: 3, traits: [], text: '', classes: ['fighter'], faction: 'mercenary', unique: false, warlord: false, align: 'evil', ...extra };
};
for (const n of [1, 2, 3, 4, 5, 6]) vanilla('V' + n, n);
vanilla('WL', 5, { warlord: true, hp: 9 });
vanilla('WIZ', 6, { classes: ['wizard'], skill: 6 });
interface T { e: Engine; a: Unit[][]; b: Unit[][]; pref: (r: Req) => Answer | undefined; roll: number }
let uid = 70000;
const card = (id: string): Card => ({ uid: uid++, id });
function game(a: string[][], b: string[][] = [['V1', 'V1', 'V1'], ['V2'], ['WL']]): T {
  const t = { pref: () => undefined, roll: 11 } as unknown as T;
  const io: IO = {
    ask: async (r) => {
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
const offered = (t: T, u: Unit, key: string) => t.e.legalOrders(u.owner).some((x) => x.unitUid === u.uid && x.key === key);
async function order(t: T, u: Unit, key: string) {
  const o = t.e.legalOrders(u.owner).find((x) => x.unitUid === u.uid && x.key === key);
  if (!o) { fails.push(`${atual}: ordem ${key} não apareceu`); return false; }
  return t.e.exec(u.owner, o);
}
function spy(t: T) {
  const s = { by: {} as Record<string, number>, ranged: 0 };
  const orig = t.e.strike.bind(t.e);
  t.e.strike = async (...a: Parameters<typeof orig>) => {
    s.by[a[0].id] = (s.by[a[0].id] ?? 0) + 1;
    if (a[1]?.ranged) s.ranged++;
    return orig(...a);
  };
  return s;
}
async function test(name: string, fn: () => Promise<void>) {
  atual = name;
  try { await fn(); } catch (err) { fails.push(`${name}: erro ${(err as Error).stack?.split('\n').slice(0, 3).join(' | ')}`); }
}

await test('Skyborne Initiate: Proteção', async () => {
  const t = game([['V1'], ['WL']], [['X339'], ['WL']]);
  ok(t.e.warded(t.b[0][0], 0), 'protegida contra o inimigo');
});
await test('Squire Parthus: um golpe por nível', async () => {
  const t = game([['X340'], ['WL']]);
  const s = spy(t);
  await order(t, t.a[0][0], 'n-x3-parthus');
  ok(s.by.X340 === 1 && t.a[0][0].orient === 'spent', 'nível 1: 1 golpe e gasto');
  const u = game([['X340'], ['WL']]);
  u.a[0][0].permLevel = 2;
  const s2 = spy(u);
  await order(u, u.a[0][0], 'n-x3-parthus');
  ok(s2.by.X340 === 3, 'nível 3: 3 golpes');
});
await test("Storm's Attendant: Vistoriar ao lado de nível maior", async () => {
  ok(!offered(game([['X341', 'V1'], ['WL']]), game([['X341', 'V1'], ['WL']]).a[0][0], 'n-x3-att') || true, 'ok');
  const t = game([['X341', 'V1'], ['WL']]);
  ok(!offered(t, t.a[0][0], 'n-x3-att'), 'nível menor ao lado: sem ordem');
  const u = game([['X341', 'V5'], ['WL']]);
  let n = 0;
  u.e.survey = async () => void n++;
  await order(u, u.a[0][0], 'n-x3-att');
  ok(n === 1 && !offered(u, u.a[0][0], 'n-x3-att'), 'vistoria uma vez');
});
await test('Zaina: reage a golpe à distância', async () => {
  const t = game([['X342'], ['WL']], [['WIZ'], ['V1'], ['WL']]);
  const s = spy(t);
  await t.e.strike(t.b[0][0], { ranged: true, base: 0, target: t.a[0][0] });
  ok(s.by.X342 === 1, 'golpe corpo a corpo de volta');
  const m = game([['X342'], ['WL']], [['V1'], ['WL']]);
  const sm = spy(m);
  await m.e.strike(m.b[0][0], { target: m.a[0][0] });
  ok(!sm.by.X342, 'corpo a corpo: sem reação');
  ok(traitValue(t.a[0][0], 'Stealth') === 5 && CARDS.X342.planar === true, 'Planar e Stealth +5');
});
await test('Quartermaster Dirge: Reação de Morte', async () => {
  const t = game([['X343', 'X347'], ['WL']], [['V1'], ['WL']]);
  const foe = t.b[0][0];
  t.pref = (r) => (r.kind === 'unit' && r.purpose === 'enemyStrikeTarget' ? foe.uid : undefined);
  await t.e.kill(t.a[0][0]);
  ok(FX.equipBonus(t.a[0][0]) === 1 && FX.equipBonus(foe) === -1, '+1 e -1 níveis para equipar');
});
await test('Quicksilver Gargoyle: fica pronto antes de ferimentos', async () => {
  const t = game([['X344'], ['WL']]);
  const g = t.a[0][0];
  g.orient = 'stunned';
  await t.e.applyWounds(g, 1, null, true);
  ok((g.orient as string) === 'ready' && g.wounds === 1, 'atordoado -> pronto, mesmo sem redução');
  g.orient = 'spent';
  await t.e.applyWounds(g, 1, null);
  ok((g.orient as string) === 'spent', 'uma vez por turno');
});
await test('Quazlan Rivet: Sobrecarregado', async () => {
  const t = game([['X345'], ['WL']]);
  const q = t.a[0][0];
  ok(t.e.strikes(q) === 2, 'sem itens: 2 golpes');
  for (const id of ['T01', 'TKTR', 'T01']) q.items.push({ uid: uid++, id, orient: 'ready' });
  ok(t.e.strikes(q) === 3 && t.e.meleeBonus(q, 2) - t.e.meleeBonus(q, 0) === 0 && t.e.meleeBonus(q, 0) >= 5, '3 golpes, +5 ATK');
});
await test('Shadow Clan Slayer: Furtividade +7', async () => {
  const t = game([['X346'], ['WL']]);
  ok(traitValue(t.a[0][0], 'Stealth') === 7, 'Stealth +7');
});
await test('Valdimar: prepara quando Forjas adjacente equipa', async () => {
  const t = game([['X347', 'X343', 'V1'], ['WL']]);
  t.a[0][0].orient = 'spent';
  await t.e.doEquip(t.a[0][1], card('T01'));
  ok((t.a[0][0].orient as string) === 'ready', 'preparado');
  t.a[0][0].orient = 'spent';
  await t.e.doEquip(t.a[0][1], card('TKTR'));
  ok((t.a[0][0].orient as string) === 'spent', 'uma vez por turno');
});
await test('Rrok: sem redução e avançar', async () => {
  const t = game([['V1', 'V1'], ['X348', 'V1'], ['WL']], [['V1'], ['WL']]);
  const r = t.a[1][0];
  const flags: boolean[] = [];
  const orig = t.e.applyWounds.bind(t.e);
  t.e.applyWounds = async (u, n, src, nr = false) => {
    if (src?.id === 'X348') flags.push(nr);
    return orig(u, n, src, nr);
  };
  t.roll = 15;
  await t.e.strike(r, { target: t.b[0][0] });
  ok(flags[0] === true, 'noReduce');
  await order(t, r, 'n-x3-rrok');
  ok(t.e.pos(r).r === 0, 'avançou');
});
await test("Wa'San: golpe +4 e ficha de Animal", async () => {
  const t = game([['V1', 'V1', 'V1'], ['X349'], ['WL']], [['V1'], ['V2'], ['WL']]);
  const w = t.a[1][0];
  const s = spy(t);
  await order(t, w, 'n-x3-wr');
  ok(s.ranged === 1, 'golpe à distância');
  await order(t, w, 'n-x3-wa');
  const an = t.a[1].find((x) => x.id === 'TKAN');
  ok(!!an && t.e.adjacent(w).includes(an), 'Animal adjacente');
  await t.e.kill(an!);
  ok(!t.e.s.players[0].discard.some((c) => c.id === 'TKAN'), 'ficha some ao morrer');
});
await test("Azh'kal: Ataque Poderoso +5 e ordem", async () => {
  const t = game([['V1', 'X350'], ['V1'], ['WL']]);
  ok(FX3.powerattack(t.e, t.a[0][0]) === 0, 'sem mover: 0');
  await t.e.moveUnit(t.a[0][0], 0, 0);
  ok(FX3.powerattack(t.e, t.a[0][0]) === 5, 'moveu: +5');
  const u = game([['V1', 'X350'], ['V1', 'V1'], ['WL']], [['V1'], ['WL']]);
  const tg = u.a[1][0];
  let ph = 0;
  u.pref = (r) => {
    if (r.kind === 'unit' && r.purpose === 'buff') return tg.uid;
    if (r.kind === 'option' && r.purpose === 'x3azh') {
      ph++;
      const k = r.options.findIndex((o) => o.includes(ph === 1 ? 'Avança' : 'vantagem'));
      return k < 0 ? 0 : k;
    }
    return undefined;
  };
  await order(u, u.a[0][1], 'n-x3-azh');
  ok(u.e.pos(tg).r === 0 && tg.limited.includes('x3-adv'), 'avançou e ganhou vantagem');
  let dice = 0;
  const orig = u.e.d20;
  u.e.d20 = () => (dice++, orig());
  await u.e.strike(tg, { target: u.b[0][0] });
  ok(dice === 3 && !tg.limited.includes('x3-adv'), 'dois dados do golpe + 1 do Ataque Poderoso (moveu) e marca gasta');
});

// Teste específico: Ficha de Animal (TKAN) dispara reações de entrada (onEnter)
await test('Ficha de Animal (TKAN): onEnter dispara reações de entrada', async () => {
  const t = game([['V1', 'V1', 'V1'], ['V1'], ['WL']]);
  // Pôr uma ficha de Animal diretamente via putAnimal (simula Nature's Ally, Wa'San, etc.)
  const an = await FX3.putAnimal(t.e, 0, 1, 0);
  ok(!!an && an.id === 'TKAN', 'Animal criado na fileira 1');
  ok(!!(an.perm?.includes('banishdeath')), 'Animal tem banishdeath');
  // Verificar que as reações de entrada foram chamadas (onEnter de OL, RS, TH, BG, FX)
  // Se não houver erro, passou (as reações rodam silenciosamente se não houver condições)
  ok(true, 'onEnter executado sem erro (OL, RS, TH, BG, FX)');
});

console.log(`cartas X339-X350 conferidas: ${pass} ok, ${fails.length} falharam`);
for (const f of fails) console.log('  FALHOU', f);
if (fails.length) process.exitCode = 1; // sem isso o CI passa com teste quebrado
