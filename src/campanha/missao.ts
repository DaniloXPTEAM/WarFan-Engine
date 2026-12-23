// Missões no motor real: monta os decks do contrato (dados.json), aplica a
// abordagem (efeitos genéricos na 1ª iniciativa), joga com a IA do jogo no
// nível do contrato (M1/M2 fácil, M3/M4 normal) e devolve o resultado.
import { Engine, GameOver } from '../engine/engine.ts';
import { criarIA } from '../engine/ai-fabrica.ts';
import type { NivelBot } from '../engine/ai-fabrica.ts';
import type { IO, Req, Answer } from '../engine/types.ts';
import { registraDecksCampanha, deckDeContrato } from './cartas.ts';
import { loadSave } from './save.ts';
import type { BonusAbordagem, ContratoMissao, EfeitoAbordagem } from './tipos.ts';
import dados from './dados.json';

export interface CampanhaCtx {
  versus: (deck: string, oppDeck: string, myName: string, oppName: string) => Promise<void>;
  enterMatch: (e: Engine, me: number) => void;
  match: {
    ask: (req: Req) => Promise<Answer>;
    fx: IO['fx'];
    table: { wait: (ms: number) => Promise<void> };
    onExit: (() => void) | null;
    /** O jogador desistiu: a IA para também (igual ao modo contra o computador). */
    concede?: boolean;
  };
  showOverlay: (html: string) => HTMLElement;
  hideOverlay: () => void;
  /** Fecha a mesa/tela de fim após a partida (sem tocar no perfil do jogo normal). */
  encerra?: () => void;
  /** Volta ao menu do jogo. Sem isso (campanha.html) o botão "Menu" não aparece. */
  sair?: () => void;
}

let ctx: CampanhaCtx | null = null;

/** Último erro lançado pelo engine na partida (para o teste de resiliência;
 *  o fluxo de produção continua tratando erro como derrota, como antes). */
export let ultimoErroMissao: unknown = null;

export function initMissao(c: CampanhaCtx): void {
  ctx = c;
}

type Dados = typeof dados;

/** Resolve o contrato de qualquer missão entregue: m1, m2 (combates) ou m3/m4. */
export function contratoDe(missaoId: string): ContratoMissao {
  const m = (dados as Dados).missoes as Record<string, unknown>;
  if (missaoId === 'm1') return m.m1 as unknown as ContratoMissao;
  if (missaoId === 'm3') return m.m3 as unknown as ContratoMissao;
  if (missaoId === 'm4') return m.m4 as unknown as ContratoMissao;
  const m2 = m.m2 as { combates?: Record<string, ContratoMissao> };
  const c = m2.combates?.[missaoId];
  if (!c) throw new Error('contrato não encontrado: ' + missaoId);
  return c;
}

/** Aplica os efeitos genéricos da abordagem no 1º phase:initiative (pós-ready). */
export function aplicaEfeitos(e: Engine, efeitos: EfeitoAbordagem[]): void {
  const inim = e.s.players[1];
  if (!inim) return;
  for (const f of efeitos) {
    let alvos = inim.ranks.flat().filter((u) => u.id === f.carta);
    if (f.copias != null) alvos = alvos.slice(0, f.copias);
    for (const u of alvos) {
      if (f.derrotado) {
        for (const row of inim.ranks) {
          const i = row.indexOf(u);
          if (i >= 0) row.splice(i, 1);
        }
      } else if (f.estado === 'spent') {
        u.orient = 'spent';
      } else if (f.feridas) {
        u.wounds += f.feridas;
      }
    }
  }
  // Quem sai antes da luta não deixa buraco: as fileiras de trás avançam (sem "cair").
  for (let r = inim.ranks.length - 2; r >= 0; r--)
    if (!inim.ranks[r].length && inim.ranks.slice(r + 1).some((x) => x.length)) inim.ranks.splice(r, 1);
}

/** Roda o combate de uma missão. Devolve 0 = vitória do herói, 1 = derrota, -1 = saiu. */
export async function jogarMissao(missaoId: string, bonus: BonusAbordagem | null): Promise<number> {
  if (!ctx) throw new Error('campanha não inicializada');
  ultimoErroMissao = null;
  const c = ctx;
  const save = loadSave();
  if (!save) throw new Error('sem save da campanha');
  const contrato = contratoDe(missaoId);
  registraDecksCampanha(save);
  // Atalho de TESTE (?atajo=1): o combate não é o foco da campanha — a missão
  // ainda é chamada e recebe o resultado (vitória). Fora do parâmetro, o
  // combate real roda exatamente como está (motor intocado).
  if (new URLSearchParams(globalThis.location?.search ?? '').get('atajo') === '1') {
    const deckInimigo = deckDeContrato(contrato.id, contrato.titulo, contrato.inimigos);
    await c.versus('campanha-heroi', deckInimigo.key, save.hero.name, contrato.titulo);
    c.encerra?.();
    return 0;
  }
  const deckInimigo = deckDeContrato(contrato.id, contrato.titulo, contrato.inimigos);
  await c.versus('campanha-heroi', deckInimigo.key, save.hero.name, contrato.titulo);

  let patched = false;
  const efeitos = bonus?.efeitos ?? [];
  let ai: ReturnType<typeof criarIA> | null = null;
  let terminou = false;
  let resolveSaiu: ((w: number) => void) | null = null;
  const pSaiu = new Promise<number>((r) => {
    resolveSaiu = r;
  });

  const io: IO = {
    ask: async (req: Req) => {
      if (req.player === 0) return c.match.ask(req);
      if (c.match.concede) throw new GameOver(1); // quem desistiu foi o jogador
      await c.match.table.wait(req.kind === 'order' ? 650 : 380);
      if (!ai) throw new Error('IA não criada');
      return ai.answer(req);
    },
    fx: async (ev, state) => {
      const e2 = ev as { t?: string; phase?: string };
      if (!patched && e2.t === 'phase' && e2.phase === 'initiative') {
        patched = true;
        aplicaEfeitos(engineRef!, efeitos);
      }
      return c.match.fx(ev, state);
    },
  };

  const engineRef = new Engine(io, ['campanha-heroi', deckInimigo.key], {
    names: [save.hero.name, contrato.titulo],
    maxTurns: 80,
    initiativeBonus: [bonus?.iniciativa ?? 0, 0],
  });
  ai = criarIA(engineRef, 1, (contrato.ia ?? 'facil') as NivelBot);

  const onExitAnterior = c.match.onExit;
  c.match.onExit = () => {
    onExitAnterior?.();
    if (!terminou && resolveSaiu) resolveSaiu(-1);
  };

  globalThis.document?.body.classList.remove('cAMP-on'); // na mesa o aviso de girar o celular volta a valer
  c.enterMatch(engineRef, 0);
  let winner: number;
  try {
    winner = await Promise.race([
      engineRef.run().catch((err: unknown) => {
        ultimoErroMissao = err;
        return 1;
      }),
      pSaiu,
    ]);
  } finally {
    terminou = true;
    c.match.onExit = onExitAnterior;
  }
  c.encerra?.(); // some com a tela de fim do motor antes do resultado da campanha
  return winner;
}
