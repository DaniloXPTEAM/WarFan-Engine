// Layout de site (referência: forgottenaccord.com): barra de navegação, cabeçalho e rodapé de página
// e as páginas Cartas, Eventos, Taverna, Regras e Lore. As telas que já existiam (Decks, Pacotes,
// Perfil...) continuam em menus.ts e usam o mesmo cabeçalho.

import { CARDS, CLASS_NAMES, FACTION_NAMES, TRAIT_PT } from '../engine/cards.ts';
import type { CardDef, Faction, Klass } from '../engine/cards.ts';
import { portraitStyle } from '../view/assets.ts';
import { listaPalavrasChave } from '../view/keywords.ts';
import { FACOES, imgFolio } from './boosters.ts';
import { icone } from './icones.ts';
import type { Icone } from './icones.ts';

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const num = (n: number) => n.toLocaleString('pt-BR');
/** Cartas do jogo, sem as fichas. */
const catalogo = (): CardDef[] => Object.values(CARDS).filter((c) => !c.token);

// ------------------------------------------------------------------ barra de navegação

const MENU: { tab?: string; go?: string; nome: string; ic: Icone }[] = [
  { tab: 'home', nome: 'Início', ic: 'inicio' },
  { go: 'play:find', nome: 'Jogar', ic: 'jogar' },
  { tab: 'decks', nome: 'Decks', ic: 'decks' },
  { tab: 'collection', nome: 'Cartas', ic: 'cartas' },
  { tab: 'packs', nome: 'Pacotes', ic: 'pacotes' },
  { tab: 'events', nome: 'Eventos', ic: 'eventos' },
  { tab: 'inn', nome: 'Taverna', ic: 'taverna' },
  { tab: 'rules', nome: 'Regras', ic: 'regras' },
  { tab: 'lore', nome: 'Lore', ic: 'lore' },
];
/** Item do menu que fica aceso em cada tela secundária. */
const PAI: Record<string, string> = { store: 'packs', mastery: 'profile', achievements: 'profile' };

export function barra(o: { aba: string; ouro: number; gemas: number; avisos: number; avatar: string }): string {
  const on = PAI[o.aba] ?? o.aba;
  return `<header class="topbar site">
    <button class="brand" data-go="home" aria-label="Início"><img src="marca/wd.svg" alt=""><span>Warlord <em>Mesa</em></span></button>
    <nav class="tabs">${MENU.map((m) => `<button ${m.tab ? `data-tab="${m.tab}"` : `data-go="${m.go}"`} class="${m.tab === on ? 'on' : ''}" aria-label="${m.nome}">${icone(m.ic)}<span>${m.nome}</span></button>`).join('')}</nav>
    <div class="wallet">
      <span class="cur" title="Ouro"><img src="marca/moeda.svg" alt="Ouro">${num(o.ouro)}</span>
      <span class="cur" title="Cristais"><img src="marca/gema.svg" alt="Cristais">${num(o.gemas)}</span>
      <button class="ticon mail" data-top="mail" aria-label="Mensagens">${icone('correio')}${o.avisos ? `<i>${o.avisos}</i>` : ''}</button>
      <button class="ticon" data-top="book" aria-label="Como jogar">${icone('ajuda')}</button>
      <button class="ticon" data-top="gear" aria-label="Opções">${icone('opcoes')}</button>
      <button class="avbtn ${on === 'profile' ? 'on' : ''}" data-tab="profile" aria-label="Perfil" style="${o.avatar}"></button>
    </div>
  </header>`;
}

// ------------------------------------------------------------------ peças de página

export const RODAPE = `<footer class="pg-foot">
  <p>Warlord: Saga of the Storm é © e ™ <a href="https://www.warlordsots.com/" target="_blank" rel="noopener">Kingswood Games</a>. Warlord Mesa é um projeto de fãs, sem afiliação com a Kingswood.</p>
  <p>Ícones de Lorc, Delapouite, Sbed, Faithtoken e Skoll (<a href="https://game-icons.net" target="_blank" rel="noopener">game-icons.net</a>, <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>). Ilustrações das páginas geradas por IA para este projeto.</p>
</footer>`;

