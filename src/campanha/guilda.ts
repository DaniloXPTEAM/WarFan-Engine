// Guilda da Sucata — catálogo 15/30/60 ouros com cartas REAIS do banco
// (facção Mercenary, níveis 1–3; filtro em dados.json → guilda.cartas_filtro).
// Nenhuma carta nova aqui: só ids que já existem em CARDS.
import { CARDS, cardImage } from '../engine/cards.ts';
import type { CampanhaSave } from './tipos.ts';
import dados from './dados.json';

interface Filtro {
  faccao: string;
  tipo: string;
  niveis: Record<string, number>;
  exclui_traits: string[];
  exclui: string[];
}

const G = (dados as {
  guilda: { desbloqueio: string; nome: string; contratos: { rank: number; ouro: number; nivel_da_carta: number }[]; cartas_filtro: Filtro; textos: Record<string, string> };
}).guilda;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Pool de cartas do contrato: banco real, sem monstros/morto-vivo/warlord/token/única. */
export function poolGuilda(nivel: number, noDeck: Set<string>): { id: string; livre: boolean }[] {
  const f = G.cartas_filtro;
  return Object.values(CARDS)
    .filter((c) => c.type === (f.tipo as never) && c.faction === (f.faccao as never) && c.level === nivel)
    .filter((c) => !f.exclui_traits.some((t) => c.traits.includes(t)))
    .filter((c) => !(f.exclui.includes('warlord') && c.warlord))
    .filter((c) => !(f.exclui.includes('token') && c.token))
    .filter((c) => !(f.exclui.includes('unique') && c.unique))
    .map((c) => ({ id: c.id, livre: !noDeck.has(c.id) }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function telaGuilda(
  save: CampanhaSave,
  mostra: (html: string) => void,
  acoes: { onVoltar: () => void; grava: () => void; onSideQuests?: () => void },
): void {
  const desbloqueada = !!save.m3Completed;
  const render = (aviso?: string, comprado?: string) => {
    // montado a cada tela: a carta recém-comprada não pode ser sorteada de novo
    const noDeck = new Set([
      'joana', 'campanha-heroi',
      ...(save.companheiro ? [save.companheiro] : []),
      ...save.extra,
    ]);
    if (!desbloqueada) {
      mostra(`
        <div class="cAMP cAMP-center">
          <div class="cAMP-eyebrow">${esc(G.nome)}</div>
          <h1>A porta está fechada</h1>
          <p class="cAMP-flavor">${esc(G.textos.trava)}</p>
          <div class="cAMP-row"><button class="cAMP-btn" data-act="voltar">Voltar ao mapa</button></div>
        </div>`);
      bind({ voltar: acoes.onVoltar });
      return;
    }
    const cartas = G.contratos
      .map((ct) => {
        const pool = poolGuilda(ct.nivel_da_carta, noDeck);
        const temLivre = pool.some((p) => p.livre);
        const podePagar = save.hero.gold >= ct.ouro;
        return `
        <div class="cAMP-panel">
          <div class="cAMP-panelTitle">Contrato Rank ${ct.rank} · Nível ${ct.nivel_da_carta} · ${ct.ouro} ouro</div>
          <div class="cAMP-deckRow"><span class="cAMP-chip gold">${save.hero.gold} ouro</span><span class="cAMP-chip">${pool.length} cartas no catálogo</span></div>
          <button class="cAMP-btn ${podePagar && temLivre ? 'cAMP-primary' : ''}" data-buy="${ct.rank}" ${podePagar && temLivre ? '' : 'disabled'}>
            ${!temLivre ? 'Catálogo esgotado' : podePagar ? `Assinar por ${ct.ouro} ouro` : `Faltam ${ct.ouro - save.hero.gold} ouros`}
          </button>
        </div>`;
      })
      .join('');
    mostra(`
      <div class="cAMP">
        <div class="cAMP-top">
          <div>
            <div class="cAMP-eyebrow">${esc(G.nome)}</div>
            <h1>Guilda da Sucata</h1>
          </div>
          <div class="cAMP-heroChip"><div><b>${esc(save.hero.name)}</b><small>${save.hero.gold} ouro · Rank ${save.hero.rank}</small></div></div>
        </div>
        <p class="cAMP-flavor">${esc(G.textos.porta)}</p>
        ${aviso ? `<div class="cAMP-note">${esc(aviso)}</div>` : ''}
        ${comprado ? `<div class="cAMP-note">${esc(comprado)}</div>` : ''}
        <div class="cAMP-choices">${cartas}</div>
        <div class="cAMP-row">
          ${acoes.onSideQuests ? `<button class="cAMP-btn" data-act="sq">Missões secundárias</button>` : ''}
          <button class="cAMP-btn" data-act="voltar">Voltar ao mapa</button>
        </div>
      </div>`);
    bind({ voltar: acoes.onVoltar, sq: () => acoes.onSideQuests?.() });
    document.querySelectorAll<HTMLElement>('[data-buy]').forEach((b) =>
      b.addEventListener('click', () => {
        const ct = G.contratos.find((x) => x.rank === Number(b.dataset.buy))!;
        const pool = poolGuilda(ct.nivel_da_carta, noDeck).filter((p) => p.livre);
        if (!pool.length) return render(G.textos.esgotado);
        if (save.hero.gold < ct.ouro) return render(G.textos.sem_ouro);
        const escolhida = pool[Math.floor(Math.random() * pool.length)];
        save.hero.gold -= ct.ouro;
        save.extra.push(escolhida.id);
        acoes.grava();
        const c = CARDS[escolhida.id];
        mostra(`
          <div class="cAMP cAMP-center">
            <div class="cAMP-eyebrow">Contrato assinado</div>
            <h1>${esc(c.name)}</h1>
            <img class="cAMP-drawCard" src="${cardImage(c.id)}" alt="${esc(c.name)}">
            <p class="cAMP-lead">${esc(c.typeline)} · Nível ${c.level} · ${ct.ouro} ouro pagos</p>
            <p class="cAMP-flavor">${esc(G.textos.comprado)}</p>
            <div class="cAMP-row"><button class="cAMP-btn cAMP-primary" data-act="volta">Voltar à guilda</button></div>
          </div>`);
        bind({ volta: () => render(undefined, `${c.name} entrou no seu deck.`) });
      }),
    );
  };

  function bind(mapa: Record<string, () => void>): void {
    document.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => {
      const fn = mapa[b.dataset.act!];
      if (fn) b.addEventListener('click', fn);
    });
  }

  render();
}
