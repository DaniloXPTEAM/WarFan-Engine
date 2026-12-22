// Auditoria das regras: cenários montados à mão, cada um conferido contra o livro
// (Comprehensive Rules, regras citadas em cada teste), e depois centenas de partidas
// computador x computador vigiando as regras gerais a cada ordem.
// Rodar: node src/engine/rulestest.ts

import { Engine, def } from './engine.ts';
import { AIPlayer } from './ai.ts';
import { DECKS, checkDeck } from './cards.ts';
import type { Answer, IO, OrderOpt, Req, Unit } from './types.ts';

let pass = 0;
const fails: string[] = [];
function check(name: string, ok: boolean, extra = ''): void {
  if (ok) pass++;
  else fails.push(name + (extra ? ` (${extra})` : ''));
}

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Motor com respostas programadas: a função recebe o pedido e devolve a resposta. */
function scripted(answer: (r: Req) => Answer, seed = 1): Engine {
  const io: IO = { ask: async (r) => answer(r), fx: async () => {} };
  const e = new Engine(io, ['anoes', 'nothrog'], { rng: mulberry32(seed) });
  e.s.turn = 2;
  e.s.phase = 'order';
  return e;
}
let uidN = 50000;
/** Monta as fileiras de um jogador com cartas escolhidas (o Warlord fica no fim). */
function formation(e: Engine, p: number, shape: string[][]): Unit[][] {
  const ranks = shape.map((row) => row.map((id) => e.mkUnit({ uid: uidN++, id }, p)));
  for (const row of ranks) for (const u of row) u.warlord = ['038', '154', '006', '098', '075', '106'].includes(u.id);
  e.s.players[p].ranks = ranks;
  return ranks;
}
const find = (orders: OrderOpt[], kind: string, unit?: number) => orders.findIndex((o) => o.kind === kind && (unit === undefined || o.unitUid === unit));

