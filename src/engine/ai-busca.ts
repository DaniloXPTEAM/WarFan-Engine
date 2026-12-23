// Busca com simulação: para cada ordem possível, o bot copia a partida, dá a ordem, joga o resto do turno
// e os seguintes (os dois lados, com a política aprendida) várias vezes e escolhe a que termina na melhor mesa.
// Não espia: na cópia, a mão do oponente e os dois baralhos são embaralhados de novo.

import { Engine, def } from './engine.ts';
import { AIAprendida } from './ai-aprendida.ts';
import { comSenso, fragil, ordemRuim, semCanceladas } from './ai-senso.ts';
import type { Bot } from './ai-senso.ts';
import * as MD from './masmorras.ts';
import type { Answer, IO, OrderOpt, Req, State } from './types.ts';

export interface OpcoesBusca {
  /** Tempo máximo pensando em cada ordem (ms). */
  tempo?: number;
  /** Simulações por ordem candidata. */
  amostras?: number;
  /** Turnos simulados depois do atual. */
  turnos?: number;
  /** Quanto outra ordem precisa superar a escolha da política para ser preferida. */
  margem?: number;
}

/** Peça-chave: quem dá valor pelo texto (bônus, ordens, reações), além dos números. */
const chave = (id: string): number => (/adjacent|adjacentes|your |seus |order|ordem|react|reação/i.test(def(id).text) ? 1.5 : 0);

/** Nota da mesa para o jogador `me`, pelas prioridades do manual do usuário: 1) Warlord seguro; 2) peça-chave
 *  inimiga; 3) muralha na primeira fileira; 4) não gastar cartas e personagens à toa. */
export function avaliar(e: Engine, me: number): number {
  const lado = (p: number): number => {
    const pl = e.s.players[p];
    let v = pl.hand.length * 0.8 + pl.ranks.filter((r) => r.length).length;
    pl.ranks.forEach((row, r) => {
      for (const u of row) {
        const vida = Math.max(0, e.hp(u) - u.wounds);
        v += chave(u.id) + 2 + e.level(u) * 1.5 + vida * 2 + u.items.length * 1.5 + ((def(u.id).atk[0] ?? 0) + e.atkBonus(u)) * 0.2 + (u.scribed?.length ?? 0) * 0.5;
        if (u.warlord) {
          v += vida * 8 + Math.min(r, 2) * 2; // vivo e com fileiras na frente
          if (e.units(1 - p).some((x) => x.orient === 'ready' && e.dist(x, u) <= 1)) v -= 4; // ao alcance de um golpe
        }
        if (r === 0) v += fragil(e, u) ? (u.warlord ? -8 : -2.5) : e.ac(u) * 0.12; // a frente é de quem aguenta
      }
    });
    return v;
  };
  return lado(me) - lado(1 - me);
}

