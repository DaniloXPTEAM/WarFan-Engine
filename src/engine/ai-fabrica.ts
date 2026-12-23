// Os 3 níveis de bot nativos (sem internet). O 4º jogador, "IA com LLM", fica em llm/ e usa estes como reserva.
//   facil    = a IA original do jogo (a que existia antes dos níveis)
//   normal   = heurística em ai.ts (ganha ~60-67% do fácil)
//   avancado = busca com simulação (ai-busca.ts): testa cada ordem em cópias da partida
import type { Engine } from './engine.ts';
import { AIPlayer } from './ai.ts';
import { AIOriginal } from './ai-original.ts';
import { AIBusca } from './ai-busca.ts';
import type { OpcoesBusca } from './ai-busca.ts';
import { comSenso, semCanceladas } from './ai-senso.ts';
import type { Bot } from './ai-senso.ts';

export type NivelBot = 'facil' | 'normal' | 'avancado';
export type { Bot };

/** Os três obedecem às regras básicas de ai-senso.ts. O avançado simula as jogadas antes de decidir. */
export function criarIA(e: Engine, seat: number, nivel: NivelBot, busca?: OpcoesBusca): Bot {
  if (nivel === 'avancado') return semCanceladas(new AIBusca(e, seat, busca));
  return semCanceladas(comSenso(nivel === 'facil' ? new AIOriginal(e, seat, 1) : new AIPlayer(e, seat, 'normal'), e, seat));
}
