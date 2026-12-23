// Teste headless do modo Campanha (Ciclo 2): percorre o caminho REAL
// `jogarMissao` (save → decks → Engine → abordagem → IA → resultado) para
// M1 (3 abordagens + falha do teste), M2-bloqueado, M2-acampamento, M3 e M4,
// com contexto fake (IA responde os dois lados, sem DOM).
//
// Também valida: pools da Guilda (cartas reais, sem monstros/warlord/token),
// saves separados (campanha × normal), token das cartas da campanha,
// deck sem validação (regra nova) e companheiros registrados.
//
// Rodar: npx tsx src/campanha/campanhartest.ts
import { initMissao, jogarMissao, contratoDe, ultimoErroMissao, aplicaEfeitos } from './missao.ts';
import type { CampanhaCtx } from './missao.ts';
import { novaCampanha, saveSave, SAVE_KEY } from './save.ts';
import type { BonusAbordagem, CampanhaSave, EfeitoAbordagem } from './tipos.ts';
import type { State } from '../engine/types.ts';
import { criarIA } from '../engine/ai-fabrica.ts';
import type { Bot } from '../engine/ai-fabrica.ts';
import { CARDS } from '../engine/cards.ts';
import { STARTING_JUNK, deckCampanha, registraCartasCampanha } from './cartas.ts';
import { poolGuilda } from './guilda.ts';
import { candidatasDestino, sortearDestino, atende } from './criacao.ts';
import { existsSync } from 'node:fs';

// localStorage em memória (o Node não tem).
const mem = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
};

let ok = 0;
let falhas = 0;
const check = (cond: boolean, msg: string, extra = ''): void => {
  if (cond) {
    ok++;
    console.log(`  ✔ ${msg}`);
  } else {
    falhas++;
    console.log(`  ✘ ${msg} ${extra}`);
  }
};

const save: CampanhaSave = novaCampanha(
  {
    name: 'Teste da Vila',
    raceId: 'humano',
    raceLabel: 'Anão',
    classId: 'guerreiro',
    alignment: 'Good',
    skillId: 'powerattack',
    rank: 1,
    gold: 0,
    xp: 0,
  },
  'A854', // Warlord do banco real (Terak Justicebringer — level 5, fighter, freekingdoms)
);

interface Caso {
  nome: string;
  missao: string;
  bonus: BonusAbordagem | null;
  /** Esperado por fileira do inimigo na 1ª iniciativa (ids; null = não confere). */
  inimigo?: string[][];
  confere?: (s: State) => { passa: boolean; detalhe: string };
}

/** Monta o bonus de uma abordagem de dados.json (formato genérico). */
function bonusDe(missaoId: string, abordagemId: string): BonusAbordagem {
  const c = contratoDe(missaoId);
  const ab = (c.inicio.abordagens as Record<string, { iniciativa?: number; efeitos?: EfeitoAbordagem[] }>)[abordagemId];
  if (!ab) throw new Error('abordagem não encontrada: ' + abordagemId);
  return { iniciativa: ab.iniciativa ?? 0, efeitos: ab.efeitos ?? [] };
}

/** Confere efeitos genéricos esperados contra o snapshot da 1ª iniciativa.
 *  `conta` = total de cada carta no deck inimigo do contrato. */
function confereEfeitos(efeitos: EfeitoAbordagem[], s: State, conta: Record<string, number>): { passa: boolean; detalhe: string } {
  const inim = s.players[1];
  for (const f of efeitos) {
    const unidades = inim.ranks.flat().filter((u) => u.id === f.carta);
    if (f.derrotado) {
      const total = conta[f.carta] ?? unidades.length;
      const esperado = Math.max(0, total - (f.copias ?? total));
      if (unidades.length !== esperado) {
        return { passa: false, detalhe: `${f.carta}: esperava ${esperado} restantes, vi ${unidades.length}` };
      }
    } else if (f.estado === 'spent') {
      if (!unidades.length) return { passa: false, detalhe: `${f.carta} ausente` };
      if (unidades.some((u) => u.orient !== 'spent')) {
        return { passa: false, detalhe: `${f.carta} não começou Gasto (${unidades.map((u) => u.orient).join(',')})` };
      }
    } else if (f.feridas) {
      if (!unidades.length) return { passa: false, detalhe: `${f.carta} ausente` };
      if (unidades.some((u) => u.wounds < (f.feridas ?? 0))) {
        return { passa: false, detalhe: `${f.carta} com wounds=${unidades.map((u) => u.wounds).join(',')}` };
      }
    }
  }
  if (!efeitos.length) {
    const intacto = inim.ranks.flat().every((u) => u.wounds === 0 && u.orient !== 'spent');
    return { passa: intacto, detalhe: JSON.stringify(inim.ranks.flat().map((u) => `${u.id}:${u.orient}:w${u.wounds}`)) };
  }
  return { passa: true, detalhe: 'ok' };
}

