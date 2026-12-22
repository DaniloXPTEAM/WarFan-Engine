// Decks que o computador joga melhor em cada nível, para a opção "Aleatório" do deck do oponente.
// Medido em 15/12/2026 (arena.ts, 800 partidas por nível contra a IA fácil): entram os decks com 60% (fácil),
// 70% (normal) e 75% (avançado) de vitórias ou mais. Refazer a medição quando entrarem decks novos.

import { DECKS_TORNEIO } from './llm/estrategia.ts';

export const DECKS_POR_NIVEL: Record<'facil' | 'normal' | 'avancado' | 'llm', string[]> = {
  facil: ['retsov', 'lobisomem', 'terak', 'nothrog', 'deveren'],
  normal: ['nothrog', 'mercenarios', 'retsov', 'terak', 'lobisomem', 'vexahlia', 'barrow', 'deveren', 'cemiterio'],
  avancado: ['nothrog', 'deveren', 'mercenarios', 'lobisomem', 'retsov', 'terak', 'cemiterio'],
  // A IA LLM joga melhor com os decks de torneio estudados em llm/estrategia.ts.
  llm: [...DECKS_TORNEIO],
};

export function sortearDeck(nivel: keyof typeof DECKS_POR_NIVEL): string {
  const pool = DECKS_POR_NIVEL[nivel] ?? DECKS_POR_NIVEL.normal;
  return pool[Math.floor(Math.random() * pool.length)];
}