/** Fundo de cabeçalho com uma das artes em public/ui. */
export const arte = (nome: string) => `background-image:url(ui/${nome}.webp)`;

export function pagina(o: { arte: string; titulo: string; frase: string; sub?: string; classe?: string }, corpo: string): string {
  return `<div class="pg ${o.classe ?? ''}">
    <header class="pg-head" style="${o.arte}"><div class="pg-title"><h1>${o.titulo}</h1><p>${o.frase}</p></div></header>
    ${o.sub ? `<nav class="pg-sub">${o.sub}</nav>` : ''}
    <div class="pg-body">${corpo}</div>
    ${RODAPE}
  </div>`;
}

/** Sub-abas de uma página (cada uma é uma tela de menus.ts). */
export const subAbas = (lista: [string, string][], atual: string) =>
  lista.map(([k, n]) => `<button data-tab="${k}" class="${k === atual ? 'on' : ''}">${n}</button>`).join('');

export const secao = (titulo: string, corpo: string, classe = '') => `<section class="sec ${classe}"><h2>${titulo}</h2>${corpo}</section>`;

export function bloco(o: { ic: Icone; titulo: string; texto: string; attr?: string; breve?: boolean }): string {
  return `<button class="tile ${o.breve ? 'soon' : ''}" ${o.breve ? 'disabled' : (o.attr ?? '')}>${icone(o.ic)}<span><b>${o.titulo}</b><small>${o.texto}</small></span>${o.breve ? '<em class="tag">Em breve</em>' : ''}</button>`;
}

// ------------------------------------------------------------------ Cartas

export interface FiltroCartas {
  tipo?: string;
  faccao?: string;
  classe?: string;
  nivel?: string;
  traco?: string;
  busca?: string;
  ordem?: string;
  /** Só relíquias (itens únicos ou épicos). */
  reliquias?: boolean;
}

const TIPOS: [string, string][] = [
  ['all', 'Todas'],
  ['character', 'Personagens'],
  ['item', 'Itens'],
  ['action', 'Ações'],
  ['dungeon', 'Masmorras'],
  ['warlord', 'Warlords'],
];

const maiorAtk = (c: CardDef) => (c.atk.length ? Math.max(...c.atk) : -1);
const porNome = (a: CardDef, b: CardDef) => a.name.localeCompare(b.name);
const ORDENS: Record<string, [string, (a: CardDef, b: CardDef) => number]> = {
  tipo: ['Tipo e nível', (a, b) => a.type.localeCompare(b.type) || a.level - b.level || porNome(a, b)],
  nome: ['Nome', porNome],
  nivel: ['Nível', (a, b) => a.level - b.level || porNome(a, b)],
  atk: ['Maior ATK', (a, b) => maiorAtk(b) - maiorAtk(a) || porNome(a, b)],
  ca: ['Maior CA', (a, b) => (b.ac || 0) - (a.ac || 0) || porNome(a, b)],
  pv: ['Maior PV', (a, b) => (b.hp || 0) - (a.hp || 0) || porNome(a, b)],
};

function passa(c: CardDef, f: FiltroCartas): boolean {
  const t = f.tipo ?? 'all';
  if (t === 'warlord' ? !c.warlord : t !== 'all' && c.type !== t) return false;
  if (f.faccao && c.faction !== f.faccao && c.faction2 !== f.faccao) return false;
  if (f.classe && !c.classes.includes(f.classe as Klass)) return false;
  if (f.nivel && String(c.level) !== f.nivel) return false;
  if (f.traco && !c.traits.includes(f.traco)) return false;
  if (f.reliquias && !(c.type === 'item' && (c.epic || c.unique))) return false;
  return true;
}

const opcao = (v: string, n: string, atual: string | undefined) => `<option value="${esc(v)}" ${v === (atual ?? '') ? 'selected' : ''}>${esc(n)}</option>`;

