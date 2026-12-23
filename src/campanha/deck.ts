// Tela de deck da campanha: "No meu deck" (com remover), "Posso adicionar" e
// "Faltam" (plano do capítulo em dados.json → deck_plano). Sem validação nenhuma.
import { CARDS, cardImage } from '../engine/cards.ts';
import { STARTING_JUNK, deckCampanha, contaReais } from './cartas.ts';
import type { CampanhaSave } from './tipos.ts';
import { saveSave } from './save.ts';
import dados from './dados.json';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

interface Plano {
  id: string;
  fonte: string;
  nome: string;
}
const PLANO = (dados as { deck_plano: Plano[] }).deck_plano;

export function telaDeck(
  save: CampanhaSave,
  mostra: (html: string) => void,
  acoes: { onVoltar: () => void },
): void {
  const render = () => {
    const deck = deckCampanha(save);
    const reais = contaReais(save);
    const lixo = deck.cards.filter(([id]) => STARTING_JUNK.includes(id));
    const noDeck = new Set(deck.cards.map(([id]) => id));

    // No meu deck: herói e Joana fixos; o resto pode sair.
    const meuHtml = deck.cards
      .map(([id]) => {
        const c = CARDS[id];
        const fixo = id === deck.warlord || id === 'joana';
        const ehLixo = STARTING_JUNK.includes(id);
        return `
        <div class="cAMP-cardCell">
          <img src="${cardImage(id)}" alt="${esc(c?.name ?? id)}">
          <b>${esc(c?.name ?? id)}</b>
          <small>${esc(c?.typeline ?? '')}${c ? ` · Nv ${c.level}` : ''}</small>
          ${fixo ? '<span class="fonte">Fixo · história</span>' : ehLixo ? '<span class="fonte" style="color:#9b9184">Lixo inicial</span>' : '<span class="fonte">Ganha</span>'}
          ${fixo ? '' : `<button class="cAMP-btn ghost" data-out="${id}">Remover</button>`}
        </div>`;
      })
      .join('');

    // Posso adicionar: ownidas fora do deck.
    const extras = save.extra.filter((id) => !noDeck.has(id));
    const addHtml = extras.length
      ? extras
          .map((id) => {
            const c = CARDS[id];
            return `
          <div class="cAMP-cardCell">
            <img src="${cardImage(id)}" alt="${esc(c?.name ?? id)}">
            <b>${esc(c?.name ?? id)}</b>
            <small>${esc(c?.typeline ?? '')} · Nv ${c?.level ?? '?'}</small>
            <button class="cAMP-btn" data-in="${id}">Adicionar</button>
          </div>`;
          })
          .join('')
      : '<p class="cAMP-miniList">Nada esperando — tudo que você ganhou já está no deck.</p>';

    // Faltam: plano do capítulo.
    const faltam = PLANO.filter((p) => !save.extra.includes(p.id) && p.id !== save.drawnId);
    const faltaHtml = faltam.length
      ? faltam
          .map(
            (p) => `
        <div class="cAMP-cardCell">
          <img src="${cardImage(p.id)}" alt="${esc(p.nome)}">
          <b>${esc(p.nome)}</b>
          <small>${esc(CARDS[p.id]?.typeline ?? '')} · Nv ${CARDS[p.id]?.level ?? '?'}</small>
          <span class="fonte">${esc(p.fonte)}</span>
        </div>`,
          )
          .join('')
      : '<p class="cAMP-lead ok">Plano completo — todas as cartas do capítulo estão com você.</p>';

    mostra(`
      <div class="cAMP">
        <div class="cAMP-top">
          <div>
            <div class="cAMP-eyebrow">Deck da campanha</div>
            <h1>Seu deck</h1>
          </div>
          <div class="cAMP-heroChip">
            <div><b>${esc(save.hero.name)}</b><small>${deck.cards.length} cartas · ${reais} reais · Rank ${save.hero.rank}</small></div>
          </div>
        </div>
        <div class="cAMP-deckCount">
          <span class="cAMP-chip gold">${reais} reais</span>
          <span class="cAMP-chip">${lixo.length} lixo inicial</span>
          <span class="cAMP-chip">meta: 20+ reais no fim do capítulo</span>
          <div class="cAMP-prog" style="flex:1;min-width:160px"><i style="width:${Math.min(100, (reais / 20) * 100)}%"></i></div>
        </div>

        <div class="cAMP-deckSec">
          <h3>No meu deck · ${deck.cards.length}</h3>
          <div class="cAMP-cardGrid">${meuHtml}</div>
        </div>

        <div class="cAMP-deckSec">
          <h3>Posso adicionar · ${extras.length}</h3>
          <div class="cAMP-cardGrid">${addHtml}</div>
        </div>

        <div class="cAMP-deckSec">
          <h3>Faltam · ${faltam.length} no plano do capítulo</h3>
          <div class="cAMP-cardGrid">${faltaHtml}</div>
        </div>

        <div class="cAMP-row"><button class="cAMP-btn" data-act="voltar">Voltar ao mapa</button></div>
        <div class="cAMP-mark">Ártia · Campanha</div>
      </div>`);

    document.querySelector<HTMLElement>('.cAMP [data-act="voltar"]')?.addEventListener('click', acoes.onVoltar);
    document.querySelectorAll<HTMLElement>('.cAMP [data-out]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.out!;
        if (STARTING_JUNK.includes(id)) {
          if (!save.junkFora) save.junkFora = [];
          if (!save.junkFora.includes(id)) save.junkFora.push(id);
        } else {
          if (!save.deckFora) save.deckFora = [];
          if (!save.deckFora.includes(id)) save.deckFora.push(id);
        }
        saveSave(save);
        render();
      }),
    );
    document.querySelectorAll<HTMLElement>('.cAMP [data-in]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.in!;
        save.deckFora = (save.deckFora ?? []).filter((x) => x !== id);
        saveSave(save);
        render();
      }),
    );
  };

  render();
}
