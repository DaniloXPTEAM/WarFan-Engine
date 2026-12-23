// Ações da Expansão 2026 (X375-X426) com efeito, parte 2: só as que não exigem ganchos novos no motor.
import { CARDS } from './cards.ts';
import type { Card, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as NV from './novas.ts';
import * as SN from './senhores.ts';

export interface Act {
  usable: (e: Engine, u: Unit) => boolean;
  run: (e: Engine, p: number, u: Unit, card: Card) => Promise<boolean>;
  ai?: (e: Engine, u: Unit) => number;
}

const def = (id: string) => CARDS[id];

// Ficha Animal (703.9): Mercenário nível 2, bom, sem classe, Fera, ATK +2, CA 8, perícia +0, 1 PV.
if (!CARDS['TKAN']) {
  CARDS['TKAN'] = { ...CARDS['TKSK'], id: 'TKAN', name: 'Animal', level: 2, classes: ['classless'], faction: 'mercenary', atk: [2], ac: 8, skill: 0, hp: 1, align: 'good', traits: ['Beast'], token: true, img: 'X400', typeline: 'Ficha — Mercenário Fera', text: 'Ficha Animal (Nature\'s Ally). Quando morre, sai do jogo.' };
}

async function spend(e: Engine, u: Unit): Promise<void> {
  if (u.orient === 'ready') {
    u.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
  }
}
async function spendFoe(e: Engine, t: Unit): Promise<void> {
  if (SN.firm(t) || !e.inPlay(t) || t.orient !== 'ready') return;
  t.orient = 'spent';
  await e.emit({ t: 'orient', unit: t.uid });
}
async function stun(e: Engine, t: Unit): Promise<void> {
  if (SN.firm(t) || t.id === 'X065' || !e.inPlay(t) || t.orient === 'stunned') return;
  t.orient = 'stunned';
  await e.emit({ t: 'orient', unit: t.uid });
}
const say = (e: Engine, u: Unit, text: string) => e.emit({ t: 'ability', unit: u.uid, text });
/** Inimigos a até n fileiras que a Proteção não impede de mirar, os melhores primeiro (a IA pega o primeiro). */
export const foesWithin = (e: Engine, u: Unit, n: number): Unit[] =>
  e.foeUnits(u.owner).filter((x) => e.dist(u, x) <= n && !e.warded(x, u.owner)).sort((a, b) => e.level(b) - e.level(a));
const canceled = async (e: Engine, t: Unit, p: number, u: Unit) => !e.inPlay(t) || (await e.auraOfProtection(t, p, u));
const isFoeTargetable = (e: Engine, u: Unit, x: Unit) => e.isFoe(u.owner, x.owner) && !e.warded(x, u.owner);
const rolled = (e: Engine, u: Unit, n: number, label: string) => e.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: 0, total: n, vs: null, label, ok: null });

/** Golpe à distância que atordoa em vez de ferir. */
function stunStrike(base: number, spell: boolean, spendIt: boolean, free?: (u: Unit) => boolean): Act {
  return {
    usable: (e, u) => (spendIt ? u.orient === 'ready' || !!free?.(u) : true) && e.rangedTargets(u).length > 0,
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        if (spendIt && !free?.(u)) await spend(e, u);
        await e.strike(u, { ranged: true, base, spell, noWounds: true, onHit: (t) => stun(e, t) });
      });
      return true;
    },
    ai: () => 1.4,
  };
}

/** Escolhe uma fileira inimiga com alvos a até duas fileiras e devolve seus personagens. */
async function pickFoeRank(e: Engine, p: number, u: Unit, who: string): Promise<Unit[] | null> {
  const groups: { q: number; r: number; us: Unit[] }[] = [];
  for (const q of e.foes(p)) {
    e.s.players[q].ranks.forEach((row, r) => {
      const us = row.filter((x) => e.dist(u, x) <= 2 && !e.warded(x, p));
      if (us.length && us.length === row.filter((x) => e.dist(u, x) <= 2).length) groups.push({ q, r, us: row });
    });
  }
  if (!groups.length) return null;
  groups.sort((a, b) => b.us.reduce((s, x) => s + e.level(x), 0) - a.us.reduce((s, x) => s + e.level(x), 0));
  const k = groups.length > 1 ? await e.pickOption(p, `${who}: qual fileira?`, groups.map((g) => `${e.s.players[g.q].name}, fileira ${g.r + 1} (${g.us.map((x) => e.name(x)).join(', ')})`), true, 'generic') : 0;
  return k < 0 ? null : [...groups[k].us];
}
const foeRankExists = (e: Engine, u: Unit): boolean => foesWithin(e, u, 2).length > 0;

