// Telas fora da partida, no formato de site: barra de navegação, uma página por assunto
// (início, decks, cartas, pacotes, eventos, taverna, regras, lore e conta), painel Jogar
// pela direita, mensagens e o livro com as regras. As páginas só de leitura estão em site.ts.

import { openCardZoom } from '../view/zoom.ts';
import type { Faction } from '../engine/cards.ts';
import { CARDS, CLASS_NAMES, DECKS, FACTION_NAMES, TRAIT_PT, deckByKey, cardImage, cardImageSmall, cardAllowed, checkDeck, isFaction, sharesFaction, armyCandidates, isCustomDeck, registerDeck, removeDeck } from '../engine/cards.ts';
import type { CardDef, DeckDef } from '../engine/cards.ts';
import { portraitBig, portraitStyle, setSleeve, PROTETORES, versoProprio } from '../view/assets.ts';
import { FACOES, PRECO_PACOTE, abrirPacote, imgFolio, pacoteHtml } from './boosters.ts';
import { sfx, duckMusic } from '../audio.ts';
import { PROVEDORES, testLLMConnection } from '../engine/llm/index.ts';
import { bindVolume, volumeHtml } from './volume.ts';
import { SO_NO_SITE, smallScreen } from '../net/online.ts';
import type { OnlineMode } from '../net/online.ts';
import { icone } from './icones.ts';
import { NIVEIS_DE_BOT, RODAPE, VIDEOS, arte, barra, bloco, esc, ligarCartas, ligarRegras, pagina, paginaCartas, paginaEventos, paginaJogar, paginaRegras, paginaTaverna, paginaTutorial, secao, subAbas } from './site.ts';
import type { FiltroCartas } from './site.ts';
import { filtroDaLore, ligarLore, paginaLore } from './lore.ts';
import { escreverLista, lerLista } from './lista.ts';

/** Nomes dos traços em português (o que não estiver aqui aparece como está na carta). */

/** Ampliar carta com o botão direito (computador) ou segurando o dedo (celular) em qualquer elemento com data-zid. */
function bindHoldZoom(root: HTMLElement, open: (id: string) => void): void {
  let timer = 0;
  let fired = false;
  let sx = 0;
  let sy = 0;
  const stop = () => {
    window.clearTimeout(timer);
    timer = 0;
  };
  // a mesma tela pode ter dois ligamentos (janela dentro da coleção): só o mais interno trata o evento
  const handled = (ev: Event): boolean => {
    const e = ev as Event & { _hz?: boolean };
    if (e._hz) return true;
    e._hz = true;
    return false;
  };
  root.addEventListener('contextmenu', (ev) => {
    const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-zid]');
    if (!t) return;
    ev.preventDefault();
    if (handled(ev)) return;
    if (fired) return;
    const touch = timer !== 0;
    stop();
    if (touch) fired = true;
    open(t.dataset.zid!);
  });
  root.addEventListener('pointerdown', (ev) => {
    fired = false;
    if (ev.pointerType === 'mouse') return;
    const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-zid]');
    if (!t || handled(ev)) return;
    sx = ev.clientX;
    sy = ev.clientY;
    stop();
    timer = window.setTimeout(() => {
      timer = 0;
      fired = true;
      open(t.dataset.zid!);
    }, 450);
  });
  root.addEventListener('pointermove', (ev) => {
    if (timer && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) stop();
  });
  root.addEventListener('pointerup', stop);
  root.addEventListener('pointercancel', stop);
  // o toque longo não conta como clique (não põe a carta no deck nem troca o exército)
  root.addEventListener(
    'click',
    (ev) => {
      if (!fired) return;
      fired = false;
      ev.stopPropagation();
      ev.preventDefault();
    },
    true,
  );
}

/** Imagens com data-src carregam quando chegam perto da área visível (o loading="lazy" falha em listas com rolagem no WebView). */
function loadNear(container: Element | null): void {
  if (!container) return;
  const imgs = [...container.querySelectorAll<HTMLImageElement>('img[data-src]')];
  const show = (i: HTMLImageElement) => {
    i.src = i.dataset.src!;
    i.removeAttribute('data-src');
  };
  if (!('IntersectionObserver' in window)) return imgs.forEach(show);
  const io = new IntersectionObserver(
    (es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      show(e.target as HTMLImageElement);
      io.unobserve(e.target);
    }),
    { root: container, rootMargin: '800px' },
  );
  imgs.forEach((i) => io.observe(i));
}

export type StartMode =
  | { kind: 'ai'; deck: string; oppDeck: string; level: 'facil' | 'normal' | 'avancado' | 'llm'; training?: boolean; ranked?: boolean; ghostName?: string }
  | { kind: 'ranked'; deck: string }
  | { kind: 'llm'; deck: string; oppDeck: string; provider: string; model: string }
  | { kind: 'host'; deck: string; mode?: OnlineMode }
  | { kind: 'join'; deck: string; code: string };

export interface Profile {
  name: string;
  deck: string;
  wins: number;
  losses: number;
  games: number;
  xp: number;
  gold: number;
  gems: number;
  recent: string[];
  packs: number;
  opened: number;
  claimed: string[];
  /** Pacotes comprados por facção (além dos `packs` grátis, que valem para qualquer facção). */
  packInv?: Record<string, number>;
  /** Capa de carta em uso (id do Warlord) e capas compradas. */
  sleeve?: string;
  sleeves?: string[];
  /** Cartas ganhas em boosters (as dos decks prontos já são suas). */
  owned?: string[];
  /** Cartas raras que já saíram em folio de um booster. */
  foils?: string[];
  llmProvider?: string;
  /** Última escolha do painel Jogar: deck do computador e dificuldade. */
  oppDeck?: string;
  aiLevel?: 'facil' | 'normal' | 'avancado' | 'llm';
  /** chave e modelo guardados por provedor: { gemini: '...', xai: '...' } */
  llmKeys?: Record<string, string>;
  llmModels?: Record<string, string>;
}

const SLEEVE_PRICE = 400;
const KEY = 'wl-profile';

export function loadProfile(): Profile {
  const base: Profile = { name: 'Jogador', deck: 'anoes', wins: 0, losses: 0, games: 0, xp: 0, gold: 1250, gems: 400, recent: ['anoes', 'nothrog'], packs: 3, opened: 0, claimed: [], llmProvider: 'nvidia', llmKeys: {}, llmModels: {} };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return base;
  }
}
export function saveProfile(p: Profile): void {
  localStorage.setItem(KEY, JSON.stringify(p));
  upsertRanking(p);
}

// Ranking local: cada nome de jogador usado neste aparelho entra na lista (não há servidor de contas).
const RKEY = 'wl-ranking';
export interface RankRow { name: string; wins: number; losses: number; games: number; xp: number; deck: string; t: number }
export function loadRanking(): RankRow[] {
  try {
    return JSON.parse(localStorage.getItem(RKEY) || '[]');
  } catch {
    return [];
  }
}
function upsertRanking(p: Profile): void {
  const all = loadRanking().filter((r) => r.name !== p.name);
  all.push({ name: p.name, wins: p.wins, losses: p.losses, games: p.games, xp: p.xp, deck: p.deck, t: Date.now() });
  localStorage.setItem(RKEY, JSON.stringify(all.slice(-50)));
}

// Decks montados pelo jogador ficam no aparelho (localStorage) e entram na lista ao abrir o jogo.
const DKEY = 'wl-decks';
/** O Terror from the Abyss deixou de ser Warlord: baralho salvo com ele passa a ser liderado pela Eldest Aboleth. */
function semTerrorWarlord(d: DeckDef): DeckDef {
  if (d.warlord !== 'TA01') return d;
  d.warlord = 'FEL15';
  d.army = d.army.map((r) => r.map((id) => (id === 'TA01' ? 'FEL15' : id)));
  if (!d.cards.some(([id]) => id === 'FEL15')) d.cards.push(['FEL15', 1]);
  return d;
}
export function loadMyDecks(): void {
  try {
    // cartas que saíram do jogo, nos baralhos salvos: Queen Yahia vira a Eldest Aboleth; a Thalaasa antiga vira a FEL13
    for (const d of JSON.parse((localStorage.getItem(DKEY) || '[]').replaceAll('"FEL14"', '"FEL15"').replaceAll('"X147"', '"FEL13"')) as DeckDef[]) if (semTerrorWarlord(d).cards.every(([id]) => CARDS[id])) registerDeck(d);
  } catch {
    /* lista corrompida: ignora */
  }
}
function saveMyDecks(): void {
  localStorage.setItem(DKEY, JSON.stringify(DECKS.filter((d) => isCustomDeck(d.key))));
}
loadMyDecks();

/** Nível de maestria a partir da experiência (demonstração). */
export const level = (xp: number) => 1 + Math.floor(xp / 400);
const xpIn = (xp: number) => xp % 400;