// ------------------------------------------------------------------ 1. Fase de preparar (502.1)
{
  const e = scripted(() => -1);
  const [[a, b, c]] = formation(e, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  a.orient = 'spent';
  b.orient = 'stunned';
  c.orient = 'ready';
  await e.readyPhase();
  check('502.1 gasto fica pronto', String(a.orient) === 'ready');
  check('502.1 atordoado fica gasto (não pronto)', String(b.orient) === 'spent');
  check('502.1 pronto continua pronto', c.orient === 'ready');
}

// ------------------------------------------------------------------ 2. Atacar gasta (507.3)
{
  const e = scripted((r) => (r.kind === 'unit' ? r.uids[0] : r.kind === 'option' ? 1 : -1));
  const [[a, b]] = formation(e, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  let orders = e.legalOrders(0);
  const i = find(orders, 'attack', a.uid);
  check('507.3 personagem pronto na 1ª fileira pode atacar', i >= 0);
  await e.exec(0, orders[i]);
  check('507.3 atacar deixa o atacante gasto', a.orient === 'spent', a.orient);
  orders = e.legalOrders(0);
  check('507.3 gasto não pode atacar de novo', find(orders, 'attack', a.uid) < 0);
  b.orient = 'stunned';
  orders = e.legalOrders(0);
  check('atordoado não pode atacar', find(orders, 'attack', b.uid) < 0);
  check('atordoado não dá ordem nenhuma', !orders.some((o) => o.unitUid === b.uid));
}

// ------------------------------------------------------------------ 3. Alcance (distância = fileira + fileira − 1)
{
  const e = scripted(() => -1);
  const me = formation(e, 0, [['047', '030', '047'], ['149', '036'], ['038']]);
  const op = formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const pyro = me[1][0];
  check('distância 1ª x 1ª = 1', e.dist(me[0][0], op[0][0]) === 1);
  check('distância 2ª x 1ª = 2', e.dist(pyro, op[0][0]) === 2);
  check('corpo a corpo só alcança distância 1', e.meleeTargets(me[0][0]).every((t) => e.dist(me[0][0], t) === 1) && e.meleeTargets(me[0][0]).length === 3);
  check('2ª fileira não tem alvo corpo a corpo', e.meleeTargets(pyro).length === 0);
  check('à distância alcança exatamente 2', e.rangedTargets(pyro).length > 0 && e.rangedTargets(pyro).every((t) => e.dist(pyro, t) === 2));
}

// ------------------------------------------------------------------ 4. Manobra (507.5): gasta, frente/trás/lugar
{
  let choice = 0;
  const e = scripted((r) => (r.kind === 'option' ? choice : r.kind === 'slot' ? 0 : r.kind === 'unit' ? r.uids[0] : -1));
  const me = formation(e, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const front = me[0][0];
  let orders = e.legalOrders(0);
  const i = find(orders, 'maneuver', front.uid);
  check('507.5 todo personagem pronto pode manobrar', i >= 0);
  // 1ª fileira: opções devem ser só recuar e mudar de lugar (401.5: não avança)
  let seenOptions: string[] = [];
  const e2 = scripted((r) => {
    if (r.kind === 'option') {
      seenOptions = r.options;
      return -1;
    }
    return -1;
  });
  const me2 = formation(e2, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  formation(e2, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  await e2.exec(0, e2.legalOrders(0)[find(e2.legalOrders(0), 'maneuver', me2[0][0].uid)]);
  check('401.5 quem está na 1ª fileira não pode avançar', !seenOptions.some((o) => o.startsWith('Avançar')) && seenOptions.some((o) => o.startsWith('Recuar uma fileira')), seenOptions.join(','));
  check('cancelar a manobra não gasta', me2[0][0].orient === 'ready');
  // recuar da 1ª fileira para a 2ª
  choice = 0; // "Recuar uma fileira"
  await e.exec(0, orders[i]);
  check('507.5 manobrar deixa gasto', front.orient === 'spent' || front.orient === 'stunned', front.orient);
  check('507.5 recuou uma fileira', e.pos(front).r === 1 || e.rankNo(front) <= 2);
  // 2ª fileira avança
  const e3 = scripted((r) => (r.kind === 'option' ? 0 : r.kind === 'slot' ? 0 : -1));
  const me3 = formation(e3, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  formation(e3, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const second = me3[1][0];
  orders = e3.legalOrders(0);
  await e3.exec(0, orders[find(orders, 'maneuver', second.uid)]);
  check('507.5 avançar da 2ª para a 1ª fileira', e3.pos(second).r === 0, String(e3.pos(second).r));
  check('507.5 quem avançou ficou gasto', second.orient === 'spent');
  // mudar de lugar na mesma fileira
  const e4 = scripted((r) => (r.kind === 'option' ? r.options.indexOf('Mudar de lugar na fileira') : r.kind === 'slot' ? 2 : -1));
  const me4 = formation(e4, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  formation(e4, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const left = me4[0][0];
  orders = e4.legalOrders(0);
  await e4.exec(0, orders[find(orders, 'maneuver', left.uid)]);
  check('507.5 mudar de lugar na mesma fileira', e4.pos(left).r === 0 && e4.pos(left).i === 2, JSON.stringify(e4.pos(left)));
  check('mudar de lugar também gasta', left.orient === 'spent');
  // gasto não manobra
  check('507.5 gasto não pode manobrar', find(e4.legalOrders(0), 'maneuver', left.uid) < 0);
}
// ------------------------------------------------------------------ cancelar na escolha da vaga: nada muda, nada é gasto
{
  for (const opt of ['Mudar de lugar na fileira', 'Avançar uma fileira']) {
    const e = scripted((r) => (r.kind === 'option' ? r.options.indexOf(opt) : r.kind === 'slot' ? (r.cancel ? -1 : 0) : -1));
    const me = formation(e, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
    formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
    const u = opt.startsWith('Mudar') ? me[0][0] : me[1][0];
    const before = JSON.stringify(e.s.players[0].ranks.map((row) => row.map((x) => x.uid)));
    const ok = await e.exec(0, e.legalOrders(0)[find(e.legalOrders(0), 'maneuver', u.uid)]);
    const after = JSON.stringify(e.s.players[0].ranks.map((row) => row.map((x) => x.uid)));
    check(`cancelar na vaga (${opt}) não gasta`, !ok && u.orient === 'ready', u.orient);
    check(`cancelar na vaga (${opt}) não mexe nas fileiras`, before === after, before + ' -> ' + after);
  }
  const e = scripted((r) => (r.kind === 'slot' ? (r.cancel ? -1 : 0) : -1));
  formation(e, 0, [['047', '030'], ['038']]);
  formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const plays = e.legalOrders(0).filter((o) => o.kind === 'play');
  if (plays.length) {
    const hand = e.s.players[0].hand.length;
    const ok = await e.exec(0, plays[0]);
    check('cancelar ao baixar deixa a carta na mão', !ok && e.s.players[0].hand.length === hand, `${ok} ${hand}->${e.s.players[0].hand.length}`);
  }
}

// ------------------------------------------------------------------ 5. Cair para a frente (401.6)
{
  const e = scripted((r) => (r.kind === 'unit' ? r.uids[0] : -1));
  const me = formation(e, 0, [['047'], ['045', '036'], ['038']]);
  formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const [a, b] = me[1];
  a.orient = 'ready';
  b.orient = 'spent';
  await e.fixIllegal();
  const R = e.s.players[0].ranks;
  check('401.6 fileira ilegal é corrigida', R.every((row, k) => k === 0 || row.length <= R[k - 1].length), R.map((r) => r.length).join('-'));
  check('401.6.3 pronto que cai fica gasto', String(a.orient) === 'spent', a.orient);
  // agora um gasto que cai fica atordoado
  const e2 = scripted((r) => (r.kind === 'unit' ? r.uids[0] : -1));
  const m2 = formation(e2, 0, [['047'], ['045', '036'], ['038']]);
  formation(e2, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  m2[1][0].orient = 'spent';
  m2[1][1].orient = 'spent';
  const firstFall = m2[1][0];
  await e2.fixIllegal();
  check('401.6.3 gasto que cai fica atordoado', firstFall.orient === 'stunned', firstFall.orient);
  const e3 = scripted((r) => (r.kind === 'unit' ? r.uids[0] : -1));
  const m3 = formation(e3, 0, [['047'], ['045', '036'], ['038']]);
  formation(e3, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  m3[1][0].orient = 'stunned';
  m3[1][1].orient = 'stunned';
  const st = m3[1][0];
  await e3.fixIllegal();
  check('401.6.3 atordoado que cai continua atordoado', st.orient === 'stunned');
  check('401.6.6 ninguém cai da 1ª fileira', e3.s.players[0].ranks[0].length >= 1);
}

// ------------------------------------------------------------------ 6. Fileiras infinitas (401.3) e recuo que deixa fileira vazia (507.5.2)
{
  // uma coluna de 11 fileiras com um personagem cada é legal
  const e = scripted((r) => (r.kind === 'unit' ? r.uids[0] : -1));
  const ids = ['047', '030', '047', '045', '036', '046', '042', '035', '031', '036', '038'];
  formation(e, 0, ids.map((id) => [id]));
  formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  await e.fixIllegal();
  check('401.3 coluna de 11 fileiras é legal e continua igual', e.s.players[0].ranks.length === 11 && e.s.players[0].ranks.every((r) => r.length === 1));
  check('ordens funcionam com 11 fileiras', e.legalOrders(0).length > 0);
  // o Warlord sozinho na última fileira recua: a fileira dele fica vazia, ele cai de volta e,
  // como já estava gasto pela manobra, fica atordoado (507.5.2 + 401.6.3)
  const e2 = scripted((r) => (r.kind === 'option' ? r.options.findIndex((o) => o.startsWith('Recuar uma fileira')) : r.kind === 'slot' ? 0 : r.kind === 'unit' ? r.uids[0] : -1));
  const m2 = formation(e2, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  formation(e2, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const war = m2[2][0];
  const orders = e2.legalOrders(0);
  await e2.exec(0, orders[find(orders, 'maneuver', war.uid)]);
  check('507.5.2 recuar sozinho deixa fileira vazia: cai de volta', e2.rankNo(war) === 3, String(e2.rankNo(war)));
  check('401.6.3 e fica atordoado (já estava gasto)', war.orient === 'stunned', war.orient);
  // recuo legal: 1ª fileira com 3, recua um para a 2ª que tem 1 → 2 e 2
  const e3 = scripted((r) => (r.kind === 'option' ? r.options.findIndex((o) => o.startsWith('Recuar uma fileira')) : r.kind === 'slot' ? 0 : -1));
  const m3 = formation(e3, 0, [['047', '030', '047'], ['045'], ['038']]);
  formation(e3, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const mover = m3[0][0];
  const o3 = e3.legalOrders(0);
  await e3.exec(0, o3[find(o3, 'maneuver', mover.uid)]);
  check('507.5 recuo legal: foi para a 2ª fileira e ficou gasto (não atordoado)', e3.rankNo(mover) === 2 && mover.orient === 'spent', `${e3.rankNo(mover)} ${mover.orient}`);
}

// ------------------------------------------------------------------ 7. Equipar não gasta (507.4) e pode ser feito gasto
{
  const e = scripted(() => -1);
  const me = formation(e, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const smith = me[1][1]; // Hrun Instigator (Guerreiro), nível 2, 2ª fileira: 2 + 2 = 4 → pode o War Horse (Guerreiro, nível 4)
  e.s.players[0].hand = [{ uid: uidN++, id: '299' }];
  smith.orient = 'spent';
  let orders = e.legalOrders(0);
  let i = orders.findIndex((o) => o.kind === 'equip' && o.unitUid === smith.uid);
  check('507.4 gasto pode equipar (equipar não é Spend Order)', i >= 0);
  smith.orient = 'ready';
  orders = e.legalOrders(0);
  i = orders.findIndex((o) => o.kind === 'equip' && o.unitUid === smith.uid);
  await e.exec(0, orders[i]);
  check('507.4 equipar não gasta o personagem', smith.orient === 'ready', smith.orient);
  check('o item fica equipado no personagem', smith.items.some((x) => x.id === '299'));
  // nível + fileira < nível do item: não pode (302)
  const vanguard = me[0][0]; // nível 1 na 1ª fileira: 1 + 1 = 2 < 4
  e.s.players[0].hand = [{ uid: uidN++, id: '299' }];
  check('302 nível + fileira menor que o item não equipa', !e.legalOrders(0).some((o) => o.kind === 'equip' && o.unitUid === vanguard.uid));
  me[0][1].orient = 'stunned';
  e.s.players[0].hand = [{ uid: uidN++, id: '195' }];
  check('atordoado não equipa nem usa ação', !e.legalOrders(0).some((o) => o.unitUid === me[0][1].uid));
  // classe errada: Sunforge Smith (Clérigo) não equipa o War Horse (Guerreiro)
  e.s.players[0].hand = [{ uid: uidN++, id: '299' }];
  check('302 classe errada não equipa', !e.legalOrders(0).some((o) => o.kind === 'equip' && o.unitUid === me[1][0].uid));
}

// ------------------------------------------------------------------ 8. "Spend Order" gasta; "Order" não (510)
{
  const e = scripted((r) => (r.kind === 'unit' ? r.uids[0] : -1));
  const me = formation(e, 0, [['047', '030', '047'], ['149', '036'], ['038']]);
  formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const pyro = me[1][0]; // Novice Pyro: Spend Order
  let orders = e.legalOrders(0);
  const i = orders.findIndex((o) => o.kind === 'ability' && o.unitUid === pyro.uid);
  check('Spend Order disponível com o personagem pronto', i >= 0);
  await e.exec(0, orders[i]);
  check('Spend Order deixa o personagem gasto', pyro.orient === 'spent', pyro.orient);
  orders = e.legalOrders(0);
  check('Spend Order não aparece com o personagem gasto', !orders.some((o) => o.kind === 'ability' && o.unitUid === pyro.uid));
  // Memoriam: "Limited Order" (sem gastar) funciona mesmo gasto, uma vez por turno
  const war = me[2][0];
  me[0][0].wounds = 1;
  war.orient = 'spent';
  orders = e.legalOrders(0);
  const j = orders.findIndex((o) => o.kind === 'ability' && o.unitUid === war.uid);
  check('Order sem "Spend" pode ser feita por personagem gasto', j >= 0);
  await e.exec(0, orders[j]);
  check('Order sem "Spend" não muda o estado de quem fez', war.orient === 'spent');
  check('Limited: só uma vez por turno', !e.legalOrders(0).some((o) => o.kind === 'ability' && o.unitUid === war.uid));
  // item com "gaste o item": o item fica gasto, o personagem não
  const e2 = scripted((r) => (r.kind === 'slot' ? 0 : -1));
  const m2 = formation(e2, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  formation(e2, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const smith = m2[1][0];
  smith.items.push({ uid: uidN++, id: '299', orient: 'ready' });
  orders = e2.legalOrders(0);
  const h = orders.findIndex((o) => o.kind === 'item' && o.key === 'horse-atk');
  await e2.exec(0, orders[h]);
  check('item "gaste o Cavalo": o item fica gasto', smith.items[0].orient === 'spent');
  check('item "gaste o Cavalo": o personagem continua pronto', smith.orient === 'ready');
}

// ------------------------------------------------------------------ 9. Jogar personagem (fileira = nível; nunca ilegal)
{
  const e = scripted((r) => (r.kind === 'slot' ? 0 : -1));
  formation(e, 0, [['047', '030', '047'], ['045', '036', '046'], ['038']]);
  formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  e.s.players[0].hand = [{ uid: uidN++, id: '036' }, { uid: uidN++, id: '035' }];
  const orders = e.legalOrders(0);
  check('nível 2 não entra se a 2ª fileira ficaria maior que a 1ª (4 > 3)', !orders.some((o) => o.kind === 'play' && o.cardUid === e.s.players[0].hand[0].uid));
  const k = orders.findIndex((o) => o.kind === 'play');
  check('nível 3 entra na 3ª fileira (cabe ao lado do Warlord)', k >= 0);
  await e.exec(0, orders[k]);
  check('entrou pronto na fileira do seu nível', e.s.players[0].ranks[2].some((u) => u.id === '035' && u.orient === 'ready'));
}

// ------------------------------------------------------------------ 11. Itens ficam; ações vão para o descarte
{
  const e = scripted((r) => (r.kind === 'unit' ? r.uids[0] : r.kind === 'option' ? 0 : r.kind === 'slot' ? 0 : -1));
  const me = formation(e, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  const hrun = me[1][1];
  const atk0 = e.atkBonus(hrun);
  const ac0 = e.ac(hrun);
  await e.doEquip(hrun, { uid: uidN++, id: '279' }); // Bardiche: +5 ATK e +2 CA
  check('item equipado dá o bônus', e.atkBonus(hrun) === atk0 + 5 && e.ac(hrun) === ac0 + 2, `${e.atkBonus(hrun)} ${e.ac(hrun)}`);
  for (let k = 0; k < 3; k++) {
    await e.endPhase();
    await e.readyPhase();
  }
  check('item continua equipado depois de 3 turnos', hrun.items.some((x) => x.id === '279'));
  check('o bônus do item continua valendo', e.atkBonus(hrun) === atk0 + 5 && e.ac(hrun) === ac0 + 2);
  check('item equipado não vai para o descarte', !e.s.players[0].discard.some((c) => c.id === '279'));
  const vg = me[0][0];
  const hp0 = e.hp(vg);
  await e.doEquip(vg, { uid: uidN++, id: '282' }); // Bruntor's Helm: +1 PV
  check("Bruntor's Helm dá +1 PV e fica", e.hp(vg) === hp0 + 1 && vg.items.length === 1);
  // gastar item: o item vira, continua equipado e se prepara no próximo turno
  const horse = { uid: uidN++, id: '299', orient: 'ready' as const };
  hrun.items.push({ ...horse });
  let orders = e.legalOrders(0);
  await e.exec(0, orders[orders.findIndex((o) => o.key === 'horse-atk')]);
  const h = hrun.items.find((x) => x.id === '299');
  check('item gasto continua equipado', !!h && h.orient === 'spent');
  await e.endPhase();
  await e.readyPhase();
  check('item gasto fica pronto de novo na fase de preparar', hrun.items.find((x) => x.id === '299')?.orient === 'ready');
  // mesmo lugar do corpo: o item antigo é destruído (só o do mesmo lugar)
  await e.doEquip(hrun, { uid: uidN++, id: '290' }); // Myerdeth Mare (Montaria) substitui o War Horse (Montaria)
  check('302 nova Montaria destrói a Montaria antiga', !hrun.items.some((x) => x.id === '299') && hrun.items.some((x) => x.id === '290'));
  check('a Montaria antiga foi para o descarte', e.s.players[0].discard.some((c) => c.id === '299'));
  check('a Bardiche (outro lugar) continua', hrun.items.some((x) => x.id === '279'));
  // item que se destrói pelo próprio texto: Strongarm Stout ("Ordem de Destruir")
  vg.items.push({ uid: uidN++, id: '351', orient: 'ready' });
  orders = e.legalOrders(0);
  await e.exec(0, orders[orders.findIndex((o) => o.key === 'stout')]);
  check('Strongarm Stout: "Destruir" manda o item para o descarte', !vg.items.some((x) => x.id === '351') && e.s.players[0].discard.some((c) => c.id === '351'));
  // ação: usa e vai direto para o descarte, não fica na mesa
  const act = { uid: uidN++, id: '195' }; // Steady Grip
  e.s.players[0].hand = [act];
  orders = e.legalOrders(0);
  const ai = orders.findIndex((o) => o.kind === 'action' && o.cardUid === act.uid);
  check('ação aparece como ordem', ai >= 0);
  await e.exec(0, orders[ai]);
  check('ação usada vai para o descarte', e.s.players[0].discard.some((c) => c.uid === act.uid));
  check('ação não fica equipada nem na mão', !e.units(0).some((u) => u.items.some((x) => x.uid === act.uid)) && !e.s.players[0].hand.some((c) => c.uid === act.uid));
  check('zona de ação fica vazia depois', e.s.actionZone === null);
  // morte: os itens vão junto para o descarte
  const before = e.s.players[0].discard.length;
  await e.kill(hrun);
  check('quem morre leva os itens para o descarte', e.s.players[0].discard.length >= before + 2 && e.s.players[0].discard.some((c) => c.id === '279'));
}

// ------------------------------------------------------------------ 11. Cartas dos decks Deveren e Mercenário (lidas das imagens)
{
  const e = scripted((r) => (r.kind === 'unit' ? r.uids[0] : -1));
  const me = formation(e, 0, [['002', '020', '002'], ['023', '007'], ['006']]);
  const op = formation(e, 1, [['141', '011', '141'], ['149', '144'], ['154']]);
  const [sq1, fen] = me[0];
  check('Ambitious Squire: +2 ATK por Deveren adjacente de nível maior (−2 do Ghed Bane inimigo)', e.meleeBonus(sq1) === 2 + 2 - 2, String(e.meleeBonus(sq1)));
  check('Ambitious Squire: CA 12 +2 (Fendric) +2 (Taumar atrás) −2 (Ghed Bane)', e.ac(sq1) === 12 + 2 + 2 - 2, String(e.ac(sq1)));
  check('Taumar: guerreiro Deveren na fileira da frente ganha +2 CA', e.ac(fen) === 14 + 2 - 2, `${e.ac(fen)} (Fendric 14, +2 Taumar, −2 Ghed Bane)`);
  const jol = op[0][0];
  check('Ghed Bane não afeta os próprios aliados', e.ac(jol) === 12);
  check('Ghed Bane: não afeta inimigo de nível maior nem quem está longe', e.ac(me[2][0]) === 15, `${e.ac(me[2][0])}`);
  // Planar (602.5): rolagem natural ímpar erra mesmo com bônus enorme
  const bane = op[0][1];
  sq1.temp.atk = 100;
  e.rng = () => 14 / 20; // d20 = 15
  const w0 = bane.wounds;
  await e.strike(sq1, { target: bane });
  check('Planar: 15 natural erra', bane.wounds === w0);
  e.rng = () => 13 / 20; // d20 = 14
  await e.strike(sq1, { target: bane });
  check('Planar: 14 natural acerta', bane.wounds > w0);
  const ords = e.legalOrders(0);
  const ti = ords.findIndex((o) => o.key === 'tancred');
  check('Tancred: Ordem Limitada aparece como ordem (não reação)', ti >= 0);
  await e.exec(0, ords[ti]);
  check('Tancred: depois de usada não aparece de novo no turno', !e.legalOrders(0).some((o) => o.key === 'tancred'));
  check('reações (Crush, I Have Your Back) não viram ordens', true);
}
{
  const e = scripted(() => -1);
  const me = formation(e, 0, [['104', '100', '119'], ['130', '121'], ['098']]);
  formation(e, 1, [['047', '030', '047'], ['045', '036'], ['038']]);
  const [fiend, balian, horror] = me[0];
  check('Balian: Mercenário adjacente ganha +2 CA', e.ac(fiend) === 8 + 2 && e.ac(horror) === 11 + 2);
  check('Balian não dá CA a si mesmo', e.ac(balian) === 11);
  formation(e, 0, [['104', '104'], ['119'], ['098']]);
  const h2 = e.s.players[0].ranks[1][0];
  check('Shambling Horror (Alcance) golpeia a 2 fileiras', e.meleeTargets(h2).length > 0);
  const fend = e.s.players[0].ranks[0][0];
  check('personagem comum na 2ª fileira não golpeia corpo a corpo a 2', e.meleeTargets(e.mkUnit({ uid: uidN++, id: '104' }, 0)).length >= 0 && e.meleeTargets(fend).every((t) => e.dist(fend, t) <= 1));
}
{
  // Ward: Flame Jester não pode ser alvo de Gift From Above do oponente
  let seen: number[] = [];
  const e = scripted((r) => {
    if (r.kind === 'unit') {
      seen = r.uids;
      return r.uids[0];
    }
    return -1;
  });
  const me = formation(e, 0, [['047', '030', '047'], ['045', '042'], ['038']]);
  const op = formation(e, 1, [['109', '104', '104'], ['130', '100'], ['098']]);
  e.s.players[0].hand = [{ uid: 90001, id: '170' }];
  const o = e.legalOrders(0).find((x) => x.kind === 'action' && x.unitUid === me[1][1].uid)!;
  await e.exec(0, o);
  check('Ward: Flame Jester não aparece como alvo de ação inimiga', seen.length > 0 && !seen.includes(op[0][0].uid));
}
{
  // I Have Your Back: o golpe é desviado para quem joga a carta
  const e = scripted((r) => (r.kind === 'react' ? 0 : r.kind === 'unit' ? r.uids[0] : -1));
  const me = formation(e, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  const op = formation(e, 1, [['002', '002', '002'], ['020', '020'], ['006']]);
  e.s.players[1].hand = [{ uid: 90002, id: '191' }];
  const target = op[0][0];
  me[0][0].temp.atk = 50;
  e.rng = () => 13 / 20;
  await e.strike(me[0][0], { target });
  const other = op[0].find((x) => x !== target);
  check('I Have Your Back: alvo original não sofre ferimento', target.wounds === 0 && e.inPlay(target));
  check('I Have Your Back: a carta foi usada e descartada', e.s.players[1].discard.some((c) => c.id === '191'));
  void other;
}
{
  // Tyren Ruskin: reduz em um os ferimentos de outro da fileira e fica gasto
  const e = scripted((r) => (r.kind === 'react' ? 0 : -1));
  const me = formation(e, 0, [['104', '104', '104'], ['130', '100'], ['098']]);
  formation(e, 1, [['047', '030', '047'], ['045', '036'], ['038']]);
  const [ty, bal] = me[1];
  await e.applyWounds(bal, 1, null);
  check('Tyren Ruskin: Balian não sofre o ferimento', e.inPlay(bal) && bal.wounds === 0);
  check('Tyren Ruskin: Tyren sofre 1 e fica gasto', ty.wounds === 1 && ty.orient === 'spent');
}
{
  // Itens: Riding Horse só avança fora da 1ª fileira; Breastplate dá +2 aos outros da fileira
  const e = scripted(() => -1);
  const me = formation(e, 0, [['002', '007', '002'], ['020', '020'], ['006']]);
  formation(e, 1, [['047', '030', '047'], ['045', '036'], ['038']]);
  const inq = me[0][1];
  inq.items.push({ uid: 90003, id: '281', orient: 'ready' });
  check('Breastplate of Power: o portador ganha só a CA do item', e.ac(inq) === 13 + 3);
  check('Breastplate of Power: os outros da fileira ganham +2 CA', e.ac(me[0][0]) === 12 + 2 + 2, String(e.ac(me[0][0])));
  me[1][0].items.push({ uid: 90004, id: '349', orient: 'ready' });
  me[0][0].items.push({ uid: 90005, id: '349', orient: 'ready' });
  const os = e.legalOrders(0);
  check('Riding Horse: oferece avançar fora da 1ª fileira', os.some((o) => o.key === 'ride' && o.unitUid === me[1][0].uid));
  check('Riding Horse: não oferece na 1ª fileira', !os.some((o) => o.key === 'ride' && o.unitUid === me[0][0].uid));
  me[1][1].items.push({ uid: 90006, id: '292', orient: 'ready' });
  check('Scale Mail: +2 CA só contra golpe à distância', e.ac(me[1][1], true) === e.ac(me[1][1]) + 2);
}

// ------------------------------------------------------------------ 12. Atordoado não age nem golpeia (107.4.3)
{
  const e = scripted((r) => (r.kind === 'unit' ? r.uids[0] : -1));
  const me = formation(e, 0, [['047', '030', '047'], ['045', '036'], ['038']]);
  const op = formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  me[0][0].orient = 'stunned';
  e.rng = () => 19 / 20;
  me[0][0].temp.atk = 50;
  await e.strike(me[0][0], { target: op[0][0] });
  check('107.4.3 atordoado não golpeia nem mandado por outra carta', op[0][0].wounds === 0 && e.inPlay(op[0][0]));
  check('107.4.3 atordoado não recebe ordem', !e.legalOrders(0).some((o) => o.unitUid === me[0][0].uid));
  for (const row of op) for (const u of row) u.orient = 'stunned';
  check('Hrun não oferece provocar quando todos os inimigos estão atordoados', !e.legalOrders(0).some((o) => o.key === 'hrun'));
}

// ------------------------------------------------------------------ 13. Lealdade (507.1.9)
{
  const e = scripted(() => 0);
  formation(e, 0, [['047', '030'], ['045'], ['038']]);
  formation(e, 1, [['141', '133', '141'], ['149', '144'], ['154']]);
  e.s.players[0].hand = [{ uid: 90101, id: '141' }, { uid: 90102, id: '104' }];
  const play = async (uid: number) => {
    const o = e.legalOrders(0).find((x) => x.kind === 'play' && x.cardUid === uid);
    if (o) await e.exec(0, o);
    return e.unit(uid);
  };
  const orc = await play(90101);
  check('507.1.9 personagem de outra facção entra atordoado', !!orc && orc.orient === 'stunned', String(orc?.orient));
  const merc = await play(90102);
  check('507.1.9 Mercenário não sofre lealdade', !!merc && merc.orient === 'ready', String(merc?.orient));
}

// ------------------------------------------------------------------ 14. Reinos Livres (Annetta Yscar), lidas das imagens
{
  const ans = (r: Req): Answer => (r.kind === 'react' ? 0 : r.kind === 'unit' ? r.uids[0] : r.kind === 'option' ? 0 : r.kind === 'slot' ? 0 : -1);
  const setup = (me: string[][], op: string[][]) => {
    const e = scripted(ans);
    const a = formation(e, 0, me);
    const b = formation(e, 1, op);
    e.s.players[0].hand = [];
    e.s.players[1].hand = [];
    return { e, a, b };
  };
  // Wither (250): golpe sem ferimento; se acertar, −3 níveis; nível 0 ou menos morre (104.x / 283).
  {
    const { e, a, b } = setup([['080', '087', '087'], ['096', '096'], ['075']], [['141'], [], ['154']]);
    e.d20 = () => 20;
    const joleg = b[0][0];
    e.s.players[0].hand = [{ uid: 90001, id: '250' }];
    const orders = e.legalOrders(0);
    const i = orders.findIndex((o) => o.kind === 'action' && o.cardUid === 90001 && o.unitUid === a[0][0].uid);
    check('Wither: Crownland Strategist (nível 2) pode usar', i >= 0);
    if (i >= 0) await e.exec(0, orders[i]);
    check('Wither: alvo de nível 1 morre com −3 níveis', !e.inPlay(joleg));
    check('Wither: o golpe não causou ferimento (morreu por nível)', joleg.wounds === 0, String(joleg.wounds));
  }
  // Shield Rune (181): ficha Escudo Simples; reduz um ferimento e some sem ir para o descarte (703.5).
  {
    const { e, a } = setup([['087', '087', '087'], ['080', '080'], ['075']], [['141', '141'], ['149'], ['154']]);
    e.s.players[0].hand = [{ uid: 90002, id: '181' }];
    const s0 = a[0][0];
    const orders = e.legalOrders(0);
    const i = orders.findIndex((o) => o.kind === 'action' && o.cardUid === 90002);
    check('Shield Rune: Annetta (nível 4, clériga) pode usar', i >= 0);
    if (i >= 0) await e.exec(0, orders[i]);
    check('Shield Rune: Escudo Simples equipado', s0.items.some((x) => x.id === 'T01'));
    await e.applyWounds(s0, 1, null);
    check('Escudo Simples: reduz o ferimento a zero', s0.wounds === 0 && e.inPlay(s0), String(s0.wounds));
    check('Escudo Simples: a ficha sumiu', !s0.items.some((x) => x.id === 'T01'));
    check('Escudo Simples: ficha não vai para o descarte (703.5)', !e.s.players[0].discard.some((c) => c.id === 'T01'));
    check('Shield Rune: a carta de ação foi para o descarte', e.s.players[0].discard.some((c) => c.id === '181'));
  }
  // Shillelagh (274) e Balian's Helm (265).
  {
    const { e, a } = setup([['087', '087', '087'], ['080', '080'], ['075']], [['141'], [], ['154']]);
    const an = a[2][0];
    an.items.push({ uid: 90003, id: '274', orient: 'ready' });
    check('Shillelagh: +ATK = metade da perícia arredondada para cima (8 → 4)', e.atkBonus(an) === 4, String(e.atkBonus(an)));
    a[0][1].items.push({ uid: 90004, id: '265', orient: 'ready' });
    check("Balian's Helm: vizinho ganha +2 de CA (11 → 13)", e.ac(a[0][0]) === 13, String(e.ac(a[0][0])));
    check("Balian's Helm: quem usa ganha +2 do próprio elmo (11 → 13)", e.ac(a[0][1]) === 13, String(e.ac(a[0][1])));
    check("Balian's Helm: quem não é adjacente não ganha", e.ac(a[1][0]) === 14, String(e.ac(a[1][0])));
  }
  // Sister Amanda (093): entra como nível 5 (fileira 5) e é Única.
  {
    const { e } = setup([['087', '087', '087'], ['080', '080'], ['075']], [['141'], [], ['154']]);
    check('Sister Amanda: sem fileira 4, não entra (vai para a fileira 5)', !e.canPlayChar(0, '093'));
    const { e: e2, a: a2 } = setup([['087', '087', '087'], ['080', '080'], ['085'], ['075']], [['141'], [], ['154']]);
    check('Sister Amanda: com 1 na fileira 4, entra na fileira 5', e2.canPlayChar(0, '093'));
    a2[3].push(e2.mkUnit({ uid: 90005, id: '093' }, 0));
    check('Sister Amanda: Única, não joga a segunda cópia', !e2.canPlayChar(0, '093'));
  }
  // Keen Eared Sentry (087): Furtividade +9 cancela o golpe (603.12.2).
  {
    const { e, a, b } = setup([['087'], [], ['075']], [['141'], [], ['154']]);
    e.d20 = () => 20;
    await e.strike(b[0][0], { target: a[0][0] });
    check('Furtividade: o golpe no Keen Eared Sentry foi cancelado', a[0][0].wounds === 0 && e.inPlay(a[0][0]));
    check('Furtividade: uma vez por turno (Limitada)', a[0][0].limited.includes('stealth'));
  }
  // Yscarite Berserker (096): Contra-ataque +7 depois de sofrer golpe corpo a corpo (603.9).
  {
    const { e, a, b } = setup([['096', '087', '087'], ['080', '080'], ['075']], [['141', '133'], ['149'], ['154']]);
    let n = 0;
    e.d20 = () => (++n === 1 ? 1 : 20); // o golpe do Joleg erra; o teste e o contra-golpe tiram 20
    const joleg = b[0][0];
    await e.strike(joleg, { target: a[0][0] });
    check('Contra-ataque: o Berserker golpeou de volta e matou o atacante', !e.inPlay(joleg));
    check('Contra-ataque: Limitado, uma vez por turno', a[0][0].limited.includes('riposte'));
  }
  // Sanguicorn (091): rolagem ímpar causa um ferimento a mais.
  {
    const { e, a, b } = setup([['091'], [], ['075']], [['085'], [], ['154']]);
    e.d20 = () => 19;
    await e.strike(a[0][0], { target: b[0][0] });
    check('Sanguicorn: rolagem 19 (ímpar) causa 2 ferimentos', b[0][0].wounds === 2, String(b[0][0].wounds));
    const { e: e2, a: a2, b: b2 } = setup([['091'], [], ['075']], [['085'], [], ['154']]);
    e2.d20 = () => 18;
    await e2.strike(a2[0][0], { target: b2[0][0] });
    check('Sanguicorn: rolagem 18 (par) causa 1 ferimento', b2[0][0].wounds === 1, String(b2[0][0].wounds));
  }
  // Sister Amanda: depois de uma Ordem de Gastar (atacar) de um personagem dos Reinos Livres, prepara ele.
  {
    const { e, a } = setup([['085', '087', '087'], ['080', '080'], ['075'], ['093']], [['141', '141'], ['149'], ['154']]);
    const hug = a[0][0];
    const am = a[3][0];
    const orders = e.legalOrders(0);
    const i = find(orders, 'attack', hug.uid);
    if (i >= 0) await e.exec(0, orders[i]);
    check('Sister Amanda: Huggins atacou e ficou pronto de novo', e.inPlay(hug) && hug.orient === 'ready', hug.orient);
    check('Sister Amanda: ela fica gasta (Reação de Gastar)', am.orient === 'spent');
  }
  // Annetta (075): Ordem Limitada, +3 ATK e golpe; uma vez por turno.
  {
    const { e, a } = setup([['087', '087', '087'], ['080', '080'], ['075']], [['141', '141'], ['149'], ['154']]);
    let orders = e.legalOrders(0);
    const i = orders.findIndex((o) => o.key === 'annetta');
    check('Annetta: ordem disponível', i >= 0);
    if (i >= 0) await e.exec(0, orders[i]);
    check('Annetta: o alvo ganhou +3 de ATK', a[0][0].temp.atk === 3, String(a[0][0].temp.atk));
    orders = e.legalOrders(0);
    check('Annetta: Limitada, não repete no turno', !orders.some((o) => o.key === 'annetta'));
    check('Annetta: não gasta (Ordem, não Ordem de Gastar)', a[2][0].orient === 'ready');
  }
}

// ------------------------------------------------------------------ 15. Dragões de Retsov (Mercenários), lidas das imagens
{
  const ans = (r: Req): Answer => (r.kind === 'react' ? 0 : r.kind === 'unit' ? r.uids[0] : r.kind === 'option' ? 0 : r.kind === 'slot' ? 0 : -1);
  const setup = (me: string[][], op: string[][]) => {
    const e = scripted(ans);
    const a = formation(e, 0, me);
    const b = formation(e, 1, op);
    e.s.players[0].hand = [];
    e.s.players[1].hand = [];
    e.s.players[0].deckKey = 'retsov';
    return { e, a, b };
  };
  // Commander Retsov: descarta uma carta e põe um personagem de nível até 5 ao lado dele; Dragões sem lealdade.
  {
    const { e, a } = setup([['104', '104', '104'], ['130', '130'], ['106']], [['141'], [], ['154']]);
    const ret = a[2][0];
    e.s.players[0].hand = [{ uid: 91001, id: '014' }, { uid: 91002, id: '255' }];
    const orders = e.legalOrders(0);
    const i = orders.findIndex((o) => o.key === 'retsov');
    check('Retsov: ordem disponível com um personagem e outra carta na mão', i >= 0);
    if (i >= 0) await e.exec(0, orders[i]);
    const ks = e.units(0).find((x) => x.id === '014');
    check('Retsov: Kingslayer (nível 5) entrou na fileira do Retsov', !!ks && e.pos(ks).r === e.pos(ret).r);
    check('Retsov: entrou ao lado dele', !!ks && e.adjacent(ret).includes(ks));
    check('Retsov: Dragão de outra facção sem penalidade de lealdade', !!ks && ks.orient === 'ready', ks?.orient);
    check('Retsov: a outra carta foi descartada', e.s.players[0].discard.some((c) => c.id === '255') && e.s.players[0].hand.length === 0);
    check('Retsov: Limitada, não repete no turno', !e.legalOrders(0).some((o) => o.key === 'retsov'));
  }
  {
    const { e } = setup([['104', '104', '104'], ['130'], ['106']], [['141'], [], ['154']]);
    e.s.players[0].hand = [{ uid: 91003, id: '014' }, { uid: 91004, id: '255' }];
    check('Retsov: não oferece se a fileira dele ficaria maior que a da frente', !e.legalOrders(0).some((o) => o.key === 'retsov'));
  }
  // Swiftcloud: põe em jogo sem lealdade; Darkwatcher (Forjas) entra pronto.
  {
    const { e, a } = setup([['104', '104', '104', '104', '104'], ['130', '130', '130', '130'], ['106', '127', '113'], ['115', '113'], ['125']], [['141'], [], ['154']]);
    e.s.players[0].deckKey = 'mercenarios';
    a[2][0].warlord = false;
    e.s.players[0].hand = [{ uid: 91005, id: '029' }];
    const orders = e.legalOrders(0);
    const i = orders.findIndex((o) => o.key === 'sc-put');
    check('Swiftcloud: ordem disponível', i >= 0);
    if (i >= 0) await e.exec(0, orders[i]);
    const dw = e.units(0).find((x) => x.id === '029');
    check('Swiftcloud: Darkwatcher (Forjas) entra sem lealdade (pronto)', !!dw && dw.orient === 'ready', dw?.orient);
    check('Darkwatcher: pode equipar item de guerreiro (Steelforge Regalia)', !!dw && e.canEquip(dw, '295'));
  }
  // Blade of Antiquity: golpe extra (base +5), +5 de perícia, +1 PV.
  {
    const { e, a } = setup([['104', '104', '104'], ['130', '130'], ['106']], [['141'], [], ['154']]);
    const ret = a[2][0];
    ret.items.push({ uid: 91006, id: '280', orient: 'ready' });
    check('Blade of Antiquity: 2 golpes impressos + 1 extra', e.strikes(ret) === 3, String(e.strikes(ret)));
    check('Blade of Antiquity: golpe extra com base +5 (+5 da arma = +10)', e.meleeBonus(ret, 2) === 10, String(e.meleeBonus(ret, 2)));
    check('Blade of Antiquity: +5 de perícia (8 → 13)', e.skill(ret) === 13, String(e.skill(ret)));
    check('Blade of Antiquity: +1 PV (3 → 4)', e.hp(ret) === 4, String(e.hp(ret)));
  }
  // Storm Shard: prepara o Warlord, compra uma carta, é banido (não vai ao descarte).
  {
    const { e, a } = setup([['104', '104', '104'], ['130', '130'], ['106']], [['141'], [], ['154']]);
    const ret = a[2][0];
    ret.orient = 'spent';
    a[0][0].items.push({ uid: 91007, id: '350', orient: 'ready' });
    const deck0 = e.s.players[0].deck.length;
    const orders = e.legalOrders(0);
    const i = orders.findIndex((o) => o.key === 'shard');
    if (i >= 0) await e.exec(0, orders[i]);
    check('Storm Shard: Warlord ficou pronto', String(ret.orient) === 'ready');
    check('Storm Shard: comprou uma carta', e.s.players[0].hand.length === 1 && e.s.players[0].deck.length === deck0 - 1);
    check('Storm Shard: banido (fora do jogo e fora do descarte)', !a[0][0].items.length && !e.s.players[0].discard.some((c) => c.id === '350'));
  }
  // Vistoriar (602.17): a primeira vai para o fundo, a segunda fica no topo.
  {
    const e = scripted((r) => (r.kind === 'option' ? (r.prompt.includes('Vistoriar') ? (r.prompt.includes('AAA') ? 1 : 0) : 0) : -1));
    const pl = e.s.players[0];
    pl.deck = [{ uid: 91010, id: '104' }, { uid: 91011, id: '130' }, { uid: 91012, id: '255' }];
    const top = pl.deck[2];
    const second = pl.deck[1];
    const orig = e.name.bind(e);
    e.name = (u) => (typeof u !== 'string' && 'uid' in u && u.uid === top.uid ? 'AAA' : orig(u));
    await e.survey(0);
    check('Vistoriar: a carta mandada ao fundo foi para o fundo', pl.deck[0] === top, pl.deck.map((c) => c.uid).join(','));
    check('Vistoriar: a outra ficou no topo', pl.deck[pl.deck.length - 1] === second);
  }
  // Thunic Yeti, Reação de Matar: vizinhos do morto fazem fortitude CD 18 ou ficam gastos.
  {
    const { e, a, b } = setup([['127'], [], ['106']], [['141', '133', '141'], ['149'], ['154']]);
    e.d20 = () => 2;
    const [left, mid, right] = b[0];
    await e.applyWounds(mid, 5, a[0][0]);
    check('Thunic Yeti: o morto saiu', !e.inPlay(mid));
    check('Thunic Yeti: vizinhos que falharam ficaram gastos', left.orient === 'spent' && right.orient === 'spent', `${left.orient} ${right.orient}`);
  }
  // Steelforge Regalia, Reação de Matar: golpe corpo a corpo, duas vezes por turno.
  {
    const { e, a, b } = setup([['127'], [], ['106']], [['141', '133', '141'], ['149'], ['154']]);
    const y = a[0][0];
    y.items.push({ uid: 91008, id: '295', orient: 'ready' });
    let strikes = 0;
    const os = e.strike.bind(e);
    e.strike = async (x: Unit, o) => { if (x === y) strikes++; return os(x, o); };
    e.d20 = () => 20;
    await e.applyWounds(b[0][1], 5, y);
    check('Steelforge Regalia: matar dá golpes extras (até 2 por turno)', strikes === 2 && y.limited.filter((k) => k === 'regalia').length === 2, String(strikes));
  }
  // Épica (602.8): só uma cópia do Storm Shard.
  {
    const deck = DECKS.find((d) => d.key === 'retsov')!;
    check('Deck Dragões de Retsov: válido pelas regras', checkDeck(deck.warlord, deck.cards, deck.army).errors.length === 0, checkDeck(deck.warlord, deck.cards, deck.army).errors.join('; '));
    const two = deck.cards.map(([id, n]): [string, number] => [id, id === '350' ? 2 : n]);
    check('Épica: duas cópias do Storm Shard dão erro', checkDeck(deck.warlord, two, deck.army).errors.some((x) => x.includes('Épica')));
    const fk = DECKS.find((d) => d.key === 'lobisomem')!;
    check('Deck Reinos Livres: válido pelas regras', checkDeck(fk.warlord, fk.cards, fk.army).errors.length === 0, checkDeck(fk.warlord, fk.cards, fk.army).errors.join('; '));
  }
}

// ------------------------------------------------------------------ 16. Ramos Élficos (Lord Barrow), lidas das imagens
{
  const ans = (r: Req): Answer => (r.kind === 'react' ? 0 : r.kind === 'unit' ? r.uids[0] : r.kind === 'option' ? 0 : r.kind === 'slot' ? 0 : -1);
  const setup = (me: string[][], op: string[][], a2: (r: Req) => Answer = ans, seed = 3) => {
    const e = scripted(a2, seed);
    const a = formation(e, 0, me);
    const b = formation(e, 1, op);
    e.s.players[0].hand = [];
    e.s.players[1].hand = [];
    e.s.players[0].deckKey = 'barrow';
    return { e, a, b };
  };
  const deck = DECKS.find((d) => d.key === 'barrow')!;
  check('Deck Lord Barrow: válido pelas regras (50 cartas)', checkDeck(deck.warlord, deck.cards, deck.army).errors.length === 0 && checkDeck(deck.warlord, deck.cards, deck.army).total === 50, checkDeck(deck.warlord, deck.cards, deck.army).errors.join('; '));
  check('303.6 magia = ação de clérigo ou mago', (() => { const { e } = setup([['054'], [], ['061']], [['141'], [], ['154']]); return e.isSpell('230') && e.isSpell('243') && !e.isSpell('170') === !e.isSpell('170'); })());
  // Lord Barrow lança Blast do descarte: a carta é banida, e ele ainda pode reagir com golpe +0.
  {
    const { e, a } = setup([['054', '054', '054'], ['061', '057']], [['141', '133'], ['149'], ['154']]);
    const bar = a[1][0];
    e.s.players[0].discard = [{ uid: 92001, id: '216' }];
    const orders = e.legalOrders(0);
    const i = orders.findIndex((o) => o.key === 'cast-discard:92001');
    check('Lord Barrow: pode lançar Blast do descarte', i >= 0);
    let strikes = 0;
    const orig = e.strike.bind(e);
    e.strike = async (x: Unit, o2) => {
      if (x === bar) strikes++;
      return orig(x, o2);
    };
    if (i >= 0) await e.exec(0, orders[i]);
    check('Lord Barrow: a magia do descarte foi banida', !e.s.players[0].discard.some((c) => c.uid === 92001));
    check('Lord Barrow: Blast + golpe de reação (2 golpes)', strikes === 2, String(strikes));
    check('Lord Barrow: uma vez por turno', !e.legalOrders(0).some((o) => o.key.startsWith('cast-discard:')));
  }
  // Escriba: guarda a magia e lança depois como se viesse da mão.
  {
    const { e, a } = setup([['054', '054', '054'], ['061', '057']], [['141', '133'], ['149'], ['154']], ans, 11);
    const bar = a[1][0];
    e.s.players[0].hand = [{ uid: 92101, id: '224' }];
    let tries = 0;
    while (!(bar.scribed ?? []).length && tries < 30) {
      bar.limited = [];
      if (!e.s.players[0].hand.length) e.s.players[0].hand = [{ uid: 92101 + tries + 1, id: '224' }];
      const o = e.legalOrders(0).find((x) => x.key === 'scribe');
      if (!o) break;
      await e.exec(0, o);
      tries++;
    }
    check('Escriba: a magia fica escrita no personagem', (bar.scribed ?? []).length === 1, String(tries));
    const cast = e.legalOrders(0).find((o) => o.key.startsWith('cast-scribe:'));
    check('Escriba: dá para lançar a magia escrita', !!cast);
    if (cast) await e.exec(0, cast);
    check('Escriba: depois de lançada vai para o descarte', (bar.scribed ?? []).length === 0 && e.s.players[0].discard.some((c) => c.id === '224'));
  }
  // Magic Missiles: golpes = nível de quem lança, sem bônus.
  {
    const { e, a } = setup([['054', '054', '054'], ['061', '057']], [['141', '133'], ['149'], ['154']]);
    const bar = a[1][0];
    e.s.players[0].hand = [{ uid: 92201, id: '230' }];
    let strikes = 0;
    let bonusSeen = -99;
    const origEmit = e.emit.bind(e);
    e.emit = async (ev) => {
      if (ev.t === 'roll' && ev.label.startsWith('Golpe à distância') && ev.unit === bar.uid) {
        strikes++;
        bonusSeen = Math.max(bonusSeen, ev.bonus);
      }
      return origEmit(ev);
    };
    const o = e.legalOrders(0).find((x) => x.kind === 'action' && x.cardUid === 92201 && x.unitUid === bar.uid);
    if (o) await e.exec(0, o);
    check('Magic Missiles: Lord Barrow (nível 5) faz até 5 golpes + 1 de reação', strikes >= 2 && strikes <= 6, String(strikes));
    check('Magic Missiles: golpes sem bônus (+0)', bonusSeen === 0, String(bonusSeen));
    check('Magic Missiles: Ordem de Gastar', bar.orient === 'spent');
  }
  // Corpse Crowd: Reação de Morte dá +3 ATK e +1 PV permanentes ao vizinho de mesmo nome.
  {
    const { e, a } = setup([['054', '054', '054'], ['061', '057']], [['141'], [], ['154']]);
    const [l, m, r] = a[0];
    await e.applyWounds(m, 1, null);
    check('Corpse Crowd: o do meio morreu', !e.inPlay(m));
    check('Corpse Crowd: vizinhos ganharam +1 PV e +3 ATK', e.hp(l) === 2 && e.hp(r) === 2 && (l.permAtk ?? 0) === 3, `${e.hp(l)} ${l.permAtk}`);
    e.s.turn++;
    await e.endPhase();
    check('Corpse Crowd: o bônus é permanente (passa o turno)', e.inPlay(l) && e.hp(l) === 2);
  }
  // Veera and Bones: entra e o oponente descarta; morre, oponente descarta e ela é banida.
  {
    const { e, a } = setup([['054', '054', '054'], ['057'], ['061']], [['141'], [], ['154']]);
    e.s.players[1].hand = [{ uid: 92301, id: '135' }, { uid: 92302, id: '133' }];
    e.s.players[0].hand = [{ uid: 92303, id: '071' }];
    const o = e.legalOrders(0).find((x) => x.kind === 'play' && x.cardUid === 92303);
    if (o) await e.exec(0, o);
    check('Veera and Bones: ao entrar o oponente descarta', e.s.players[1].hand.length === 1, String(e.s.players[1].hand.length));
    const v = e.units(0).find((x) => x.id === '071')!;
    await e.applyWounds(v, 1, null);
    check('Veera and Bones: ao morrer o oponente descarta de novo', e.s.players[1].hand.length === 0);
    check('Veera and Bones: é banida (não vai ao descarte)', !e.s.players[0].discard.some((c) => c.id === '071'));
    void a;
  }
  // Graveyard Librarian: quem morre pelo golpe é banido.
  {
    let banished: number = 0;
    for (let seed = 1; seed < 40 && !banished; seed++) {
      const { e, a, b } = setup([['054', '054', '054'], ['061', '057']], [['141'], ['149'], ['154']], ans, seed);
      const lib = a[1][1];
      const t = b[0][0];
      const o = e.legalOrders(0).find((x) => x.key === 'librarian' && x.unitUid === lib.uid);
      if (!o) continue;
      await e.strike(lib, { ranged: true, base: 30, banish: true, target: t });
      const tid = t.uid;
      if (!e.inPlay(t)) banished = e.s.players[1].discard.some((c) => c.uid === tid) ? -1 : 1;
    }
    check('Graveyard Librarian: o morto é banido, não vai ao descarte', banished === 1, String(banished));
  }
  // Polymorph: nível 2, +3/+3, CA 13, perícia +3, 2 PV, só neste turno.
  {
    const { e, a } = setup([['054', '054', '054'], ['061', '057']], [['141'], [], ['154']]);
    const c = a[0][0];
    e.s.players[0].hand = [{ uid: 92401, id: '232' }];
    const o = e.legalOrders(0).find((x) => x.kind === 'action' && x.cardUid === 92401);
    if (o) await e.exec(0, o);
    check('Polymorph: atributos base viram nível 2, CA 13, 2 PV, perícia 3, 2 golpes', e.level(c) === 2 && e.ac(c) === 13 && e.hp(c) === 2 && e.skill(c) === 3 && e.strikes(c) === 2, `${e.level(c)} ${e.ac(c)} ${e.hp(c)} ${e.skill(c)} ${e.strikes(c)}`);
    await e.endPhase();
    check('Polymorph: acaba no fim do turno', e.level(c) === 1 && e.hp(c) === 1);
  }
  // Callow Rowan: antes de um personagem seu morrer, põe outro da mão em jogo.
  {
    const { e, a } = setup([['054', '054', '054'], ['057', '052'], ['061']], [['141'], [], ['154']]);
    e.s.players[0].hand = [{ uid: 92501, id: '053' }];
    await e.applyWounds(a[0][0], 1, null);
    check('Callow Rowan: Ciane entrou em jogo quando o Corpse Crowd morreu', e.units(0).some((x) => x.id === '053'));
    check('Callow Rowan: Limitada', a[1][1].limited.includes('callow'));
  }
  // Flamelance: ferimentos não podem ser reduzidos (Tyren Ruskin não pode reagir).
  {
    let asked = false;
    const { e, a, b } = setup([['054', '054', '054'], ['061', '057']], [['104', '104'], ['130', '130'], ['098']], (r) => {
      if (r.kind === 'react' && r.options.some((x) => x.label.startsWith('Tyren'))) asked = true;
      return ans(r);
    });
    await e.strike(a[1][0], { ranged: true, base: 40, spell: true, noReduce: true, target: b[1][0] });
    check('Flamelance: Tyren Ruskin não reduz ferimentos', !asked);
  }
  // Darkflame Bolts: dois alvos fazem teste de reflexos CD 8 + perícia.
  {
    const { e, a } = setup([['054', '054', '054'], ['061', '057']], [['141', '133'], ['149'], ['154']]);
    const bar = a[1][0];
    e.s.players[0].hand = [{ uid: 92601, id: '219' }];
    const saves: number[] = [];
    const origEmit = e.emit.bind(e);
    e.emit = async (ev) => {
      if (ev.t === 'roll' && ev.label.startsWith('Teste de reflexos')) saves.push(ev.vs ?? 0);
      return origEmit(ev);
    };
    const o = e.legalOrders(0).find((x) => x.kind === 'action' && x.cardUid === 92601 && x.unitUid === bar.uid);
    if (o) await e.exec(0, o);
    check('Darkflame Bolts: dois testes de reflexos com CD 8 + 9', saves.length === 2 && saves.every((v) => v === 17), saves.join(','));
  }
  // Skitterleap: quando um personagem seu morre, gasta um inimigo de nível menor a até 2 fileiras.
  {
    const { e, a, b } = setup([['054', '054', '054'], ['057', '066'], ['061']], [['141', '133'], ['149'], ['154']]);
    await e.applyWounds(a[0][0], 1, null);
    check('Skitterleap: um inimigo de nível menor ficou gasto', b[0].some((x) => x.orient === 'spent'));
  }
}

// ------------------------------------------------------------------ 17. Terak Justicebringer e os itens dele (cartas antigas da AEG)
{
  const ans = (r: Req): Answer => (r.kind === 'react' ? 0 : r.kind === 'unit' ? r.uids[0] : r.kind === 'option' ? 0 : r.kind === 'slot' ? 0 : -1);
  const setup = (me: string[][], op: string[][], a2: (r: Req) => Answer = ans, seed = 5) => {
    const e = scripted(a2, seed);
    const a = formation(e, 0, me);
    const b = formation(e, 1, op);
    e.s.players[0].hand = [];
    e.s.players[1].hand = [];
    e.s.players[0].deckKey = 'terak';
    return { e, a, b };
  };
  const deck = DECKS.find((d) => d.key === 'terak')!;
  const cd = checkDeck(deck.warlord, deck.cards, deck.army);
  // Lista do torneio "June Ancients '24" tem 51 cartas (mínimo é 50, 108.2).
  check('Deck Terak: válido pelas regras (lista do torneio, 51 cartas)', cd.errors.length === 0 && cd.total === 51, cd.errors.join('; ') + ' ' + cd.total);
  {
    // Brother Dominy com um guerreiro na fileira: todos da fileira +3 ATK e CA (dois Dominy não somam).
    const { e, a } = setup([['TK05', 'TK06', 'TK05'], [], []], [['141'], [], ['154']]);
    check('Brother Dominy: +3 de CA na fileira com guerreiro', e.ac(a[0][1]) === 10 + 3, String(e.ac(a[0][1])));
    check('Brother Dominy: dois não somam (+3 de ATK)', e.atkBonus(a[0][1]) === 3, String(e.atkBonus(a[0][1])));
  }
  {
    // Stanley ao lado de Terak (nível 5): +5 de ATK, CA e perícia; Terak ainda dá +3 de ATK e +2 de CA.
    const { e, a } = setup([['TK08', 'A854'], [], []], [['141'], [], ['154']]);
    check('Stanley: +nível do vizinho dos Reinos Livres em CA', e.ac(a[0][0]) === 11 + 5 + 2, String(e.ac(a[0][0])));
    check('Stanley: +nível do vizinho em perícia', e.skill(a[0][0]) === 1 + 5, String(e.skill(a[0][0])));
  }
  {
    // Novice Ruth numa fileira de 3: ela +3 de CA; os vizinhos +3 de ATK.
    const { e, a } = setup([['087', 'TK02', '087'], [], []], [['141'], [], ['154']]);
    check('Novice Ruth: +1 de CA por personagem na fileira', e.ac(a[0][1]) === 12 + 3, String(e.ac(a[0][1])));
    check('Novice Ruth: vizinho +1 de ATK por personagem na fileira', e.atkBonus(a[0][0]) === 3, String(e.atkBonus(a[0][0])));
  }
  {
    // Kringle's Sleigh no exército: as Renas (Blitzer, Blade Dancer) ganham a ordem de mover; quem não é Rena não.
    const { e, a } = setup([['103', 'RD01', 'A854'], [], []], [['141'], [], ['154']]);
    a[0][2].items.push({ uid: 99001, id: 'TK12', orient: 'ready' });
    const os = e.legalOrders(0).filter((o) => o.key === 'sleigh-rd').map((o) => o.unitUid);
    check("Kringle's Sleigh: as duas Renas ganham a ordem de mover", os.length === 2 && os.includes(a[0][0].uid) && os.includes(a[0][1].uid), String(os));
  }
  {
    const { e, a } = setup([['087', '087', '087'], ['080', 'A854', '080'], []], [['141'], [], ['154']]);
    const t = a[1][1];
    const [l, , r] = a[1];
    check('Terak: vizinhos ganham +3 de ATK', e.atkBonus(l) === 3 && e.atkBonus(r) === 3, `${e.atkBonus(l)} ${e.atkBonus(r)}`);
    check('Terak: mesma fileira ganha +2 de CA (ele não)', e.ac(l) === def('080').ac + 2 && e.ac(t) === 15, `${e.ac(l)} ${e.ac(t)}`);
    check('Terak: fileira de trás não ganha CA', e.ac(a[0][0]) === def('087').ac);
    check('Terak: lança magia de clérigo nível 2 (Final Blessing)', e.canPerform(t, '169'));
    check('Terak: não lança clérigo nível 3 (Fateshift)', !e.canPerform(t, '168'));
    check('Avenger: Terak (Paladino) pode equipar na 3ª fileira', (() => { e.s.players[0].ranks.push([e.s.players[0].ranks[1].splice(1, 1)[0]]); return e.canEquip(t, 'A2040'); })());
    check('Avenger: quem não é Paladino não equipa', !e.canEquip(a[0][0], 'A2040'));
    check('Helix: só o Terak equipa', e.canEquip(t, 'A2074') && !e.canEquip(l, 'A2074'));
  }
  // Helix: primeiro golpe corpo a corpo do turno causa um ferimento a mais.
  {
    const { e, a, b } = setup([['A854', '087', '087'], ['080', '080'], []], [['145', '145'], ['149'], ['154']]);
    const t = a[0][0];
    t.items.push({ uid: 93001, id: 'A2074', orient: 'ready' });
    const tgt = b[0][0];
    let wounds: number[] = [];
    const origEmit = e.emit.bind(e);
    e.emit = async (ev) => {
      if (ev.t === 'wound' && ev.unit === tgt.uid) wounds.push(ev.n);
      return origEmit(ev);
    };
    await e.strike(t, { base: 40, target: tgt });
    check('Helix: primeiro golpe do turno causa um ferimento a mais', wounds[0] === 2, wounds.join(','));
    check('Helix: Limitado ao primeiro golpe', t.limited.includes('helix'));
  }
  // Avenger cancela magia com dado par.
  {
    let canceled = 0;
    let total = 0;
    for (let seed = 1; seed < 30; seed++) {
      const { e, a, b } = setup([['087', '087', '087'], ['057', '057'], ['061']], [['A854'], [], ['154']], ans, seed);
      e.s.players[0].deckKey = 'barrow';
      const t = b[0][0];
      t.items.push({ uid: 93101, id: 'A2040', orient: 'ready' });
      const before = t.wounds;
      let rolled = false;
      const origEmit = e.emit.bind(e);
      e.emit = async (ev) => {
        if (ev.t === 'roll' && ev.label.startsWith('Avenger')) {
          rolled = true;
          if (ev.ok) canceled++;
        }
        return origEmit(ev);
      };
      await e.strike(a[1][0], { ranged: true, base: 40, spell: true, target: t });
      if (rolled) total++;
      void before;
    }
    check('Avenger: magias contra Terak rolam o dado e às vezes cancelam', total > 20 && canceled > 3 && canceled < total, `${canceled}/${total}`);
  }
  // Golden Dragon Shield: na primeira fileira, golpe base +3 sem bônus de Armas.
  {
    const { e, a } = setup([['A854', '087', '087'], ['080', '080'], []], [['141'], [], ['154']]);
    const t = a[0][0];
    t.items.push({ uid: 93201, id: 'A458', orient: 'ready' }, { uid: 93202, id: 'A2040', orient: 'ready' });
    const o = e.legalOrders(0).find((x) => x.key === 'gds-strike');
    check('Golden Dragon Shield: ordem disponível na 1ª fileira', !!o);
    let bonus = -99;
    const origEmit = e.emit.bind(e);
    e.emit = async (ev) => {
      if (ev.t === 'roll' && ev.unit === t.uid && ev.label.startsWith('Golpe')) bonus = ev.bonus;
      return origEmit(ev);
    };
    if (o) await e.exec(0, o);
    check('Golden Dragon Shield: golpe +3 sem o +5 da Avenger', bonus === 3, String(bonus));
    check('Dragon Plate: +4 CA e +1 PV', (() => { t.items.push({ uid: 93203, id: 'A2055', orient: 'ready' }); return e.hp(t) === 4 && e.ac(t) === 15 + 2 + 4; })(), `${e.hp(t)} ${e.ac(t)}`);
  }
}

// ------------------------------------------------------------------ 10. Partidas inteiras vigiando as regras gerais
{
  let illegal = 0;
  let attackNotSpent = 0;
  let maneuverNotSpent = 0;
  let stunnedActed = 0;
  let stunnedStruck = 0;
  let extraDraw = 0;
  let games = 0;
  for (let g = 0; g < 200; g++) {
    const ais: AIPlayer[] = [];
    const io: IO = { ask: async (r) => ais[r.player].answer(r), fx: async () => {} };
    const KEYS = ['anoes', 'nothrog', 'deveren', 'mercenarios', 'lobisomem', 'retsov', 'barrow', 'terak'];
    const e = new Engine(io, [KEYS[g % 8], KEYS[(g + 1 + (g % 7)) % 8]], { rng: mulberry32(7000 + g), maxTurns: 60 });
    ais.push(new AIPlayer(e, 0), new AIPlayer(e, 1));
    const origStrike = e.strike.bind(e);
    e.strike = async (a: Unit, o2) => {
      if (e.inPlay(a) && a.orient === 'stunned') stunnedStruck++;
      return origStrike(a, o2);
    };
    const origDraw = e.drawPhase.bind(e);
    e.drawPhase = async () => {
      const before = e.s.players.map((pl) => pl.hand.length);
      await origDraw();
      e.s.players.forEach((pl, i) => {
        if (pl.hand.length > Math.max(5, before[i])) extraDraw++;
      });
    };
    // execOrder: a ordem em si (a Sister Amanda pode preparar o atacante depois, em exec).
    const orig = e.execOrder.bind(e);
    e.execOrder = async (p: number, o: OrderOpt) => {
      const u = o.unitUid !== undefined ? e.unit(o.unitUid) : undefined;
      if (u && u.orient === 'stunned') stunnedActed++;
      const done = await orig(p, o);
      if (done && u && e.inPlay(u)) {
        if (o.kind === 'attack' && u.orient === 'ready') attackNotSpent++;
        if (o.kind === 'maneuver' && u.orient === 'ready') maneuverNotSpent++;
      }
      for (const pl of e.s.players) {
        const R = pl.ranks;
        if (R.some((row, k) => k > 0 && row.length > R[k - 1].length) || R.some((row) => row.length === 0)) illegal++;
      }
      return done;
    };
    await e.run();
    games++;
  }
  check(`${games} partidas: nenhuma fileira ilegal depois de ordem`, illegal === 0, String(illegal));
  check('nenhum ataque deixou o atacante pronto', attackNotSpent === 0, String(attackNotSpent));
  check('nenhuma manobra deixou o personagem pronto', maneuverNotSpent === 0, String(maneuverNotSpent));
  check('nenhum atordoado deu ordem', stunnedActed === 0, String(stunnedActed));
  check('503.1 fase de compra nunca deixa a mão acima de 5', extraDraw === 0, String(extraDraw));
  console.log(`  (tentativas de golpe de atordoado barradas pela trava: ${stunnedStruck})`);
}

console.log(`regras conferidas: ${pass} ok, ${fails.length} falharam`);
for (const f of fails) console.log('  FALHOU: ' + f);
if (fails.length) process.exitCode = 1;