export const ACTS: Record<string, Act> = {
  // Resurrection: descartar uma carta e trazer da pilha de descarte um personagem de nível igual ou menor.
  X375: {
    usable: (e, u) => u.orient === 'ready' && e.s.players[u.owner].hand.length >= 2 && resurrectable(e, u).length > 0,
    run: async (e, p, u, card) => {
      const pl = e.s.players[p];
      const cands = resurrectable(e, u);
      const k = cands.length ? await e.pickOption(p, 'Resurrection: qual personagem do descarte volta para a mão?', cands.map((c) => `${e.name(c)} (nível ${def(c.id).level})`), true, 'fromDiscard') : -1;
      if (k < 0) return false;
      const target = cands[k];
      const others = pl.hand.filter((c) => c !== card).sort((a, b) => def(a.id).level - def(b.id).level);
      const d = others.length ? await e.pickOption(p, 'Resurrection: qual carta descartar?', others.map((c) => e.name(c)), true, 'discard') : -1;
      if (d < 0) return false;
      const gone = others[d];
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        pl.hand.splice(pl.hand.indexOf(gone), 1);
        pl.discard.push(gone);
        await NV.afterHandDiscard(e, p, [gone]);
        const i = pl.discard.indexOf(target);
        if (i >= 0) {
          pl.discard.splice(i, 1);
          pl.hand.push(target);
          await NV.afterRetrieve(e, p);
        }
        await e.emit({ t: 'sync' });
      });
      return true;
    },
    ai: (e, u) => (Math.max(...resurrectable(e, u).map((c) => def(c.id).level)) >= 2 ? 0.8 : 0.1),
  },

  // The Quick and the Dead: iniciativa com bônus igual ao ATK; se o seu Warlord vencer, o alvo faz dois golpes corpo a corpo.
  X377: {
    usable: (e, u) => u.orient === 'ready' && !!e.units(u.owner).find((x) => x.warlord) && e.friendUnits(u.owner).some((x) => x !== u && e.canAct(x) && e.meleeTargets(x).length > 0),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.friendUnits(p).filter((x) => e.canAct(x) && e.meleeTargets(x).length > 0).sort((a, b) => e.meleeBonus(b) - e.meleeBonus(a)), 'The Quick and the Dead: quem golpeia duas vezes?', 'buff', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const wls = e.units().filter((x) => x.warlord);
        const mine = wls.find((x) => x.owner === p);
        let won = false;
        for (let guard = 0; guard < 20 && mine; guard++) {
          const res = wls.map((w) => ({ w, v: e.d20() + (e.baseAtk(w)[0] ?? 0) + e.atkBonus(w) }));
          for (const r of res) await e.emit({ t: 'roll', unit: r.w.uid, dice: [r.v], kept: r.v, bonus: 0, total: r.v, vs: null, label: 'Iniciativa (The Quick and the Dead)', ok: null });
          const best = Math.max(...res.map((r) => r.v));
          const top = res.filter((r) => r.v === best);
          if (top.length > 1) continue;
          won = top[0].w === mine;
          break;
        }
        if (!won) return;
        for (let i = 0; i < 2; i++) if (e.inPlay(t) && e.meleeTargets(t).length) await e.strike(t, {});
      });
      return true;
    },
    ai: () => 0.9,
  },

  // Retreat from the Roil: cada personagem de uma fileira a até duas fileiras faz reflexos CD 15 ou recua uma fileira.
  X382: {
    usable: (e, u) => u.orient === 'ready' && foeRankExists(e, u),
    run: async (e, p, u, card) => {
      const row = await pickFoeRank(e, p, u, 'Retreat from the Roil');
      if (!row) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        for (const x of row) {
          if (await canceled(e, x, p, u)) continue;
          if (!(await e.save(x, 15, 'Teste de reflexos (Retreat from the Roil)')) && e.inPlay(x)) await e.moveUnit(x, 1, x.owner);
        }
      });
      return true;
    },
    ai: () => 0.8,
  },

  // Sleep: dois personagens de nível 1 ou um de nível 2: magia CD 13 ou atordoa.
  X384: {
    usable: (e, u) => u.orient === 'ready' && (sleepers(e, u, 1).length >= 2 || sleepers(e, u, 2).length >= 1),
    run: async (e, p, u, card) => {
      const l1 = sleepers(e, u, 1);
      const l2 = sleepers(e, u, 2);
      let mode = 0;
      if (l1.length >= 2 && l2.length) mode = await e.pickOption(p, 'Sleep: quais alvos?', ['Dois personagens de nível 1', 'Um personagem de nível 2'], true, 'generic');
      else if (l1.length < 2) mode = 1;
      if (mode < 0) return false;
      const pool = mode === 0 ? l1 : l2;
      const n = mode === 0 ? 2 : 1;
      const picks: Unit[] = [];
      while (picks.length < n) {
        const t = await e.pickUnit(p, pool.filter((x) => !picks.includes(x)), `Sleep: alvo ${picks.length + 1}`, 'strike', { cancel: picks.length === 0, actor: u.uid });
        if (!t) {
          if (!picks.length) return false;
          break;
        }
        picks.push(t);
      }
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        for (const t of picks) {
          if (await canceled(e, t, p, u)) continue;
          if (!(await e.save(t, 13, 'Teste de magia (Sleep)'))) await stun(e, t);
        }
      });
      return true;
    },
    ai: () => 1.2,
  },

  // Shadow Bolts: +4 à distância; ladino: +1 ferimento contra gastos; mago: outro golpe +4.
  X389: {
    usable: (e, u) => u.orient === 'ready' && e.rangedTargets(u).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.rangedTargets(u), 'Shadow Bolts: alvo do primeiro golpe', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        await e.strike(u, { ranged: true, base: 4, spell: true, target: t, extra: e.hasClass(u, 'rogue') && t.orient === 'spent' ? 1 : 0 });
        if (e.hasClass(u, 'wizard') && e.inPlay(u) && e.rangedTargets(u).length) await e.strike(u, { ranged: true, base: 4, spell: true });
      });
      return true;
    },
    ai: (e, u) => 1.2 + (e.hasClass(u, 'wizard') ? 0.6 : 0),
  },

  // Summon Avalanche: reflexos CD 14 ou gasta; gasto atordoa; atordoado sofre um ferimento.
  X390: {
    usable: (e, u) => u.orient === 'ready' && foeRankExists(e, u),
    run: async (e, p, u, card) => {
      const row = await pickFoeRank(e, p, u, 'Summon Avalanche');
      if (!row) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        for (const x of row) {
          if (await canceled(e, x, p, u)) continue;
          if (await e.save(x, 14, 'Teste de reflexos (Summon Avalanche)')) continue;
          if (x.orient === 'ready') await spendFoe(e, x);
          else if (x.orient === 'spent') await stun(e, x);
          else await e.applyWounds(x, 1, u);
        }
      });
      return true;
    },
    ai: () => 1.3,
  },

  // Pack Tactics: seus dois personagens alvo atacam (gastando normalmente).
  X391: {
    usable: (e, u) => u.orient === 'ready' && attackers(e, u).length >= 2,
    run: async (e, p, u, card) => {
      const a = await e.pickUnit(p, attackers(e, u), 'Pack Tactics: primeiro atacante', 'buff', { cancel: true, actor: u.uid });
      if (!a) return false;
      const b = await e.pickUnit(p, attackers(e, u).filter((x) => x !== a), 'Pack Tactics: segundo atacante', 'buff', { cancel: true, actor: u.uid });
      if (!b) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        for (const x of [a, b]) if (e.inPlay(x) && x.orient === 'ready' && e.canAct(x) && e.meleeTargets(x).length) await e.execOrder(p, { key: 'attack', kind: 'attack', unitUid: x.uid, label: 'Atacar' });
      });
      return true;
    },
    ai: () => 1.5,
  },

  // Skulk in the Shallows: rolagem; 1-9 um alvo viaja, 10-19 até dois, 20 qualquer número (nível igual ou menor).
  X393: {
    usable: (e, u) => u.orient === 'ready' && journeyers(e, u).length > 0,
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const n = e.d20();
        await rolled(e, u, n, 'Rolagem de Skulk in the Shallows');
        const max = n < 10 ? 1 : n < 20 ? 2 : 99;
        const done: Unit[] = [];
        while (done.length < max) {
          const left = journeyers(e, u).filter((x) => !done.includes(x));
          if (!left.length) break;
          const t = await e.pickUnit(p, left, 'Skulk in the Shallows: quem viaja?', 'move', { skip: done.length ? 'Parar' : undefined, actor: u.uid });
          if (!t) break;
          done.push(t);
          await e.journey(t, p, 'Skulk in the Shallows');
        }
      });
      return true;
    },
    ai: () => 0.3,
  },

  // Viscous Goo: Sutek faz sem gastar; golpe à distância +5 que atordoa.
  X394: stunStrike(5, false, true, (u) => u.owner >= 0 && CARDS[u.id].traits.includes('Sutek')),

  // Tide Turner: pode gastar; golpe +3; se acertar, o alvo recua uma fileira (duas se gastou).
  X395: {
    usable: (e, u) => e.meleeTargets(u).length > 0,
    run: async (e, p, u, card) => {
      let spent = false;
      if (u.orient === 'ready') spent = (await e.pickOption(p, 'Tide Turner: gastar este personagem (o alvo recua duas fileiras)?', ['Gastar', 'Não gastar'], false, 'generic')) === 0;
      await e.withActionCard(p, u, card, async () => {
        if (spent) await spend(e, u);
        let hit: Unit | null = null;
        await e.strike(u, { base: 3, onRoll: (h) => { if (h) hit = e.lastStrikeTarget; } });
        const t = hit as Unit | null;
        if (!t || !e.inPlay(t)) return;
        for (let i = 0; i < (spent ? 2 : 1); i++) if (e.inPlay(t)) await e.moveUnit(t, 1, t.owner);
      });
      return true;
    },
    ai: () => 1.1,
  },

  // Courage from Faith: tira o atordoamento de um personagem.
  X397: {
    usable: (e, u) => e.friendUnits(u.owner).some((x) => x.orient === 'stunned'),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.friendUnits(p).filter((x) => x.orient === 'stunned'), 'Courage from Faith: quem perde o atordoamento?', 'unstun', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        if (e.inPlay(t) && t.orient === 'stunned') {
          t.orient = 'spent';
          await e.emit({ t: 'orient', unit: t.uid });
        }
      });
      return true;
    },
    ai: () => 1.6,
  },

  // Kor's Patience: golpe à distância +5 que atordoa em vez de ferir.
  X399: stunStrike(5, true, false),

  // Nature's Ally: ficha Animal numa fileira a até uma fileira; Druida vistoria.
  X400: {
    usable: (e, u) => u.orient === 'ready' && animalRanks(e, u).length > 0,
    run: async (e, p, u, card) => {
      const rs = animalRanks(e, u);
      const k = rs.length > 1 ? await e.pickOption(p, "Nature's Ally: em qual fileira entra o Animal?", rs.map((r) => `Fileira ${r + 1}`), true, 'generic') : 0;
      if (k < 0) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const r = rs[k];
        const slot = await e.pickSlot(p, p, r);
        const nu = await e.putIntoPlay(p, { uid: e.newUid(), id: 'TKAN' }, r, Math.max(0, slot), true);
        if (e.inPlay(nu)) nu.perm = [...(nu.perm ?? []), 'banishdeath'];
        if (e.hasTrait(u, 'Druid')) await e.survey(p);
      });
      return true;
    },
    ai: () => 1.3,
  },

  // Choke: gasta um personagem de nível igual ou menor a uma fileira.
  X402: {
    usable: (e, u) => u.orient === 'ready' && chokeable(e, u).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, chokeable(e, u), 'Choke: quem fica gasto?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        if (!(await canceled(e, t, p, u))) await spendFoe(e, t);
      });
      return true;
    },
    ai: () => 0.9,
  },

  // Charm Person: personagem de nível menor não pode atacar neste turno.
  X409: {
    usable: (e, u) => charmable(e, u).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, charmable(e, u), 'Charm Person: quem não pode atacar?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        if (await canceled(e, t, p, u)) return;
        t.limited.push('noattack');
        await say(e, t, 'Não pode atacar');
      });
      return true;
    },
    ai: () => 0.7,
  },

  // Essence Drain: fortitude CD 15 ou -1 nível e -1 PV neste turno.
  X411: {
    usable: (e, u) => foesWithin(e, u, 2).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, foesWithin(e, u, 2), 'Essence Drain: quem?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        if (await canceled(e, t, p, u)) return;
        if (!(await e.save(t, 15, 'Teste de fortitude (Essence Drain)'))) {
          t.temp.level -= 1;
          t.temp.hp -= 1;
          await say(e, t, '-1 nível, -1 PV');
          await e.checkDeaths();
        }
      });
      return true;
    },
    ai: () => 1.1,
  },

  // Jump: viaja.
  X414: {
    usable: (e, u) => e.canAct(u),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await e.journey(u, p, 'Jump');
      });
      return true;
    },
    ai: (e, u) => (e.pos(u).r > 0 && !e.meleeTargets(u).length ? 0.4 : -1),
  },

  // Melt Metal: para cada item equipado no alvo, fortitude CD 13 ou um ferimento.
  X416: {
    usable: (e, u) => foesWithin(e, u, 2).some((x) => x.items.length > 0),
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, foesWithin(e, u, 2).filter((x) => x.items.length > 0).sort((a, b) => b.items.length - a.items.length), 'Melt Metal: quem?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        if (await canceled(e, t, p, u)) return;
        const n = t.items.length;
        for (let i = 0; i < n && e.inPlay(t); i++) if (!(await e.save(t, 13, 'Teste de fortitude (Melt Metal)'))) await e.applyWounds(t, 1, u);
      });
      return true;
    },
    ai: (e, u) => 0.6 * Math.max(...foesWithin(e, u, 2).map((x) => x.items.length), 0),
  },

  // Out of Options: +2 de ATK ou de CA neste turno.
  X423: {
    usable: (e, u) => e.canAct(u),
    run: async (e, p, u, card) => {
      const k = await e.pickOption(p, 'Out of Options: o que o personagem ganha?', ['+2 de ATK', '+2 de CA'], true, 'holy');
      if (k < 0) return false;
      await e.withActionCard(p, u, card, async () => {
        if (k === 0) u.temp.atk += 2;
        else u.temp.ac += 2;
        await say(e, u, k === 0 ? '+2 ATK' : '+2 CA');
      });
      return true;
    },
    ai: (e, u) => (u.orient === 'ready' && e.meleeTargets(u).length ? 0.5 : -1),
  },

  // Hunt From Above: Furtividade +10, vistoria; Batedor ganha Golpe Certeiro.
  X425: {
    usable: (e, u) => e.canAct(u) && e.s.players[u.owner].deck.length > 0,
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        u.temp.stealth += 10;
        await e.survey(p);
        if (e.hasTrait(u, 'Scout')) u.temp.trueStrike = true;
        await say(e, u, 'Furtividade +10');
      });
      return true;
    },
    ai: () => 0.4,
  },
  // Pin Down: golpe à distância +0; se acertar, alvo não pode se mover (exceto cair). Reação de Gasto: oponente move sem gastar → gaste o alvo.
  X378: {
    usable: (e, u) => u.orient === 'ready' && e.rangedTargets(u).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.rangedTargets(u), 'Pin Down: alvo do golpe', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        await e.strike(u, { ranged: true, base: 0, target: t, onHit: async (hit) => { if (hit) hit.limited.push('pindown'); } });
      });
      return true;
    },
    ai: () => 0.7,
  },
  // Spiked Pit Trap (X381): Ordem de Gasto - escolha uma fileira; quem entrar nela neste turno testa reflexos CD 12 ou sofre 1 ferimento.
  X381: {
    usable: (e, u) => u.orient === 'ready',
    run: async (e, p, u, card) => {
      const ranks = e.s.players[p].ranks.length;
      const options = Array.from({ length: ranks }, (_, i) => `Fileira ${i + 1}`);
      const k = await e.pickOption(p, 'Spiked Pit Trap: em qual fileira colocar a armadilha?', options, true, 'generic');
      if (k < 0) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        u.limited.push('spikedpit:' + k);
        await e.emit({ t: 'ability', unit: u.uid, text: `Armadilha na fileira ${k + 1}` });
      });
      return true;
    },
    ai: () => 0.5,
  },
  // Shatter (X383): Ordem - se este personagem estiver na primeira fileira, destrua item alvo na primeira fileira.
  X383: {
    usable: (e, u) => e.pos(u).r === 0 && e.foeUnits(u.owner).some((x) => e.pos(x).r === 0 && x.items.length > 0),
    run: async (e, p, u, card) => {
      const targets = e.foeUnits(p).filter((x) => e.pos(x).r === 0 && x.items.length > 0);
      if (!targets.length) return false;
      const t = await e.pickUnit(p, targets, 'Shatter: qual inimigo na primeira fileira?', 'enemyItem', { cancel: true, actor: u.uid });
      if (!t) return false;
      const items = t.items.filter((i) => def(i.id).type === 'item');
      if (!items.length) return false;
      const item = items.length > 1 ? await e.pickOption(p, 'Shatter: qual item destruir?', items.map((i) => def(i.id).name), true, 'enemyItem') : 0;
      if (item < 0) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const it = items[item];
        t.items.splice(t.items.indexOf(it), 1);
        e.discardItem(t.owner, it);
        await e.emit({ t: 'sync' });
        await e.emit({ t: 'ability', unit: u.uid, text: `Destruiu ${def(it.id).name}` });
      });
      return true;
    },
    ai: () => 0.8,
  },
  // Terrorize (X386): Ordem de Rolagem - alvo a até 2 fileiras. 1-9: -2 CA/perícia. 10-19: -4 CA/perícia. 20: -4 CA/perícia + banir carta da mão.
  X386: {
    usable: (e, u) => u.orient === 'ready' && foesWithin(e, u, 2).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, foesWithin(e, u, 2), 'Terrorize: alvo', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const n = e.d20();
        await rolled(e, u, n, 'Rolagem de Terrorize');
        let acPen = 0;
        if (n < 10) acPen = 2;
        else if (n < 20) acPen = 4;
        else acPen = 4;
        t.limited.push('hack:' + (2 * acPen));
        t.limited.push('slash:' + acPen);
        await e.emit({ t: 'ability', unit: t.uid, text: `−${acPen} CA, −${acPen} perícia` });
        if (n === 20 && e.s.players[t.owner].hand.length > 0) {
          const pl = e.s.players[t.owner];
          const k = await e.pickOption(t.owner, 'Terrorize (20): qual carta banir da mão?', pl.hand.map((c) => e.name(c)), true, 'discard');
          if (k >= 0) {
            const c = pl.hand.splice(k, 1)[0];
            e.removeCard(t.owner, c);
            await e.emit({ t: 'sync' });
            await e.emit({ t: 'ability', unit: t.uid, text: 'Carta banida da mão' });
          }
        }
      });
      return true;
    },
    ai: () => 0.9,
  },
  // Unsummon (X387): Ordem de Gasto - devolva personagem sem itens na primeira fileira à mão do dono. Se for Bruxo, Vistoriar.
  X387: {
    usable: (e, u) => u.orient === 'ready' && e.foeUnits(u.owner).some((x) => e.pos(x).r === 0 && x.items.length === 0),
    run: async (e, p, u, card) => {
      const targets = e.foeUnits(p).filter((x) => e.pos(x).r === 0 && x.items.length === 0);
      if (!targets.length) return false;
      const t = await e.pickUnit(p, targets, 'Unsummon: qual personagem devolvido à mão?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const owner = t.owner;
        const cardToReturn = { uid: t.uid, id: t.id };
        e.s.players[owner].ranks[0].splice(e.s.players[owner].ranks[0].indexOf(t), 1);
        e.s.players[owner].hand.push(cardToReturn);
        await e.emit({ t: 'sync' });
        await e.emit({ t: 'ability', unit: t.uid, text: 'Devolvido à mão' });
        if (e.hasTrait(u, 'Warlock')) await e.survey(p);
      });
      return true;
    },
    ai: () => 0.8,
  },
  // Walk on Wind (X388): Ordem - mova outro personagem alvo desta fileira uma fileira. Se for Xamã, este personagem pode Viajar.
  X388: {
    usable: (e, u) => e.s.players[u.owner].ranks[e.pos(u).r].some((x) => x !== u),
    run: async (e, p, u, card) => {
      const { r } = e.pos(u);
      const targets = e.s.players[p].ranks[r].filter((x) => x !== u);
      if (!targets.length) return false;
      const t = await e.pickUnit(p, targets, 'Walk on Wind: quem mover?', 'move', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await e.journey(t, p, 'Walk on Wind');
        if (e.hasTrait(u, 'Shaman') && e.inPlay(u)) await e.journey(u, p, 'Walk on Wind');
      });
      return true;
    },
    ai: () => 0.5,
  },
  // Punitive Strike (X392): Ordem - golpe corpo a corpo só em atordoado. (Reação de +3 ATK antes do golpe está em beforeStrikeRoll).
  X392: {
    usable: (e, u) => u.orient === 'ready' && e.meleeTargets(u).some((x) => x.orient === 'stunned'),
    run: async (e, p, u, card) => {
      const targets = e.meleeTargets(u).filter((x) => x.orient === 'stunned');
      if (!targets.length) return false;
      const t = await e.pickUnit(p, targets, 'Punitive Strike: alvo atordoado', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        await e.strike(u, { target: t, base: 0 });
      });
      return true;
    },
    ai: () => 1.2,
  },
  // Berserk (X401): Ordem - neste turno, +1 ferimento em golpes corpo a corpo; oponentes têm vantagem nas rolagens contra ele.
  X401: {
    usable: (e, u) => e.canAct(u),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        u.temp.extraWounds += 1;
        u.limited.push('berserk');
        await e.emit({ t: 'ability', unit: u.uid, text: '+1 ferimento, oponentes têm vantagem (Berserk)' });
      });
      return true;
    },
    ai: (e, u) => (e.meleeTargets(u).length > 0 ? 1.0 : -1),
  },
  // Guard Duty (X403): Ordem - este personagem ganha +1 PV e Defender +10 neste turno.
  X403: {
    usable: (e, u) => e.canAct(u),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        u.temp.hp += 1;
        u.limited.push('guardduty');
        await e.emit({ t: 'ability', unit: u.uid, text: '+1 PV, Defender +10 (Guard Duty)' });
      });
      return true;
    },
    ai: () => 0.7,
  },
  // Death From Below (X407): Ordem - escolha um oponente alvo; se ele se mover para uma fileira a duas fileiras de distância, faça um golpe à distância +4 contra ele.
  X407: {
    usable: (e, u) => e.canAct(u) && e.foeUnits(u.owner).some((x) => e.rangedTargets(u).includes(x)),
    run: async (e, p, u, card) => {
      const targets = e.foeUnits(p).filter((x) => e.rangedTargets(u).includes(x));
      if (!targets.length) return false;
      const t = await e.pickUnit(p, targets, 'Death From Below: qual oponente vigiar?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      const srcRank = e.pos(u).r;
      await e.withActionCard(p, u, card, async () => {
        t.limited.push('deathfrombelow:' + srcRank);
        await e.emit({ t: 'ability', unit: u.uid, text: `Vigiando ${e.name(t)} (fileira ${srcRank + 1})` });
      });
      return true;
    },
    ai: () => 0.6,
  },
  // Glaciate (X412): Ordem - alvo a até 3 fileiras → teste de fortitude CD 5 + perícia ou atordoa e anexa Glaciate. Anexo: -2 ATK, CA, perícia.
  X412: {
    usable: (e, u) => e.canAct(u) && foesWithin(e, u, 3).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, foesWithin(e, u, 3), 'Glaciate: alvo', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        const dc = 5 + e.skill(u);
        if (!(await e.save(t, dc, 'Teste de fortitude (Glaciate)'))) {
          await stun(e, t);
          (t.attached ??= []).push({ uid: card.uid, id: 'X412', owner: p });
          await e.emit({ t: 'ability', unit: t.uid, text: 'Atordoado, Glaciate anexada (-2 ATK, CA, perícia)' });
        }
      });
      return true;
    },
    ai: () => 1.0,
  },
  // Glimmer (X413): Ordem de Gasto - personagem alvo sofre penalidade na perícia igual à perícia deste personagem neste turno.
  X413: {
    usable: (e, u) => u.orient === 'ready' && e.foeUnits(u.owner).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, e.foeUnits(p), 'Glimmer: alvo', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const penalty = e.skill(u);
        t.temp.skill = (t.temp.skill ?? 0) - penalty;
        await e.emit({ t: 'ability', unit: t.uid, text: `−${penalty} perícia (Glimmer)` });
      });
      return true;
    },
    ai: (e, u) => (e.skill(u) >= 3 ? 0.8 : 0.4),
  },
  // Change of Hands (X417): Ordem de Gasto - escolha personagem a até 2 fileiras: devolva item equipado ao dono. Se for Arco, Escudo ou Arma, o controlador descarta uma carta.
  X417: {
    usable: (e, u) => u.orient === 'ready' && foesWithin(e, u, 2).some((x) => x.items.length > 0),
    run: async (e, p, u, card) => {
      const targets = foesWithin(e, u, 2).filter((x) => x.items.length > 0);
      if (!targets.length) return false;
      const t = await e.pickUnit(p, targets, 'Change of Hands: qual alvo?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      const items = t.items.filter((i) => def(i.id).type === 'item');
      if (!items.length) return false;
      const item = items.length > 1 ? await e.pickOption(p, 'Change of Hands: qual item devolver?', items.map((i) => def(i.id).name), true, 'enemyItem') : 0;
      if (item < 0) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const it = items[item];
        t.items.splice(t.items.indexOf(it), 1);
        e.s.players[t.owner].hand.push(it);
        await e.emit({ t: 'sync' });
        await e.emit({ t: 'ability', unit: t.uid, text: `Item devolvido: ${def(it.id).name}` });
        // Se for Arco, Escudo ou Arma, o controlador descarta uma carta.
        const traits = def(it.id).traits;
        if (traits.includes('Bow') || traits.includes('Shield') || traits.includes('Weapon')) {
          const pl = e.s.players[t.owner];
          if (pl.hand.length > 0) {
            const k = await e.pickOption(t.owner, 'Change of Hands: descarte uma carta', pl.hand.map((c) => e.name(c)), true, 'discard');
            if (k >= 0) {
              const c = pl.hand.splice(k, 1)[0];
              pl.discard.push(c);
              await NV.afterHandDiscard(e, t.owner, [c]);
              await e.emit({ t: 'sync' });
            }
          }
        }
      });
      return true;
    },
    ai: () => 0.7,
  },

  // Dispel Magic (X398): Ordem de Gasto - escolha uma magia anexada a um personagem; teste de perícia do controlador da magia contra sua perícia ou a magia é dissipada.
  X398: {
    usable: (e, u) => u.orient === 'ready' && e.units().some((x) => x.attached?.some((a) => def(a.id).type === 'action')),
    run: async (e, p, u, card) => {
      // Encontrar todos os personagens com magias anexadas
      const targets = e.units().filter((x) => x.attached?.some((a) => def(a.id).type === 'action'));
      if (!targets.length) return false;
      const t = await e.pickUnit(p, targets, 'Dispel Magic: qual personagem?', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      const spells = (t.attached ?? []).filter((a) => def(a.id).type === 'action');
      if (!spells.length) return false;
      const spell = spells.length > 1 ? await e.pickOption(p, 'Dispel Magic: qual magia dissipar?', spells.map((a) => def(a.id).name), true, 'enemyItem') : 0;
      if (spell < 0) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const sp = spells[spell];
        if (!sp) return;
        const controller = sp.owner;
        if (controller === undefined) return;
        // Teste de perícia do controlador da magia contra a perícia do usuário
        // O controlador da magia é o jogador; usamos a maior perícia entre suas unidades como referência
        const controllerUnits = e.units(controller);
        if (!controllerUnits.length) return;
        const caster = controllerUnits.find((x: Unit) => x.uid === sp.uid) ?? controllerUnits.reduce((best: Unit, x: Unit) => (e.skill(x) > e.skill(best) ? x : best), controllerUnits[0]);
        const controllerSkill = caster ? e.skill(caster) : 0;
        const userSkill = e.skill(u);
        // Rolar d20 + perícia para ambos
        const controllerRoll = e.d20() + controllerSkill;
        const userRoll = e.d20() + userSkill;
        await e.emit({ t: 'roll', unit: u.uid, dice: [userRoll], kept: userRoll, bonus: userSkill, total: userRoll, vs: controllerRoll, label: 'Teste de perícia (Dispel Magic)', ok: userRoll >= controllerRoll });
        if (userRoll >= controllerRoll) {
          // Magia dissipada
          t.attached = (t.attached ?? []).filter((a) => a.uid !== sp.uid);
          e.removeCard(controller, sp);
          await e.emit({ t: 'sync' });
          await e.emit({ t: 'ability', unit: t.uid, text: 'Magia dissipada' });
        }
      });
      return true;
    },
    ai: () => 0.8,
  },

  // Second Wind (X421): Ordem - cure este personagem. Se ele estava gasto, fica pronto.
  X421: {
    usable: (e, u) => e.canAct(u) && (u.wounds > 0 || u.orient === 'spent'),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await e.heal(u);
        if (u.orient === 'spent') {
          u.orient = 'ready';
          await e.emit({ t: 'orient', unit: u.uid });
          await e.emit({ t: 'ability', unit: u.uid, text: 'Curado e pronto (Second Wind)' });
        } else {
          await e.emit({ t: 'ability', unit: u.uid, text: 'Curado (Second Wind)' });
        }
      });
      return true;
    },
    ai: (e, u) => (u.wounds > 0 || u.orient === 'spent') ? 1.2 : -1,
  },

  // Vengeance (X424): Ordem - alvo inimigo a até 2 fileiras; se ele estiver gasto, sofra 1 ferimento; se estiver atordoado, seja destruído.
  X424: {
    usable: (e, u) => u.orient === 'ready' && foesWithin(e, u, 2).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, foesWithin(e, u, 2), 'Vengeance: alvo', 'strike', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        if (t.orient === 'spent') {
          await e.applyWounds(t, 1, u);
          await e.emit({ t: 'ability', unit: t.uid, text: '1 ferimento (Vengeance)' });
        } else if (t.orient === 'stunned') {
          await e.kill(t, u);
          await e.emit({ t: 'ability', unit: t.uid, text: 'Destruído (Vengeance)' });
        }
      });
      return true;
    },
    ai: () => 1.0,
  },

  // Retribution (X420): Ordem - escolha um personagem seu gasto; ele fica pronto.
  X420: {
    usable: (e, u) => e.canAct(u) && e.friendUnits(u.owner).some((x) => x.orient === 'spent'),
    run: async (e, p, u, card) => {
      const targets = e.friendUnits(p).filter((x) => x.orient === 'spent');
      if (!targets.length) return false;
      const t = await e.pickUnit(p, targets, 'Retribution: qual personagem fica pronto?', 'buff', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        t.orient = 'ready';
        await e.emit({ t: 'orient', unit: t.uid });
        await e.emit({ t: 'ability', unit: t.uid, text: 'Pronto (Retribution)' });
      });
      return true;
    },
    ai: (e, u) => e.friendUnits(u.owner).some((x) => x.orient === 'spent') ? 1.0 : -1,
  },

  // Feint (X404): Ordem - este personagem é considerado armado neste turno. Reação: quando for alvo de um golpe, teste de perícia ou o golpe falha.
  X404: {
    usable: (e, u) => e.canAct(u),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        u.limited.push('feint');
        u.limited.push('improvisedWeapon'); // considerado armado
        await e.emit({ t: 'ability', unit: u.uid, text: 'Feint: considerado armado, reação a golpes' });
      });
      return true;
    },
    ai: () => 0.7,
  },

  // Parry (X405): Ordem - este personagem ganha +2 CA neste turno. Reação: quando for alvo de um golpe corpo a corpo, teste de perícia ou o golpe falha.
  X405: {
    usable: (e, u) => e.canAct(u),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        u.temp.ac += 2;
        u.limited.push('parry');
        await e.emit({ t: 'ability', unit: u.uid, text: 'Parry: +2 CA, reação a golpes corpo a corpo' });
      });
      return true;
    },
    ai: () => 0.8,
  },

  // Riposte (X406): Ordem - este personagem ganha +2 ATK neste turno. Reação: quando for alvo de um golpe corpo a corpo, teste de perícia ou o golpe falha; se falhar, faça um golpe corpo a corpo contra o atacante.
  X406: {
    usable: (e, u) => e.canAct(u),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        u.temp.atk += 2;
        u.limited.push('riposte');
        await e.emit({ t: 'ability', unit: u.uid, text: 'Riposte: +2 ATK, reação a golpes corpo a corpo' });
      });
      return true;
    },
    ai: () => 0.9,
  },

  // Sidestep (X408): Ordem - mova este personagem uma fileira. Reação: quando for alvo de um golpe à distância, teste de reflexos ou o golpe falha.
  X408: {
    usable: (e, u) => e.canAct(u) && e.s.players[u.owner].ranks.length > 1,
    run: async (e, p, u, card) => {
      const { r } = e.pos(u);
      const canMoveUp = r > 0;
      const canMoveDown = r < e.s.players[p].ranks.length - 1;
      if (!canMoveUp && !canMoveDown) return false;
      const options = [];
      if (canMoveUp) options.push('Mover para fileira anterior');
      if (canMoveDown) options.push('Mover para próxima fileira');
      const k = await e.pickOption(p, 'Sidestep: para onde mover?', options, true, 'move');
      if (k < 0) return false;
      const dir = (canMoveUp && k === 0) || (!canMoveUp && k === 0) ? -1 : 1;
      await e.withActionCard(p, u, card, async () => {
        await e.moveUnit(u, dir, p);
        u.limited.push('sidestep');
        await e.emit({ t: 'ability', unit: u.uid, text: 'Sidestep: moveu, reação a golpes à distância' });
      });
      return true;
    },
    ai: () => 0.6,
  },
};