export function paginaCartas(foils: string[], f: FiltroCartas): string {
  const todas = catalogo().sort(ORDENS[f.ordem ?? 'tipo'][1]);
  const niveis = [...new Set(todas.map((c) => c.level))].sort((a, b) => a - b);
  const contagem = new Map<string, number>();
  for (const c of todas) for (const t of c.traits) contagem.set(t, (contagem.get(t) ?? 0) + 1);
  const tracos = [...contagem]
    .filter(([t, n]) => n >= 5 || t === f.traco)
    .map(([t]) => [t, TRAIT_PT[t] ?? t])
    .sort((a, b) => a[1].localeCompare(b[1]));
  return pagina(
    { arte: arte('topo-cartas'), titulo: 'Cartas', frase: 'Todas as cartas do jogo. Toque numa para ver grande.' },
    `<div class="fbar">
      <div class="chips">${TIPOS.map(([k, n]) => `<button data-filter="${k}" class="${(f.tipo ?? 'all') === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <input type="search" class="fq" placeholder="Buscar por nome ou texto" value="${esc(f.busca ?? '')}">
      <select data-f="faccao" aria-label="Facção">${opcao('', 'Facção', f.faccao)}${FACOES.map((x) => opcao(x.k, FACTION_NAMES[x.k], f.faccao)).join('')}</select>
      <select data-f="classe" aria-label="Classe">${opcao('', 'Classe', f.classe)}${Object.entries(CLASS_NAMES).map(([k, n]) => opcao(k, n, f.classe)).join('')}</select>
      <select data-f="nivel" aria-label="Nível">${opcao('', 'Nível', f.nivel)}${niveis.map((n) => opcao(String(n), `Nível ${n}`, f.nivel)).join('')}</select>
      <select data-f="traco" aria-label="Traço">${opcao('', 'Traço', f.traco)}${tracos.map(([k, n]) => opcao(k, n, f.traco)).join('')}</select>
      <select data-f="ordem" aria-label="Ordenar por">${Object.entries(ORDENS).map(([k, [n]]) => opcao(k, `Ordenar: ${n}`, f.ordem ?? 'tipo')).join('')}</select>
      ${f.reliquias ? '<button class="fx-reliq">Só relíquias ✕</button>' : ''}
      <button class="fx-limpar btn-gray small" hidden>Limpar filtros</button>
      <span class="fcount"></span>
    </div>
    <div class="cardgrid">${todas
      .map((c) => `<button class="gcard" data-zoom="${c.id}" data-zid="${c.id}" aria-label="${esc(c.name)}">${imgFolio(c.id, foils.includes(c.id)).replace('<img ', '<img loading="lazy" ')}</button>`)
      .join('')}</div>
    <p class="vazio fvazio" hidden>Nenhuma carta com esses filtros.</p>`,
  );
}

export function ligarCartas(root: HTMLElement, f: FiltroCartas): void {
  const grade = root.querySelector<HTMLElement>('.cardgrid')!;
  const itens = [...grade.querySelectorAll<HTMLElement>('.gcard')];
  const carta = (el: HTMLElement) => CARDS[el.dataset.zoom!];
  const textos = new Map(itens.map((el) => [el, semAcento(`${carta(el).name} ${carta(el).typeline} ${carta(el).text}`)]));
  const contador = root.querySelector<HTMLElement>('.fcount')!;
  const vazio = root.querySelector<HTMLElement>('.fvazio')!;
  const limpar = root.querySelector<HTMLElement>('.fx-limpar')!;
  const aplicar = () => {
    const q = semAcento(f.busca?.trim() ?? '');
    let n = 0;
    for (const el of itens) {
      el.hidden = !(passa(carta(el), f) && (!q || textos.get(el)!.includes(q)));
      if (!el.hidden) n++;
    }
    contador.textContent = `${num(n)} ${n === 1 ? 'carta' : 'cartas'}`;
    vazio.hidden = n > 0;
    limpar.hidden = !((f.tipo && f.tipo !== 'all') || f.faccao || f.classe || f.nivel || f.traco || f.busca || f.reliquias);
  };
  limpar.addEventListener('click', () => {
    for (const k of ['tipo', 'faccao', 'classe', 'nivel', 'traco', 'busca', 'reliquias'] as const) delete f[k];
    root.querySelectorAll<HTMLElement>('[data-filter]').forEach((x) => x.classList.toggle('on', x.dataset.filter === 'all'));
    root.querySelectorAll<HTMLSelectElement>('select[data-f]').forEach((s) => s.dataset.f !== 'ordem' && (s.value = ''));
    root.querySelector<HTMLInputElement>('.fq')!.value = '';
    root.querySelector('.fx-reliq')?.remove();
    aplicar();
  });
  root.querySelectorAll<HTMLElement>('[data-filter]').forEach((b) =>
    b.addEventListener('click', () => {
      f.tipo = b.dataset.filter;
      root.querySelectorAll('[data-filter]').forEach((x) => x.classList.toggle('on', x === b));
      aplicar();
    }),
  );
  root.querySelector<HTMLInputElement>('.fq')!.addEventListener('input', (ev) => {
    f.busca = (ev.target as HTMLInputElement).value;
    aplicar();
  });
  root.querySelectorAll<HTMLSelectElement>('select[data-f]').forEach((s) =>
    s.addEventListener('change', () => {
      const k = s.dataset.f as 'faccao' | 'classe' | 'nivel' | 'traco' | 'ordem';
      f[k] = s.value || undefined;
      if (k === 'ordem') {
        const cmp = ORDENS[s.value][1];
        itens.sort((a, b) => cmp(carta(a), carta(b)));
        grade.append(...itens);
      }
      aplicar();
    }),
  );
  root.querySelector<HTMLElement>('.fx-reliq')?.addEventListener('click', (ev) => {
    f.reliquias = false;
    (ev.currentTarget as HTMLElement).remove();
    aplicar();
  });
  aplicar();
}

// ------------------------------------------------------------------ Eventos

export function paginaEventos(deck: string): string {
  return pagina(
    { arte: arte('topo-eventos'), titulo: 'Eventos e ligas', frase: 'Escolha um deck, entre na mesa e suba no ranking.' },
    secao(
      'Sempre abertos',
      `<p class="nota">Você joga com <b>${esc(deck)}</b>. <button class="btn-gray small" data-tab="decks">Trocar deck</button></p>
      <div class="tiles">
        ${bloco({ ic: 'podio', titulo: 'Ranked', texto: 'Ache um adversário · vitória +50, derrota +20 de ouro', attr: 'data-ev="ranked"' })}
        ${bloco({ ic: 'treino', titulo: 'Treino guiado', texto: 'Aprenda jogando, passo a passo', attr: 'data-ev="train"' })}
        ${bloco({ ic: 'espelho', titulo: 'Espelho', texto: 'Seu deck contra ele mesmo', attr: 'data-ev="mirror"' })}
        ${bloco({ ic: 'maestria', titulo: 'Ranking local', texto: 'Quem mais venceu neste aparelho', attr: 'data-ev="rank"' })}
        ${bloco({ ic: 'amigos', titulo: 'Mesa com amigos', texto: 'Sala com código: 2 ou 4 jogadores, ou 2x2', attr: 'data-go="play:friend"' })}
      </div>`,
    ) +
      secao('Torneios e ligas', '<p class="vazio">Inscrição, rodadas e classificação entre jogadores ainda não estão disponíveis: precisam de contas e de um servidor.</p>'),
  );
}

// ------------------------------------------------------------------ Taverna

export function paginaTaverna(): string {
  return pagina(
    { arte: arte('topo-taverna'), titulo: 'Taverna', frase: 'Dúvidas de regra, decks para mostrar e as histórias das partidas.' },
    secao(
      'Mesas da Taverna',
      `<div class="tiles">
        ${bloco({ ic: 'regras', titulo: 'Dúvidas de regras', texto: 'Perguntas e respostas sobre as cartas', breve: true })}
        ${bloco({ ic: 'decks', titulo: 'Decks', texto: 'Mostre o seu e peça opinião', breve: true })}
        ${bloco({ ic: 'lore', titulo: 'Histórias', texto: 'Contos e partidas memoráveis', breve: true })}
        ${bloco({ ic: 'conversa', titulo: 'Procurando partida', texto: 'Combine um horário com outros jogadores', breve: true })}
      </div>
      <p class="nota">O fórum precisa de contas e de um servidor. Enquanto isso, para jogar com alguém use uma sala com código.</p>
      <button class="btn-blue" data-go="play:friend">Criar ou entrar numa sala</button>`,
    ),
  );
}

// ------------------------------------------------------------------ Regras

interface Secao {
  id: string;
  titulo: string;
  html: string;
  destaque?: boolean;
}

/** Título sem o selo "NOVO". */
const textoDe = (h: Element) => {
  const c = h.cloneNode(true) as Element;
  c.querySelectorAll('.tag').forEach((x) => x.remove());
  return c.textContent!.trim();
};

/** Quebra o resumo das regras (o mesmo do livro da partida) em seções por título. */
function dividir(html: string): { intro: string; secoes: Secao[] } {
  const t = document.createElement('template');
  t.innerHTML = html;
  const secoes: Secao[] = [];
  let intro = '';
  const nova = (titulo: string) => secoes.push({ id: `r${secoes.length}`, titulo, html: '' });
  for (const n of [...t.content.children]) {
    if (n.tagName === 'H2') continue;
    if (n.tagName === 'H3') nova(textoDe(n));
    else if (n.tagName === 'SECTION') {
      const h = n.querySelector('h3');
      nova(h ? textoDe(h) : 'Mais');
      h?.remove();
      Object.assign(secoes[secoes.length - 1], { html: n.innerHTML, destaque: true });
    } else if (secoes.length) secoes[secoes.length - 1].html += n.outerHTML;
    else intro += n.outerHTML;
  }
  return { intro, secoes };
}

export function paginaRegras(html: string): string {
  const { intro, secoes } = dividir(html);
  const palavras = [...new Map(listaPalavrasChave().map((k) => [k.name, k.tip])).entries()].sort((a, b) => a[0].localeCompare(b[0]));
  secoes.push({ id: 'palavras', titulo: 'Palavras-chave', html: `<dl class="kws">${palavras.map(([n, d]) => `<div><dt>${esc(n)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>` });
  return pagina(
    { arte: arte('topo-regras'), titulo: 'Regras', frase: 'Do primeiro d20 às exceções: procure por palavra-chave ou nome de carta.' },
    `<div class="regras">
      <aside class="idx">
        <input type="search" class="rq" placeholder="Buscar regra ou carta">
        <nav>${secoes.map((s) => `<button data-sec="${s.id}">${esc(s.titulo)}</button>`).join('')}</nav>
      </aside>
      <div class="rdoc">
        <div class="rintro">${intro}</div>
        <div class="rcards" hidden></div>
        ${secoes.map((s) => `<section id="${s.id}" class="${s.destaque ? 'hl' : ''}"><h3>${esc(s.titulo)}</h3>${s.html}</section>`).join('')}
        <p class="vazio rvazio" hidden>Nada encontrado.</p>
      </div>
    </div>`,
  );
}

export function ligarRegras(root: HTMLElement, zoom: (id: string) => void): void {
  const tela = root.querySelector<HTMLElement>('.screen')!;
  const doc = root.querySelector<HTMLElement>('.rdoc')!;
  const secoes = [...doc.querySelectorAll<HTMLElement>(':scope > section')];
  const textos = secoes.map((s) => semAcento(s.textContent ?? ''));
  const caixa = doc.querySelector<HTMLElement>('.rcards')!;
  root.querySelectorAll<HTMLElement>('[data-sec]').forEach((b) =>
    b.addEventListener('click', () => {
      const s = doc.querySelector<HTMLElement>(`#${b.dataset.sec}`)!;
      tela.scrollTo({ top: s.getBoundingClientRect().top - tela.getBoundingClientRect().top + tela.scrollTop - 8, behavior: 'smooth' });
    }),
  );
  caixa.addEventListener('click', (ev) => {
    const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-zoom]');
    if (t) zoom(t.dataset.zoom!);
  });
  root.querySelector<HTMLInputElement>('.rq')!.addEventListener('input', (ev) => {
    const q = semAcento((ev.target as HTMLInputElement).value.trim());
    let visiveis = 0;
    secoes.forEach((s, i) => {
      s.hidden = !!q && !textos[i].includes(q);
      if (!s.hidden) visiveis++;
      root.querySelector<HTMLElement>(`[data-sec="${s.id}"]`)!.hidden = s.hidden;
    });
    const achadas = q.length >= 3 ? catalogo().filter((c) => semAcento(c.name).includes(q)).slice(0, 12) : [];
    caixa.innerHTML = achadas.length
      ? `<h3>Cartas</h3><div class="cardgrid">${achadas.map((c) => `<button class="gcard" data-zoom="${c.id}" data-zid="${c.id}" aria-label="${esc(c.name)}">${imgFolio(c.id, false)}</button>`).join('')}</div>`
      : '';
    caixa.hidden = !achadas.length;
    doc.querySelector<HTMLElement>('.rintro')!.hidden = !!q;
    doc.querySelector<HTMLElement>('.rvazio')!.hidden = !q || visiveis > 0 || achadas.length > 0;
  });
}

