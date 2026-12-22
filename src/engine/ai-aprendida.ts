// IA aprendida: a IA original com notas ajustáveis por tipo de ordem, treinadas em milhares de partidas
// simuladas (src/engine/ai-treino.ts). Os pesos ficam em ai-pesos.json.

import { AIOriginal } from './ai-original.ts';
import type { Engine } from './engine.ts';
import type { OrderOpt } from './types.ts';
import PESOS_SALVOS from './ai-pesos.json' with { type: 'json' };

export const TIPOS = ['play', 'equip', 'attack', 'maneuver', 'ability', 'action', 'item'] as const;

/** Vetor de pesos: [escala x7][soma x7][limite de passar][bônus Warlord inimigo][frente][nível da unidade][unidades prontas]. */
export const N_PESOS = 7 + 7 + 5;
export const PESOS_INICIAIS: number[] = [...Array(7).fill(1), ...Array(7).fill(0), 0.25, 0, 0, 0, 0];

export class AIAprendida extends AIOriginal {
  w: number[];

  constructor(e: Engine, me: number, w: number[] = (PESOS_SALVOS as { pesos: number[] }).pesos) {
    super(e, me, 1);
    this.w = w;
  }

  /** Nota aprendida de uma ordem (menor que o limite de passar = não vale a pena). */
  pontuar(o: OrderOpt, prontas: number): number {
    const e = this.e;
    const w = this.w;
    const k = TIPOS.indexOf(o.kind as (typeof TIPOS)[number]);
    if (k < 0) return -Infinity;
    let v = this.scoreOrder(o) * w[k] + w[7 + k];
    const u = o.unitUid !== undefined ? e.unit(o.unitUid) : undefined;
    if (u) {
      if (o.kind === 'attack') {
        const alvo = this.bestStrike(u).t;
        if (alvo?.warlord) v += w[15];
      }
      if (e.pos(u).r === 0) v += w[16];
      v += w[17] * e.level(u) + w[18] * prontas;
    }
    return v;
  }

  prontasMinhas(): number {
    return this.e.units(this.me).filter((x) => x.orient === 'ready').length;
  }

  chooseOrder(orders: OrderOpt[]): number {
    const prontas = this.prontasMinhas();
    let best = -1;
    let bestV = this.w[14];
    orders.forEach((o, i) => {
      const v = this.pontuar(o, prontas);
      if (v > bestV) {
        bestV = v;
        best = i;
      }
    });
    return best;
  }
}