function semente(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Uma cópia da partida no estado atual, onde cada lado é jogado pela política aprendida. */
function copiar(e: Engine, me: number, seed: number, turnos: number): Engine {
  const bots: Bot[] = [];
  const io: IO = { ask: async (r) => bots[r.player].answer(r), fx: async () => {} };
  const s = structuredClone(e.s) as State;
  const sim = new Engine(io, [s.players[0].deckKey, s.players[1].deckKey], { rng: semente(seed), maxTurns: s.turn + turnos });
  sim.s = s;
  s.log = [];
  sim.copyFrom(e);
  // o que o bot não pode saber: a mão do oponente e a ordem dos baralhos
  const op = s.players[1 - me];
  const n = op.hand.length;
  const resto = [...op.hand, ...op.deck];
  sim.shuffle(resto);
  op.hand = resto.splice(0, n);
  op.deck = resto;
  sim.shuffle(s.players[me].deck);
  for (const p of [0, 1]) bots.push(semCanceladas(comSenso(new AIAprendida(sim, p), sim, p)));
  return sim;
}

async function simular(e: Engine, me: number, o: OrderOpt | null, seed: number, turnos: number): Promise<number> {
  const sim = copiar(e, me, seed, turnos);
  const winner = await sim.playOut(me, o, (s) => MD.afterPass(s, me), turnos);
  if (winner !== null) return winner === me ? 1000 : winner === 1 - me ? -1000 : 0;
  return avaliar(sim, me);
}

export class AIBusca implements Bot {
  private base: Bot;
  private notas: AIAprendida;
  private turnos: number;
  private tempo: number;
  private amostras: number;
  private margem: number;
  private conta = 0;

  private e: Engine;
  private me: number;

  constructor(e: Engine, me: number, o: OpcoesBusca = {}) {
    this.e = e;
    this.me = me;
    this.notas = new AIAprendida(e, me);
    this.base = comSenso(new AIAprendida(e, me), e, me);
    this.turnos = o.turnos ?? 3;
    this.tempo = o.tempo ?? 2500;
    this.amostras = o.amostras ?? 12;
    this.margem = o.margem ?? 0.5;
  }

  async answer(r: Req): Promise<Answer> {
    const escolhaBase = await this.base.answer(r);
    if (r.kind !== 'order') return escolhaBase;
    // atacar vem antes de baixar carta, equipar ou passar: se a base manda atacar, não discute
    if (typeof escolhaBase === 'number' && escolhaBase >= 0 && r.orders[escolhaBase]?.kind === 'attack') return escolhaBase;
    const haAtaque = r.orders.some((o) => o.kind === 'attack');
    // candidatas: as ordens sensatas (as 12 mais promissoras) e passar
    const prontas = this.notas.prontasMinhas();
    const idx = r.orders
      .map((o, i) => ({ i, nota: ordemRuim(this.e, o, r.orders) ? -Infinity : Math.max(-1e9, this.notas.pontuar(o, prontas)) }))
      .filter((x) => x.nota > -Infinity)
      .sort((a, b) => b.nota - a.nota)
      .slice(0, 12)
      .map((x) => x.i);
    if (typeof escolhaBase === 'number' && escolhaBase >= 0 && !idx.includes(escolhaBase)) idx.push(escolhaBase);
    const cand = haAtaque ? [...idx.filter((i) => r.orders[i].kind === 'attack' || i === escolhaBase)] : [...idx, -1];
    if (!cand.length) return escolhaBase;
    if (cand.length === 1) return -1;
    const soma = cand.map(() => 0);
    const vezes = cand.map(() => 0);
    const inicio = Date.now();
    let pausa = inicio;
    const seed0 = (this.e.s.turn * 1000 + ++this.conta) * 977 + this.me;
    for (let k = 0; k < this.amostras; k++) {
      for (let c = 0; c < cand.length; c++) {
        // mesma sorte para todas as candidatas de uma rodada: a diferença fica por conta da ordem
        try {
          soma[c] += await simular(this.e, this.me, cand[c] < 0 ? null : r.orders[cand[c]], seed0 + k, this.turnos);
          vezes[c]++;
        } catch (err) {
          console.warn('simulação falhou', err);
        }
        if (Date.now() - pausa > 50) {
          await new Promise((ok) => setTimeout(ok, 0)); // a tela continua respondendo
          pausa = Date.now();
        }
      }
      if (k >= 1 && Date.now() - inicio > this.tempo) break;
    }
    let melhor = -1;
    let nota = -Infinity;
    cand.forEach((i, c) => {
      if (!vezes[c]) return;
      // desempate a favor do que a IA normal faria (menos ruído)
      // e a favor de passar quando agir não muda nada: "não execute uma ação só porque ela está disponível"
      const v = soma[c] / vezes[c] + (i === escolhaBase ? this.margem : 0) + (i === -1 && escolhaBase === -1 ? 0.3 : 0);
      if (v > nota) {
        nota = v;
        melhor = i;
      }
    });
    return melhor;
  }
}