// ------------------------------------------------------------------ Lore

/** Warlord que aparece no quadro de cada facção. */
const DESTAQUE: Partial<Record<Faction, string>> = { deverenian: '006', forges: '038', elves: 'X260', freekingdoms: '075', mercenary: '098', nothrog: '154', chosen: 'X184' };

/** Fundo recortado na ilustração de uma masmorra (elas só têm a imagem da carta inteira). */
const masmorra = (id: string) => `background:url(cartas/${id}.webp) 53% 25% / 135% no-repeat`;

/** Estantes da Lore. `alvo` é o que o quadro abre; sem alvo, o texto ainda está por escrever. */
const ESTANTES: { ic: Icone; nome: string; texto: string; fundo: () => string; alvo?: string }[] = [
  { ic: 'mapa', nome: 'Atlas', texto: 'O mapa das terras onde a guerra acontece.', fundo: () => `${arte('hero-inicio')};background-size:cover;background-position:50% 55%` },
  { ic: 'ampulheta', nome: 'Crônica', texto: 'O que aconteceu, e em que ordem.', fundo: () => portraitStyle('038') },
  { ic: 'pessoa', nome: 'Quem anda pelas Accordlands', texto: 'Cada personagem, do recruta ao Warlord.', fundo: () => portraitStyle('154'), alvo: 'tipo:character' },
  { ic: 'estandarte', nome: 'Grandes Casas', texto: 'Famílias que mandam e que querem mandar.', fundo: () => portraitStyle('X260') },
  { ic: 'sol', nome: 'Panteão e Cosmos', texto: 'Deuses, luas e a Tempestade.', fundo: () => portraitStyle('X288') },
  { ic: 'dragao', nome: 'Bestiário', texto: 'Os monstros que as cartas chamam para a mesa.', fundo: () => portraitStyle('125'), alvo: 'traco:Monster' },
  { ic: 'cristal', nome: 'Relíquias', texto: 'Itens únicos e épicos.', fundo: () => portraitStyle('350'), alvo: 'reliquias' },
  { ic: 'saga', nome: 'Sagas', texto: 'As grandes campanhas da guerra.', fundo: () => portraitStyle('006') },
  { ic: 'pena', nome: 'Os escribas discordam', texto: 'Versões diferentes do mesmo fato.', fundo: () => portraitStyle('X282') },
  { ic: 'teia', nome: 'A Teia', texto: 'Alianças, rivalidades e traições.', fundo: () => portraitStyle('VEX01') },
  { ic: 'brasao', nome: 'Heráldica', texto: 'Os símbolos das sete facções.', fundo: () => portraitStyle('A458'), alvo: 'faccoes' },
  { ic: 'masmorra', nome: 'Masmorras', texto: 'Os lugares que dividem a mesa.', fundo: () => masmorra('DG09'), alvo: 'tipo:dungeon' },
];