/** Endereço de cada tela (…/#/cartas, …/#/lore): o Voltar do navegador funciona e dá para guardar o link. */
const ROTAS: Record<string, string> = {
  home: '', decks: 'decks', collection: 'cartas', packs: 'pacotes', store: 'loja', events: 'eventos',
  inn: 'taverna', rules: 'regras', lore: 'lore', profile: 'conta', mastery: 'maestria', achievements: 'conquistas',
  play: 'jogar', tutorial: 'tutorial',
};
export function telaDoEndereco(): string {
  const r = location.hash.replace(/^#\/?/, '').split('/')[0];
  return Object.keys(ROTAS).find((k) => ROTAS[k] === r) ?? 'home';
}
const SUB_PACOTES: [string, string][] = [['packs', 'Abrir pacotes'], ['store', 'Loja']];
const SUB_CONTA: [string, string][] = [['profile', 'Perfil'], ['mastery', 'Maestria'], ['achievements', 'Conquistas']];
/** Texto do botão grande. */
const rotuloJogar = (detalhe: string) => `<span class="pbt">${icone('jogar')} Jogar</span><small>${esc(detalhe)}</small>`;

interface Quest {
  key: string;
  text: string;
  goal: number;
  value: (p: Profile) => number;
  reward: number;
}
const QUESTS: Quest[] = [
  { key: 'q1', text: 'Jogue 3 partidas', goal: 3, value: (p) => p.games, reward: 500 },
  { key: 'q2', text: 'Vença 2 partidas', goal: 2, value: (p) => p.wins, reward: 750 },
  { key: 'q3', text: 'Abra 1 booster', goal: 1, value: (p) => p.opened, reward: 100 },
];

const ACHIEVEMENTS: { key: string; cat: 'partidas' | 'colecao'; name: string; text: string; goal: number; value: (p: Profile) => number }[] = [
  { key: 'a1', cat: 'partidas', name: 'Primeiro sangue', text: 'Vença sua primeira partida.', goal: 1, value: (p) => p.wins },
  { key: 'a2', cat: 'partidas', name: 'Veterano', text: 'Jogue 10 partidas.', goal: 10, value: (p) => p.games },
  { key: 'a3', cat: 'partidas', name: 'Senhor da guerra', text: 'Vença 10 partidas.', goal: 10, value: (p) => p.wins },
  { key: 'a4', cat: 'colecao', name: 'Colecionador', text: 'Abra 5 boosters.', goal: 5, value: (p) => p.opened },
  { key: 'a5', cat: 'partidas', name: 'Mestre das forjas', text: 'Chegue ao nível 5 de maestria.', goal: 5, value: (p) => level(p.xp) },
];

export class Menus {
  root: HTMLElement;
  p: Profile;
  tab = 'home';
  onStart: ((m: StartMode) => void) | null = null;
  private slide = 0;
  private slideTimer = 0;
  private filtro: FiltroCartas = {};
  private achCat: 'todas' | 'partidas' | 'colecao' = 'todas';
  /** Formato escolhido na página Jogar. */
  private formato: OnlineMode = 'x2';

  constructor(root: HTMLElement) {
    this.root = root;
    this.p = loadProfile();
    setSleeve(this.p.sleeve ?? null);
    document.addEventListener('wl-rules', () => this.openBook());
    window.addEventListener('popstate', (ev) => {
      if (!this.root.classList.contains('on')) return;
      this.show(telaDoEndereco(), false);
      // na Lore, cada página volta na rolagem em que foi deixada
      if (this.tab === 'lore') this.root.querySelector('.screen')!.scrollTop = (ev.state as { y?: number } | null)?.y ?? 0;
    });
  }

  /** Fecha a janela de cima (modal, depois gaveta). Devolve se fechou alguma. */
  closeTop(): boolean {
    const video = this.root.querySelector<HTMLElement>('.howto .howclose');
    if (video) {
      video.click();
      return true;
    }
    const zoomed = this.root.querySelector<HTMLElement>('.cardzoom');
    if (zoomed) {
      zoomed.remove();
      return true;
    }
    for (const k of ['modal', 'drawer']) {
      const el = this.root.querySelector<HTMLElement>(`[data-k="${k}"].on`);
      if (!el) continue;
      const btn = el.querySelector<HTMLElement>(k === 'modal' ? '.mclose' : '.dx');
      if (btn) btn.click();
      else el.classList.remove('on');
      return true;
    }
    if (this.tab === 'lore' && this.root.classList.contains('on') && /^#\/?lore\/./.test(location.hash)) {
      // o Voltar do celular sai da página de um personagem para a anterior, não para o Início
      if ((history.state as { lore?: boolean } | null)?.lore) history.back();
      else this.irLore('');
      return true;
    }
    if (this.tab !== 'home' && this.root.classList.contains('on')) {
      this.show('home');
      return true;
    }
    return false;
  }

  /** Toda janela ganha um "‹ Voltar" no alto (o botão do celular chama closeTop pelo MainActivity). */
  private watchBack(): void {
    const modal = this.root.querySelector<HTMLElement>('[data-k="modal"]');
    if (!modal) return;
    const sync = () => {
      const box = modal.querySelector<HTMLElement>('.mbox');
      if (box && !box.querySelector(':scope > .mback')) {
        const b = document.createElement('button');
        b.className = 'mback';
        b.setAttribute('aria-label', 'Voltar');
        b.textContent = '‹ Voltar';
        b.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.closeTop();
        });
        box.prepend(b);
      }
    };
    new MutationObserver(sync).observe(modal, { childList: true });
  }

  save(): void {
    saveProfile(this.p);
  }

  /** Deck do computador guardado no perfil, ou aleatório. */
  private deckDoBot(): string {
    return this.p.oppDeck && DECKS.some((x) => x.key === this.p.oppDeck) ? this.p.oppDeck : 'random';
  }

  /** Sair de uma tela com vídeo tocando devolve o volume da música. */
  private calarVideos(): void {
    if ([...this.root.querySelectorAll('video')].some((v) => !v.paused)) duckMusic(1);
  }

  show(tab = this.tab, guardar = true): void {
    this.calarVideos();
    // redesenhar a mesma tela (resgatar, comprar, trocar deck) não volta a rolagem para o alto
    const rolagem = tab === this.tab ? (this.root.querySelector('.screen')?.scrollTop ?? 0) : 0;
    this.tab = tab;
    const rota = ROTAS[tab] ?? '';
    // o que vem depois da rota (…/#/regras/8.3) é da página: não apaga
    if (guardar && location.hash.replace(/^#\/?/, '').split('/')[0] !== rota) history.pushState(null, '', `#/${rota}`);
    this.root.classList.add('on');
    clearInterval(this.slideTimer);
    this.root.innerHTML = `${this.topbar()}<div class="screen s-${tab}">${this.screen(tab)}</div><div class="drawer" data-k="drawer"></div><div class="modal" data-k="modal"></div><button class="playbtn btn-orange playfloat" data-go="play">${rotuloJogar(deckByKey(this.p.deck).name)}</button>`;
    this.bindTop();
    this.bindScreen(tab);
    this.watchBack();
    this.root.querySelector('.screen')!.scrollTop = rolagem;
  }

  hide(): void {
    this.calarVideos();
    clearInterval(this.slideTimer);
    this.root.classList.remove('on');
    this.root.innerHTML = '';
  }

  private q<T extends HTMLElement = HTMLElement>(s: string): T {
    return this.root.querySelector<T>(s)!;
  }

  // ------------------------------------------------------------------ barra de cima

  private topbar(): string {
    const p = this.p;
    const avisos = QUESTS.filter((q) => q.value(p) >= q.goal && !p.claimed.includes(q.key)).length + (p.claimed.includes('boas-vindas') ? 0 : 1);
    return barra({ aba: this.tab, ouro: p.gold, gemas: p.gems, avisos, avatar: portraitStyle(deckByKey(p.deck).warlord) });
  }

  private bindTop(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        if (b.dataset.tab === 'collection') this.filtro = {};
        // a aba Lore, tocada de dentro de uma página dela, volta para o começo
        if (b.dataset.tab === 'lore' && this.tab === 'lore') this.irLore('');
        else this.show(b.dataset.tab);
      }),
    );
    this.root.querySelectorAll<HTMLButtonElement>('[data-top]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        const k = b.dataset.top;
        if (k === 'mail') this.openMail();
        else if (k === 'book') this.openBook();
        else this.openSettings();
      }),
    );
  }

  // ------------------------------------------------------------------ telas

  private screen(tab: string): string {
    switch (tab) {
      case 'home':
        return this.home();
      case 'profile':
        return this.profile();
      case 'decks':
        return this.decks();
      case 'packs':
        return this.packs();
      case 'store':
        return this.store();
      case 'mastery':
        return this.mastery();
      case 'achievements':
        return this.achievements();
      case 'collection':
        return paginaCartas(this.p.foils ?? [], this.filtro);
      case 'events':
        return paginaEventos(deckByKey(this.p.deck).name);
      case 'inn':
        return paginaTaverna();
      case 'rules':
        return paginaRegras();
      case 'lore':
        return paginaLore(location.hash.replace(/^#\/?/, '').split('/').slice(1));
      case 'play':
        return paginaJogar({
          deck: this.p.deck,
          opp: this.deckDoBot(),
          nivel: this.p.aiLevel ?? 'normal',
          formato: this.formato,
          soSite: this.formato !== 'x2' && smallScreen() ? SO_NO_SITE : null,
        });
      case 'tutorial':
        return paginaTutorial();
      default:
        return '';
    }
  }

  private home(): string {
    const p = this.p;
    const slides = [
      { art: '036', title: 'Como jogar', text: 'Vídeos rápidos, por tema, que ensinam a ler a carta e a jogar a primeira partida.', go: 'howto' },
      { art: 'TA01', title: 'Regras do Warlord', text: 'Fileiras, golpes de d20, itens e ações: o livro de regras em português.', go: 'book' },
      { art: 'X307', title: 'Serolia Calix', text: 'Warlord élfica, maga e clériga: no amanhecer os Elfos ferem à distância, e um Elfo sacrificado traz uma magia do deck para a mão.', go: 'card:X307' },
      { art: 'X309', title: 'Bhaine de Miscaris', text: 'A Warlord mercenária e paladina: ataca duas vezes por turno contra quem está a uma fileira.', go: 'card:X309' },
      { art: 'X312', title: 'Alto Sacerdote Nassiral', text: '“Cymphontis trará as outras legiões ao calcanhar.” Começa o jogo com um guerreiro Nothrog de nível 3 e cura ou fere com Medicina.', go: 'card:X312' },
      { art: 'X313', title: 'Master Assassin Cear', text: '“Meus pais serão vingados.” Golpe em personagem pronto: o alvo faz teste de medo ou fica gasto. Mais uma carta na mão.', go: 'card:X313' },
      { art: 'X315', title: 'Yavlo, o Feiticeiro em Chamas', text: '“Insanidade.” – Brymin. Magias de Fogo mais fortes e, depois de conjurar, ele se prepara de novo.', go: 'card:X315' },
      { art: 'X316', title: 'Niobe, Ninfa do Lago Encantado', text: '“Os deuses se agitam e nadam contra as amarras.” Defesa e Riposte para os Reinos Livres, que ela chama para o seu lado.', go: 'card:X316' },
      { art: '061', title: 'Lord Barrow de Logos', text: 'Uma nova versão do Lord Barrow chegou hoje: gaste um personagem para um golpe à distância; com mago, +5; com clérigo, quem morre é banido.', go: 'card:X296' },
      { art: 'X295', title: 'Annetta, a Líder da Festa', text: 'Os licantropos ganham Support: quem está ao lado deles ganha +2 de ATK, CA e perícia. Formas de Licantropo, Leonora, Leon e a matilha dos Yscar.', go: 'deck:annetta' },
      { art: 'X287', title: 'Nothrogs Feridos', text: "Fo'ttr'ak'ka: os Nothrogs feridos golpeiam uma fileira a mais e ganham +1 PV na hora de morrer.", go: 'deck:fottrakka' },
      { art: 'X288', title: 'Ginerva da Lua', text: 'Dois d20 guardados a cada turno: a vidente troca a rolagem de um golpe, seu ou do inimigo, pelo valor do dado.', go: 'deck:ginerva' },
      { art: 'novidade4p', title: '4 jogadores', text: 'Salas para quatro: em duplas (2x2) ou cada um por si. Precisa de tela grande, no computador.', go: 'play:friend' },
    ];
    const lv = level(p.xp);
    const botaoSlide = (go: string) => (go === 'book' ? 'Abrir o livro' : go === 'howto' ? 'Assistir aos vídeos' : go.startsWith('card:') ? 'Ver a carta' : go.startsWith('play') ? 'Jogar com amigos' : 'Ver o deck');
    const atalhos = `<div class="tiles atalhos">
      ${bloco({ ic: 'treino', titulo: 'Tutorial', texto: 'Treino passo a passo e dois vídeos', attr: 'data-tab="tutorial"' })}
      ${bloco({ ic: 'jogar', titulo: 'Contra o computador', texto: 'Quatro dificuldades, com qualquer deck', attr: 'data-go="play:ai"' })}
      ${bloco({ ic: 'amigos', titulo: 'Com um amigo', texto: 'Sala com código de 5 letras', attr: 'data-go="play:friend"' })}
      ${bloco({ ic: 'decks', titulo: 'Montar decks', texto: `${DECKS.filter((d) => !isCustomDeck(d.key)).length} decks prontos, e os que você criar`, attr: 'data-tab="decks"' })}
      ${bloco({ ic: 'cartas', titulo: 'Cartas', texto: `As ${Object.values(CARDS).filter((c) => !c.token).length} cartas do jogo, com filtros`, attr: 'data-go="collection"' })}
      ${bloco({ ic: 'eventos', titulo: 'Eventos e ligas', texto: 'Ranked, treino guiado e ranking', attr: 'data-tab="events"' })}
      ${bloco({ ic: 'pacotes', titulo: 'Pacotes', texto: 'Abra boosters das facções', attr: 'data-tab="packs"' })}
      ${bloco({ ic: 'regras', titulo: 'Regras', texto: 'Busque por palavra-chave ou carta', attr: 'data-tab="rules"' })}
      ${bloco({ ic: 'lore', titulo: 'Lore', texto: 'Facções, Warlords e as Accordlands', attr: 'data-tab="lore"' })}
    </div>`;
    const missoes = `<div class="quests">
      <div class="mastery-badge" title="Maestria">${icone('maestria')}<b>${lv}</b><div class="xpbar"><i style="width:${(xpIn(p.xp) / 400) * 100}%"></i></div><small>${xpIn(p.xp)}/400 XP</small></div>
      ${QUESTS.map((q) => {
        const v = Math.min(q.goal, q.value(p));
        const done = v >= q.goal;
        const claimed = p.claimed.includes(q.key);
        return `<button class="quest ${done ? 'done' : ''} ${claimed ? 'claimed' : ''}" data-quest="${q.key}"><div class="qring" style="--k:${v / q.goal}"><img src="marca/moeda.svg" alt=""><b class="qval">${q.reward}</b></div><small>${q.text}</small><em>${claimed ? 'Resgatado' : `${v}/${q.goal}`}</em></button>`;
      }).join('')}
      <div class="quest xp"><div class="qring" style="--k:${xpIn(p.xp) / 400}">${icone('estrela')}</div><small>Vitórias dão 100 XP</small><em>Nível ${lv}</em></div>
    </div>`;
    const novidades = `<div class="carousel">
      ${slides.map((s, i) => `<div class="slide ${i === this.slide ? 'on' : ''}" data-go="${s.go}"><div class="sart" style="background-image:url(carrossel/${s.art}.webp)"></div><div class="stext"><h2>${s.title}</h2><p>${s.text}</p><span class="scta">${botaoSlide(s.go)} ›</span></div></div>`).join('')}
      <button class="arrow l" data-sl="-1" aria-label="Anterior">‹</button><button class="arrow r" data-sl="1" aria-label="Próximo">›</button>
      <div class="dots">${slides.map((_, i) => `<i class="${i === this.slide ? 'on' : ''}"></i>`).join('')}</div>
    </div>`;
    return `<div class="pg">
      <section class="hero" style="${arte('hero-inicio')}">
        <div class="hero-txt">
          <img class="hero-logo" src="marca/logo.webp" alt="">
          <h1>Warlord Mesa</h1>
          <p>Um jogo de fãs, de graça, de Warlord: Saga of the Storm. Monte o seu exército e lute numa mesa em 3D.</p>
          <div class="hero-cta">
            <button class="btn-blue" data-go="play:friend">Jogar com amigo</button>
            <button class="btn-gray" data-go="collection">Ver as cartas</button>
            <button class="btn-gray" data-go="howto">▶ Como jogar</button>
          </div>
        </div>
      </section>
      <div class="pg-body">${secao('Comece por aqui', atalhos)}${secao('Missões e maestria', missoes)}${secao('Novidades', novidades)}</div>
      ${RODAPE}
    </div>`;
  }

  private paginaConta(aba: string, frase: string, corpo: string): string {
    return pagina({ arte: `${arte('hero-inicio')};background-position:50% 30%`, titulo: esc(this.p.name), frase, sub: subAbas(SUB_CONTA, aba) }, corpo);
  }

  private profile(): string {
    const p = this.p;
    const d = deckByKey(p.deck);
    const rate = p.games ? Math.round((p.wins / p.games) * 100) : 0;
    const total = Object.values(CARDS).filter((c) => !c.token).length;
    return this.paginaConta(
      'profile',
      `Nível ${level(p.xp)} · deck em uso: ${esc(d.name)}`,
      `<div class="prof">
        <div class="prof-left">
          <div class="prof-actions"><button class="btn-gray small" data-act="rename">Trocar nome</button><button class="btn-red small" data-act="logout">Sair / trocar de perfil</button></div>
          <div class="ranks">
            <div class="rank">${icone('maestria')}<b>Nível ${level(p.xp)}</b><small>Maestria</small></div>
            <div class="rank"><b>${p.wins}</b><small>Vitórias</small></div>
            <div class="rank"><b>${p.losses}</b><small>Derrotas</small></div>
            <div class="rank"><b>${rate}%</b><small>Aproveitamento</small></div>
          </div>
          <div class="coll-line"><b>Coleção</b><span>${total} de ${total} cartas</span><div class="xpbar"><i style="width:100%"></i></div></div>
          <h3>Avatar e deck em uso</h3>
          <div class="avatars">${DECKS.map((x) => `<button class="avatar ${x.key === p.deck ? 'on' : ''}" data-deck="${x.key}" style="${portraitStyle(x.warlord)}"><span>${esc(CARDS[x.warlord].name)}</span></button>`).join('')}</div>
        </div>
        <aside class="prof-card"><button data-zoom="${d.warlord}" data-zid="${d.warlord}" aria-label="${esc(CARDS[d.warlord].name)}"><img src="${cardImage(d.warlord)}" alt=""></button></aside>
      </div>`,
    );
  }

  private decks(): string {
    const meus = DECKS.filter((d) => isCustomDeck(d.key));
    const prontos = DECKS.filter((d) => !isCustomDeck(d.key));
    const caixa = (d: DeckDef) => `<button class="deckbox ${d.key === this.p.deck ? 'on' : ''}" data-deckview="${d.key}"><div class="dart" style="${portraitStyle(d.warlord)}"></div><b>${esc(d.name)}</b><small>${esc(d.subtitle)}</small></button>`;
    return pagina(
      { arte: arte('topo-decks'), titulo: 'Decks', frase: 'Toque num deck para ver as cartas, usar ou editar.' },
      `<div class="pg-tools"><button class="btn-gray" data-go="collection">Ver as cartas</button><button class="btn-gray" data-importar>Importar lista</button><button class="btn-blue" data-deckview="${this.p.deck}">Ver deck em uso</button></div>` +
        secao('Meus decks', `<div class="deckgrid"><button class="deckbox add" data-build="new"><b>+</b><small>Novo deck</small></button>${meus.map(caixa).join('')}</div>`) +
        secao(`Decks prontos (${prontos.length})`, `<div class="deckgrid">${prontos.map(caixa).join('')}</div>`),
    );
  }

  private packs(): string {
    const inv = this.p.packInv ?? {};
    return pagina(
      { arte: arte('topo-pacotes'), titulo: 'Pacotes', frase: '8 cartas de uma facção por pacote. O ouro é só do jogo: nada é pago de verdade.', sub: subAbas(SUB_PACOTES, 'packs') },
      `<div class="pkhead">Você tem <b>${this.p.packs}</b> pacote(s) grátis, que valem para qualquer facção. Pacote comprado: ${PRECO_PACOTE.toLocaleString('pt-BR')} de ouro.</div>
      <div class="pkshelf">${FACOES.map((f) => {
        const n = inv[f.k] ?? 0;
        const pode = n > 0 || this.p.packs > 0;
        return `<div class="pkitem"><div data-pack="${f.k}">${pacoteHtml(f)}</div><span class="own">${n} comprado(s)</span><button class="btn-orange small" data-pack="${f.k}" ${pode ? '' : 'disabled'}>Abrir</button><button class="btn-blue small" data-buy="pack:${f.k}"><img src="marca/moeda.svg" alt="" style="height:1.1em">${PRECO_PACOTE.toLocaleString('pt-BR')}</button></div>`;
      }).join('')}</div>`,
    );
  }

  private store(): string {
    const p = this.p;
    const owned = new Set(p.sleeves ?? []);
    const warlords = [...new Set(DECKS.map((d) => d.warlord))];
    return pagina(
      { arte: arte('topo-pacotes'), titulo: 'Loja', frase: 'Pacotes por ouro e capas de carta por cristais.', sub: subAbas(SUB_PACOTES, 'store') },
      `<div class="storebox">
      <h3>Pacotes de facção <small>(ouro)</small></h3>
      <div class="shelf2">${FACOES.map((f) => `<div class="offer2"><div class="mini">${pacoteHtml(f)}</div><b>${f.nome}</b><button class="btn-blue small" data-buy="pack:${f.k}"><img src="marca/moeda.svg" alt="">${PRECO_PACOTE.toLocaleString('pt-BR')}</button></div>`).join('')}</div>
      <h3>Capas de carta <small>(grátis)</small></h3>
      <p class="hint">A capa é o verso das suas cartas na mesa.</p>
      <div class="shelf2">${[{ id: 'none', nome: 'Padrão' }, ...PROTETORES]
        .map((v) => {
          const btn = (p.sleeve ?? 'none') === v.id ? '<button class="btn-gray small" disabled>Em uso</button>' : `<button class="btn-orange small" data-sleeve="${v.id}">Usar</button>`;
          return `<div class="offer2"><div class="oart verso-arte" style="background-image:url(${versoProprio(v.id === 'none' ? null : v.id)})"></div><b>${v.nome}</b>${btn}</div>`;
        })
        .join('')}</div>
      <h3>Capas de Warlord <small>(cristais)</small></h3>
      <p class="hint">O verso das suas cartas com o rosto do Warlord escolhido.</p>
      <div class="shelf2">${warlords
        .map((w) => {
          const btn = owned.has(w) ? (p.sleeve === w ? '<button class="btn-gray small" disabled>Em uso</button>' : `<button class="btn-orange small" data-sleeve="${w}">Usar</button>`) : `<button class="btn-blue small" data-buy="sleeve:${w}"><img src="marca/gema.svg" alt="">${SLEEVE_PRICE}</button>`;
          return `<div class="offer2"><div class="oart" style="${portraitStyle(w)}"></div><b>${esc(CARDS[w].name)}</b>${btn}</div>`;
        })
        .join('')}</div>
      <p class="demo-note">Ouro e cristais são só do jogo: nada aqui é pago de verdade.</p>
    </div>`,
    );
  }

  private mastery(): string {
    const lv = level(this.p.xp);
    const rewards = ['moeda', 'caixa', 'gema', 'moeda', 'livro', 'gema', 'moeda', 'caixa', 'gema', 'selo'];
    const premio = (r: string) => (r === 'moeda' || r === 'gema' ? `<img src="marca/${r}.svg" alt="">` : icone(r === 'caixa' ? 'pacotes' : r === 'livro' ? 'grimorio' : 'maestria'));
    return this.paginaConta(
      'mastery',
      `Maestria · nível ${lv}`,
      `<div class="track-head">${icone('maestria')}<div><h2>Maestria · nível ${lv}</h2><div class="xpbar wide"><i style="width:${(xpIn(this.p.xp) / 400) * 100}%"></i></div><small>${xpIn(this.p.xp)}/400 XP · vitória +100, derrota +25</small></div></div>
      <div class="track">${rewards.map((r, i) => `<div class="node ${i + 1 <= lv ? 'got' : ''}"><span>${i + 1}</span>${premio(r)}</div>`).join('')}</div>`,
    );
  }

  private achievements(): string {
    const p = this.p;
    const cats: [Menus['achCat'], string][] = [['todas', 'Todas'], ['partidas', 'Partidas'], ['colecao', 'Coleção']];
    return this.paginaConta(
      'achievements',
      'Cada conquista resgatada dá 100 cristais.',
      `<div class="ach-cats">${cats.map(([k, n]) => `<button data-achcat="${k}" class="${this.achCat === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="ach-list">${ACHIEVEMENTS.filter((a) => this.achCat === 'todas' || a.cat === this.achCat).map((a) => {
        const v = Math.min(a.goal, a.value(p));
        const done = v >= a.goal;
        const claimed = p.claimed.includes(a.key);
        return `<div class="ach ${done ? 'done' : ''}"><b>${a.name}</b><small>${a.text}</small><div class="xpbar"><i style="width:${(v / a.goal) * 100}%"></i></div><em>${v}/${a.goal}</em>${done && !claimed ? `<button class="btn-orange small" data-claim="${a.key}">Resgatar</button>` : claimed ? '<em class="ok">Resgatado</em>' : ''}</div>`;
      }).join('')}</div>`,
    );
  }

  private openHowTo(): void {
    const z = document.createElement('div');
    z.className = 'zoom on howto';
    z.innerHTML = `<div class="howbox"><button class="howclose" aria-label="Fechar">✕</button><h2>Conheça como jogar</h2><div class="howlist">${VIDEOS.map((v, i) => `<button class="howitem" data-v="${i}" ${v.file ? '' : 'disabled'}><b>${v.t}</b><small>${esc(v.d)}</small>${v.file ? '' : '<em>em breve</em>'}</button>`).join('')}</div><div class="howplayer"></div></div>`;
    const fechar = () => {
      z.querySelector('video')?.pause();
      duckMusic(1);
      z.remove();
    };
    z.addEventListener('click', (ev) => {
      if (ev.target === z) fechar();
    });
    z.querySelector('.howclose')!.addEventListener('click', fechar);
    z.querySelectorAll<HTMLElement>('.howitem').forEach((b) =>
      b.addEventListener('click', () => {
        const v = VIDEOS[Number(b.dataset.v)];
        z.querySelector<HTMLElement>('.howplayer')!.innerHTML = `<video src="${v.file}" controls autoplay playsinline></video>`;
        duckMusic(0.025);
      }),
    );
    this.root.appendChild(z);
  }

  private bindJogar(): void {
    const r = this.root;
    const marcar = (attr: string, el: HTMLElement) => r.querySelectorAll(`[${attr}]`).forEach((x) => x.classList.toggle('on', x === el));
    r.querySelectorAll<HTMLElement>('[data-jdeck]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        this.p.deck = b.dataset.jdeck!;
        this.save();
        this.show();
      }),
    );
    r.querySelectorAll<HTMLElement>('[data-jlv]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        this.p.aiLevel = b.dataset.jlv as Profile['aiLevel'];
        this.save();
        marcar('data-jlv', b);
      }),
    );
    r.querySelector<HTMLSelectElement>('.jg-opp')!.addEventListener('change', (ev) => {
      this.p.oppDeck = (ev.target as HTMLSelectElement).value;
      this.save();
    });
    r.querySelectorAll<HTMLElement>('[data-jfm]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        this.formato = b.dataset.jfm as OnlineMode;
        this.show();
      }),
    );
    r.querySelector('[data-jai]')!.addEventListener('click', () => this.go({ kind: 'ai', deck: this.p.deck, oppDeck: this.deckDoBot(), level: this.p.aiLevel ?? 'normal' }));
    r.querySelector('[data-jhost]')?.addEventListener('click', () => this.go({ kind: 'host', deck: this.p.deck, mode: this.formato }));
    r.querySelector('.jg-decks .pdeck.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    const campo = r.querySelector<HTMLInputElement>('.jg-amigos .code')!;
    const entrar = () => {
      const code = campo.value.trim().toUpperCase();
      if (code.length !== 5) campo.classList.add('bad');
      else this.go({ kind: 'join', deck: this.p.deck, code });
    };
    r.querySelector('[data-jjoin]')!.addEventListener('click', entrar);
    campo.addEventListener('input', () => campo.classList.remove('bad'));
    campo.addEventListener('keydown', (ev) => ev.key === 'Enter' && entrar());
  }

  private bindTutorial(): void {
    const videos = [...this.root.querySelectorAll('video')];
    for (const v of videos) {
      v.addEventListener('play', () => {
        videos.forEach((o) => o !== v && o.pause());
        duckMusic(0.025);
      });
      for (const fim of ['pause', 'ended']) v.addEventListener(fim, () => videos.every((o) => o.paused) && duckMusic(1));
    }
  }

  private bindScreen(tab: string): void {
    const r = this.root;
    r.querySelectorAll<HTMLElement>('[data-go]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        const g = b.dataset.go!;
        // O botão grande "Jogar": com o painel aberto ele inicia a partida escolhida. Antes, este clique
        // reabria o painel (zerando deck do computador e dificuldade) e só depois iniciava: saía sempre aleatório.
        if (g === 'play') {
          const d = this.q('[data-k="drawer"]');
          if (d.classList.contains('on') && d.classList.contains('play')) this.playNow?.();
          else this.openPlay('recent');
        }
        else if (g === 'play:ai') this.show('play');
        else if (g === 'play:friend') {
          this.show('play');
          this.q('.jg-amigos').scrollIntoView({ block: 'center' });
        }
        else if (g === 'home') this.show('home');
        else if (g === 'book') this.openBook();
        else if (g === 'howto') this.openHowTo();
        else if (g === 'collection') {
          this.filtro = {};
          this.show('collection');
        }
        else if (g.startsWith('deck:')) this.openDeck(g.slice(5));
        else if (g.startsWith('card:')) this.zoom(g.slice(5));
      }),
    );
    if (tab === 'play') this.bindJogar();
    if (tab === 'tutorial') this.bindTutorial();
    r.querySelectorAll<HTMLElement>('[data-sl]').forEach((b) =>
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.moveSlide(Number(b.dataset.sl));
      }),
    );
    if (tab === 'home') this.slideTimer = window.setInterval(() => this.moveSlide(1), 6000);
    r.querySelectorAll<HTMLElement>('[data-quest]').forEach((b) =>
      b.addEventListener('click', () => {
        const q = QUESTS.find((x) => x.key === b.dataset.quest)!;
        if (q.value(this.p) >= q.goal && !this.p.claimed.includes(q.key)) {
          this.p.claimed.push(q.key);
          this.p.gold += q.reward;
          this.save();
          sfx.win();
          this.show();
        }
      }),
    );
    r.querySelectorAll<HTMLElement>('[data-claim]').forEach((b) =>
      b.addEventListener('click', () => {
        this.p.claimed.push(b.dataset.claim!);
        this.p.gems += 100;
        this.save();
        sfx.win();
        this.show();
      }),
    );
    r.querySelectorAll<HTMLElement>('[data-deckview]').forEach((b) => b.addEventListener('click', () => this.openDeck(b.dataset.deckview!)));
    r.querySelectorAll<HTMLElement>('[data-build]').forEach((b) => b.addEventListener('click', () => this.openBuilder()));
    r.querySelector('[data-importar]')?.addEventListener('click', () => this.openImport());
    r.querySelectorAll<HTMLElement>('[data-deck]').forEach((b) =>
      b.addEventListener('click', () => {
        this.p.deck = b.dataset.deck!;
        this.save();
        this.show();
      }),
    );
    r.querySelectorAll<HTMLElement>('[data-zoom]').forEach((b) => b.addEventListener('click', () => this.zoom(b.dataset.zoom!)));
    if (!r.dataset.holdzoom) {
      r.dataset.holdzoom = '1';
      bindHoldZoom(r, (id) => this.zoom(id));
    }
    if (tab === 'collection') ligarCartas(r, this.filtro);
    if (tab === 'rules') ligarRegras(r, (id) => this.zoom(id));
    r.querySelectorAll<HTMLElement>('[data-ev]').forEach((b) => b.addEventListener('click', () => this.evento(b.dataset.ev!)));
    r.querySelectorAll<HTMLElement>('[data-pag]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        this.irLore(b.dataset.pag!);
      }),
    );
    if (tab === 'lore') {
      ligarLore(r);
      loadNear(r.querySelector('.screen'));
    }
    r.querySelectorAll<HTMLElement>('[data-lore]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        const alvo = b.dataset.lore!;
        // duas estantes são seções da própria página
        if (alvo === 'faccoes' || alvo === 'casas') r.querySelector(alvo === 'faccoes' ? '.sec-facs' : '.sec-casas')!.scrollIntoView({ behavior: 'smooth', block: alvo === 'casas' ? 'start' : 'nearest' });
        else {
          this.filtro = filtroDaLore(alvo);
          this.show('collection');
        }
      }),
    );
    r.querySelectorAll<HTMLElement>('[data-achcat]').forEach((b) =>
      b.addEventListener('click', () => {
        this.achCat = b.dataset.achcat as Menus['achCat'];
        this.show();
      }),
    );
    r.querySelectorAll<HTMLElement>('[data-act]').forEach((b) =>
      b.addEventListener('click', () => {
        const a = b.dataset.act;
        if (a === 'rename') this.rename();
        else if (a === 'logout') this.logout();
        else if (a === 'morepacks') {
          this.p.packs += 3;
          this.save();
          this.show();
        }
      }),
    );
    r.querySelectorAll<HTMLElement>('[data-pack]').forEach((b) => b.addEventListener('click', () => this.openPack(b.dataset.pack as Faction)));
    r.querySelectorAll<HTMLElement>('[data-buy]').forEach((b) => b.addEventListener('click', () => this.buy(b.dataset.buy!)));
    r.querySelectorAll<HTMLElement>('[data-sleeve]').forEach((b) => b.addEventListener('click', () => this.equipSleeve(b.dataset.sleeve!)));
  }

  /** Troca de página dentro da Lore (personagem, facção…); o Voltar do navegador refaz o caminho. */
  private irLore(pagina: string): void {
    // guarda a rolagem desta página para o Voltar cair no mesmo ponto
    history.replaceState({ ...history.state, y: this.root.querySelector('.screen')?.scrollTop ?? 0 }, '');
    history.pushState({ lore: true }, '', pagina ? `#/lore/${pagina}` : '#/lore');
    this.show('lore', false);
    this.root.querySelector('.screen')!.scrollTop = 0;
  }

  private moveSlide(d: number): void {
    const slides = this.root.querySelectorAll('.carousel .slide');
    if (!slides.length) return;
    this.slide = (this.slide + d + slides.length) % slides.length;
    slides.forEach((s, i) => s.classList.toggle('on', i === this.slide));
    this.root.querySelectorAll('.carousel .dots i').forEach((s, i) => s.classList.toggle('on', i === this.slide));
  }

  // ------------------------------------------------------------------ janelas

  modal(html: string, onClose?: () => void): HTMLElement {
    const m = this.q('[data-k="modal"]');
    m.innerHTML = `<div class="mbox">${html}<button class="btn-orange mclose">OK</button></div>`;
    m.classList.add('on');
    const close = () => {
      m.classList.remove('on');
      onClose?.();
    };
    m.querySelector('.mclose')!.addEventListener('click', close);
    m.addEventListener('click', (ev) => {
      if (ev.target === m) close();
    });
    return m;
  }

  zoom(id: string): void {
    openCardZoom(this.q('[data-k="modal"]').parentElement!, id);
  }

  openDeck(key: string): void {
    const d = deckByKey(key);
    const groups: [string, string][] = [
      ['character', 'Personagens'],
      ['item', 'Itens'],
      ['action', 'Ações'],
      ['dungeon', 'Dungeon'],
    ];
    const list = (t: string) => d.cards.filter(([id]) => CARDS[id].type === t).sort((a, b) => CARDS[a[0]].level - CARDS[b[0]].level);
    const count = (t: string) => list(t).reduce((s, [, n]) => s + n, 0);
    const total = d.cards.reduce((s, [, n]) => s + n, 0);
    const army = d.army.map((row, i) => `<div class="armyrow"><span>${i + 1}ª fileira</span>${row.map((id) => `<img src="${cardImageSmall(id)}" data-zoom="${id}" alt="">`).join('')}</div>`).join('');
    const m = this.q('[data-k="modal"]');
    m.innerHTML = `<div class="mbox deckview">
      <div class="dv-cards">${d.cards.map(([id, n]) => `<button class="dvcard" data-zoom="${id}"><img src="${cardImageSmall(id)}" alt=""><i>×${n}</i></button>`).join('')}</div>
      <aside class="dv-list">
        <img class="dvwl" src="${cardImage(d.warlord)}" data-zoom="${d.warlord}" alt="${esc(CARDS[d.warlord].name)}"><h2>${esc(d.name)}</h2><small>${total} cartas · Warlord: ${esc(CARDS[d.warlord].name)}</small>
        ${groups.map(([t, n]) => `<h4>${n} (${count(t)})</h4>${list(t).map(([id, k]) => `<button class="dvline" data-zoom="${id}"><em>${k}</em><span>${esc(CARDS[id].name)}</span><b>${CARDS[id].level}</b></button>`).join('')}`).join('')}
        <h4>Exército inicial</h4>${army}
        <div class="dv-btns"><button class="dvb dvb-use ${d.key === this.p.deck ? 'on' : ''}" data-use="${d.key}"><span>✔</span>${d.key === this.p.deck ? 'Deck escolhido' : 'Usar este deck'}</button><button class="dvb dvb-edit" data-edit="1"><span>✎</span>${isCustomDeck(d.key) ? 'Editar' : 'Copiar e editar'}</button><button class="dvb dvb-list" data-lista="1"><span>⧉</span>Copiar lista</button><button class="dvb dvb-close mclose"><span>✕</span>Fechar</button></div>
      </aside></div>`;
    m.classList.add('on');
    m.querySelector('.mclose')!.addEventListener('click', () => m.classList.remove('on'));
    m.querySelector<HTMLElement>('[data-edit]')!.addEventListener('click', () => {
      sfx.click();
      m.classList.remove('on');
      this.openBuilder(d);
    });
    m.querySelector<HTMLElement>('[data-lista]')!.addEventListener('click', () => {
      sfx.click();
      this.openLista(d);
    });
    m.querySelector<HTMLElement>('[data-use]')!.addEventListener('click', () => {
      this.p.deck = d.key;
      this.save();
      m.classList.remove('on');
      this.show();
    });
    m.querySelectorAll<HTMLElement>('[data-zoom]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.zoom!;
        openCardZoom(m, id);
      }),
    );
  }

  /** A lista do deck em texto, para copiar e mandar a alguém. */
  private openLista(d: DeckDef): void {
    const m = this.q('[data-k="modal"]');
    m.innerHTML = `<div class="mbox lista"><h3>${esc(d.name)}</h3><textarea readonly aria-label="Lista do deck">${esc(escreverLista(d))}</textarea>
      <div class="dv-btns"><button class="btn-orange" data-copiar>Copiar</button><button class="btn-gray mclose">Fechar</button></div></div>`;
    m.classList.add('on');
    m.querySelector('.mclose')!.addEventListener('click', () => m.classList.remove('on'));
    const caixa = m.querySelector('textarea')!;
    const botao = m.querySelector<HTMLElement>('[data-copiar]')!;
    botao.addEventListener('click', () => {
      caixa.select();
      // sem a permissão do navegador, a cópia antiga ainda funciona com o texto selecionado
      const antiga = () => (botao.textContent = document.execCommand('copy') ? 'Copiado ✓' : 'Selecione e copie');
      if (navigator.clipboard) navigator.clipboard.writeText(caixa.value).then(() => (botao.textContent = 'Copiado ✓'), antiga);
      else antiga();
    });
  }

  /** Cola uma lista e abre o montador com ela, para conferir e salvar. */
  private openImport(texto = ''): void {
    const m = this.q('[data-k="modal"]');
    m.innerHTML = `<div class="mbox lista"><h3>Importar lista</h3><p>Uma carta por linha, como “3 Dress” ou “3 Dress [030]”.</p>
      <textarea aria-label="Lista para importar" placeholder="# Nome do deck&#10;Warlord: ...&#10;3 ...">${esc(texto)}</textarea>
      <div class="avisos"></div>
      <div class="dv-btns"><button class="btn-orange" data-ler>Importar</button><button class="btn-gray mclose">Fechar</button></div></div>`;
    m.classList.add('on');
    m.querySelector('.mclose')!.addEventListener('click', () => m.classList.remove('on'));
    const avisos = m.querySelector<HTMLElement>('.avisos')!;
    let conferido = '';
    m.querySelector('[data-ler]')!.addEventListener('click', () => {
      const bruto = m.querySelector('textarea')!.value;
      const lida = lerLista(bruto);
      if (!lida.cartas.length) {
        avisos.innerHTML = '<p>Não reconheci nenhuma carta.</p>';
        return;
      }
      // o que ficou de fora é mostrado uma vez; o segundo toque segue assim mesmo
      if (lida.naoAchadas.length && conferido !== bruto) {
        conferido = bruto;
        avisos.innerHTML = `<p>Ficaram de fora (toque de novo em Importar para seguir sem elas):</p><ul>${lida.naoAchadas.slice(0, 8).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
        return;
      }
      m.classList.remove('on');
      const faccao = CARDS[lida.warlord]?.faction ?? 'chosen';
      this.openBuilder({ key: '', name: lida.nome || 'Deck importado', subtitle: 'Importado', faction: faccao, warlord: lida.warlord, cards: lida.cartas, army: [], color: '#888' });
    });
  }

  // ------------------------------------------------------------------ montar deck

  /** Cartas que o jogador pode usar nos seus decks: as dos decks prontos + as dos boosters (+ as do deck que ele já montou). */
  private ownedSet(extra: string[] = []): Set<string> {
    const s = new Set<string>(this.p.owned ?? []);
    for (const d of DECKS) {
      if (isCustomDeck(d.key)) continue;
      s.add(d.warlord);
      d.cards.forEach(([id]) => s.add(id));
      d.army.flat().forEach((id) => s.add(id));
    }
    // Toda carta e todo Warlord do jogo ficam liberados no montador, com ou sem deck pronto (decisão do usuário, 16/12/2026).
    for (const c of Object.values(CARDS)) if (!c.token) s.add(c.id);
    extra.forEach((id) => s.add(id));
    return s;
  }

  /** Montador: escolhe o Warlord (vem com a lista oficial dele), depois toca nas cartas para pôr e tirar. */
  openBuilder(base?: DeckDef): void {
    const m = this.q('[data-k="modal"]');
    if (!m.dataset.holdzoom) {
      m.dataset.holdzoom = '1';
      bindHoldZoom(m, (id) => {
        openCardZoom(m, id);
      });
    }
    if (!base) base = { key: '', name: 'Novo deck', subtitle: 'Montado por mim', faction: 'chosen', warlord: '', cards: [], army: [], color: '#888' };
    const editing = isCustomDeck(base.key);
    let wl = base.warlord;
    const counts = new Map<string, number>(base.cards.map(([id, n]) => [id, n]));
    let name = editing ? base.name : base.key ? `${base.name} (cópia)` : base.name;
    let filter = wl ? 'all' : 'warlord';
    // filtros do montador: facção (esquerda), nível (direita), classe e nome; visão em grade ou cartas grandes
    let fac = 'all';
    let lvl = 0;
    let cls = 'all';
    let trait = 'all';
    let q = '';
    let view: 'grid' | 'big' | 'list' = 'grid';
    // exército inicial escolhido à mão (toque na carta do exército para trocar); sem escolha, o jogo monta sozinho
    let armyPick: string[][] | null = base.army?.length ? base.army.map((r) => [...r]) : null;
    const FAC_SHORT: Record<string, string> = { forges: 'Anões', nothrog: 'Nothrog', deverenian: 'Deveren', mercenary: 'Mercenários', freekingdoms: 'Reinos Livres', elves: 'Elfos', chosen: 'The Chosen' };
    // os outros Warlords entram só para ver (filtro Warlords); não podem ir para o deck
    const own = this.ownedSet(base.cards.map(([id]) => id));
    const buildPool = () => Object.values(CARDS)
      .filter((c) => !c.token && own.has(c.id) && (cardAllowed(wl, c.id) || c.warlord))
      .sort((a, b) => ['character', 'item', 'action', 'dungeon'].indexOf(a.type) - ['character', 'item', 'action', 'dungeon'].indexOf(b.type) || a.level - b.level || a.name.localeCompare(b.name));
    let pool = buildPool();
    const list = (): [string, number][] => [...counts].filter(([, n]) => n > 0);
    const check = (c: [string, number][], pick: string[][] | null) => (wl ? checkDeck(wl, c, pick) : { errors: ['Escolha o Warlord do deck.'], army: null, total: c.reduce((a, [, n]) => a + n, 0) });
    /** Troca (ou tira, com id vazio) o Warlord: o exército fica, só sai quem deixou de ser permitido. */
    const setWl = (id: string) => {
      if (wl) counts.delete(wl);
      wl = id;
      if (id) counts.set(id, 1);
      for (const [cid] of [...counts]) if (!cardAllowed(wl, cid)) counts.delete(cid);
      armyPick = null;
      pool = buildPool();
      filter = id ? 'all' : 'warlord';
    };
    const render = () => {
      const cards = list();
      const chk = check(cards, armyPick);
      const byType = (t: string) => cards.filter(([id]) => CARDS[id].type === t).reduce((s, [, n]) => s + n, 0);
      const facs = [...new Set(pool.filter((c) => c.type === 'character').flatMap((c) => (c.faction2 ? [c.faction!, c.faction2] : [c.faction!])))].filter(Boolean);
      const levels = [...new Set(pool.filter((c) => c.type !== 'dungeon').map((c) => c.level))].sort((a, b) => a - b);
      const traits = [...new Set(pool.flatMap((c) => c.traits))].sort((a, b) => (TRAIT_PT[a] ?? a).localeCompare(TRAIT_PT[b] ?? b));
      const shown = (c: (typeof pool)[number]) =>
        (filter === 'warlord' ? !!c.warlord : (filter === 'all' || c.type === filter) && (!c.warlord || c.id === wl)) &&
        (trait === 'all' || c.traits.includes(trait)) &&
        (fac === 'all' || filter === 'item' || filter === 'action' || filter === 'dungeon' || (c.type === 'character' && isFaction(c, fac as Faction))) &&
        (!lvl || c.level === lvl) &&
        (cls === 'all' || c.classes.includes(cls as never)) &&
        (!q || c.name.toLowerCase().includes(q) || c.text.toLowerCase().includes(q));
      const visible = pool.filter(shown);
      const grid = visible
        .map((c) => {
          const n = counts.get(c.id) ?? 0;
          const max = c.warlord && c.id !== wl ? 0 : c.warlord || c.epic ? 1 : /any number of cards named|qualquer quantidade de cartas chamadas/i.test(c.text) ? 99 : 3;
          const off = !!wl && c.type === 'character' && !c.warlord && !sharesFaction(c, CARDS[wl]) && !isFaction(c, 'mercenary') && !(wl === 'X283' && c.classes.includes('cleric'));
          if (c.warlord && c.id !== wl && view === 'grid')
            return `<div class="bcard wlpick" data-zid="${c.id}" draggable="false"><button class="badd" data-setwl="${c.id}"><img data-src="${cardImage(c.id)}" alt="${esc(c.name)}"></button><small class="wlname">${esc(c.name)}</small></div>`;
          if (view === 'list') {
            const info = `${c.faction ? FACTION_NAMES[c.faction] : ''} · Nv ${c.level}${c.classes.length ? ' · ' + c.classes.map((k) => CLASS_NAMES[k as keyof typeof CLASS_NAMES] ?? k).join(', ') : ''}`;
            const ctl = c.warlord
              ? c.id !== wl ? `<button class="bplus wide" data-setwl="${c.id}">Usar</button>` : '<b>no deck</b>'
              : `<button class="bsub" data-sub="${c.id}" ${n ? '' : 'disabled'} aria-label="Tirar uma">−</button><b>${n}/${max}</b><button class="bplus" data-add="${c.id}" ${n >= max ? 'disabled' : ''} aria-label="Pôr uma">+</button>`;
            return `<div class="lrow ${n ? 'in' : ''}" data-zid="${c.id}"><img data-src="${cardImageSmall(c.id)}" alt=""><span class="lname"><b>${esc(c.name)}</b><small>${esc(info)}</small></span><span class="lctl">${ctl}</span></div>`;
          }
          if (view === 'big')
            return `<div class="bigc ${n ? 'in' : ''}"><button class="bzoom" data-zoomc="${c.id}" data-zid="${c.id}" aria-label="Ampliar ${esc(c.name)}"><img data-src="${cardImage(c.id)}" alt="${esc(c.name)}"></button>
            ${off ? '<span class="boff">outra facção</span>' : ''}
            <div class="bctl"><button class="bsub" data-sub="${c.id}" ${n && !c.warlord ? '' : 'disabled'} aria-label="Tirar uma">−</button><b>${n}/${max}</b><button class="bplus" data-add="${c.id}" ${n >= max ? 'disabled' : ''} aria-label="Pôr uma">+</button></div></div>`;
          return `<div class="bcard ${n ? 'in' : ''}" data-zid="${c.id}" draggable="true" data-drag="${c.id}"><button class="badd" data-add="${c.id}" ${n >= max ? 'disabled' : ''}><img data-src="${cardImageSmall(c.id)}" alt="${esc(c.name)}"></button>
            ${off ? '<span class="boff" title="Outra facção: entra atordoado (507.1.9)">outra facção</span>' : ''}
            ${n ? `<span class="bn">${n}</span>` : ''}
            <div class="bctl"><button class="bsub" data-sub="${c.id}" ${n && !c.warlord ? '' : 'disabled'} aria-label="Tirar uma">−</button><button class="bplus" data-add="${c.id}" ${n >= max ? 'disabled' : ''} aria-label="Pôr uma">+</button></div></div>`;
        })
        .join('');
      m.innerHTML = `<div class="mbox deckview bld view-${view}">
        <div class="bld-left">
          <div class="filters">${[
            ['all', 'Todas'],
            ['character', 'Personagens'],
            ['item', 'Itens'],
            ['action', 'Ações'],
            ['dungeon', 'Dungeon'],
            ['warlord', 'Warlords'],
          ]
            .map(([k, n]) => `<button data-f="${k}" class="${filter === k ? 'on' : ''}">${n}</button>`)
            .join('')}
            <input class="bsearch" type="search" placeholder="Nome ou texto" value="${esc(q)}" aria-label="Procurar carta">
            <select class="bcls" aria-label="Classe"><option value="all">Classe: todas</option>${Object.entries(CLASS_NAMES)
              .map(([k, n]) => `<option value="${k}" ${cls === k ? 'selected' : ''}>${n}</option>`)
              .join('')}</select>
            <select class="btrait" aria-label="Traço"><option value="all">Traço: todos</option>${traits
              .map((t) => `<option value="${esc(t)}" ${trait === t ? 'selected' : ''}>${esc(TRAIT_PT[t] ?? t)}</option>`)
              .join('')}</select>
            <small class="bqty">${visible.length} carta${visible.length === 1 ? '' : 's'}</small>
            <span class="bview"><button data-view="list" class="${view === 'list' ? 'on' : ''}" aria-label="Em linha">☰</button><button data-view="grid" class="${view === 'grid' ? 'on' : ''}" aria-label="Grade">▦</button><button data-view="big" class="${view === 'big' ? 'on' : ''}" aria-label="Cartas grandes">▭</button></span>
            ${view === 'big' ? `<b class="bchip ${chk.total >= 50 ? 'ok' : ''}">${chk.total}/50</b>` : ''}</div>
          <div class="bld-body">
            <nav class="bfac" aria-label="Facção"><button data-fac="all" class="${fac === 'all' ? 'on' : ''}">Todas</button>${facs
              .map((f) => `<button data-fac="${f}" class="${fac === f ? 'on' : ''}">${FAC_SHORT[f] ?? FACTION_NAMES[f as keyof typeof FACTION_NAMES] ?? f}</button>`)
              .join('')}</nav>
            <div class="dv-cards ${view === 'big' ? 'bbig' : view === 'list' ? 'blistv' : 'bgrid'}">${grid || '<p class="bempty">Nenhuma carta com esses filtros.</p>'}</div>
            <nav class="blvl" aria-label="Nível"><small>Nível</small><button data-lvl="0" class="${!lvl ? 'on' : ''}">Todos</button>${levels
              .map((l) => `<button data-lvl="${l}" class="${lvl === l ? 'on' : ''}">${l}</button>`)
              .join('')}</nav>
          </div>
        </div>
        <aside class="dv-list">
          <input class="bname" maxlength="28" value="${esc(name)}" aria-label="Nome do deck">
          ${wl ? `<div class="bwl"><small>Warlord: <b>${esc(CARDS[wl].name)}</b> · ${esc(FACTION_NAMES[CARDS[wl].faction!])}</small><button class="btn-gray bwlchg" data-chgwl>Trocar Warlord</button></div>` : '<div class="bwl need"><small>Escolha o Warlord: toque numa carta da lista (botão direito ou segurar amplia).</small></div>'}
          <div class="bcount ${chk.total >= 50 ? 'ok' : ''}"><b>${chk.total}</b>/50 cartas</div>
          <div class="btypes"><span>Personagens <b>${byType('character')}</b></span><span>Itens <b>${byType('item')}</b></span><span>Ações <b>${byType('action')}</b></span>${byType('dungeon') ? `<span>Dungeon <b>${byType('dungeon')}</b></span>` : ''}</div>
          <div class="blist" data-droplist>${(['character', 'item', 'action', 'dungeon'] as const)
            .map((t) => {
              const rows = cards.filter(([id]) => CARDS[id].type === t).sort(([a], [b]) => CARDS[a].level - CARDS[b].level || CARDS[a].name.localeCompare(CARDS[b].name));
              if (!rows.length) return '';
              return `<h5>${t === 'character' ? 'Personagens' : t === 'item' ? 'Itens' : t === 'dungeon' ? 'Dungeon' : 'Ações'} <b>${byType(t)}</b></h5>${rows
                .map(([id, n]) => {
                  const max = CARDS[id].warlord || CARDS[id].epic ? 1 : /any number of cards named|qualquer quantidade de cartas chamadas/i.test(CARDS[id].text) ? 99 : 3;
                  return `<div class="brow" data-zid="${id}" draggable="true" data-drag="${id}"><b>${n}×</b><em>${CARDS[id].level}</em><span>${esc(CARDS[id].name)}${CARDS[id].warlord ? ' <i>(Warlord)</i>' : ''}</span>${CARDS[id].warlord ? '<button data-chgwl aria-label="Tirar o Warlord">tirar</button>' : `<button data-sub="${id}" aria-label="Tirar uma">−</button><button data-add="${id}" ${n >= max ? 'disabled' : ''} aria-label="Pôr uma">+</button>`}</div>`;
                })
                .join('')}`;
            })
            .join('') || '<p class="bempty">Deck vazio: toque numa carta (ou arraste para cá).</p>'}</div>
          ${chk.errors.length ? `<ul class="berr">${chk.errors.slice(0, 5).map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : '<p class="bok">Deck válido pelas regras.</p>'}
          ${chk.army ? `<h4>Exército inicial <small>(toque para trocar)</small></h4>${chk.army.map((row, i) => `<div class="armyrow"><span>${i + 1}ª fileira</span>${row.map((id, k) => (i < 2 ? `<button class="armyslot" data-army="${i},${k}" data-zid="${id}" aria-label="Trocar ${esc(CARDS[id].name)}"><img src="${cardImageSmall(id)}" alt=""></button>` : `<img src="${cardImageSmall(id)}" data-zid="${id}" alt="">`)).join('')}</div>`).join('')}` : ''}
          <div class="dv-btns"><button class="btn-orange" data-save ${chk.errors.length ? 'disabled' : ''}>Salvar</button>${editing ? '<button class="btn-gray" data-del>Apagar</button>' : ''}<button class="btn-gray mclose">Cancelar</button></div>
        </aside></div>`;
      m.querySelector('.mclose')!.addEventListener('click', () => m.classList.remove('on'));
      m.querySelector<HTMLInputElement>('.bname')!.addEventListener('input', (ev) => (name = (ev.target as HTMLInputElement).value));
      m.querySelectorAll<HTMLElement>('[data-f]').forEach((b) =>
        b.addEventListener('click', () => {
          filter = b.dataset.f!;
          render();
        }),
      );
      const reFilter = () => {
        render();
        const g = m.querySelector('.dv-cards');
        if (g) g.scrollTop = g.scrollLeft = 0;
      };
      m.querySelectorAll<HTMLElement>('[data-fac]').forEach((b) => b.addEventListener('click', () => ((fac = b.dataset.fac!), reFilter())));
      m.querySelectorAll<HTMLElement>('[data-lvl]').forEach((b) => b.addEventListener('click', () => ((lvl = Number(b.dataset.lvl)), reFilter())));
      m.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.addEventListener('click', () => ((view = b.dataset.view as 'grid' | 'big' | 'list'), reFilter())));
      m.querySelector<HTMLSelectElement>('.bcls')!.addEventListener('change', (ev) => ((cls = (ev.target as HTMLSelectElement).value), reFilter()));
      m.querySelector<HTMLSelectElement>('.btrait')!.addEventListener('change', (ev) => ((trait = (ev.target as HTMLSelectElement).value), reFilter()));
      loadNear(m.querySelector('.bld .dv-cards'));
      const sIn = m.querySelector<HTMLInputElement>('.bsearch')!;
      sIn.addEventListener('input', () => {
        q = sIn.value.trim().toLowerCase();
        const pos = sIn.selectionStart;
        reFilter();
        const n = m.querySelector<HTMLInputElement>('.bsearch')!;
        n.focus();
        n.setSelectionRange(pos, pos);
      });
      const keepScroll = (f: () => void) => {
        const g0 = m.querySelector('.dv-cards')!;
        const y = g0.scrollTop;
        const x = g0.scrollLeft;
        const yl = m.querySelector('.blist')?.scrollTop ?? 0;
        f();
        render();
        const g1 = m.querySelector('.dv-cards')!;
        g1.scrollTop = y;
        g1.scrollLeft = x;
        const bl = m.querySelector('.blist');
        if (bl) bl.scrollTop = yl;
      };
      m.querySelectorAll<HTMLElement>('[data-army]').forEach((b) =>
        b.addEventListener('click', () => {
          const [r, k] = b.dataset.army!.split(',').map(Number);
          const cur = check(list(), armyPick).army;
          if (!cur) return;
          const cands = armyCandidates(wl, list(), r + 1);
          const pop = document.createElement('div');
          pop.className = 'armypop';
          pop.innerHTML = `<div class="apbox"><h4>${r + 1}ª fileira: quem entra no lugar de ${esc(CARDS[cur[r][k]].name)}?</h4><div class="aplist">${cands
            .map((id) => `<button data-pick="${id}" data-zid="${id}" class="${id === cur[r][k] ? 'on' : ''}"><img src="${cardImageSmall(id)}" alt=""><small>${esc(CARDS[id].name)}</small></button>`)
            .join('')}</div><small class="aphint">Segure o dedo (ou clique com o botão direito) numa carta para ler.</small><button class="btn-gray apclose">Fechar</button></div>`;
          pop.addEventListener('click', (ev) => {
            const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-pick]');
            if (t) {
              const next = cur.map((row) => [...row]);
              next[r][k] = t.dataset.pick!;
              const ok = check(list(), next);
              if (ok.army && ok.army[r][k] === t.dataset.pick) {
                armyPick = next;
                sfx.click();
                pop.remove();
                keepScroll(() => {});
              } else {
                t.classList.add('nao');
                t.title = 'Não há cópias suficientes no deck';
              }
              return;
            }
            if (ev.target === pop || (ev.target as HTMLElement).closest('.apclose')) pop.remove();
          });
          m.appendChild(pop);
        }),
      );
      m.querySelectorAll<HTMLElement>('[data-setwl]').forEach((b) =>
        b.addEventListener('click', () => {
          sfx.click();
          setWl(b.dataset.setwl!);
          render();
        }),
      );
      m.querySelectorAll<HTMLElement>('[data-chgwl]').forEach((b) =>
        b.addEventListener('click', () => {
          sfx.click();
          setWl('');
          render();
        }),
      );
      // arrastar: da grade para a lista (põe) e da lista para a grade (tira)
      m.querySelectorAll<HTMLElement>('[data-drag]').forEach((el) =>
        el.addEventListener('dragstart', (ev) => {
          ev.dataTransfer?.setData('text/plain', el.dataset.drag!);
          ev.dataTransfer?.setData('wl/from', el.classList.contains('brow') ? 'list' : 'grid');
        }),
      );
      const dropOn = (sel: string, from: string, act: (id: string) => void) => {
        const z = m.querySelector<HTMLElement>(sel);
        if (!z) return;
        z.addEventListener('dragover', (ev) => ev.preventDefault());
        z.addEventListener('drop', (ev) => {
          ev.preventDefault();
          const id = ev.dataTransfer?.getData('text/plain');
          if (id && ev.dataTransfer?.getData('wl/from') === from && CARDS[id]) keepScroll(() => act(id));
        });
      };
      dropOn('[data-droplist]', 'grid', (id) => {
        if (!CARDS[id].warlord) counts.set(id, Math.min(CARDS[id].epic ? 1 : 3, (counts.get(id) ?? 0) + 1));
      });
      dropOn('.bld-left .dv-cards', 'list', (id) => {
        if (!CARDS[id].warlord) counts.set(id, Math.max(0, (counts.get(id) ?? 0) - 1));
      });
      m.querySelectorAll<HTMLElement>('[data-add]').forEach((b) =>
        b.addEventListener('click', () => {
          sfx.click();
          keepScroll(() => counts.set(b.dataset.add!, (counts.get(b.dataset.add!) ?? 0) + 1));
        }),
      );
      m.querySelectorAll<HTMLElement>('[data-sub]').forEach((b) =>
        b.addEventListener('click', () => keepScroll(() => counts.set(b.dataset.sub!, Math.max(0, (counts.get(b.dataset.sub!) ?? 0) - 1)))),
      );
      m.querySelectorAll<HTMLElement>('[data-zoomc]').forEach((b) =>
        b.addEventListener('click', () => {
          const id = b.dataset.zoomc!;
          openCardZoom(m, id);
        }),
      );
      m.querySelector<HTMLElement>('[data-save]')?.addEventListener('click', () => {
        const c = list();
        const ok = check(c, armyPick);
        if (!wl || !ok.army || ok.errors.length) return;
        const d: DeckDef = {
          key: editing ? base.key : `meu-${Date.now().toString(36)}`,
          name: name.trim() || 'Meu deck',
          subtitle: `Montado por mim · ${FACTION_NAMES[CARDS[wl].faction!]}`,
          faction: CARDS[wl].faction!,
          warlord: wl,
          cards: c,
          army: ok.army,
          color: base.color,
        };
        registerDeck(d);
        saveMyDecks();
        this.p.deck = d.key;
        this.save();
        sfx.win();
        m.classList.remove('on');
        this.show('decks');
      });
      m.querySelector<HTMLElement>('[data-del]')?.addEventListener('click', () => {
        m.innerHTML = `<div class="mbox"><h3>Apagar "${esc(base.name)}"?</h3><p>O deck sai deste celular. Os decks oficiais continuam.</p>
          <div class="dv-btns"><button class="btn-orange" data-yes>Apagar</button><button class="btn-gray" data-no>Voltar</button></div></div>`;
        m.querySelector('[data-no]')!.addEventListener('click', render);
        m.querySelector('[data-yes]')!.addEventListener('click', () => {
          removeDeck(base.key);
          saveMyDecks();
          if (this.p.deck === base.key) this.p.deck = 'anoes';
          this.save();
          m.classList.remove('on');
          this.show('decks');
        });
      });
    };
    m.classList.add('on');
    render();
  }

  private openPack(k: Faction): void {
    const f = FACOES.find((x) => x.k === k);
    if (!f) return;
    const inv = (this.p.packInv ??= {});
    if ((inv[k] ?? 0) > 0) inv[k]--;
    else if (this.p.packs > 0) this.p.packs--;
    else {
      this.modal('<h3>Sem pacote</h3><p>Compre um pacote desta facção para abrir.</p>');
      return;
    }
    this.p.opened++;
    this.save();
    abrirPacote(this.root, f, (id) => this.zoom(id), () => this.show('packs'), (ids, foils) => {
      const o = new Set(this.p.owned ?? []);
      ids.forEach((id) => o.add(id));
      this.p.owned = [...o];
      this.p.foils = [...new Set([...(this.p.foils ?? []), ...foils])];
      this.save();
    });
  }

  private buy(what: string): void {
    const p = this.p;
    const [kind, id] = what.split(':');
    if (kind === 'pack') {
      if (p.gold < PRECO_PACOTE) return void this.modal('<h3>Ouro insuficiente</h3><p>Ganhe ouro nas missões do início.</p>');
      p.gold -= PRECO_PACOTE;
      const inv = (p.packInv ??= {});
      inv[id] = (inv[id] ?? 0) + 1;
    } else if (kind === 'sleeve') {
      if (p.gems < SLEEVE_PRICE) return void this.modal('<h3>Cristais insuficientes</h3><p>Resgate as recompensas das conquistas para ganhar cristais.</p>');
      p.gems -= SLEEVE_PRICE;
      (p.sleeves ??= []).push(id);
      p.sleeve = id;
      setSleeve(id);
    }
    sfx.win();
    this.save();
    this.show();
  }

  private equipSleeve(id: string): void {
    this.p.sleeve = id === 'none' ? undefined : id;
    setSleeve(this.p.sleeve ?? null);
    sfx.click();
    this.save();
    this.show();
  }

  private openRanking(): void {
    this.save(); // garante que o seu nome está na lista
    const rate = (r: RankRow) => (r.games ? r.wins / r.games : 0);
    const rows = loadRanking().sort((a, b) => b.wins - a.wins || rate(b) - rate(a) || b.xp - a.xp);
    const av = (k: string) => {
      try {
        return portraitStyle(deckByKey(k).warlord);
      } catch {
        return '';
      }
    };
    this.modal(`<div class="rankbox"><h3>Ranking</h3><div class="ranklist">${rows
      .map((r, i) => `<div class="rankrow ${r.name === this.p.name ? 'me' : ''}"><span class="pos">${i + 1}</span><div class="av" style="${av(r.deck)}"></div><span>${esc(r.name)}<br><small>Nível ${level(r.xp)}</small></span><small>${r.games} partidas · ${Math.round(rate(r) * 100)}%</small><b>${r.wins} V</b></div>`)
      .join('')}</div><small class="hint">Ranking deste aparelho: cada nome de jogador usado aqui entra na lista. Um ranking online precisa de um servidor de contas.</small></div>`);
  }

  private rename(): void {
    const m = this.modal(`<h3>Seu nome</h3><input class="nameinput" maxlength="16" value="${esc(this.p.name)}">`, () => {
      const v = m.querySelector<HTMLInputElement>('.nameinput')?.value.trim();
      if (v) {
        this.p.name = v;
        this.save();
      }
      this.show();
    });
    m.querySelector<HTMLInputElement>('.nameinput')!.focus();
  }

  /** Primeira abertura (sem perfil salvo): pergunta o nome. */
  askNameIfNew(): void {
    const raw = localStorage.getItem(KEY);
    if (raw !== null && !raw.includes('"__novo"')) return;
    const m = this.modal(`<h3>Bem-vindo! Qual é o seu nome?</h3><input class="nameinput" maxlength="16" placeholder="Seu nome" value=""><button class="btn-orange nok">Começar</button>`, () => {
      const v = m.querySelector<HTMLInputElement>('.nameinput')?.value.trim();
      if (v) this.p.name = v;
      this.save();
      this.show();
    });
    m.querySelector<HTMLButtonElement>('.nok')!.onclick = () => m.querySelector<HTMLElement>('.mclose')?.click();
    m.querySelector<HTMLInputElement>('.nameinput')!.focus();
  }

  /** Apaga o perfil salvo neste aparelho e recarrega (volta a pedir o nome). Não há login em servidor. */
  private logout(): void {
    const m = this.modal(`<h3>Sair / trocar de perfil</h3>
      <p>Isto apaga neste aparelho o nome, o avatar, o progresso, as moedas e os decks do perfil <b>${esc(this.p.name)}</b>. Não dá para desfazer.</p>
      <label><input type="checkbox" class="keepkeys" checked> Manter as chaves da IA com LLM</label>
      <button class="btn-red lgo">Apagar e sair</button> <button class="btn-gray lno">Cancelar</button>`);
    m.querySelector<HTMLButtonElement>('.lno')!.onclick = () => m.querySelector<HTMLElement>('.mclose')?.click();
    m.querySelector<HTMLButtonElement>('.lgo')!.onclick = () => {
      const keep = m.querySelector<HTMLInputElement>('.keepkeys')!.checked;
      const { llmProvider, llmKeys, llmModels } = this.p;
      localStorage.removeItem(KEY);
      if (keep) localStorage.setItem(KEY, JSON.stringify({ llmProvider, llmKeys, llmModels, __novo: true }));
      location.reload();
    };
  }

  private openSettings(): void {
    const p = this.p;
    const prov = this.p.llmProvider || 'nvidia';
    const keys = (this.p.llmKeys ??= {});
    const models = (this.p.llmModels ??= {});
    const m = this.modal(`<h3>Opções</h3>${volumeHtml()}
      <details class="llm-setup" open><summary>🤖 IA com LLM (4º oponente, precisa de internet)</summary>
        <small class="hint">Os 3 bots Fácil, Normal e Avançado já vêm no jogo e não usam internet. Esta é a quarta opção: um modelo de linguagem joga seguindo o manual de torneio. Se a chave falhar, a partida continua com o bot Avançado e o jogo avisa.</small>
        <div class="llm-grid">
          <div><label>Provedor</label><select class="llm-provider">${PROVEDORES.map((x) => `<option value="${x.key}" ${x.key === prov ? 'selected' : ''}>${x.nome}</option>`).join('')}</select></div>
          <div><label>Modelo</label><input class="llm-model" spellcheck="false"></div>
        </div>
        <label>Chave da API</label>
        <div class="llm-key-row"><input type="password" class="llm-apikey" placeholder="cole a chave aqui" autocomplete="off"><a class="btn-gray small llm-get" target="_blank" rel="noopener">Obter chave</a><button class="btn-blue small llm-test">Testar</button></div>
        <div class="llm-status" style="margin-top:4px;font-size:0.8em;min-height:1.2em;"></div>
      </details>
      <button class="btn-gray nm">Trocar nome</button>
      <button class="btn-red lo">Sair / trocar de perfil</button>
      <button class="btn-red rs">Zerar progresso</button>`);
    m.querySelector<HTMLButtonElement>('.lo')!.onclick = () => this.logout();
    bindVolume(m);
    m.querySelector<HTMLButtonElement>('.nm')!.onclick = () => this.rename();
    m.querySelector<HTMLButtonElement>('.rs')!.onclick = () => {
      if (!confirm('Zerar vitórias, experiência e missões deste aparelho?')) return;
      const name = this.p.name;
      localStorage.removeItem(KEY);
      this.p = loadProfile();
      this.p.name = name;
      this.save();
      this.show();
    };
    // IA com LLM: provedor, modelo e chave são guardados por provedor; "Testar" mostra se a chave foi aceita.
    const provSel = m.querySelector<HTMLSelectElement>('.llm-provider')!;
    const modelIn = m.querySelector<HTMLInputElement>('.llm-model')!;
    const keyIn = m.querySelector<HTMLInputElement>('.llm-apikey')!;
    const getA = m.querySelector<HTMLAnchorElement>('.llm-get')!;
    const status = m.querySelector<HTMLElement>('.llm-status')!;
    const info = () => PROVEDORES.find((x) => x.key === provSel.value) ?? PROVEDORES[0];
    const mostrar = () => {
      const i = info();
      modelIn.value = models[i.key] || i.modelo;
      modelIn.placeholder = i.modelo;
      keyIn.value = keys[i.key] || '';
      getA.href = i.url;
      status.textContent = keys[i.key] ? 'Chave salva. Toque em Testar para conferir.' : '';
      status.style.color = '';
    };
    provSel.onchange = () => {
      this.p.llmProvider = provSel.value;
      this.save();
      mostrar();
    };
    modelIn.onchange = () => {
      models[info().key] = modelIn.value.trim();
      this.save();
    };
    keyIn.onchange = () => {
      keys[info().key] = keyIn.value.trim();
      this.save();
      status.textContent = 'Chave salva. Toque em Testar para conferir.';
      status.style.color = '';
    };
    m.querySelector<HTMLButtonElement>('.llm-test')!.onclick = async () => {
      keys[info().key] = keyIn.value.trim();
      models[info().key] = modelIn.value.trim();
      this.save();
      status.style.color = '';
      status.textContent = '⏳ Testando a chave...';
      const r = await testLLMConnection(this.p, info().key, keyIn.value);
      status.textContent = r.ok ? `✅ Chave aceita: ${r.modelo} respondeu. A IA LLM está pronta.` : `❌ ${r.erro}. A IA LLM não vai funcionar; o jogo usa o bot Avançado no lugar.`;
      status.style.color = r.ok ? '#7dff9a' : '#ff7a5c';
    };
    mostrar();
  }

  private openMail(): void {
    const d = this.q('[data-k="drawer"]');
    const welcome = !this.p.claimed.includes('boas-vindas');
    d.innerHTML = `<div class="dhead"><h3>Mensagens</h3><button class="dx">✕</button></div>
      <button class="mailitem ${welcome ? 'new' : ''}" data-m="w"><b>Boas-vindas à mesa</b><small>Um presente para começar</small></button>
      <button class="mailitem" data-m="r"><b>Como jogar com o primo</b><small>Sala com código</small></button>`;
    d.classList.remove('play');
    d.classList.add('on');
    d.querySelector('.dx')!.addEventListener('click', () => d.classList.remove('on'));
    d.querySelector('[data-m="w"]')!.addEventListener('click', () => {
      d.classList.remove('on');
      if (welcome) {
        this.modal('<h3>Boas-vindas!</h3><p>Aqui estão 3 boosters de demonstração e 500 de ouro.</p>', () => {
          this.p.claimed.push('boas-vindas');
          this.p.packs += 3;
          this.p.gold += 500;
          this.save();
          this.show();
        });
      } else this.modal('<h3>Boas-vindas!</h3><p>Presente já resgatado.</p>');
    });
    d.querySelector('[data-m="r"]')!.addEventListener('click', () => {
      d.classList.remove('on');
      this.modal(
        '<h3>Jogar com o primo</h3><p>1. Os dois celulares precisam de internet.<br>2. Um abre <b>Jogar</b>, toca em <b>Criar sala</b> e lê o código de 5 letras.<br>3. O outro abre <b>Jogar</b>, digita o código e toca em <b>Entrar</b>.<br>A partida começa sozinha quando os dois estão na sala.</p>',
      );
    });
  }

  // ------------------------------------------------------------------ painel Jogar (abre pela direita)

  /** O que o botão grande "Jogar" faz enquanto o painel está aberto. */
  private playNow: (() => void) | null = null;

  openPlay(tab: 'events' | 'find' | 'recent', mode: 'ai' | 'friend' = 'ai', focused = false): void {
    const d = this.q('[data-k="drawer"]');
    d.classList.add('on', 'play');
    // Dificuldade e deck do computador ficam guardados: valem também nos atalhos "Jogar".
    let level = this.p.aiLevel ?? 'normal';
    let friendMode: OnlineMode = 'x2';
    let opp = this.p.oppDeck && DECKS.some((x) => x.key === this.p.oppDeck) ? this.p.oppDeck : 'random';
    const render = () => {
      const p = this.p;
      const deckTiles = DECKS.map((x) => `<button class="pdeck ${x.key === p.deck ? 'on' : ''}" data-pdeck="${x.key}"><div class="dart" style="${portraitStyle(x.warlord)}"></div><b>${esc(x.name)}</b></button>`).join('');
      let body = '';
      if (tab === 'recent') {
        body = `<div class="recent">${p.recent
          .slice(0, 3)
          .map((k, i) => {
            const x = deckByKey(k);
            return `<div class="rdeck ${i === 0 ? 'main' : ''}"><div class="dart" style="${portraitStyle(x.warlord)}"></div><div class="rinfo"><div><b>${esc(x.name)}</b><small>${esc(CARDS[x.warlord].name)} · contra o computador</small></div><button class="btn-orange" data-quick="${k}">Jogar</button></div></div>`;
          })
          .join('')}</div>`;
      } else if (tab === 'events') {
        body = `<div class="events">
          <button class="event" data-ev="ranked"><div class="eart" style="${portraitStyle('A854')}"></div><b>Ranked</b><small>Ache um jogador · vitória +50, derrota +20 de ouro</small></button>
          <button class="event" data-ev="train"><div class="eart" style="${portraitStyle('299')}"></div><b>Treino guiado</b><small>Aprenda jogando, passo a passo</small></button>
          <button class="event" data-ev="rank"><div class="eart" style="${portraitStyle('186')}"></div><b>Ranking local</b><small>Quem mais venceu neste aparelho</small></button>
          <button class="event" data-ev="mirror"><div class="eart" style="${portraitStyle('190')}"></div><b>Espelho</b><small>Seu deck contra ele mesmo</small></button></div>`;
      } else {
        body = `<div class="find">
          <div class="fdecks"><h4>Seu deck</h4><div class="pdecks">${deckTiles}</div></div>
          <div class="fmodes">
            ${focused ? `<h4>${mode === 'ai' ? 'Contra o computador' : 'Jogar com amigo'}</h4>` : `<div class="seg">${[
              ['ai', 'Computador'],
              ['friend', 'Com amigo'],
            ]
              .map(([k, n]) => `<button data-mode="${k}" class="${mode === k ? 'on' : ''}">${n}</button>`)
              .join('')}</div>`}
            ${
              mode === 'ai'
                ? `<h4>Dificuldade</h4><div class="seg">${NIVEIS_DE_BOT
                     .map(([k, n]) => `<button data-lv="${k}" class="${level === k ? 'on' : ''}">${n}</button>`)
                     .join('')}</div>
                   <h4>Deck do computador: <b>${opp === 'random' ? 'Aleatório (o melhor para o nível)' : esc(deckByKey(opp).name)}</b></h4>
                   <div class="pdecks opps"><button class="pdeck ${opp === 'random' ? 'on' : ''}" data-opp="random"><div class="dart sorteio">${icone('dado')}</div><b>Aleatório</b></button>${DECKS.map((x) => `<button class="pdeck ${x.key === opp ? 'on' : ''}" data-opp="${x.key}"><div class="dart" style="${portraitStyle(x.warlord)}"></div><b>${esc(x.name)}</b></button>`).join('')}</div>`
                : `<h4>Formato</h4><div class="seg">${(
                    [
                      ['x2', 'X2'],
                      ['x4', 'X4 · cada um por si'],
                      ['duo', '2x2 · duplas'],
                    ] as const
                  )
                    .map(([k, n]) => `<button data-fm="${k}" class="${friendMode === k ? 'on' : ''}">${n}</button>`)
                    .join('')}</div>
                   ${friendMode !== 'x2' && smallScreen() ? `<p class="soweb">${SO_NO_SITE}</p>` : `<button class="btn-blue wide" data-host="1">Criar sala${friendMode === 'x2' ? '' : ' para 4'}</button>`}
                   <div class="joinrow"><input class="code" maxlength="5" placeholder="CÓDIGO" autocapitalize="characters"><button class="btn-blue" data-join="1">Entrar</button></div>
                   <small class="hint">${friendMode === 'x2' ? 'Precisa de internet nos dois aparelhos.' : friendMode === 'duo' ? 'As duplas são sorteadas. O parceiro fica de frente para você.' : 'Vence o último Warlord de pé.'}</small>`
            }
          </div></div>`;
      }
      const scrolls = [...d.querySelectorAll<HTMLElement>('.pdecks')].map((e) => e.scrollTop);
      d.innerHTML = `<div class="phead"><nav>${(focused
        ? [[tab, tab === 'events' ? 'Eventos' : mode === 'ai' ? 'Contra o computador' : 'Jogar com amigo']]
        : [
            ['events', 'Eventos'],
            ['find', 'Buscar partida'],
            ['recent', 'Jogados recentemente'],
          ]
      )
        .map(([k, n]) => `<button data-ptab="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`)
        .join('')}</nav><button class="dx" aria-label="Fechar">✕</button></div>${body}`;
      d.querySelectorAll<HTMLElement>('.pdecks').forEach((e, i) => (e.scrollTop = scrolls[i] ?? 0));
      d.querySelector('.dx')!.addEventListener('click', () => {
        d.classList.remove('on', 'play');
        const big = this.root.querySelector<HTMLElement>('.playbtn');
        if (big) big.innerHTML = rotuloJogar(deckByKey(this.p.deck).name);
      });
      d.querySelectorAll<HTMLElement>('[data-ptab]').forEach((b) =>
        b.addEventListener('click', () => {
          tab = b.dataset.ptab as typeof tab;
          render();
        }),
      );
      d.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) =>
        b.addEventListener('click', () => {
          mode = b.dataset.mode as typeof mode;
          render();
        }),
      );
      d.querySelectorAll<HTMLElement>('[data-pdeck]').forEach((b) =>
        b.addEventListener('click', () => {
          this.p.deck = b.dataset.pdeck!;
          this.save();
          render();
        }),
      );
      d.querySelectorAll<HTMLElement>('[data-opp]').forEach((b) =>
        b.addEventListener('click', () => {
          opp = b.dataset.opp!;
          this.p.oppDeck = opp;
          this.save();
          render();
        }),
      );
      d.querySelectorAll<HTMLElement>('[data-lv]').forEach((b) =>
        b.addEventListener('click', () => {
          level = b.dataset.lv as typeof level;
          this.p.aiLevel = level;
          this.save();
          render();
        }),
      );
      d.querySelectorAll<HTMLElement>('[data-quick]').forEach((b) =>
        b.addEventListener('click', () => {
          const k = b.dataset.quick!;
          this.p.deck = k;
          this.go({ kind: 'ai', deck: k, oppDeck: opp, level });
        }),
      );
      d.querySelectorAll<HTMLElement>('[data-ev]').forEach((b) =>
        b.addEventListener('click', () => {
          this.evento(b.dataset.ev!);
        }),
      );
      d.querySelectorAll<HTMLElement>('[data-fm]').forEach((b) =>
        b.addEventListener('click', () => {
          friendMode = b.dataset.fm as OnlineMode;
          render();
        }),
      );
      d.querySelector('[data-host]')?.addEventListener('click', () => this.go({ kind: 'host', deck: this.p.deck, mode: friendMode }));
      d.querySelector('[data-join]')?.addEventListener('click', () => {
        const code = d.querySelector<HTMLInputElement>('.code')!.value.trim().toUpperCase();
        if (code.length !== 5) {
          d.querySelector<HTMLInputElement>('.code')!.classList.add('bad');
          return;
        }
        this.go({ kind: 'join', deck: this.p.deck, code });
      });
      const big = this.root.querySelector<HTMLElement>('.playbtn');
      if (big) {
        big.innerHTML = rotuloJogar(tab === 'find' && mode === 'ai' ? 'Contra o computador' : deckByKey(this.p.deck).name);
        this.playNow = () => this.go({ kind: 'ai', deck: this.p.deck, oppDeck: opp, level });
      }
    };
    render();
  }

  /** Modos dos "Sempre abertos": valem na página de Eventos e no painel Jogar. */
  private evento(ev: string): void {
    const deck = this.p.deck;
    if (ev === 'ranked') this.go({ kind: 'ranked', deck });
    else if (ev === 'train') this.go({ kind: 'ai', deck, oppDeck: deck === 'anoes' ? 'nothrog' : 'anoes', level: 'facil', training: true });
    else if (ev === 'rank') this.openRanking();
    else if (ev === 'mirror') this.go({ kind: 'ai', deck, oppDeck: deck, level: 'normal' });
  }

  private go(m: StartMode): void {
    sfx.click();
    this.p.recent = [m.deck, ...this.p.recent.filter((k) => k !== m.deck)].slice(0, 3);
    this.save();
    this.onStart?.(m);
  }

  /** Resultado da partida volta para o perfil (vitórias, XP, missões). */
  record(win: boolean | null, ranked = false): number {
    if (win === null) return 0;
    this.p.games++;
    let gold = 0;
    if (win) {
      this.p.wins++;
      this.p.xp += 100;
      gold = ranked ? 50 : 100;
    } else {
      this.p.losses++;
      this.p.xp += 25;
      gold = ranked ? 20 : 0;
    }
    this.p.gold += gold;
    this.save();
    return gold;
  }

  // ------------------------------------------------------------------ livro de regras

  openBook(): void {
    const m = this.root.classList.contains('on') ? this.q('[data-k="modal"]') : this.ensureFloatingModal();
    m.innerHTML = `<div class="mbox book">${RULES_HTML}<button class="btn-orange mclose">Fechar</button></div>`;
    m.classList.add('on');
    m.querySelector('.mclose')!.addEventListener('click', () => m.classList.remove('on'));
  }

  private ensureFloatingModal(): HTMLElement {
    let m = document.getElementById('book-float');
    if (!m) {
      m = document.createElement('div');
      m.id = 'book-float';
      m.className = 'modal';
      document.body.appendChild(m);
    }
    return m;
  }
}

const RULES_HTML = `
<h2>Como jogar Warlord</h2>
<p class="src">Resumo do guia rápido e das regras completas oficiais (Kingswood Games).</p>
<h3>Objetivo</h3>
<p>Matar o <b>Warlord</b> inimigo. Se o seu Warlord morrer, você perde.</p>
<h3>Os três tipos de carta</h3>
<ul>
<li><b>Personagem</b> (borda com ATK, CA e PV): entra na mesa e luta. O nível diz em qual fileira ele entra.</li>
<li><b>Item</b>: é equipado num personagem e fica atrás dele na mesa (arma, armadura, escudo, elmo...). Cada lugar do corpo só tem um item; equipar outro no mesmo lugar destrói o antigo.</li>
<li><b>Ação</b>: um personagem seu realiza o efeito e a carta vai para o descarte. Algumas são <b>Reações</b>: aparecem sozinhas na hora certa (por exemplo, quando um inimigo ataca).</li>
</ul>
<h3>A formação</h3>
<p>Cada jogador tem fileiras: a 1ª fica de frente para o inimigo. Uma fileira <b>não pode ter mais personagens que a da frente</b>. Se ficar ilegal (alguém morreu), os de trás caem para a frente: quem estava pronto fica gasto e quem estava gasto fica atordoado.</p>
<p>Começo: 3 personagens de nível 1 na 1ª fileira, 2 de nível 2 na 2ª e o Warlord na 3ª. Cada um compra 5 cartas.</p>
<h3>Estados</h3>
<p><b>Pronto</b> (em pé) pode agir. <b>Gasto</b> (inclinado) já agiu. <b>Atordoado</b> (inclinado para o outro lado) precisa de um turno para ficar gasto e outro para ficar pronto.</p>
<h3>O turno</h3>
<ol>
<li><b>Preparar:</b> gastos ficam prontos; atordoados ficam gastos.</li>
<li><b>Comprar:</b> a partir do 2º turno, você pode descartar quantas quiser; depois compra até ter 5 na mão.</li>
<li><b>Iniciativa:</b> cada um rola um d20; o maior começa (20 natural vence; empate rola de novo).</li>
<li><b>Ordens:</b> alternando, cada um dá uma ordem: jogar personagem, equipar item, usar ação ou habilidade, atacar ou manobrar. Quando os dois passam seguidos, acaba.</li>
<li><b>Fim do turno.</b></li>
</ol>
<section class="rule-hl">
<h3><span class="tag">NOVO</span>Masmorras (Dungeons)</h3>
<p>Masmorra é um <b>quarto tipo de carta</b>: ela não é personagem, item nem ação. Fica numa zona própria, a <b>zona de masmorra</b>, que é <b>dividida pelos dois jogadores</b>: só pode haver <b>uma masmorra em jogo</b> de cada vez e o efeito dela vale para os dois lados. No montador, o filtro <b>Dungeon</b> mostra todas; elas entram no deck como qualquer carta (até 3 cópias) e não contam na regra da metade.</p>
<ul>
<li><b>Pôr em jogo (Ordem):</b> se não houver masmorra em jogo, qualquer personagem seu pode pôr uma masmorra da sua mão na zona de masmorra. Toque na carta na mão e escolha <i>Pôr a masmorra em jogo</i>. Algumas pedem um custo: <b>Castle Loranth</b> gasta 12 níveis de Paladinos prontos e <b>Troll's Warren</b> gasta um Vidente pronto.</li>
<li><b>Nível de Desafio (ND):</b> número impresso que diz o quanto a masmorra é difícil de derrotar. Algumas masmorras têm <b>Cargas</b> e o ND muda com elas.</li>
<li><b>Derrotar (Ordem do Warlord):</b> todo Warlord pode <b>gastar personagens prontos do seu exército com níveis somados iguais ou maiores que o ND</b>. A masmorra é derrotada e <b>banida</b> (sai do jogo, não vai para o descarte). Toque no seu Warlord e escolha <i>derrotar</i>. Algumas dão um prêmio a quem derrotou.</li>
<li><b>Sair do jogo sem ser derrotada:</b> algumas se removem sozinhas (por exemplo, quando acabam as Cargas).</li>
<li><b>Amanhecer e Anoitecer:</b> as ilhas (<i>Isle of…</i>) têm dois efeitos. O <b>Amanhecer</b> vale se for o <b>primeiro turno</b> do jogo; o <b>Anoitecer</b> vale nos outros turnos. <b>The Bastion of Bascaron</b> faz todos os turnos contarem como o primeiro.</li>
<li><b>Na tela:</b> a masmorra em jogo aparece pequena à esquerda da mesa, com o ND e as Cargas. Toque nela para ver a carta grande.</li>
</ul>
<table>
<tr><th>Masmorra</th><th>ND</th><th>Cargas</th><th>Efeito</th></tr>
${Object.values(CARDS)
  .filter((c) => c.type === 'dungeon')
  .map((c) => `<tr><td><b>${c.name}</b></td><td>${c.cr ?? ''}</td><td>${c.dcharges ?? '—'}</td><td>${c.text}</td></tr>`)
  .join('')}
</table>
<p class="src">Regras 304, 408, 507.8, 507.9 e 602.13 das regras completas oficiais.</p>
</section>
<h3>Atacar</h3>
<p>O atacante fica gasto. <b>Corpo a corpo</b> alcança a distância 1 (1ª fileira contra 1ª fileira). <b>À distância</b> alcança exatamente a distância 2. Distância = fileira de um + fileira do outro − 1.</p>
<p>Role d20 + ATK. Se o total for <b>maior ou igual à CA</b> do alvo, acerta e causa 1 ferimento. 20 natural sempre acerta; 1 natural sempre erra. Vantagem: rola dois dados e fica com o maior. Quem tem ferimentos iguais ou maiores que os PV morre.</p>
<h3>Equipar e agir</h3>
<p>Para equipar: o personagem precisa ser da classe do item e ter <b>nível + número da fileira ≥ nível do item</b>.</p>
<p>Para usar uma ação: classe certa e <b>nível do personagem ≥ nível da ação</b>. Habilidades <i>Limitadas</i> só podem ser usadas uma vez por turno.</p>
<h3>Na tela</h3>
<ul>
<li>Toque na mão para abrir; toque numa carta para ver o que dá para fazer, ou arraste para a mesa.</li>
<li>Toque num personagem seu que brilha para atacar ou usar habilidade.</li>
<li>Segure qualquer carta para ver grande. Os itens ficam atrás de quem os usa; toque neles para ler.</li>
<li>O botão laranja passa a vez. A engrenagem tem som, regras e desistir.</li>
</ul>
<h3>Regras avançadas (novidades da V2 e de 2026)</h3>
<p class="src">Vêm das regras completas oficiais (versão 2.0.9) e das atualizações de 2025. Leia depois de aprender o básico. Algumas o jogo já aplica sozinho; outras só valem quando uma carta as usa.</p>
<ul>
<li><b>Tipos de personagem.</b> Alguns personagens têm um "tipo" na linha de título: <b>Warlord</b>, <b>Overlord</b>, <b>Dragon Lord</b>, <b>Daemonlord</b> ou <b>Medusan Lord</b>. São personagens normais, mas muitas cartas citam esses tipos. Antes eram "traços". Um personagem só pode ter dois tipos no máximo, e um deles precisa ser Warlord. Se alguém fosse Overlord e Dragon Lord ao mesmo tempo, vale só Dragon Lord. Medusan Lord vence os dois.</li>
<li><b>Medusan Lord é difícil de mexer.</b> Cartas do inimigo não podem atordoar, matar, mover ou banir um Medusan Lord. Os itens e ações marcados "Medusan" que ele usa também não podem ser destruídos, movidos nem cancelados pelo inimigo.</li>
<li><b>Nomes novos dos elementos.</b> Ação de <b>Água</b> agora é <b>Gelo</b> (Frost), <b>Terra</b> virou <b>Física</b> (Physical) e <b>Ar</b> virou <b>Raio</b> (Lightning). Se uma carta antiga fala "Água", leia "Gelo".</li>
<li><b>Tipo da ação e tipo do dano.</b> Uma ação pode ter um traço de elemento (Fogo, Gelo...). Isso é diferente do tipo de dano do golpe. Exemplo: um personagem de dano Físico que ataca faz uma ação de dano Físico, mas não uma ação Física. Já com uma Flame Blade, todas as ações dele que fazem golpe viram ações de Fogo.</li>
<li><b>Magia.</b> Toda carta de ação de Clérigo ou de Mago é uma <b>magia</b>. "Lançar" uma magia é realizar uma ação que é magia.</li>
<li><b>Antes do primeiro turno.</b> Cartas com efeito fixo para o começo do jogo valem antes do turno 1 (ninguém faz ações). Se os dois jogadores têm esse tipo de efeito, cada um rola um d20 (esse dado não pode ser alterado) e o maior resolve o seu primeiro; depois os dois se alternam.</li>
<li><b>Carta anexada ao inimigo.</b> Quem controla uma carta anexada ou equipada continua sendo o dono dela, mesmo que ela esteja num personagem do adversário (a não ser que a carta diga outra coisa).</li>
<li><b>"Enquanto uma ou mais cartas..."</b> Quando uma carta dá bônus "enquanto houver uma ou mais cópias dela", o bônus vale uma vez só, mesmo com três cópias.</li>
<li><b>Ler a ação inteira.</b> Os efeitos de uma ação acontecem na ordem em que estão escritos, e você precisa cumprir tudo o que for possível: não dá para parar no meio.</li>
<li><b>Formato Aliança.</b> Cada jogador comanda um exército de dois Warlords e baralho de 70 cartas. Todos os seus personagens passam a ter a facção dos seus Warlords iniciais durante o jogo todo (sem penalidade de lealdade), mas o baralho só pode ter personagens da facção de um dos Warlords.</li>
</ul>`;