interface Estat { winner: number; turnos: number; ms: number }

async function rodaCaso(caso: Caso, silencioso = false): Promise<Estat> {
  if (!silencioso) console.log(`\n== ${caso.missao} · ${caso.nome} ==`);
  const t0 = Date.now();
  let snap: State | null = null;
  let extAi: Bot | null = null;
  let heroEmCampo = false;
  let joanaEmCampo = false;
  let hand = -1;
  let initBonus0: number | undefined;
  let turnos = 0;

  const ctx: CampanhaCtx = {
    versus: async () => {},
    enterMatch: (e) => {
      extAi = criarIA(e, 0, 'facil');
      heroEmCampo = e.s.players[0].ranks.flat().some((u) => u.id === save.drawnId && u.warlord && u.heroi?.pericia === save.hero.skillId);
      joanaEmCampo = e.s.players[0].ranks.flat().some((u: { id: string }) => u.id === 'joana');
      hand = e.s.players[0].hand.length;
      initBonus0 = (e as unknown as { initBonus?: number[] }).initBonus?.[0];
    },
    match: {
      ask: async (req) => {
        if (!extAi) throw new Error('IA do jogador 0 não criada');
        return extAi.answer(req);
      },
      fx: async (ev, state) => {
        const e2 = ev as { t?: string; phase?: string };
        if (!snap && e2.t === 'phase' && e2.phase === 'initiative') snap = JSON.parse(JSON.stringify(state)) as State;
        const st = state as State;
        if (typeof st.turn === 'number' && st.turn > turnos) turnos = st.turn;
      },
      table: { wait: async () => {} },
      onExit: null,
    },
    showOverlay: () => {
      throw new Error('test headless não deve abrir overlay');
    },
    hideOverlay: () => {},
  };
  initMissao(ctx);

  const winner = await jogarMissao(caso.missao, caso.bonus);
  const ms = Date.now() - t0;

  if (!silencioso) {
    check(winner === 0 || winner === 1, `partida terminou (winner=${winner})`, String(winner));
    check(heroEmCampo, 'herói (Carta do Destino) em campo no exército');
    check(joanaEmCampo, 'Joana em campo com o herói');
    check(hand === 5, 'mão inicial de 5 cartas (compra de 5)', `hand=${hand}`);
    if (caso.bonus) {
      check(initBonus0 === caso.bonus.iniciativa, `initiativeBonus do motor = ${caso.bonus.iniciativa}`, `initBonus=${initBonus0}`);
    }
    const sn = snap as State | null;
    if (sn) {
      if (caso.inimigo) {
        const rows = sn.players[1].ranks.map((r) => r.map((u) => u.id));
        const passa = JSON.stringify(rows) === JSON.stringify(caso.inimigo);
        check(passa, 'fileiras inimigas conforme contrato', `obtido=${JSON.stringify(rows)}`);
        // boss = warlord de verdade (a vitória exige derrubá-lo)
        const boss = sn.players[1].ranks.flat().find((u) => u.warlord);
        check(!!boss, 'inimigo tem Warlord (vitória = derrubá-lo)', boss ? `boss=${boss.id}` : 'sem warlord');
      }
      if (caso.confere) {
        const r = caso.confere(sn);
        check(r.passa, 'abordagem aplicada na 1ª fase de iniciativa', r.detalhe);
      }
    } else {
      check(false, 'evento phase:initiative capturado');
    }
  }
  return { winner, turnos, ms };
}