export function paginaLore(): string {
  const cartas = catalogo();
  const faccoes = FACOES.map((f) => {
    const gente = cartas.filter((c) => c.type === 'character' && (c.faction === f.k || c.faction2 === f.k));
    const classes = (Object.keys(CLASS_NAMES) as Klass[])
      .filter((k) => k !== 'classless')
      .map((k) => [k, gente.filter((c) => c.classes.includes(k)).length] as const)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([k]) => CLASS_NAMES[k]);
    const w = CARDS[DESTAQUE[f.k] ?? ''];
    return `<button class="fac" data-lore="fac:${f.k}" style="--c:${f.cor};--c2:${f.cor2}">
      <img src="faccoes/${f.emb}.webp" alt="">
      <span><b>${esc(FACTION_NAMES[f.k])}</b><small>${gente.length} personagens · ${classes.join(' e ')}</small>${w ? `<small class="lider">${esc(w.name)}</small>` : ''}</span>
    </button>`;
  }).join('');

  const warlords = cartas.filter((c) => c.warlord);
  const primeiros = Object.values(DESTAQUE) as string[];
  const vitrine = [...primeiros.map((id) => CARDS[id]).filter(Boolean), ...warlords.filter((c) => !primeiros.includes(c.id))].slice(0, 14);

  const comTexto = cartas.filter((c) => c.type === 'character' && c.text);
  const folha = comTexto[Math.floor(Math.random() * comTexto.length)];

  return pagina(
    { arte: arte('topo-lore'), titulo: 'As Accordlands', frase: 'Facções, Warlords e o mundo por trás das cartas.' },
    secao('As potências da era', `<div class="facs">${faccoes}</div>`, 'sec-facs') +
      secao(
        'Warlords desta era',
        `<div class="wls">${vitrine.map((c) => `<button class="wl" data-zoom="${c.id}" data-zid="${c.id}" style="${portraitStyle(c.id)}"><b>${esc(c.name)}</b></button>`).join('')}</div>
         <button class="btn-gray small" data-lore="tipo:warlord">Ver os ${warlords.length} Warlords</button>`,
      ) +
      secao(
        'As estantes',
        `<div class="estantes">${ESTANTES.map(
          (e) => `<button class="est ${e.alvo ? '' : 'soon'}" ${e.alvo ? `data-lore="${e.alvo}"` : 'disabled'}>
            <span class="est-art" style="${e.fundo()}"></span>
            <span class="est-txt">${icone(e.ic)}<b>${e.nome}</b><small>${e.texto}</small></span>
            ${e.alvo ? '' : '<em class="tag">Em breve</em>'}
          </button>`,
        ).join('')}</div>`,
      ) +
      secao(
        'Uma página das estantes',
        `<div class="folha">
          <button class="folha-art" data-zoom="${folha.id}" data-zid="${folha.id}" style="${portraitStyle(folha.id)}" aria-label="${esc(folha.name)}"></button>
          <div><span class="tag">Personagem</span><h3>${esc(folha.name)}</h3><p class="tl">${esc(folha.typeline)}</p><p>${esc(folha.text)}</p><button class="btn-blue small" data-zoom="${folha.id}">Abrir a carta</button></div>
        </div>
        <p class="nota">Os contos oficiais da saga são da <a href="https://www.warlordsots.com/" target="_blank" rel="noopener">Kingswood Games</a>.</p>`,
      ),
  );
}

/** Filtro de Cartas pedido por um quadro da Lore. */
export function filtroDaLore(alvo: string): FiltroCartas {
  const [tipo, v] = alvo.split(':');
  if (tipo === 'fac') return { faccao: v };
  if (tipo === 'traco') return { traco: v };
  if (tipo === 'reliquias') return { tipo: 'item', reliquias: true };
  return { tipo: v };
}
