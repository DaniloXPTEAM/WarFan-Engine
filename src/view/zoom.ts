// Carta ampliada: a mesma apresentação na partida e no montador (carta à esquerda, painel à direita).
import { CARDS, CLASS_NAMES, FACTION_NAMES, cardImage } from '../engine/cards.ts';
import { keywordIndex, keywordsIn, keywordTip, markKeywords } from './keywords.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function cardZoomHtml(id: string, p: { nav?: string; note?: string; extra?: string } = {}): string {
  const d = CARDS[id];
  const tipo = d.type === 'character' ? 'Personagem' : d.type === 'item' ? 'Item' : d.type === 'dungeon' ? 'Masmorra' : 'Ação';
  const dung = d.type === 'dungeon';
  const cls = d.classes.map((c) => CLASS_NAMES[c]).join(' / ');
  const kws = keywordsIn(d.text + ' ' + d.typeline);
  return `
      <div class="zcard"><img src="${cardImage(id)}" alt="${esc(d.name)}">${p.nav ?? ''}</div>
      <div class="zinfo">
        <h2>${esc(d.name)}</h2>
        <div class="ztype">${markKeywords(esc(d.typeline))}</div>
        <div class="ztags">${dung ? `<span>Masmorra</span><span>Nível de Desafio ${d.cr ?? 0}</span>${d.dcharges ? `<span>${d.dcharges} Cargas</span>` : ''}` : `<span>${tipo}</span><span>Nível ${d.level}</span><span>${esc(cls)}</span>${d.faction ? `<span>${FACTION_NAMES[d.faction]}</span>` : ''}`}</div>
        ${p.note ?? ''}${dung ? '<p class="zdgnote">Ordem de qualquer personagem: ponha a masmorra da mão na zona de masmorra (uma só por vez, para os dois jogadores). Ordem de um Warlord: gaste personagens prontos com níveis somados iguais ou maiores que o Nível de Desafio para derrotá-la e bani-la.</p>' : ''}
        <p class="ztext">${markKeywords(esc(d.text))}</p>
        ${kws.length ? `<div class="zkws">${kws.map((k) => `<button class="kwchip" data-kw="${keywordIndex(k)}">${esc(k.name)}</button>`).join('')}</div><div class="kwbox">Toque numa palavra sublinhada para ver o que ela faz.</div>` : ''}
        ${p.extra ?? ''}
        <div class="zhint">Toque para fechar</div>
      </div>`;
}

/** Palavras-chave: passar o mouse ou tocar explica, sem fechar o zoom. */
export function bindKeywords(z: HTMLElement): void {
  const box = z.querySelector<HTMLElement>('.kwbox');
  z.querySelectorAll<HTMLElement>('[data-kw]').forEach((k) => {
    const show = () => {
      const { name, tip } = keywordTip(Number(k.dataset.kw));
      if (box) box.innerHTML = `<b>${esc(name)}</b> ${esc(tip)}`;
      z.querySelectorAll('[data-kw].on').forEach((o) => o.classList.remove('on'));
      z.querySelectorAll(`[data-kw="${k.dataset.kw}"]`).forEach((o) => o.classList.add('on'));
    };
    k.addEventListener('mouseenter', show);
    k.addEventListener('click', (ev) => {
      ev.stopPropagation();
      show();
    });
  });
}

/** Fora da partida: abre a carta ampliada por cima de `host` e fecha ao tocar. */
export function openCardZoom(host: HTMLElement, id: string): void {
  const c = CARDS[id];
  const stats =
    c.type === 'character'
      ? `<div class="zstats"><div><b>${c.atk.map((a) => (a >= 0 ? '+' + a : String(a))).join(' / ') || '—'}</b><small>ATK</small></div><div><b>${c.ac}</b><small>CA</small></div><div><b>${c.hp}</b><small>PV</small></div><div><b>${c.skill}</b><small>Perícia</small></div></div>`
      : '';
  const z = document.createElement('div');
  z.className = 'zoom on cardzoom';
  z.innerHTML = cardZoomHtml(id, { note: stats });
  bindKeywords(z);
  z.addEventListener('click', (ev) => {
    ev.stopPropagation();
    z.remove();
  });
  host.appendChild(z);
}