async function main(): Promise<void> {
  registraCartasCampanha();

  // ---------- M1: abordagens do contrato + falha do teste ----------
  const m1 = contratoDe('m1');
  const contaM1: Record<string, number> = {};
  for (const i of m1.inimigos) contaM1[i.carta] = (contaM1[i.carta] ?? 0) + (i.copias ?? 1);
  const abordagens = Object.keys(m1.inicio.abordagens as Record<string, unknown>);
  const casosM1: Caso[] = abordagens.map((id) => ({
    nome: `${id} — ${((m1.inicio.abordagens as Record<string, { nome?: string }>)[id]).nome}`,
    missao: 'm1',
    bonus: bonusDe('m1', id),
    confere: (s) => confereEfeitos((m1.inicio.abordagens as Record<string, { efeitos?: EfeitoAbordagem[] }>)[id].efeitos ?? [], s, contaM1),
  }));
  // caso extra: falha do teste (sem vantagem)
  const falha = m1.inicio.falha_do_teste as { iniciativa?: number; efeitos?: EfeitoAbordagem[] };
  casosM1.push({
    nome: 'falha do teste — sem vantagem',
    missao: 'm1',
    bonus: { iniciativa: falha.iniciativa ?? 0, efeitos: falha.efeitos ?? [] },
    confere: (s) => confereEfeitos(falha.efeitos ?? [], s, contaM1),
  });
  for (const c of casosM1) await rodaCaso(c);

  // ---------- M2: dois combates ----------
  const m2b = contratoDe('m2-bloqueado');
  await rodaCaso({
    nome: 'Caminho Bloqueado — capanga + Ablung',
    missao: 'm2-bloqueado',
    bonus: null,
    inimigo: [
      ['capanga'],
      ['W01'],
      [],
    ],
    confere: () => ({ passa: true, detalhe: '' }),
  });
  void m2b;
  await rodaCaso({
    nome: 'Acampamento — 2 capangas + Silas (resgate)',
    missao: 'm2-acampamento',
    bonus: null,
    inimigo: [
      ['capanga', 'capanga'],
      ['silas'],
      [],
    ],
    confere: () => ({ passa: true, detalhe: '' }),
  });

  // ---------- M3 / M4 ----------
  await rodaCaso({
    nome: 'M3 O Acampamento dos Ladrões — capangas + Balian + Belasco',
    missao: 'm3',
    bonus: null,
    inimigo: [
      ['capanga', 'capanga'],
      ['100'],
      ['X325'],
    ],
    confere: () => ({ passa: true, detalhe: '' }),
  });
  await rodaCaso({
    nome: 'M4 A Defesa da Vila — capangas + Tyren + Kazkah + Starbinder',
    missao: 'm4',
    bonus: null,
    inimigo: [
      ['capanga', 'capanga'],
      ['130'],
      ['X281', '121'],
    ],
    confere: () => ({ passa: true, detalhe: '' }),
  });

  // ---------- Guilda: pools reais ----------
  console.log('\n== Guilda · pools de cartas reais ==');
  for (const nivel of [1, 2, 3]) {
    const pool = poolGuilda(nivel, new Set<string>());
    check(pool.length > 0, `pool nv${nivel} não vazio (${pool.length} cartas)`);
    const problemas = pool.filter((p) => {
      const c = CARDS[p.id];
      return (
        !c ||
        c.type !== 'character' ||
        c.faction !== 'mercenary' ||
        c.level !== nivel ||
        c.traits.includes('Monster') ||
        c.traits.includes('Undead') ||
        !!c.warlord ||
        !!c.token
      );
    });
    check(problemas.length === 0, `pool nv${nivel} só mercenários sem monstro/warlord/token`, JSON.stringify(problemas));
  }
  const pool1 = poolGuilda(1, new Set(['109']));
  check(pool1.find((p) => p.id === '109')?.livre === false, 'carta já no deck marcada como não-livre');

  // ---------- Carta do Destino ----------
  console.log('\n== Carta do Destino · cartas sorteáveis ==');
  const destino = candidatasDestino();
  const semArte = destino.filter((c) => !existsSync(new URL(`../../public/cartas/${c.id}.webp`, import.meta.url))).map((c) => c.id);
  check(destino.length > 0 && semArte.length === 0, `as ${destino.length} cartas sorteáveis têm arte`, JSON.stringify(semArte));
  const foraDaRegra = destino.filter((c) => c.level !== 1 || c.traits.includes('Monster') || c.traits.includes('Undead')).map((c) => c.id);
  check(foraDaRegra.length === 0, 'sorteio só nível 1, sem Monstro nem Morto-vivo', JSON.stringify(foraDaRegra));
  // Todo povo, classe e alinhamento do quiz: a classe pedida sempre sai.
  const povos = ['forges', 'deverenian', 'chosen', 'elves', 'freekingdoms', 'nothrog', 'mercenary'] as const;
  const semClasse: string[] = [];
  for (const povo of povos) {
    for (const klass of ['fighter', 'rogue', 'cleric', 'wizard'] as const) {
      for (const alinhamento of ['Good', 'Evil', 'Neutro'] as const) {
        const pedido = { klass, povo, aparentados: [], alinhamento };
        const id = sortearDestino(pedido, new Set<string>());
        if (!atende(CARDS[id], pedido).classe) semClasse.push(`${povo}/${klass}/${alinhamento}:${id}`);
      }
    }
  }
  check(semClasse.length === 0, 'o sorteio sempre atende a classe do quiz', JSON.stringify(semClasse));

  // ---------- Abordagens: quem sai antes da luta não deixa fileira vazia ----------
  const bando = { s: { players: [{ ranks: [] }, { ranks: [[{ id: 'capanga' }], [{ id: '100' }], [{ id: 'X325' }]] }] } };
  aplicaEfeitos(bando as never, [{ carta: '100', feridas: 1, derrotado: true }]);
  check(bando.s.players[1].ranks.map((r) => r.map((u) => u.id).join()).join('|') === 'capanga|X325', 'fileira esvaziada pela abordagem fecha o vão');

  // ---------- Saves separados (campanha × normal) ----------
  console.log('\n== Saves · campanha × normal ==');
  saveSave(save);
  check(mem.has(SAVE_KEY), `save da campanha grava em "${SAVE_KEY}"`);
  check(!mem.has('wl-profile') && !mem.has('wl-ranking') && !mem.has('wl-decks'), 'save normal intocado');
  mem.set('wl-profile', 'normal-ainda-esta-aqui');
  localStorage.removeItem(SAVE_KEY);
  check(!mem.has(SAVE_KEY) && mem.get('wl-profile') === 'normal-ainda-esta-aqui', 'apagar campanha não afeta o save normal');

  // ---------- Tokens: campanha fora da coleção/montador ----------
  console.log('\n== Tokens · fora de coleção e montador ==');
  const idsCampanha = ['joana', 'capanga', 'cap1', 'm4-cap1', 'silas', 'faca-trabalho', 'investida', ...STARTING_JUNK, 'campanha-arqueiro', 'campanha-rastreador', 'campanha-cacador'];
  const semToken = idsCampanha.filter((id) => !CARDS[id]?.token);
  check(semToken.length === 0, 'todas as cartas da campanha são token:true', JSON.stringify(semToken));
  check(deckCampanha(save).warlord === save.drawnId, 'o herói é a própria carta sorteada');

  // ---------- Deck da campanha: SEM validação (regra nova do dono) ----------
  // checkDeck NÃO roda em lugar nenhum do modo campanha (removido o aviso e o
  // teste dele). Aqui só conferimos que o deck monta e que o companheiro entra.
  console.log('\n== Deck da campanha (sem checkDeck) ==');
  const deck = deckCampanha(save);
  check(deck.cards.reduce((n, [, q]) => n + q, 0) < 50, 'deck da campanha é enxuto por regra (sem mínimo, sem aviso)');
  save.companheiro = 'campanha-arqueiro';
  const deck2 = deckCampanha(save);
  check(deck2.cards.some(([id]) => id === 'campanha-arqueiro'), 'companheiro resgatado entra no deck do jogador');

  // ---------- Resiliência ampliada: ≥40 partidas até o Warlord cair ----------
  // Varia só o que existe na campanha: MISSÃO (M1, M2-acampamento, M3, M4),
  // ABORDAGEM escolhida e SUCESSO/FALHA do teste d20 (mesmo caminho do
  // missaoFluxo: sucesso = bônus da abordagem, falha = falha_do_teste).
  // Mesmo herói do quiz (guerreiro, A854), deck inicial real (20 lixo + herói +
  // Joana + companheiro). Métricas: winner, turnos e duração por partida.
  console.log('\n== Resiliência ampliada · missão × abordagem × teste d20 ==');
  saveSave(save); // o teste de saves apagou a chave; regrava para as partidas

  type Combo = { rotulo: string; missao: string; bonus: BonusAbordagem | null };
  const combos: Combo[] = [];
  for (const mid of ['m1', 'm3', 'm4']) {
    const ct = contratoDe(mid);
    const abs = ct.inicio.abordagens as Record<string, { nome?: string; iniciativa?: number; efeitos?: EfeitoAbordagem[] }>;
    const falha = (ct.inicio.falha_do_teste ?? { iniciativa: 0, efeitos: [] }) as { iniciativa?: number; efeitos?: EfeitoAbordagem[] };
    for (const [id, ab] of Object.entries(abs)) {
      combos.push({
        rotulo: `${mid}/${id} · teste OK (${ab.nome ?? id})`,
        missao: mid,
        bonus: { iniciativa: ab.iniciativa ?? 0, efeitos: ab.efeitos ?? [] },
      });
      // teste d20 falhou → caminho real do missaoFluxo: bônus do falha_do_teste
      combos.push({
        rotulo: `${mid}/${id} · teste FALHOU (sem vantagem)`,
        missao: mid,
        bonus: { iniciativa: falha.iniciativa ?? 0, efeitos: falha.efeitos ?? [] },
      });
    }
  }
  // M2-acampamento: combate direto (sem abordagem/teste — como na produção)
  combos.push({ rotulo: 'm2-acampamento · direto (sem teste)', missao: 'm2-acampamento', bonus: null });

  const VOLTAS = 4; // 13 combos × 4 = 52 partidas (≥ 40)
  let total = 0;
  let porWarlord = 0;
  let foraDeGuerra = 0; // winner fora de {0,1} = fim por turno/limite
  let maisDe30 = 0;
  let vitorias = 0;
  let derrotas = 0;
  let somaTurnos = 0;
  let minTurnos = 999;
  let travou = 0;
  let errosMotor = 0;
  let lenta = 0;
  let somaMs = 0;
  let maxMs = 0;
  let maxTurnos = 0;
  const porMissao: Record<string, { n: number; warlord: number; t30: number }> = {};
  for (let volta = 1; volta <= VOLTAS; volta++) {
    for (const cb of combos) {
      const nome = `${cb.rotulo} · volta ${volta}`;
      try {
        const r = await rodaCaso({ nome, missao: cb.missao, bonus: cb.bonus }, true);
        total++;
        somaMs += r.ms;
        if (r.ms > maxMs) maxMs = r.ms;
        if (r.ms > 60_000) lenta++;
        if (r.turnos > maxTurnos) maxTurnos = r.turnos;
        const m = (porMissao[cb.missao] ??= { n: 0, warlord: 0, t30: 0 });
        m.n++;
        somaTurnos += r.turnos;
        if (r.turnos < minTurnos) minTurnos = r.turnos;
        if (r.winner === 0) vitorias++;
        if (r.winner === 1) derrotas++;
        if (r.winner === 0 || r.winner === 1) {
          porWarlord++;
          m.warlord++;
        } else {
          foraDeGuerra++;
          console.log(`  ✘ ${nome}: winner=${r.winner} (não foi por Warlord)`);
        }
        if (r.turnos > 30) {
          maisDe30++;
          m.t30++;
        }
        if (ultimoErroMissao != null) {
          errosMotor++;
          console.log(`  ✘ engine errou em ${nome}: ${String(ultimoErroMissao).slice(0, 160)}`);
        }
        if (volta === 1 && combos.indexOf(cb) % 4 === 0) {
          console.log(`  · ${cb.missao} · winner=${r.winner} · turnos=${r.turnos} · ${(r.ms / 1000).toFixed(1)}s`);
        }
      } catch (e) {
        travou++;
        console.log(`  ✘ TRAVOU/ERRO em ${nome}: ${(e as Error).message}`);
      }
    }
  }
  console.log('\n-- Resumo da resiliência --');
  for (const [k, v] of Object.entries(porMissao)) {
    console.log(`  ${k}: ${v.n} partidas · warlord derrubado ${v.warlord} · >30 turnos ${v.t30}`);
  }
  console.log(`  total ${total} · por Warlord derrubado ${porWarlord} (vitórias ${vitorias} × derrotas ${derrotas}) · fora de guerra ${foraDeGuerra} · >30 turnos ${maisDe30} · travadas ${travou} · erros de engine ${errosMotor} · lentas(>60s) ${lenta}`);
  console.log(`  turnos: mín ${minTurnos} · média ${(somaTurnos / Math.max(1, total)).toFixed(1)} · máx ${maxTurnos} · duração média ${(somaMs / Math.max(1, total) / 1000).toFixed(1)}s · máx ${(maxMs / 1000).toFixed(1)}s`);
  check(total >= 40, `resiliência rodou ${total} partidas (mínimo 40)`);
  check(porWarlord === total, `todas terminaram por Warlord derrubado (${porWarlord}/${total})`, `fora=${foraDeGuerra}`);
  check(travou === 0, `nenhuma partida travou (${travou} erros de execução)`);
  check(errosMotor === 0, `nenhum erro lançado pelo engine (${errosMotor})`);
  check(lenta === 0, `nenhuma partida passou de 60s (${lenta})`);

  console.log(`\nCAMPANHA-TEST: ${ok} ok, ${falhas} falharam`);
  if (falhas > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
