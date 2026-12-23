// A Lore: a página de Ártia e as páginas ligadas a ela (personagens, lugares, facções, Casas e os
// dois índices). Personagens e lugares saem dos dados das cartas (ainda as de Warlord); a introdução
// do mundo e os lemas das facções (boosters.ts) são o texto de Ártia.
//
// Endereços: #/lore, #/lore/personagem/<id>, #/lore/lugar/<id>, #/lore/faccao/<facção>,
// #/lore/casa/<nome>, #/lore/personagens e #/lore/lugares.

import { CARDS, CLASS_NAMES, DECKS, FACTION_NAMES, TRAIT_PT, cardArt, cardImage, isCustomDeck } from '../engine/cards.ts';
import type { CardDef, Faction, Klass } from '../engine/cards.ts';
import { portraitStyle } from '../view/assets.ts';
import { markKeywords } from '../view/keywords.ts';
import { bindKeywords } from '../view/zoom.ts';
import { FACOES, imgFolio } from './boosters.ts';
import { icone } from './icones.ts';
import type { Icone } from './icones.ts';
import { arte, catalogo, esc, pagina, secao, semAcento } from './site.ts';
import type { FiltroCartas } from './site.ts';

/** Warlord que representa cada facção. */
const DESTAQUE: Partial<Record<Faction, string>> = { deverenian: '006', forges: '038', elves: 'X260', freekingdoms: '075', mercenary: '098', nothrog: '154', chosen: 'X184' };

const bandeira = (k?: Faction) => arte(k ? `estandarte-${k}` : 'topo-lore');

/** Fundo recortado na ilustração de uma masmorra (elas só têm a imagem da carta inteira). `alto`: retrato em pé. */
const masmorra = (id: string, alto = false) => `background:url(cartas/${id}.webp) ${alto ? '50% 24% / 215%' : '50% 31% / 135%'} no-repeat`;

const personagens = () => catalogo().filter((c) => c.type === 'character').sort((a, b) => a.name.localeCompare(b.name));
const lugares = () => catalogo().filter((c) => c.type === 'dungeon').sort((a, b) => a.name.localeCompare(b.name));

// ------------------------------------------------------------------ ligações entre as cartas

// Sobrenomes que se repetem nas cartas: é o que os dados dizem sobre famílias, sem inventar história.
const CASAS = ['Yscar', 'Dythanus', 'Tansiq', 'Calix', 'Netheryn', 'Rowan', 'Umbala'];
// o Avatar of Yscar é uma encarnação invocada, não um parente
const daCasa = (casa: string) => personagens().filter((c) => !c.name.startsWith('Avatar of') && palavra(casa).test(c.name));

