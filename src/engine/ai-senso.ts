// Regras que os três bots obedecem, por cima da escolha de cada um. Vêm do usuário (16/12/2026) e do manual dele,
// Warfan/PROMPT-IA-MODO-COMPETITIVO.md (geometria das fileiras):
// - Warlord mago ou clérigo nunca avança para a linha de frente; o Warlord guerreiro ou ladino só com folga de PV e armado;
// - mago/clérigo frágil fica atrás (entra na fileira de trás e recua se estiver na frente);
// - não avançar sem item quem é fraco; se há item para equipar nele, equipa primeiro.

import { def } from './engine.ts';
import type { Engine } from './engine.ts';
import type { Answer, OrderOpt, Req, Unit } from './types.ts';

export type Bot = { answer(r: Req): Promise<Answer> };

/** Quem não deve ir para a linha de frente: o Warlord e o mago/clérigo que não é guerreiro nem bate forte. */
export function fragil(e: Engine, u: Unit): boolean {
  if (u.warlord) {
    const combate = (e.hasClass(u, 'fighter') || e.hasClass(u, 'rogue')) && !e.hasClass(u, 'wizard') && !e.hasClass(u, 'cleric');
    return !(combate && e.hp(u) - u.wounds >= 2 && u.items.length > 0);
  }
  if (e.hasClass(u, 'fighter') || !(e.hasClass(u, 'wizard') || e.hasClass(u, 'cleric'))) return false;
  return (def(u.id).atk[0] ?? 0) + e.atkBonus(u) < 5;
}

/** Vale a pena este personagem andar uma fileira para a frente? */
export function podeAvancar(e: Engine, u: Unit): boolean {
  const { r } = e.pos(u);
  if (r <= 0 || fragil(e, u)) return false;
  if (r > 1) return true;
  // Entrando na linha de frente: só armado, de nível 3 ou mais, ou com boa chance de acertar alguém lá.
  if (u.items.length || e.level(u) >= 3) return true;
  const front = e.s.players[1 - u.owner].ranks[0] ?? [];
  const bonus = e.meleeBonus(u);
  return front.some((t) => (21 - (e.ac(t) - bonus)) / 20 >= 0.6);
}

/** Frágil (ou Warlord exposto) na primeira fileira, com outro personagem ficando nela: deve recuar. */
export function deveRecuar(e: Engine, u: Unit): boolean {
  return e.pos(u).r === 0 && fragil(e, u) && e.s.players[u.owner].ranks[0].length >= 2;
}

const MOVE_LABEL = /avan[çc]|para a frente|fileira [àa] frente|mover para frente/i;

/** Uma ordem que um jogador sensato não daria. */
export function ordemRuim(e: Engine, o: OrderOpt, todas: OrderOpt[]): boolean {
  if (o.unitUid === undefined) return false;
  const move = o.kind === 'maneuver' || ((o.kind === 'ability' || o.kind === 'item') && MOVE_LABEL.test(o.label));
  if (!move) return false;
  const u = e.unit(o.unitUid);
  if (!u) return false;
  // Habilidade que faz um vizinho andar: basta um vizinho que possa avançar.
  if (o.key === 'staff') return !e.adjacent(u).some((x) => x.orient === 'ready' && podeAvancar(e, x));
  if (o.kind === 'maneuver' && deveRecuar(e, u)) return false; // a manobra aqui é para recuar
  if (!podeAvancar(e, u)) return true;
  return todas.some((x) => x.kind === 'equip' && x.unitUid === u.uid);
}

const mesmaOrdem = (a: OrderOpt, b: OrderOpt): boolean =>
  a.kind === b.kind && a.key === b.key && a.unitUid === b.unitUid && a.cardUid === b.cardUid && a.itemUid === b.itemUid;

/** Não deixa o bot pedir de novo uma ordem que ele começou e cancelou (nenhum alvo valia a pena).
 *  Sem isto ele a escolhe sem parar e a fase de ordens só acaba no limite de segurança do motor. */
export function semCanceladas(bot: Bot): Bot {
  return {
    async answer(r: Req): Promise<Answer> {
      if (r.kind !== 'order' || !r.cancelled?.length) return bot.answer(r);
      const idx = r.orders.map((_, i) => i).filter((i) => !r.cancelled!.some((c) => mesmaOrdem(c, r.orders[i])));
      if (!idx.length) return -1;
      const a = await bot.answer({ ...r, orders: idx.map((i) => r.orders[i]) });
      return typeof a === 'number' && a >= 0 ? idx[a] : a;
    },
  };
}

/** Envolve um bot com as regras básicas. */
export function comSenso(bot: Bot, e: Engine, me: number): Bot {
  /** Carta que o bot acabou de decidir jogar (para escolher a fileira de entrada). */
  let entrando: string | null = null;
  /** Personagem que o bot mandou manobrar. */
  let manobrando: number | null = null;
  return {
    async answer(r: Req): Promise<Answer> {
      if (r.kind === 'order') {
        const idx = r.orders.map((_, i) => i).filter((i) => !ordemRuim(e, r.orders[i], r.orders));
        if (!idx.length) return -1;
        const a = await bot.answer({ ...r, orders: idx.map((i) => r.orders[i]) });
        if (typeof a !== 'number' || a < 0) return a;
        const o = r.orders[idx[a]];
        manobrando = o.kind === 'maneuver' ? (o.unitUid ?? null) : null;
        entrando = o.kind === 'play' ? (e.s.players[me].hand.find((c) => c.uid === o.cardUid)?.id ?? null) : null;
        return idx[a];
      }
      // Onde o personagem entra: os frágeis na fileira mais de trás.
      if (r.kind === 'option' && r.purpose === 'enterRank' && entrando) {
        const d = def(entrando);
        if (d.warlord || (!d.classes.includes('fighter') && (d.classes.includes('wizard') || d.classes.includes('cleric')) && (d.atk[0] ?? 0) < 5)) {
          const ranks = r.options.map((o) => Number(/(\d+)ª/.exec(o)?.[1] ?? 0));
          return ranks.indexOf(Math.max(...ranks));
        }
      }
      if (r.kind === 'option' && r.purpose === 'maneuver' && manobrando !== null) {
        const u = e.unit(manobrando);
        const recuar = r.options.findIndex((o) => o.startsWith('Recuar'));
        if (u && deveRecuar(e, u) && recuar >= 0) return recuar;
      }
      // Quem avança por efeito de carta: só quem pode.
      if (r.kind === 'unit' && r.purpose === 'move') {
        const us = r.uids.map((id) => e.unit(id)).filter((u): u is Unit => !!u);
        if (us.length && us.every((u) => u.owner === me)) {
          const bons = us.filter((u) => podeAvancar(e, u)).map((u) => u.uid);
          if (bons.length) return bot.answer({ ...r, uids: bons });
          if (r.cancel) return -1;
        }
      }
      return bot.answer(r);
    },
  };
}
