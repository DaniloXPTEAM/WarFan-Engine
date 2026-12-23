// Loja (Feira) e Ferreiro (Bigorna & Cinzel): recursos viram carta —
// cartas REAIS do banco em dados.json → loja.itens / ferreiro.itens.
import { CARDS, cardImage } from '../engine/cards.ts';
import type { CampanhaSave } from './tipos.ts';
import { saveSave } from './save.ts';
import { sideQuestsDoLocal } from './sidequest.ts';
import dados from './dados.json';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

interface ItemLoja {
  id: string;
  ouro: number;
  materiais?: number;
  nota: string;
}
interface Mercado {
  nome: string;
  cond: string;
  requisito: string;
  textos: { abertura: string; vazio: string; materiais?: string };
  itens: ItemLoja[];
}

const LOJA = (dados as { loja: Mercado }).loja;
const FERREIRO = (dados as { ferreiro: Mercado }).ferreiro;

function condOk(save: CampanhaSave, m: Mercado): boolean {
  return m.cond === 'sceneCompleted' ? save.sceneCompleted : m.cond === 'm3Completed' ? !!save.m3Completed : true;
}

/** A banca não vende uma segunda cópia da carta que é o próprio herói. */
const itensDe = (save: CampanhaSave, m: Mercado) => m.itens.filter((it) => it.id !== save.drawnId);

function linhas(
  save: CampanhaSave,
  m: Mercado,
  tipo: 'loja' | 'ferreiro',
  onCompra: (item: ItemLoja) => void,
): string {
  const comprados = new Set(save.extra);
  return itensDe(save, m)
    .map((it) => {
      const c = CARDS[it.id];
      const tem = comprados.has(it.id);
      const podeOuro = save.hero.gold >= it.ouro;
      const podeMat = (it.materiais ?? 0) <= (save.materiais ?? 0);
      const pode = !tem && podeOuro && podeMat;
      return `
      <div class="cAMP-shopRow">
        <img src="${cardImage(it.id)}" alt="${esc(c?.name ?? it.id)}">
        <div class="info">
          <b>${esc(c?.name ?? it.id)}</b>
          <small style="color:#8f857a">${esc(c?.typeline ?? '')} · Nv ${c?.level ?? '?'} · ${esc(it.nota)}</small>
          <div class="cAMP-deckRow" style="margin-top:6px">
            <span class="cAMP-chip gold">${it.ouro} ouro</span>
            ${it.materiais ? `<span class="cAMP-chip">${it.materiais} materiais</span>` : ''}
            <span class="cAMP-chip">${save.hero.gold} ouro · ${save.materiais ?? 0} mat.</span>
          </div>
        </div>
        <button class="cAMP-btn ${pode ? 'cAMP-primary' : ''}" data-buy="${it.id}" ${pode ? '' : 'disabled'}>
          ${tem ? 'No deck' : !podeOuro ? `Faltam ${it.ouro - save.hero.gold} ouro` : !podeMat ? 'Faltam materiais' : tipo === 'loja' ? 'Comprar' : 'Forjar'}
        </button>
      </div>`;
    })
    .join('');
}