const palavra = (nome: string) => new RegExp(`(?<![\\p{L}\\p{N}'])${nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u');

/** Primeiras palavras que não são nome de ninguém ("Terror of Sharn Keep" não é o "Terror"). */
const GENERICOS = ['Avatar', 'Demon', 'Oracle', 'Severed', 'Spectre', 'Terror', 'The Horror', 'The Temple'];

/** Como as outras cartas chamam este personagem: sem o epíteto ("Ablung the Maker" é "Ablung"). */
export function nomeCurto(c: CardDef): string {
  const n = c.name.split(',')[0].replace(/ (the|of) .*$/i, '');
  // "Yscar the Elder": só "Yscar" pegaria a Casa inteira
  return GENERICOS.includes(n) || CASAS.includes(n) ? c.name : n;
}

/** Cartas com o mesmo nome que a comparação das palavras não alcança. */
const MESMO_NOME: [string, string][] = [['075', 'X295']]; // Annetta Yscar e Revel Rallier Annetta

export interface Ligacoes {
  mesmoNome: CardDef[];
  casa: string | null;
  familia: CardDef[];
  /** Cartas cujo nome ou texto trazem o nome deste personagem. */
  citam: CardDef[];
  /** Cartas cujo nome aparece no texto deste personagem. */
  citadas: CardDef[];
  /** Cartas que só este personagem (ou quem tem o mesmo traço) pode usar. */
  feitas: CardDef[];
  /** Da mesma facção e do mesmo povo (o primeiro traço da carta). */
  povo: CardDef[];
}

/** Uma fatia da lista a partir do nome, dando a volta: cada página mostra vizinhos diferentes. */
function vizinhos(lista: CardDef[], c: CardDef, n: number): CardDef[] {
  const i = Math.max(0, lista.findIndex((o) => o.name.localeCompare(c.name) > 0));
  return [...lista.slice(i), ...lista.slice(0, i)].slice(0, n);
}

export function ligacoes(c: CardDef): Ligacoes {
  const gente = personagens().filter((o) => o.id !== c.id);
  const eu = palavra(nomeCurto(c));
  const mesmoNome = gente.filter((o) => eu.test(o.name) || palavra(nomeCurto(o)).test(c.name) || MESMO_NOME.some((p) => p.includes(c.id) && p.includes(o.id)));
  const casa = CASAS.find((k) => daCasa(k).some((o) => o.id === c.id)) ?? null;
  const familia = casa ? daCasa(casa).filter((o) => o.id !== c.id && !mesmoNome.includes(o)) : [];
  const outras = catalogo().filter((o) => o.id !== c.id && !mesmoNome.includes(o));
  const citam = outras.filter((o) => eu.test(o.name) || eu.test(o.text) || o.only === c.id);
  const citadas = outras.filter((o) => !citam.includes(o) && o.name.length > 4 && palavra(o.name).test(c.text));
  const feitas = outras.filter((o) => !citam.includes(o) && o.only?.split('|').some((t) => c.traits.includes(t)));
  const perto = gente.filter((o) => o.faction === c.faction && !mesmoNome.includes(o) && !familia.includes(o));
  const doPovo = c.traits[0] ? perto.filter((o) => o.traits.includes(c.traits[0])) : [];
  return { mesmoNome, casa, familia, citam, citadas, feitas, povo: vizinhos(doPovo.length ? doPovo : perto, c, 8) };
}

// ------------------------------------------------------------------ peças

/** Endereço da página de uma carta na Lore (só personagens e masmorras têm). */
const rotaDaCarta = (c: CardDef | undefined): string | null =>
  !c || c.token ? null : c.type === 'character' ? `personagem/${c.id}` : c.type === 'dungeon' ? `lugar/${c.id}` : null;

/** Retrato: toque abre a página (ou a carta, se ela não tem página); segurar mostra a carta. */
function retrato(c: CardDef): string {
  const rota = rotaDaCarta(c);
  const acao = rota ? `data-pag="${rota}"` : `data-zoom="${c.id}"`;
  // as masmorras não têm recorte próprio em public/arte
  const img = c.type === 'dungeon' ? `<i style="${masmorra(c.id, true)}"></i>` : `<img data-src="${cardArt(c.id)}" alt="">`;
  return `<button class="wl" ${acao} data-zid="${c.id}" data-nome="${esc(semAcento(c.name))}" data-fac="${c.faction ?? ''} ${c.faction2 ?? ''}">${img}<b>${esc(c.name)}</b></button>`;
}

const fileira = (lista: CardDef[]) => `<div class="wls">${lista.map(retrato).join('')}</div>`;
const grade = (lista: CardDef[]) => `<div class="gente">${lista.map(retrato).join('')}</div>`;

/** Caminho de volta: Lore › Facção › Nome. O último não é link. */
function migalhas(partes: [string, string?][]): string {
  return `<nav class="migalhas" aria-label="Caminho"><button data-pag="">Lore</button>${partes
    .map(([nome, rota]) => (rota === undefined ? `<span>${esc(nome)}</span>` : `<button data-pag="${rota}">${esc(nome)}</button>`))
    .join('')}</nav>`;
}

function antesEDepois(lista: CardDef[], c: CardDef): string {
  const i = lista.findIndex((o) => o.id === c.id);
  const de = (k: number) => lista[(i + k + lista.length) % lista.length];
  const b = (o: CardDef, classe: string, texto: string) => `<button class="${classe}" data-pag="${rotaDaCarta(o)}">${texto}</button>`;
  return `<nav class="antprox">${b(de(-1), 'ant', `‹ ${esc(de(-1).name)}`)}${b(de(1), 'prox', `${esc(de(1).name)} ›`)}</nav>`;
}

// ------------------------------------------------------------------ personagem

function paginaPersonagem(c: CardDef): string {
  const l = ligacoes(c);
  const fac = FACOES.find((f) => f.k === c.faction);
  const classes = c.classes.filter((k) => k !== 'classless').map((k) => CLASS_NAMES[k]);
  const tags = [
    fac ? `<button class="tag ir" data-pag="faccao/${fac.k}"><img src="faccoes/${fac.emb}.webp" alt="">${esc(FACTION_NAMES[fac.k])}</button>` : '',
    ...classes.map((n) => `<span class="tag">${n}</span>`),
    `<span class="tag">Nível ${c.level}</span>`,
    c.warlord ? '<span class="tag">Warlord</span>' : '',
    c.unique ? '<span class="tag">Único</span>' : '',
    c.align ? `<span class="tag">${c.align === 'good' ? 'Bom' : 'Mau'}</span>` : '',
  ].join('');
  const atk = c.atk.map((a) => (a >= 0 ? `+${a}` : String(a))).join(' / ') || '—';
  const decks = DECKS.filter((d) => !isCustomDeck(d.key) && (d.warlord === c.id || d.cards.some(([id]) => id === c.id)));
  const povo = c.traits[0] && l.povo.every((o) => o.traits.includes(c.traits[0])) ? (TRAIT_PT[c.traits[0]] ?? c.traits[0]) : null;

  return pagina(
    { arte: bandeira(c.faction), titulo: esc(c.name), frase: esc(c.typeline), classe: 'lorepg' },
    migalhas([...(fac ? [[FACTION_NAMES[fac.k], `faccao/${fac.k}`] as [string, string]] : []), [c.name]]) +
      `<div class="ficha">
        <button class="ficha-art" data-zoom="${c.id}" data-zid="${c.id}" style="${portraitStyle(c.id)}" aria-label="Abrir a carta de ${esc(c.name)}"></button>
        <div class="ficha-txt">
          <div class="ficha-tags">${tags}</div>
          <div class="ficha-num"><div><b>${atk}</b><small>ATK</small></div><div><b>${c.ac}</b><small>CA</small></div><div><b>${c.hp}</b><small>PV</small></div><div><b>${c.skill}</b><small>Perícia</small></div></div>
          <p class="ficha-regra">${markKeywords(esc(c.text))}</p>
          <div class="kwbox" aria-live="polite"></div>
          <button class="btn-blue small" data-zoom="${c.id}">Abrir a carta</button>
          ${decks.length ? `<p class="ficha-decks">Nos decks prontos: ${decks.map((d) => `<button class="btn-gray small" data-deckview="${d.key}">${esc(d.name)}</button>`).join(' ')}</p>` : ''}
        </div>
      </div>` +
      (l.mesmoNome.length ? secao('Mesmo nome em outra carta', fileira(l.mesmoNome)) : '') +
      (l.casa && l.familia.length ? secao(`Casa ${l.casa}`, `${fileira(l.familia)}<button class="btn-gray small" data-pag="casa/${l.casa.toLowerCase()}">Ver a Casa ${l.casa}</button>`) : '') +
      (l.citam.length ? secao('Cartas que trazem o nome', fileira(l.citam)) : '') +
      (l.citadas.length ? secao('Cartas citadas no texto', fileira(l.citadas)) : '') +
      (l.feitas.length ? secao('Cartas feitas para este traço', fileira(l.feitas)) : '') +
      (l.povo.length ? secao(povo ? `Mais ${povo} na mesma facção` : 'Da mesma facção', fileira(l.povo)) : '') +
      antesEDepois(personagens(), c),
  );
}

// ------------------------------------------------------------------ lugar

const GRUPOS_DE_LUGAR: [string, (c: CardDef) => boolean][] = [
  ['As ilhas', (c) => c.name.startsWith('Isle of')],
  ['De Malrog', (c) => c.name.startsWith("Malrog's")],
];

function paginaLugar(c: CardDef): string {
  const grupo = GRUPOS_DE_LUGAR.find(([, f]) => f(c));
  return pagina(
    { arte: masmorra(c.id), titulo: esc(c.name), frase: `Masmorra · Nível de Desafio ${c.cr ?? 0}`, classe: 'lorepg suave' },
    migalhas([['Lugares', 'lugares'], [c.name]]) +
      `<div class="ficha">
        <button class="ficha-carta" data-zoom="${c.id}" data-zid="${c.id}" aria-label="Abrir a carta de ${esc(c.name)}"><img src="${cardImage(c.id)}" alt=""></button>
        <div class="ficha-txt">
          <div class="ficha-tags"><span class="tag">Masmorra</span><span class="tag">Desafio ${c.cr ?? 0}</span>${c.dcharges ? `<span class="tag">${c.dcharges} cargas</span>` : ''}</div>
          <p class="ficha-regra">${markKeywords(esc(c.text))}</p>
          <div class="kwbox" aria-live="polite"></div>
          <p class="nota">Ela fica na zona de masmorra, uma só por vez na mesa. Um Warlord a derrota gastando personagens prontos cujos níveis somem o Nível de Desafio.</p>
          <button class="btn-blue small" data-zoom="${c.id}">Abrir a carta</button>
        </div>
      </div>` +
      (grupo ? secao(grupo[0], fileira(lugares().filter((o) => o.id !== c.id && grupo[1](o)))) : '') +
      antesEDepois(lugares(), c),
  );
}

// ------------------------------------------------------------------ facção e Casa

function duasClasses(gente: CardDef[]): string {
  return (Object.keys(CLASS_NAMES) as Klass[])
    .filter((k) => k !== 'classless')
    .map((k) => [k, gente.filter((c) => c.classes.includes(k)).length] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k]) => CLASS_NAMES[k])
    .join(' e ');
}

const daFaccao = (k: Faction) => personagens().filter((c) => c.faction === k || c.faction2 === k);

function paginaFaccao(f: (typeof FACOES)[number]): string {
  const gente = daFaccao(f.k);
  const warlords = gente.filter((c) => c.warlord);
  const lider = CARDS[DESTAQUE[f.k] ?? ''];
  const casas = CASAS.filter((casa) => daCasa(casa).some((c) => c.faction === f.k || c.faction2 === f.k));
  return pagina(
    { arte: bandeira(f.k), titulo: esc(FACTION_NAMES[f.k]), frase: `${gente.length} personagens · ${duasClasses(gente)}`, classe: 'lorepg' },
    migalhas([[FACTION_NAMES[f.k]]]) +
      `<div class="facresumo" style="--c:${f.cor};--c2:${f.cor2}">
        <img src="faccoes/${f.emb}.webp" alt="">
        <p class="lema">${f.lema}</p>
        <p>${lider ? `À frente: <button class="link" data-pag="personagem/${lider.id}">${esc(lider.name)}</button>. ` : ''}${warlords.length} ${warlords.length === 1 ? 'Warlord' : 'Warlords'} e ${gente.length} personagens nas cartas.</p>
        <button class="btn-blue small" data-lore="fac:${f.k}">Ver as cartas da facção</button>
        <button class="btn-gray small" data-tab="packs">Pacotes</button>
      </div>` +
      (warlords.length ? secao('Warlords', fileira(warlords)) : '') +
      (casas.length ? secao('Casas', `<div class="casas-links">${casas.map((n) => `<button class="btn-gray small" data-pag="casa/${n.toLowerCase()}">Casa ${n}</button>`).join('')}</div>`) : '') +
      secao('Quem serve a esta facção', grade(gente)),
  );
}

function paginaCasa(casa: string): string {
  const gente = daCasa(casa);
  const faccoes = FACOES.filter((f) => gente.some((c) => c.faction === f.k || c.faction2 === f.k));
  return pagina(
    { arte: bandeira(faccoes[0]?.k), titulo: `Casa ${casa}`, frase: `${gente.length} personagens com o sobrenome ${casa}`, classe: 'lorepg' },
    migalhas([[`Casa ${casa}`]]) +
      `<div class="casas-links">${faccoes.map((f) => `<button class="tag ir" data-pag="faccao/${f.k}"><img src="faccoes/${f.emb}.webp" alt="">${esc(FACTION_NAMES[f.k])}</button>`).join('')}</div>` +
      grade(gente) +
      `<nav class="casas-links outras">${CASAS.filter((n) => n !== casa)
        .map((n) => `<button class="btn-gray small" data-pag="casa/${n.toLowerCase()}">Casa ${n}</button>`)
        .join('')}</nav>`,
  );
}

// ------------------------------------------------------------------ índices

function paginaPersonagens(): string {
  const gente = personagens();
  return pagina(
    { arte: arte('topo-lore'), titulo: 'Quem anda por Ártia', frase: `${gente.length} personagens, do recruta ao Warlord.`, classe: 'lorepg' },
    migalhas([['Personagens']]) +
      `<div class="lfiltro">
        <input class="lq" type="search" placeholder="Procurar pelo nome" aria-label="Procurar personagem pelo nome">
        <div class="seg"><button data-lfac="" class="on">Todas</button>${FACOES.map((f) => `<button data-lfac="${f.k}">${esc(FACTION_NAMES[f.k])}</button>`).join('')}</div>
        <small class="lcont" aria-live="polite">${gente.length} personagens</small>
      </div>` +
      grade(gente) +
      '<p class="vazio gvazio" hidden>Ninguém com esse nome.</p>',
  );
}

function paginaLugares(): string {
  const todos = lugares();
  return pagina(
    { arte: masmorra('DG09'), titulo: 'Lugares', frase: `As ${todos.length} masmorras que dividem a mesa.`, classe: 'lorepg suave' },
    migalhas([['Lugares']]) +
      `<div class="lugares">${todos
        .map((c) => `<button class="lugar" data-pag="lugar/${c.id}" data-zid="${c.id}"><span style="${masmorra(c.id)}"></span><b>${esc(c.name)}</b><small>Desafio ${c.cr ?? 0}</small></button>`)
        .join('')}</div>
      <button class="btn-gray small" data-lore="tipo:dungeon">Ver como cartas</button>`,
  );
}

// ------------------------------------------------------------------ a página de Ártia

/** Estantes da Lore. `alvo` é o que o quadro abre; sem alvo, o texto ainda está por escrever. */
const ESTANTES: { ic: Icone; nome: string; texto: string; fundo: () => string; alvo?: string }[] = [
  { ic: 'mapa', nome: 'Atlas', texto: 'O mapa das terras onde a guerra acontece.', fundo: () => `${arte('hero-inicio')};background-size:cover;background-position:50% 55%` },
  { ic: 'ampulheta', nome: 'Crônica', texto: 'O que aconteceu, e em que ordem.', fundo: () => portraitStyle('038') },
  { ic: 'pessoa', nome: 'Quem anda por Ártia', texto: 'Cada personagem, do recruta ao Warlord.', fundo: () => portraitStyle('154'), alvo: 'pag:personagens' },
  { ic: 'estandarte', nome: 'Grandes Casas', texto: 'Quem divide o mesmo sobrenome nas cartas.', fundo: () => portraitStyle('X260'), alvo: 'casas' },
  { ic: 'sol', nome: 'Panteão e Cosmos', texto: 'Deuses, luas e máquinas antigas.', fundo: () => portraitStyle('X288') },
  { ic: 'dragao', nome: 'Bestiário', texto: 'Os monstros que as cartas chamam para a mesa.', fundo: () => portraitStyle('125'), alvo: 'traco:Monster' },
  { ic: 'cristal', nome: 'Relíquias', texto: 'Itens únicos e épicos.', fundo: () => portraitStyle('350'), alvo: 'reliquias' },
  { ic: 'saga', nome: 'Sagas', texto: 'As grandes campanhas da guerra.', fundo: () => portraitStyle('006') },
  { ic: 'pena', nome: 'Os escribas discordam', texto: 'Versões diferentes do mesmo fato.', fundo: () => portraitStyle('X282') },
  { ic: 'teia', nome: 'A Teia', texto: 'Alianças, rivalidades e traições.', fundo: () => portraitStyle('VEX01') },
  { ic: 'brasao', nome: 'Heráldica', texto: 'Os símbolos das sete facções.', fundo: () => portraitStyle('A458'), alvo: 'faccoes' },
  { ic: 'masmorra', nome: 'Masmorras', texto: 'Os lugares que dividem a mesa.', fundo: () => masmorra('DG09'), alvo: 'pag:lugares' },
];

const acaoDaEstante = (alvo: string) => (alvo.startsWith('pag:') ? `data-pag="${alvo.slice(4)}"` : `data-lore="${alvo}"`);

let destaqueDoDia: CardDef | undefined;
const sorteia = <T,>(lista: T[]): T => lista[Math.floor(Math.random() * lista.length)];

function paginaAccordlands(): string {
  const cartas = catalogo();
  const faccoes = FACOES.map((f) => {
    const gente = daFaccao(f.k);
    const w = CARDS[DESTAQUE[f.k] ?? ''];
    return `<button class="fac" data-pag="faccao/${f.k}" style="--c:${f.cor};--c2:${f.cor2}">
      <span class="fac-art" style="${bandeira(f.k)}"></span>
      <img src="faccoes/${f.emb}.webp" alt="">
      <span><b>${esc(FACTION_NAMES[f.k])}</b><small>${gente.length} personagens · ${duasClasses(gente)}</small>${w ? `<small class="lider">${esc(w.name)}</small>` : ''}</span>
    </button>`;
  }).join('');

  const warlords = cartas.filter((c) => c.warlord);
  const primeiros = Object.values(DESTAQUE) as string[];
  const vitrine = [...primeiros.map((id) => CARDS[id]).filter(Boolean), ...warlords.filter((c) => !primeiros.includes(c.id))].slice(0, 14);

  // a mesma página em destaque enquanto o jogo está aberto, para o Voltar achar tudo no lugar
  destaqueDoDia ??= sorteia(cartas.filter((c) => c.type === 'character' && c.text));
  const folha = destaqueDoDia;

  return pagina(
    { arte: arte('topo-lore'), titulo: 'Ártia', frase: 'Facções, Warlords e o mundo por trás das cartas.' },
    '<p class="lore-intro">Um mundo velho, erguido sobre os restos de outros. Há magia e há máquina, e quase ninguém sabe dizer onde uma acaba e a outra começa: o povo usa as relíquias como pode, quase sempre do jeito errado.</p>' +
    secao('As potências da era', `<div class="facs">${faccoes}</div>`, 'sec-facs') +
      secao('Warlords desta era', `${fileira(vitrine)}<button class="btn-gray small" data-lore="tipo:warlord">Ver os ${warlords.length} Warlords</button>`) +
      secao(
        'As estantes',
        `<div class="estantes">${ESTANTES.map(
          (e) => `<button class="est ${e.alvo ? '' : 'soon'}" ${e.alvo ? acaoDaEstante(e.alvo) : 'disabled'}>
            <span class="est-art" style="${e.fundo()}"></span>
            <span class="est-txt">${icone(e.ic)}<b>${e.nome}</b><small>${e.texto}</small></span>
            ${e.alvo ? '' : '<em class="tag">Em breve</em>'}
          </button>`,
        ).join('')}</div>`,
      ) +
      secao(
        'Grandes Casas',
        CASAS.map((casa) => {
          const gente = daCasa(casa);
          return `<h3 class="casa"><button data-pag="casa/${casa.toLowerCase()}">${casa} ›</button> <small>${gente.length} personagens</small></h3>${fileira(gente)}`;
        }).join(''),
        'sec-casas',
      ) +
      secao(
        'Uma página das estantes',
        `<div class="folha">
          <button class="folha-art" data-pag="personagem/${folha.id}" data-zid="${folha.id}" style="${portraitStyle(folha.id)}" aria-label="${esc(folha.name)}"></button>
          <div><span class="tag">Personagem</span><h3>${esc(folha.name)}</h3><p class="tl">${esc(folha.typeline)}</p><p>${esc(folha.text)}</p><button class="btn-blue small" data-pag="personagem/${folha.id}">Ler a página</button></div>
        </div>
        <p class="nota">Os personagens e os lugares ainda são os das cartas de Warlord. Os contos oficiais daquela saga são da <a href="https://www.warlordsots.com/" target="_blank" rel="noopener">Kingswood Games</a>.</p>`,
      ),
  );
}

/** A tela pedida pelo endereço (o que vem depois de `#/lore/`). Endereço desconhecido cai na principal. */
export function paginaLore(resto: string[]): string {
  const [tipo, qual] = resto.map(decodeURIComponent);
  const c = qual ? CARDS[qual] : undefined;
  if (tipo === 'personagem' && c?.type === 'character' && !c.token) return paginaPersonagem(c);
  if (tipo === 'lugar' && c?.type === 'dungeon') return paginaLugar(c);
  const f = tipo === 'faccao' ? FACOES.find((x) => x.k === qual) : undefined;
  if (f) return paginaFaccao(f);
  const casa = tipo === 'casa' ? CASAS.find((x) => x.toLowerCase() === qual) : undefined;
  if (casa) return paginaCasa(casa);
  if (tipo === 'personagens') return paginaPersonagens();
  if (tipo === 'lugares') return paginaLugares();
  return paginaAccordlands();
}

/** Busca e facção no índice de personagens, e a explicação das palavras-chave numa ficha. */
export function ligarLore(root: HTMLElement): void {
  const ficha = root.querySelector<HTMLElement>('.ficha');
  if (ficha) bindKeywords(ficha);
  const busca = root.querySelector<HTMLInputElement>('.lq');
  if (!busca) return;
  let faccao = '';
  const filtrar = () => {
    const q = semAcento(busca.value.trim());
    let n = 0;
    root.querySelectorAll<HTMLElement>('.gente > .wl').forEach((b) => {
      b.hidden = !b.dataset.nome!.includes(q) || (!!faccao && !b.dataset.fac!.split(' ').includes(faccao));
      if (!b.hidden) n++;
    });
    root.querySelector('.lcont')!.textContent = `${n} ${n === 1 ? 'personagem' : 'personagens'}`;
    root.querySelector<HTMLElement>('.gvazio')!.hidden = n > 0;
  };
  busca.addEventListener('input', filtrar);
  root.querySelectorAll<HTMLElement>('[data-lfac]').forEach((b) =>
    b.addEventListener('click', () => {
      faccao = b.dataset.lfac!;
      root.querySelectorAll('[data-lfac]').forEach((x) => x.classList.toggle('on', x === b));
      filtrar();
    }),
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
