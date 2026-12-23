// Tipos do modo campanha (Capítulo 1 — A Vila Ameaçada).
// Fonte de verdade dos dados: dados.json (entrega campanha-dados.json).

export type ClassId = 'guerreiro' | 'patrulheiro' | 'devoto';
export type Alignment = 'Good' | 'Evil' | 'Neutro';

export interface HeroCampanha {
  name: string;
  /** Raça de combate convertida (humano | dhalir | selvano). */
  raceId: string;
  /** Rótulo original do quiz para exibição (Anão, Elfo, …). */
  raceLabel: string;
  classId: ClassId;
  alignment: Alignment;
  skillId: string;
  avatar?: string;
  rank: number;
  gold: number;
  xp: number;
}

export interface CampanhaSave {
  v: 1;
  createdAt: string;
  hero: HeroCampanha;
  /** Id da carta Warlord sorteada no quiz (a Carta do Destino = o herói). */
  drawnId: string;
  /** Cartas ganhas além do deck inicial (loot de missões + compras da guilda). */
  extra: string[];
  /** Companheiro resgatado na M2 (Arqueiro | Rastreador | Caçador de Combate). */
  companheiro?: string;
  /** Conclusão da M2 (Rank 3 + resgate). */
  m2Completed?: boolean;
  /** Fim do Capítulo 1 (M4 concluída, Rank 5). */
  m4Completed?: boolean;
  /** Marca a conclusão da M3 (destrava a Guilda). Entregue como dado; flag por enquanto. */
  m3Completed?: boolean;
  sceneCompleted: boolean;
  clueFound: boolean;
  explored: string[];
  /** Flags de história (setFlag dos diálogos/livros). */
  flags?: string[];
  /** Side quests concluídas. */
  sideDone?: string[];
  /** Calendário: dia do Capítulo 1. */
  dia?: number;
  /** Recursos que viram carta. */
  materiais?: number;
  pistas?: number;
  /** Deck: reais fora do deck / lixo removido (tela de deck). */
  deckFora?: string[];
  junkFora?: string[];
  /** Checkpoint automático (snapshot para recomeçar missão sem perder progresso). */
  cp?: CampanhaSave | null;
  /** Último salvamento manual (tela de pausa). */
  manualEm?: string;
}

/** Efeito genérico de abordagem aplicado na 1ª fase de iniciativa (dados.json). */
export interface EfeitoAbordagem {
  carta: string;
  copias?: number;
  /** 'spent' = começa Gasto. */
  estado?: 'spent';
  /** Número de ferimentos iniciais. */
  feridas?: number;
  /** Remove a(s) unidade(s) do campo (ferida letal inicial). */
  derrotado?: boolean;
}

/** Bônus aplicado ao combate conforme a abordagem escolhida (vem do contrato). */
/** Resultado do teste de abordagem (d20 + HAB vs CD), repassado à partida. */
export interface TesteCena {
  roll: number;
  total: number;
  success: boolean;
}

export interface BonusAbordagem {
  iniciativa: number;
  efeitos: EfeitoAbordagem[];
}

/** Contrato de missão (dados.json → missoes.*.inimigos / combates.*). */
export interface InimigoContrato {
  carta: string;
  fileira: number;
  copias?: number;
  boss?: boolean;
}

export interface ContratoMissao {
  id: string;
  titulo: string;
  local?: string;
  ia: 'facil' | 'normal' | 'avancado';
  /** O que precisa acontecer antes (exibido no briefing e no mapa). */
  desbloqueio?: string;
  /** Rank concedido na conclusão (M3→4, M4→5). */
  rank_apos?: number;
  jogador?: unknown;
  inimigos: InimigoContrato[];
  inicio: {
    direto?: boolean;
    teste?: { cd: number; nat20?: string; nat1?: string };
    abordagens?: Record<string, { nome: string; iniciativa: number; efeitos: EfeitoAbordagem[]; rotulo: string }>;
    falha_do_teste?: { iniciativa: number; efeitos: EfeitoAbordagem[]; rotulo: string };
  };
  vitoria: { recompensa: { ouro?: number; xp?: number; rank?: number; cartas?: string[] } };
  derrota: string;
  resgate?: boolean;
  textos?: {
    intro?: { eyebrow: string; titulo: string; narracao: string };
    vitoria?: { eyebrow: string; titulo: string; narracao: string; rodape?: string; falas?: string };
    derrota?: { eyebrow: string; titulo: string; narracao: string; botoes?: string[] };
    abordagens?: { id: string; titulo: string; eyebrow: string; descricao: string; detalhe: string; teste: string; sucesso: string; falha: string }[];
  };
}
