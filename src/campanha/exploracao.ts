// Exploração da Missão 2: hub dos 5 nós, teste d20 + HAB vs CD, escolha
// contornar/forçar no Caminho Bloqueado, combate do acampamento e resgate
// do companheiro. Recompensas gravadas 1× por nó (guard por id no save).
import { skillBonus } from './save.ts';
import type { CampanhaSave } from './tipos.ts';
import dados from './dados.json';

interface NoExploracao {
  id: string;
  nome: string;
  eyebrow: string;
  flavor: string;
  detalhe: string;
  teste: string;
  cd: number;
  requer: string[];
  sucesso: string;
  falha: string;
  recompensa: { ouro?: number; xp?: number; pistas?: number; cartas?: string[]; rotulo: string };
  combate?: string;
  resgate?: boolean;
  escolhas?: Record<string, { rotulo: string; teste?: boolean; combate?: string }>;
  combate_pendente?: string;
}

const NOS = (dados as { missoes: { m2: { nos: NoExploracao[]; conclusao: { condicao: string; recompensa: { rank: number } } } } }).missoes.m2.nos;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface AcoesExploracao {
  /** Abre o combate (loading + partida + telas de resultado). Resolve 'vitoria' | 'derrota' | 'saiu'. */
  combate: (contratoId: string) => Promise<'vitoria' | 'derrota' | 'saiu'>;
  /** Escolha do companheiro resgatado (3 cartas). Resolve o id escolhido. */
  escolheCompanheiro: () => Promise<string>;
  /** Grava o save já mutado. */
  grava: () => void;
  /** Volta ao mapa. */
  onVoltar: () => void;
  /** Nó concluído: checa a conclusão da M2. Devolve true se mostrou a tela final. */
  aoConcluir: () => boolean;
}