function telaMercado(
  save: CampanhaSave,
  mostra: (html: string) => void,
  m: Mercado,
  tipo: 'loja' | 'ferreiro',
  acoes: { onVoltar: () => void; onSideQuests?: () => void },
): void {
  const render = (nota?: string) => {
    if (!condOk(save, m)) {
      mostra(`
        <div class="cAMP cAMP-center">
          <div class="cAMP-eyebrow">${esc(m.nome)}</div>
          <h1>Ainda não</h1>
          <p class="cAMP-flavor">${esc(m.requisito)}</p>
          <div class="cAMP-row"><button class="cAMP-btn" data-act="voltar">Voltar ao mapa</button></div>
        </div>`);
      bind({ voltar: acoes.onVoltar });
      return;
    }
    const esgotado = itensDe(save, m).every((it) => save.extra.includes(it.id));
    mostra(`
      <div class="cAMP">
        <div class="cAMP-top">
          <div>
            <div class="cAMP-eyebrow">${tipo === 'loja' ? 'Loja' : 'Ferreiro'} · recursos viram carta</div>
            <h1>${esc(m.nome)}</h1>
          </div>
          <div class="cAMP-heroChip"><div><b>${esc(save.hero.name)}</b><small>${save.hero.gold} ouro · ${save.materiais ?? 0} materiais · ${save.pistas ?? 0} pistas</small></div></div>
        </div>
        <p class="cAMP-flavor">${esc(m.textos.abertura)}</p>
        ${m.textos.materiais && (save.materiais ?? 0) === 0 ? `<div class="cAMP-note dim">${esc(m.textos.materiais)}</div>` : ''}
        ${nota ? `<div class="cAMP-note">${esc(nota)}</div>` : ''}
        ${esgotado ? `<div class="cAMP-note dim">${esc(m.textos.vazio)}</div>` : ''}
        ${linhas(save, m, tipo, () => undefined)}
        <div class="cAMP-row">
          ${acoes.onSideQuests && sideQuestsDoLocal(tipo === 'loja' ? 'taverna' : 'smith').length
            ? `<button class="cAMP-btn" data-act="sq">Missões secundárias</button>` : ''}
          <button class="cAMP-btn" data-act="voltar">Voltar ao mapa</button>
        </div>
        <div class="cAMP-mark">Ártia · Campanha</div>
      </div>`);
    bind({ voltar: acoes.onVoltar, sq: () => acoes.onSideQuests?.() });
    document.querySelectorAll<HTMLElement>('.cAMP [data-buy]').forEach((b) =>
      b.addEventListener('click', () => {
        const it = m.itens.find((x) => x.id === b.dataset.buy)!;
        if (save.extra.includes(it.id)) return;
        if (save.hero.gold < it.ouro) return;
        if ((it.materiais ?? 0) > (save.materiais ?? 0)) return;
        save.hero.gold -= it.ouro;
        save.materiais = (save.materiais ?? 0) - (it.materiais ?? 0);
        save.extra.push(it.id);
        saveSave(save);
        const c = CARDS[it.id];
        mostra(`
          <div class="cAMP cAMP-center cAMP-fade">
            <div class="cAMP-eyebrow">${tipo === 'loja' ? 'Compra feita' : 'Forjado'}</div>
            <h1>${esc(c.name)}</h1>
            <img class="cAMP-drawCard" src="${cardImage(c.id)}" alt="${esc(c.name)}">
            <p class="cAMP-lead">${esc(c.typeline)} · Nível ${c.level}</p>
            <p class="cAMP-flavor">${esc(it.nota)} — entrou no seu deck.</p>
            <div class="cAMP-row"><button class="cAMP-btn cAMP-primary" data-act="volta">Voltar</button></div>
            <div class="cAMP-mark">Ártia · Campanha</div>
          </div>`);
        bind({ volta: () => render(`${c.name} entrou no seu deck.`) });
      }),
    );
  };

  function bind(mapa: Record<string, () => void>): void {
    document.querySelectorAll<HTMLElement>('.cAMP [data-act]').forEach((b) => {
      const fn = mapa[b.dataset.act!];
      if (fn) b.addEventListener('click', fn);
    });
  }

  render();
}

export function telaLoja(save: CampanhaSave, mostra: (html: string) => void, acoes: { onVoltar: () => void; onSideQuests?: () => void }): void {
  telaMercado(save, mostra, LOJA, 'loja', acoes);
}

export function telaFerreiro(save: CampanhaSave, mostra: (html: string) => void, acoes: { onVoltar: () => void; onSideQuests?: () => void }): void {
  telaMercado(save, mostra, FERREIRO, 'ferreiro', acoes);
}