function resurrectable(e: Engine, u: Unit): Card[] {
  const lv = e.level(u);
  return e.s.players[u.owner].discard
    .filter((c) => def(c.id).type === 'character' && !def(c.id).warlord && !def(c.id).token && def(c.id).level <= lv)
    .sort((a, b) => def(b.id).level - def(a.id).level);
}
function sleepers(e: Engine, u: Unit, lvl: number): Unit[] {
  return e.foeUnits(u.owner).filter((x) => e.level(x) === lvl && isFoeTargetable(e, u, x) && x.orient !== 'stunned').sort((a, b) => Number(b.orient === 'ready') - Number(a.orient === 'ready'));
}
function attackers(e: Engine, u: Unit): Unit[] {
  return e.friendUnits(u.owner).filter((x) => x !== u && x.orient === 'ready' && e.canAct(x) && !x.limited.includes('noattack') && !e.cannotAttack(x) && e.meleeTargets(x).length > 0).sort((a, b) => e.meleeBonus(b) - e.meleeBonus(a));
}
function journeyers(e: Engine, u: Unit): Unit[] {
  return e.units(u.owner).filter((x) => e.level(x) <= e.level(u));
}
function animalRanks(e: Engine, u: Unit): number[] {
  const r = e.pos(u).r;
  return [r - 1, r, r + 1].filter((k) => k >= 0 && e.rankOpen(u.owner, k));
}
function chokeable(e: Engine, u: Unit): Unit[] {
  return foesWithin(e, u, 1).filter((x) => x.orient === 'ready' && e.level(x) <= e.level(u) && !SN.firm(x));
}
function charmable(e: Engine, u: Unit): Unit[] {
  return foesWithin(e, u, 99).filter((x) => e.level(x) < e.level(u) && x.orient === 'ready' && !x.limited.includes('noattack'));
}