export function fluxoExploracao(save: CampanhaSave, mostra: (html: string) => void, acoes: AcoesExploracao): void {
  const feitosM2 = (): string[] => save.explored.filter((id) => id.startsWith('m2-'));

  const completa = (no: NoExploracao): void => {
    if (!save.explored.includes(no.id)) {
      save.explored.push(no.id);
      if (no.recompensa.ouro) save.hero.gold += no.recompensa.ouro;
      if (no.recompensa.xp) save.hero.xp += no.recompensa.xp;
      const r = no.recompensa as { pistas?: number; cartas?: string[] };
      if (r.pistas) save.pistas = (save.pistas ?? 0) + r.pistas;
      for (const id of r.cartas ?? []) if (!save.extra.includes(id)) save.extra.push(id);
      acoes.grava();
    }
  };

  const hub = () => {
    const feitos = feitosM2().length;
    const itens = NOS.map((n) => {
      const feito = save.explored.includes(n.id);
      const liberado = n.requer.every((r) => save.explored.includes(r));
      const faltando = n.requer.filter((r) => !save.explored.includes(r)).map((r) => NOS.find((x) => x.id === r)?.nome ?? r);
      return `
        <button class="cAMP-node ${feito ? 'done' : liberado ? '' : 'locked'}" data-id="${n.id}" ${!feito && !liberado ? 'disabled' : ''}>
          <span class="cAMP-nodeMark">${feito ? '✓' : liberado ? '◆' : '🔒'}</span>
          <span class="cAMP-nodeBody">
            <b>${esc(n.nome)}</b>
            <small>${feito ? esc(n.recompensa.rotulo) : liberado ? (n.escolhas ? 'Decisão · teste ou combate' : n.combate ? `Teste CD ${n.cd} · depois combate` : `Explorar · CD ${n.cd}`) : `Requer: ${esc(faltando.join(' + '))}`}</small>
          </span>
        </button>`;
    }).join('');
    mostra(`
      <div class="cAMP">
        <div class="cAMP-eyebrow">Missão 2 · O Amigo Desaparecido</div>
        <h1>Trilha do Caçador</h1>
        <p class="cAMP-flavor">A mensagem selada fala de Rui, seu amigo de infância. Cinco pontos na serra podem contar onde ele está — <b>${feitos}/${NOS.length} nós</b>.</p>
        <div class="cAMP-nodes">${itens}</div>
        <div class="cAMP-row"><button class="cAMP-btn" data-act="voltar">Voltar ao mapa</button></div>
      </div>`);
    bind({ voltar: acoes.onVoltar });
    document.querySelectorAll<HTMLElement>('.cAMP-node:not([disabled])').forEach((b) =>
      b.addEventListener('click', () => {
        const n = NOS.find((x) => x.id === b.dataset.id)!;
        if (save.explored.includes(n.id)) return;
        if (n.escolhas) escolhas(n);
        else teste(n);
      }),
    );
  };

  // Caminho Bloqueado: contornar (teste) ou forçar (combate).
  const escolhas = (n: NoExploracao) => {
    const ops = Object.entries(n.escolhas!);
    mostra(`
      <div class="cAMP cAMP-center">
        <div class="cAMP-eyebrow">${esc(n.eyebrow)}</div>
        <h1>${esc(n.nome)}</h1>
        <p class="cAMP-flavor">${esc(n.flavor)}</p>
        <p class="cAMP-lead">${esc(n.detalhe)}</p>
        <div class="cAMP-choices">
          ${ops.map(([k, o]) => `<button class="cAMP-choice" data-k="${esc(k)}"><b>${esc(o.rotulo)}</b></button>`).join('')}
        </div>
        <div class="cAMP-note dim">${esc(n.combate_pendente ?? '')}</div>
        <div class="cAMP-row"><button class="cAMP-btn" data-act="hub">Voltar ao hub</button></div>
      </div>`);
    bind({ hub });
    document.querySelectorAll<HTMLElement>('.cAMP-choice').forEach((b) =>
      b.addEventListener('click', async () => {
        const k = b.dataset.k!;
        const o = ops.find(([x]) => x === k)![1];
        if (o.teste) teste(n);
        else if (o.combate) {
          const r = await acoes.combate(o.combate);
          if (r === 'vitoria') {
            completa(n);
            if (!acoes.aoConcluir()) hub();
          } else hub();
        }
      }),
    );
  };

  const teste = (n: NoExploracao) => {
    const hab = skillBonus(save.hero.classId);
    const roll = 1 + Math.floor(Math.random() * 20);
    const total = roll + hab;
    const success = roll === 20 || (roll !== 1 && total >= n.cd);
    // Nó com escolhas (Caminho Bloqueado): o teste é só o caminho "contornar" —
    // vence sem combate. Nó com combate e sem escolhas (acampamento): teste → combate.
    const precisaCombate = !!n.combate && !n.escolhas;
    if (success && precisaCombate && !save.explored.includes(n.id)) {
      mostra(`
        <div class="cAMP cAMP-center">
          <div class="cAMP-eyebrow">${esc(n.eyebrow)}</div>
          <h1>${esc(n.nome)}</h1>
          <p class="cAMP-flavor">${esc(n.sucesso)}</p>
          <div class="cAMP-row"><button class="cAMP-btn cAMP-primary" data-act="lutar">Enfrentar os guardas</button>
          <button class="cAMP-btn" data-act="hub">Voltar ao hub</button></div>
        </div>`);
      bind({
        lutar: async () => {
          const r = await acoes.combate(n.combate!);
          if (r === 'vitoria') {
            completa(n);
            if (n.resgate) {
              const id = await acoes.escolheCompanheiro();
              save.companheiro = id;
              acoes.grava();
            }
            if (!acoes.aoConcluir()) hub();
          } else hub();
        },
        hub,
      });
      return;
    }
    if (success && !save.explored.includes(n.id)) completa(n); // recompensa gravada 1×
    mostra(`
      <div class="cAMP cAMP-center">
        <div class="cAMP-eyebrow">${esc(n.eyebrow)}</div>
        <h1>${esc(n.nome)}</h1>
        <p class="cAMP-flavor">${esc(n.flavor)}</p>
        <p class="cAMP-lead">${esc(n.detalhe)}</p>
        <p class="cAMP-test">Teste: <b>${esc(n.teste)}</b> — d20 + HAB vs CD ${n.cd}</p>
        <div class="cAMP-dieroll"><span class="cAMP-die">${roll}</span><span>+ ${hab} = ${total}</span></div>
        <p class="cAMP-lead ${success ? 'ok' : 'bad'}">${success ? 'Sucesso' : 'Falha'}</p>
        <p class="cAMP-flavor">${esc(success ? n.sucesso : n.falha)}</p>
        ${success ? `<div class="cAMP-note">${esc(n.recompensa.rotulo)}</div>` : ''}
        <div class="cAMP-row">
          ${success ? '' : '<button class="cAMP-btn" data-act="retry">Tentar de novo</button>'}
          <button class="cAMP-btn cAMP-primary" data-act="hub">Voltar ao hub</button>
        </div>
      </div>`);
    bind({
      retry: () => teste(n),
      hub: () => {
        if (success && !acoes.aoConcluir()) hub();
        else if (!success) hub();
      },
    });
  };

  hub();
}

function bind(mapa: Record<string, () => void>): void {
  document.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => {
    const fn = mapa[b.dataset.act!];
    if (fn) b.addEventListener('click', fn);
  });
}
