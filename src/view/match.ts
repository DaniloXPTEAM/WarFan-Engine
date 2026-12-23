// A partida na tela: liga a mesa 3D, os botões e avisos (HTML por cima) e as escolhas
// do jogador deste aparelho ao motor de regras.

import { CLASS_NAMES, FACTION_NAMES, cardArt, cardImage, cardImageSmall, deckByKey, type Faction } from '../engine/cards.ts';
import { GameOver, def } from '../engine/engine.ts';
import type { Engine } from '../engine/engine.ts';
import type { Answer, Fx, OrderOpt, Req, State, Unit } from '../engine/types.ts';
import { sfx, playMusic } from '../audio.ts';
import { bindVolume, diceColor, volumeHtml } from '../ui/volume.ts';
import { portraitStyle, cardBack, backVersion } from './assets.ts';

let backCache = '';
let backCacheDe = -1;
/** Verso da carta como imagem pequena, para mostrar a mão dos outros jogadores nas etiquetas. */
function backUrl(): string {
  const img = cardBack(false).image as HTMLCanvasElement;
  if (backCacheDe !== backVersion) {
    backCache = img.toDataURL('image/jpeg', 0.6);
    backCacheDe = backVersion;
  }
  return backCache;
}
import { bindKeywords, cardZoomHtml } from './zoom.ts';
import { Table } from './table.ts';
import { crOf } from '../engine/masmorras.ts';
import { NOME_PERICIA, TEXTO_PERICIA } from '../engine/heroi.ts';

type Pending = { req: Req; resolve: (a: Answer) => void; reject: (e: unknown) => void };

const PHASES: [string, string][] = [
  ['ready', 'Preparar'],
  ['draw', 'Comprar'],
  ['initiative', 'Iniciativa'],
  ['order', 'Ordens'],
  ['end', 'Fim'],
];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Emblemas de classe com símbolo escuro (o número do PV vai em branco). */


/** Arquivo do símbolo de cada facção em public/faccoes (vale para qualquer Warlord, inclusive deck montado). */
const EMBLEMA: Record<Faction, string> = { forges: '038', nothrog: '154', deverenian: '006', mercenary: '098', freekingdoms: '075', elves: '061', chosen: 'chosen' };

/** Carta que aparece ao lado, na ampliação: item equipado ou magia guardada. */
type ZoomMore = { id: string; note?: string };

export class Match {
  table: Table;
  root: HTMLElement;
  e!: Engine;
  me = 0;
  pending: Pending | null = null;
  sub: { kind: 'performer'; map: Map<number, number>; label: string } | null = null;
  dropX: number | null = null;
  concede = false;
  /** Vencedor imposto de fora (o outro aparelho desistiu ou caiu). */
  forced: number | null = null;
  over = false;
  onExit: (() => void) | null = null;
  onEmote: ((t: string) => void) | null = null;
  onConcede: (() => void) | null = null;
  /** Nome do adversário para os avisos ("Computador", nome do primo...). */
  oppLabel = 'Oponente';
  private down: { x: number; y: number; t: number; pick: ReturnType<Table['pick']>; long: number; moved: boolean } | null = null;
  private el: Record<string, HTMLElement> = {};

  constructor(canvas: HTMLCanvasElement, root: HTMLElement) {
    this.table = new Table(canvas);
    this.root = root;
    this.buildDom();
    canvas.addEventListener('pointerdown', (ev) => this.onDown(ev));
    canvas.addEventListener('pointermove', (ev) => this.onMove(ev));
    canvas.addEventListener('pointerup', (ev) => this.onUp(ev));
    canvas.addEventListener('pointercancel', () => this.cancelPress());
    canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
    window.addEventListener('wl-fundo', () => this.applyFundo());
    // site no computador: câmera livre (roda = zoom, botão direito = arrastar a mesa)
    if (!(window as unknown as { Capacitor?: unknown }).Capacitor && matchMedia('(pointer: fine)').matches) {
      this.bindFreeCam(canvas);
      this.bindPeek(canvas);
    }
  }

  /** No computador, o mouse parado sobre uma carta da mesa ou da mão mostra a carta grande ao lado. */
  private bindPeek(canvas: HTMLCanvasElement): void {
    let espera = 0;
    let vendo = '';
    const some = () => {
      clearTimeout(espera);
      vendo = '';
      this.el.peek.classList.remove('on');
    };
    canvas.addEventListener('pointermove', (ev) => {
      const ocupado = ev.buttons || this.table.dragging || ['zoom', 'sheet', 'umenu'].some((k) => this.el[k].classList.contains('on'));
      if (ev.pointerType !== 'mouse' || ocupado || !this.e) return some();
      const r = canvas.getBoundingClientRect();
      const x = ev.clientX - r.left;
      const pick = this.table.pick(x, ev.clientY - r.top);
      const id =
        pick.type === 'unit' ? this.e.unit(pick.uid!)?.id : pick.type === 'hand' ? this.table.hand.get(pick.uid!)?.id : pick.type === 'item' ? this.table.items.get(pick.uid!)?.id : undefined;
      if (!id) return some();
      const lado = x > r.width / 2 ? 'left' : 'right';
      if (vendo === id + lado) return;
      const aberta = this.el.peek.classList.contains('on');
      clearTimeout(espera);
      vendo = id + lado;
      // a primeira espera um instante; passando de uma carta para outra, troca na hora
      espera = window.setTimeout(
        () => {
          this.el.peek.innerHTML = `<img src="${cardImage(id)}" alt="">`;
          this.el.peek.className = `peek on ${lado}`;
        },
        aberta ? 0 : 250,
      );
    });
    for (const fim of ['pointerdown', 'pointerleave', 'wheel']) canvas.addEventListener(fim, some, { passive: true });
  }

  /** Câmera livre do site: roda do mouse, botão direito/meio, teclas e botões de enquadramento. */
  private bindFreeCam(canvas: HTMLCanvasElement): void {
    const t = this.table;
    t.camCtl.on = true;
    document.body.classList.add('desktop');
    canvas.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        const r = canvas.getBoundingClientRect();
        t.zoomAt(ev.clientX - r.left, ev.clientY - r.top, Math.exp(-ev.deltaY * 0.0015));
      },
      { passive: false },
    );
    let pan: { x: number; y: number; b: number; moved: boolean } | null = null;
    canvas.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 1 && ev.button !== 2) return;
      ev.preventDefault();
      pan = { x: ev.clientX, y: ev.clientY, b: ev.button, moved: false };
      canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!pan) return;
      const dx = ev.clientX - pan.x;
      const dy = ev.clientY - pan.y;
      if (!pan.moved && Math.hypot(dx, dy) < 4) return;
      pan.moved = true;
      t.panBy(dx, dy);
      pan.x = ev.clientX;
      pan.y = ev.clientY;
    });
    canvas.addEventListener('pointerup', (ev) => {
      if (!pan || ev.button !== pan.b) return;
      // clique do botão do meio sem arrastar: alterna entre a mesa toda e as linhas de frente
      if (pan.b === 1 && !pan.moved) t.focus(t.camCtl.tz > 1.05 ? 'tudo' : 'centro');
      pan = null;
    });
    window.addEventListener('keydown', (ev) => {
      if (!document.body.classList.contains('playing') || (ev.target as HTMLElement)?.closest?.('input,textarea')) return;
      const step = 70;
      const keys: Record<string, () => void> = {
        '1': () => t.focus('eu'),
        '2': () => t.focus('centro'),
        '3': () => t.focus('ele'),
        '0': () => t.focus('tudo'),
        ArrowLeft: () => t.panBy(step, 0),
        ArrowRight: () => t.panBy(-step, 0),
        ArrowUp: () => t.panBy(0, step),
        ArrowDown: () => t.panBy(0, -step),
        '+': () => t.zoomAt(t.w / 2, t.h / 2, 1.2),
        '=': () => t.zoomAt(t.w / 2, t.h / 2, 1.2),
        '-': () => t.zoomAt(t.w / 2, t.h / 2, 1 / 1.2),
      };
      const f = keys[ev.key];
      if (f) {
        ev.preventDefault();
        f();
      }
    });
    this.el.camctl.addEventListener('click', (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-cam]');
      if (b) t.focus(b.dataset.cam as 'eu' | 'ele' | 'centro' | 'tudo');
    });
  }

  // ------------------------------------------------------------------ montagem do HUD

  private buildDom(): void {
    this.root.innerHTML = `
      <div class="av opp" data-k="avOpp"><div class="portrait"></div><div class="life" data-k="lifeOpp" title="PV do Warlord"><img alt=""><b></b></div><div class="pname"></div></div>
      <div class="av me" data-k="avMe"><div class="portrait"></div><div class="life" data-k="lifeMe" title="PV do Warlord"><img alt=""><b></b></div><div class="pname"></div></div>
      <div class="cnt" data-k="cntMyDeck" style="left:13.5%;top:84%"></div>
      <div class="cnt" data-k="cntOppDeck" style="left:70%;top:24.5%"></div>
      <div class="cnt" data-k="cntMyDisc" style="left:88.5%;top:72%"></div>
      <div class="cnt" data-k="cntOppDisc" style="left:88.5%;top:41%"></div>
      <div class="phases" data-k="phases">${PHASES.map(([k, n]) => `<span data-ph="${k}" title="${n}"><i></i><em>${n}</em></span>`).join('')}</div>
      <button class="bigbtn" data-k="big" disabled>Aguarde</button>
      <div class="clock" data-k="clock"></div>
      <div class="turnlabel" data-k="turnlabel"></div>
      <div class="prompt" data-k="prompt"></div>
      <div class="panel" data-k="panel"></div>
      <div class="umenu" data-k="umenu"></div>
      <div class="floats" data-k="floats"></div>
      <div class="toast" data-k="toast"></div>
      <div class="banner" data-k="banner"></div>
      <button class="iconbtn gear" data-k="gear" aria-label="Opções">⚙</button>
      <button class="iconbtn logbtn" data-k="logbtn" aria-label="Histórico">☰</button>
      <div class="dzone" data-k="dzone"></div>
      <div class="sheet" data-k="sheet"></div>
      <div class="peek" data-k="peek"></div>
      <div class="zoom" data-k="zoom"></div>
      <div class="emotes" data-k="emotes">${['Olá!', 'Boa!', 'Sua vez.', 'Ops.', 'Bom jogo.'].map((t) => `<button>${t}</button>`).join('')}</div>
      <div class="bubble me" data-k="bubMe"></div>
      <div class="bubble opp" data-k="bubOpp"></div>
      <div class="camctl" data-k="camctl">
        <button data-cam="ele" title="Exército do oponente (tecla 3)">▲</button>
        <button data-cam="centro" title="Linhas de frente (tecla 2)">◆</button>
        <button data-cam="eu" title="Meu exército (tecla 1)">▼</button>
        <button data-cam="tudo" title="Mesa toda (tecla 0 ou clique na roda do mouse)">⤢</button>
      </div>
      <div class="endscreen" data-k="end"></div>`;
    this.root.querySelectorAll<HTMLElement>('[data-k]').forEach((n) => (this.el[n.dataset.k!] = n));
    this.el.big.addEventListener('click', () => this.onBig());
    this.el.dzone.addEventListener('click', (ev) => {
      const d = this.e?.s.dungeon;
      if (!d || (ev.target as HTMLElement).closest('.dhand')) return;
      this.zoomCard(d.id, `Nível de Desafio ${crOf(this.e)}${d.charges ? ` · ${d.charges} Carga${d.charges > 1 ? 's' : ''}` : ''}. Um Warlord seu pode derrotá-la gastando personagens prontos com níveis somados iguais ou maiores que o Nível de Desafio.`);
    });
    this.el.gear.addEventListener('click', () => this.openGear());
    this.el.logbtn.addEventListener('click', () => this.openLog());
    // zoom: deslizar troca entre a carta e os itens equipados; toque sem deslizar fecha
    this.el.zoom.addEventListener('pointerdown', (ev) => (this.zoomSwipe = { x: ev.clientX, moved: false }));
    this.el.zoom.addEventListener('pointerup', (ev) => {
      const sw = this.zoomSwipe;
      if (!sw) return;
      const dx = ev.clientX - sw.x;
      if (Math.abs(dx) > 40 && this.zoomPages.length > 1) {
        sw.moved = true;
        this.zoomGo(this.zoomAt + (dx < 0 ? 1 : -1));
      }
    });
    this.el.zoom.addEventListener('click', (ev) => {
      if (this.zoomSwipe?.moved) return void (this.zoomSwipe = null);
      this.el.zoom.classList.remove('on');
    });
    this.el.sheet.addEventListener('click', (ev) => {
      if (ev.target === this.el.sheet) this.el.sheet.classList.remove('on');
    });
    this.el.avMe.addEventListener('click', () => this.el.emotes.classList.toggle('on'));
    this.el.avOpp.addEventListener('click', () => {
      const w = this.e.units(this.top).find((u) => u.warlord);
      if (w) this.zoomUnit(w);
    });
    this.el.lifeOpp.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.el.avOpp.click();
    });
    this.el.lifeMe.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const w = this.e.units(this.me).find((u) => u.warlord);
      if (w) this.zoomUnit(w);
    });
    this.el.emotes.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        this.el.emotes.classList.remove('on');
        this.showEmote(this.me, b.textContent!);
        this.onEmote?.(b.textContent!);
      }),
    );
  }

  intro: Promise<void> | null = null;
  /** Personagem selecionado na mesa (o 2º toque abre a carta). */
  private selUnit: number | null = null;
  /** Personagem sendo arrastado para manobrar. */
  private unitDrag: number | null = null;
  /** Resposta automática para a próxima pergunta de opção (manobra arrastada). */
  private autoOption: RegExp | null = null;

  start(e: Engine, me: number): void {
    this.e = e;
    this.me = me;
    this.over = false;
    this.concede = false;
    this.forced = null;
    this.pending = null;
    this.sub = null;
    this.table.clearAll();
    this.table.e = e;
    this.table.me = me;
    this.table.resize();
    this.el.end.classList.remove('on');
    this.el.peek.classList.remove('on'); // a prévia da partida anterior não fica na tela
    const pm = e.s.players[me];
    const po = e.s.players[this.top];
    const wm = this.warlordId(me);
    const wo = this.warlordId(this.top);
    this.el.avMe.querySelector<HTMLElement>('.portrait')!.setAttribute('style', portraitStyle(wm));
    this.el.avOpp.querySelector<HTMLElement>('.portrait')!.setAttribute('style', portraitStyle(wo));
    this.el.avMe.querySelector('.pname')!.textContent = pm.name;
    this.el.avOpp.querySelector('.pname')!.textContent = po.name;
    this.applyFundo();
    // PV do Warlord na mesma gota de sangue das cartas (em cima e embaixo)
    for (const k of ['lifeMe', 'lifeOpp']) this.el[k].querySelector('img')!.setAttribute('src', 'marca/gota.png');
    this.table.sync();
    // site: começa com a mesa inteira, para nenhuma fileira ficar cortada (◆ ou a tecla 2 aproximam as linhas de frente)
    const c = this.table.camCtl;
    if (c.on) {
      this.table.focus('tudo');
      c.zoom = c.tz;
      c.x = c.tx;
      c.y = c.ty;
    }
    this.refreshHud();
    // abertura: baralhos se formam e a formação se monta; o motor espera terminar
    this.intro = this.table.intro();
  }

  /** Opção "Fundo do Warlord": cada metade da mesa com a arte do Warlord de quem está ali. */
  applyFundo(): void {
    if (!this.e) return;
    const on = localStorage.getItem('wl-fundo') === 'warlord';
    this.table.setSplitBg(on ? this.warlordId(this.me) : null, on ? this.warlordId(this.top) : null);
  }

  /** Quem está de frente na tela (o outro jogador no X2; o assento da frente no X4). */
  get top(): number {
    const n = this.e.s.players.length;
    return n === 2 ? 1 - this.me : (this.me + 2) % n;
  }

  /** Como chamar outro jogador nos avisos. */
  label(p: number): string {
    return this.e.s.players.length === 2 ? this.oppLabel : this.e.s.players[p].name;
  }

  private winnerIsMine(w: number): boolean {
    return w >= 0 && this.e.team(w) === this.e.team(this.me);
  }

  /** 3 ou 4 jogadores: um retrato com nome e PV em cada canto da tela (borda verde = aliado, vermelha = inimigo). */
  private refreshSides(): void {
    let box = document.querySelector<HTMLElement>('.sides');
    const s = this.e.s;
    const four = s.players.length > 2;
    document.body.classList.toggle('seats4', four);
    if (!four) {
      const cc = this.el.camctl;
      if (cc.dataset.p4) {
        cc.innerHTML = cc.dataset.orig ?? cc.innerHTML;
        delete cc.dataset.p4;
      }
      return void box?.remove();
    }
    if (!box) {
      box = document.createElement('div');
      box.className = 'sides';
      this.el.avOpp.parentElement!.appendChild(box);
    }
    const n = s.players.length;
    const duo = new Set(s.players.map((_, i) => this.e.team(i))).size < n;
    const tag = (p: number) => (p === this.me ? 'eu' : duo && this.e.team(p) === this.e.team(this.me) ? 'aliado' : 'inimigo');
    const nome = { eu: 'você', aliado: 'aliado', inimigo: 'inimigo' } as const;
    const back = backUrl();
    const html = (
      [
        ['bl', 'me', this.me, 'eu'],
        ['tl', 'opp', (this.me + 1) % n, 'esquerda'],
        ['tr', 'opp', this.top, 'ele'],
        ['br', 'me', (this.me + 3) % n, 'direita'],
      ] as const
    )
      .map(([pos, lado, p, cam]) => {
        const pl = s.players[p];
        const w = this.e.units(p).find((u) => u.warlord);
        const hp = w ? Math.max(0, this.e.hp(w) - w.wounds) : 0;
        const t = tag(p);
        const vez = s.active === p && s.phase === 'order';
        const mao = pl.handCount ?? pl.hand.length;
        const cartas = p === this.me ? '' : `<span class="hm">${`<i style="background-image:url(${back})"></i>`.repeat(Math.min(mao, 14))}</span>`;
        return `<div class="av p4 ${lado} ${pos} ${t} ${pl.out ? 'out' : ''} ${vez ? 'vez' : ''}" data-look="${cam}"><div class="portrait" style="${portraitStyle(this.warlordId(p))}"></div><div class="life ${hp <= 1 ? 'low' : ''}"><img src="marca/gota.png" alt=""><b>${hp}</b></div><div class="pname"><b>${esc(pl.name)}</b><small>${pl.out ? 'fora da partida' : `${nome[t]} · mão ${mao}`}</small>${pl.out ? '' : cartas}</div></div>`;
      })
      .join('') + '<button class="seat all" data-look="tudo"><b>Mesa toda</b></button>';
    // botões da câmera: um por jogador (você é o padrão), linhas de frente e mesa toda
    const cb = (cam: string, p: number) => `<button data-cam="${cam}" class="${tag(p)}" title="${esc(s.players[p].name)}" style="${portraitStyle(this.warlordId(p))}"></button>`;
    const camctl = this.el.camctl;
    if (!camctl.dataset.p4) camctl.dataset.orig = camctl.innerHTML;
    const camHtml = cb('esquerda', (this.me + 1) % n) + cb('ele', this.top) + cb('direita', (this.me + 3) % n) + '<button data-cam="centro" title="Linhas de frente">◆</button><button data-cam="eu" title="Meu exército">▼</button><button data-cam="tudo" title="Mesa toda">⤢</button>';
    if (camctl.dataset.p4 !== camHtml) {
      camctl.dataset.p4 = camHtml;
      camctl.innerHTML = camHtml;
    }
    if (box.dataset.h === html) return;
    box.dataset.h = html;
    box.innerHTML = html;
    box.querySelectorAll<HTMLElement>('[data-look]').forEach((b) => b.addEventListener('click', () => this.table.focus(b.dataset.look as 'eu' | 'esquerda' | 'direita' | 'ele' | 'tudo')));
  }

  warlordId(p: number): string {
    return deckByKey(this.e.s.players[p].deckKey).warlord;
  }

  // ------------------------------------------------------------------ HUD

  refreshHud(): void {
    const s = this.e.s;
    for (const [p, k] of [
      [this.me, 'lifeMe'],
      [this.top, 'lifeOpp'],
    ] as [number, string][]) {
      const w = this.e.units(p).find((u) => u.warlord);
      const left = w ? Math.max(0, this.e.hp(w) - w.wounds) : 0;
      this.el[k].querySelector('b')!.textContent = String(left);
      this.el[k].classList.toggle('low', left <= 1);
    }
    const pm = s.players[this.me];
    const po = s.players[this.top];
    this.refreshSides();
    this.el.cntMyDeck.textContent = String(pm.deckCount ?? pm.deck.length);
    this.el.cntOppDeck.textContent = String(po.deckCount ?? po.deck.length);
    this.el.cntMyDisc.textContent = pm.discard.length ? String(pm.discard.length) : 'Descarte';
    this.el.cntOppDisc.textContent = po.discard.length ? String(po.discard.length) : 'Descarte';
    this.el.cntMyDisc.classList.toggle('empty', !pm.discard.length);
    this.el.cntOppDisc.classList.toggle('empty', !po.discard.length);
    // contador logo abaixo de cada pilha (as pilhas mudam de lugar com a mesa deitada ou em pé)
    for (const [k, p, what] of [['cntMyDeck', this.me, 'deck'], ['cntOppDeck', this.top, 'deck'], ['cntMyDisc', this.me, 'discard'], ['cntOppDisc', this.top, 'discard']] as const) {
      const sp = this.table.pileSpot(p, what);
      this.el[k].style.left = `${sp.sx * 100}%`;
      this.el[k].style.top = `${(sp.sy + sp.ch / 2 + (this.table.tall ? 0.014 : 0.025)) * 100}%`;
    }
    this.el.phases.querySelectorAll<HTMLElement>('span').forEach((n) => n.classList.toggle('on', n.dataset.ph === s.phase));
    this.el.turnlabel.textContent = s.turn ? `Turno ${s.turn}` : '';
    this.refreshBig();
  }

  refreshBig(): void {
    const b = this.el.big as HTMLButtonElement;
    const r = this.pending?.req;
    b.classList.remove('wait', 'blue');
    if (this.over) {
      b.style.visibility = 'hidden';
      return;
    }
    b.style.visibility = 'visible';
    if (r?.kind === 'order') {
      b.disabled = false;
      b.textContent = 'Passar';
    } else if (r?.kind === 'discard') {
      b.disabled = false;
      b.textContent = this.table.discardMarks.size ? `Descartar ${this.table.discardMarks.size} e comprar` : 'Comprar';
    } else if (r) {
      b.disabled = true;
      b.textContent = 'Escolha';
      b.classList.add('wait');
    } else {
      b.disabled = true;
      b.classList.add('wait', 'blue');
      const s = this.e?.s;
      if (s && s.phase === 'order' && s.active !== this.me && s.players.length > 2) {
        const who = s.players[s.active];
        const t = this.e.team(s.active) === this.e.team(this.me) ? 'aliado' : 'inimigo';
        b.innerHTML = `<i class="mini ${t}" style="${portraitStyle(this.warlordId(s.active))}"></i>Vez de ${esc(who.name)}`;
      } else b.textContent = s && s.phase === 'order' && s.active !== this.me ? `Vez do ${this.oppLabel.toLowerCase()}` : 'Aguarde';
    }
  }

  setPrompt(t: string): void {
    this.el.prompt.textContent = t;
    this.el.prompt.classList.toggle('on', !!t);
  }

  toast(t: string, mine = true): void {
    // o mesmo aviso ainda na tela não se repete (a queda em cadeia pedia várias vezes)
    if ([...this.el.toast.children].some((c) => c.textContent === t)) return;
    const n = document.createElement('div');
    n.className = 'toastline ' + (mine ? 'mine' : 'theirs');
    n.textContent = t;
    this.el.toast.appendChild(n);
    setTimeout(() => n.remove(), 2600);
    while (this.el.toast.children.length > 3) this.el.toast.firstChild!.remove();
  }

  floatText(uid: number | null, text: string, cls: string, at?: { x: number; y: number }): void {
    const p = at ?? (uid !== null ? this.table.floatAt(uid) : null);
    if (!p) return;
    const n = document.createElement('div');
    n.className = 'float ' + cls;
    n.innerHTML = text;
    n.style.left = p.x + 'px';
    n.style.top = p.y + 'px';
    this.el.floats.appendChild(n);
    setTimeout(() => n.remove(), 1700);
  }

  banner(t: string, sub = ''): void {
    this.el.banner.innerHTML = `<b>${esc(t)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`;
    this.el.banner.classList.remove('on');
    void this.el.banner.offsetWidth;
    this.el.banner.classList.add('on');
  }

  showEmote(p: number, t: string): void {
    const b = p === this.me ? this.el.bubMe : this.el.bubOpp;
    b.textContent = t;
    b.classList.add('on');
    setTimeout(() => b.classList.remove('on'), 2400);
  }

  // ------------------------------------------------------------------ efeitos vindos do motor

  async fx(ev: Fx, state: State): Promise<void> {
    if (this.intro) {
      await this.intro;
      this.intro = null;
    }
    if (this.e.s !== state) this.e.s = state;
    const t = this.table;
    switch (ev.t) {
      case 'sync':
        t.sync();
        this.updateDungeon();
        break;
      case 'phase':
        t.sync();
        if (ev.phase === 'ready') {
          this.banner(`Turno ${ev.turn}`);
          sfx.turn();
          await t.wait(700);
        }
        if (ev.phase === 'end') await t.wait(250);
        break;
      case 'initiative': {
        if (this.e.s.players.length > 2) {
          sfx.dice();
          const last = ev.rolls[ev.rolls.length - 1];
          this.toast(last.map((v, p) => (this.e.s.players[p].out ? '' : `${p === this.me ? 'Você' : this.e.s.players[p].name}: ${v}`)).filter(Boolean).join(' · '), false);
          this.banner(ev.winner === this.me ? 'Você começa' : `${this.e.s.players[ev.winner].name} começa`, 'Iniciativa');
          await t.wait(1400);
          break;
        }
        for (const [a, b] of ev.rolls) {
          sfx.dice();
          const mine = this.me === 0 ? a : b;
          const theirs = this.me === 0 ? b : a;
          // com bônus (abordagem da campanha) o total passa de 20: o dado mostra o rolado, o texto mostra a soma
          const [bm, bt] = [ev.bonus?.[this.me] ?? 0, ev.bonus?.[1 - this.me] ?? 0];
          const soma = (v: number, bonus: number) => `<b>${v}</b>${bonus ? ` (${v - bonus} + ${bonus})` : ''}`;
          await Promise.all([t.rollDie(mine - bm, 0.4, 0.62, diceColor().hex, 1000, diceColor().glass), t.rollDie(theirs - bt, 0.52, 0.38, 0xffc0a8, 1000)]);
          this.floatText(null, `Você: ${soma(mine, bm)}`, 'gold', { x: t.w * 0.4, y: t.h * 0.7 });
          this.floatText(null, `${esc(this.oppLabel)}: ${soma(theirs, bt)}`, 'gold', { x: t.w * 0.52, y: t.h * 0.29 });
          await t.wait(a === b ? 700 : 500);
          await t.clearDice();
        }
        const iWin = ev.winner === this.me;
        this.banner(iWin ? 'Você começa' : `${this.oppLabel} começa`, 'Iniciativa');
        await t.wait(800);
        break;
      }
      case 'draw':
        await t.animDraw(ev.player, ev.uids.length, ev.uids, () => sfx.card());
        if (ev.player !== this.me) sfx.card();
        break;
      case 'play':
        sfx.play();
        await t.animPlay(ev.player, ev.uid);
        if (ev.player !== this.me) this.toast(`${this.label(ev.player)} jogou ${def(ev.id).name}`, false);
        break;
      case 'equip':
        sfx.card();
        await t.animEquip(ev.uid, ev.id, ev.unit);
        if (ev.player !== this.me) this.toast(`${this.label(ev.player)} equipou ${def(ev.id).name}`, false);
        break;
      case 'action':
        sfx.magic();
        t.sync();
        t.setGlow([ev.by], ev.player === this.me ? 0x5fe0ff : 0xff7a50, false);
        await t.showAction(ev.uid, ev.id, ev.player);
        t.clearGlow();
        break;
      case 'actionDone':
        await t.hideAction(ev.uid);
        break;
      case 'ability':
        // A carta vira (fica gasta) na hora em que a ordem é dada, como no Arena.
        t.sync();
        sfx.magic();
        this.floatText(ev.unit, esc(ev.text), 'gold');
        t.setGlow([ev.unit], 0xffd070, false);
        await t.wait(520);
        t.clearGlow();
        break;
      case 'roll': {
        t.sync();
        sfx.dice();
        const p = t.floatAt(ev.unit);
        const sx = p ? Math.min(0.75, Math.max(0.2, p.x / t.w + 0.06)) : 0.5;
        const sy = p ? Math.min(0.8, Math.max(0.2, p.y / t.h - 0.04)) : 0.5;
        const mineSide = this.e.unit(ev.unit)?.owner === this.me;
        await Promise.all(ev.dice.map((d, i) => t.rollDie(d, sx + i * 0.05, sy, mineSide ? diceColor().hex : 0xffd6c8, 800, mineSide && diceColor().glass)));
        const txt =
          ev.vs !== null
            ? `${ev.kept} ${ev.bonus >= 0 ? '+' : '−'} ${Math.abs(ev.bonus)} = <b>${ev.total}</b> contra CA ${ev.vs}`
            : `Rolou <b>${ev.kept}</b>`;
        const crit = ev.kept === 20 ? ' · CRÍTICO!' : ev.kept === 1 ? ' · FALHA CRÍTICA' : '';
        this.floatText(null, `<small>${esc(ev.label)}</small>${txt}${crit}`, ev.ok === null ? 'gold' : ev.ok ? 'good' : 'bad', { x: sx * t.w, y: (sy - 0.09) * t.h });
        await t.wait(850);
        await t.clearDice();
        break;
      }
      case 'strike':
        if (ev.ranged) await t.projectile(ev.attacker, ev.target, ev.hit, ev.fire);
        else await t.lunge(ev.attacker, ev.target, ev.hit);
        if (ev.hit) sfx.hit();
        else {
          sfx.miss();
          this.floatText(ev.target, 'Errou', 'miss');
        }
        break;
      case 'wound':
        this.floatText(ev.unit, `−${ev.n}`, 'dmg');
        t.sync();
        await t.wait(300);
        break;
      case 'heal':
        this.floatText(ev.unit, '+1 PV', 'heal');
        t.sync();
        await t.wait(300);
        break;
      case 'death':
        if (ev.banish) {
          sfx.magic();
          this.floatText(ev.unit, 'Saiu do jogo', 'gold');
          await t.animDeath(ev.unit);
          break;
        }
        sfx.death();
        this.floatText(ev.unit, 'Morreu', 'bad');
        await t.animDeath(ev.unit);
        break;
      case 'move':
        t.sync();
        await t.wait(ev.fall ? 380 : 320);
        if (ev.fall) this.floatText(ev.unit, 'Cai para a frente', 'gold');
        break;
      case 'orient':
        t.sync();
        await t.wait(140);
        break;
      case 'msg':
        if (ev.text === 'Passou') {
          if (ev.player !== this.me) this.toast(`${this.oppLabel} passou`, false);
        } else this.toast(ev.text, ev.player === undefined || ev.player === this.me);
        await t.wait(120);
        break;
      case 'gameover':
        this.over = true;
        t.sync();
        this.endScreen(ev.winner);
        break;
    }
    this.refreshHud();
  }

  endScreen(winner: number): void {
    const win = this.winnerIsMine(winner);
    const draw = winner < 0;
    playMusic(null);
    if (win) sfx.win();
    else sfx.lose();
    // símbolo da facção de quem venceu (recortado das cartas), como no Arena
    const wid = this.warlordId(draw ? this.me : winner);
    const cls = draw ? 'draw' : win ? 'win' : 'lose';
    this.el.end.innerHTML = `
      <div class="endbg ${cls}"></div>
      <div class="endemblem ${cls}"><i></i><b style="background-image:url(faccoes/${EMBLEMA[def(wid).faction!]}.webp)"></b></div>
      <h1 class="${cls}">${draw ? 'EMPATE' : win ? 'VITÓRIA' : 'DERROTA'}</h1>
      <p>${draw ? 'A partida chegou ao limite de turnos.' : win ? 'O Warlord inimigo caiu.' : 'Seu Warlord caiu.'}</p>
      <button class="btn-orange">Continuar</button>`;
    this.el.end.classList.add('on');
    this.el.end.querySelector('button')!.addEventListener('click', () => this.onExit?.());
  }

  // ------------------------------------------------------------------ pedidos ao jogador

  ask(req: Req): Promise<Answer> {
    if (this.concede) return Promise.reject(new GameOver(this.forced ?? this.e.foes(this.me)[0] ?? this.top));
    return new Promise((resolve, reject) => {
      this.pending = { req, resolve, reject };
      this.startClock(req);
      this.enter(req);
    });
  }

  // ------------------------------------------------------------------ relógio da jogada

  /** Tempo para cada decisão (como no Arena). Acabou o tempo: passa ou escolhe o padrão. */
  static TURN_SECONDS = 60;
  private clock: { req: Req; end: number; timer: number } | null = null;

  private startClock(req: Req): void {
    this.stopClock();
    const end = performance.now() + Match.TURN_SECONDS * 1000;
    const timer = window.setInterval(() => {
      if (!this.pending || this.pending.req !== req) return this.stopClock();
      const left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
      this.el.clock.textContent = left <= 20 ? String(left) : '';
      this.el.clock.classList.toggle('on', left <= 20);
      this.el.clock.classList.toggle('hot', left <= 10);
      if (left <= 0) {
        this.stopClock();
        this.timeUp(req);
      }
    }, 250);
    this.clock = { req, end, timer };
  }

  private stopClock(): void {
    if (this.clock) clearInterval(this.clock.timer);
    this.clock = null;
    this.el.clock?.classList.remove('on', 'hot');
  }

  private timeUp(req: Req): void {
    this.toast('Tempo esgotado');
    this.cancelGhost();
    switch (req.kind) {
      case 'order':
        return this.answer(-1);
      case 'unit':
        return this.answer(req.skip || req.cancel ? -1 : req.uids[0]);
      case 'slot':
        return this.answer(req.cancel ? -1 : 0);
      case 'option':
        return this.answer(req.cancel ? -1 : 0);
      case 'react':
        return this.answer(-1);
      case 'discard':
        return this.answer([]);
    }
  }

  /** Desistência: interrompe o motor pelo pedido pendente. */
  doConcede(): void {
    this.concede = true;
    if (this.pending) {
      const p = this.pending;
      this.pending = null;
      this.cleanup();
      p.reject(new GameOver(this.e.foes(this.me)[0] ?? this.top));
    }
    this.onConcede?.();
  }

  private enter(req: Req): void {
    const t = this.table;
    t.clearGlow();
    this.closeMenus();
    // escolhendo vaga ou alvo: a carta que está sendo jogada vai para o lado e a mão fecha
    if (req.kind === 'slot' || req.kind === 'unit') {
      if (t.selected !== null) {
        t.aside = t.selected;
        t.selected = null;
      }
      t.handOpen = false;
    } else t.aside = null;
    t.sync();
    switch (req.kind) {
      case 'order': {
        const units = new Set<number>();
        const cards = new Set<number>();
        for (const o of req.orders) {
          if (o.cardUid !== undefined) cards.add(o.cardUid);
          else if (o.unitUid !== undefined) units.add(o.unitUid);
        }
        t.setGlow(units, 0x5fe0ff, false);
        t.glowHand(cards);
        this.setPrompt('Sua vez: dê uma ordem ou passe');
        break;
      }
      case 'unit': {
        const enemy = req.uids.some((u) => this.e.unit(u)?.owner !== this.me);
        t.setGlow(req.uids, enemy && req.purpose === 'strike' ? 0xff5a3c : 0xffd060, false);
        this.setPrompt(req.prompt);
        const btns: string[] = [];
        if (req.skip) btns.push(`<button data-a="-1" class="btn-gray">${esc(req.skip)}</button>`);
        if (req.cancel) btns.push(`<button data-a="-1" class="btn-gray">Cancelar</button>`);
        this.showPanel('', btns.join(''), true);
        if (req.purpose === 'fall') this.toast(req.prompt);
        break;
      }
      case 'slot': {
        if (this.dropX !== null && req.owner === this.me && req.moving !== undefined) {
          // manobra: você já confirmou o lugar ao arrastar
          const x = this.dropX;
          this.dropX = null;
          const rows = t.rowLayout(req.owner);
          const xs = [...(rows[req.rank]?.xs ?? [])].sort((a, b) => a - b);
          let idx = xs.findIndex((v) => x < v);
          if (idx < 0) idx = xs.length;
          queueMicrotask(() => this.answer(idx));
          return;
        }
        // baixar carta: como na manobra, ela aparece piscando na vaga e você confirma: a carta aparece piscando na vaga e você confirma (nada entra sozinho)
        t.showSlots(req.owner, req.rank, req.count);
        this.setPrompt('Toque na vaga onde quer baixar; toque de novo ou em "Baixar aqui" para confirmar');
        if (req.cancel) this.showPanel('', `<button data-a="-1" class="btn-gray">Cancelar</button>`, true);
        if (this.dropX !== null && req.owner === this.me) {
          const x = this.dropX;
          let best = t.slots[0];
          for (const m of t.slots) if (Math.abs(m.userData.sx - x) < Math.abs(best.userData.sx - x)) best = m;
          if (best) this.chooseSlot(best.userData.slot);
        }
        this.dropX = null;
        break;
      }
      case 'option':
        if (this.autoOption) {
          const re = this.autoOption;
          this.autoOption = null;
          const i = req.options.findIndex((o) => re.test(o));
          if (i >= 0) {
            queueMicrotask(() => this.answer(i));
            return;
          }
        }
        this.showPanel(req.prompt, req.options.map((o, i) => `<button data-a="${i}" class="${i === 0 ? 'btn-orange' : 'btn-blue'}">${esc(o)}</button>`).join('') + (req.cancel ? `<button data-a="-1" class="btn-gray">Cancelar</button>` : ''));
        break;
      case 'react': {
        sfx.click();
        const hl = req.options.map((o) => o.unitUid).filter((x): x is number => x !== undefined);
        t.setGlow(hl, 0xffa040, false);
        const labels = req.options.map((o) => o.label);
        const opts = req.options.map((o, i) => {
          const u = o.unitUid !== undefined ? this.e.unit(o.unitUid) : undefined;
          const id = u?.id ?? (o.cardUid !== undefined ? (t.hand.get(o.cardUid)?.id ?? t.items.get(o.cardUid)?.id) : undefined);
          // dois personagens com o mesmo nome: diz qual (fileira e lado)
          let where = '';
          if (u && labels.filter((l) => l === o.label).length > 1) {
            const { r, i: idx } = this.e.pos(u);
            const n = this.e.s.players[u.owner].ranks[r]?.length ?? 1;
            const side = n === 1 ? 'no meio' : idx === 0 ? 'à esquerda' : idx === n - 1 ? 'à direita' : `${idx + 1}º da esquerda`;
            where = `<small>${r + 1}ª fileira, ${side}</small>`;
          }
          const thumb = id ? `<img src="${cardArt(id)}" alt="" onerror="this.style.visibility='hidden'">` : '<i></i>';
          return `<button data-a="${i}" class="ropt">${thumb}<span>${esc(o.label)}${where}</span></button>`;
        });
        this.showPanel(`<span class="react-tag">Reação</span><b>${esc(req.prompt)}</b>`, opts.join('') + `<button data-a="-1" class="rskip">Não reagir</button>`);
        this.el.panel.classList.add('react');
        break;
      }
      case 'discard':
        t.discardMarks.clear();
        t.handOpen = true;
        t.sync();
        this.setPrompt('Toque nas cartas que quer descartar (opcional) e depois em Comprar');
        break;
    }
    this.refreshBig();
  }

  answer(a: Answer): void {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    this.stopClock();
    this.cleanup();
    sfx.click();
    p.resolve(a);
    this.refreshBig();
  }

  private cleanup(): void {
    this.table.clearGlow();
    this.table.clearSlots();
    // a carta que acabou de ser escolhida fica de lado (pequena) enquanto o jogo pede vaga ou alvo
    if (this.table.selected !== null) this.table.aside = this.table.selected;
    this.table.selected = null;
    this.sub = null;
    this.setPrompt('');
    this.closeMenus();
    this.el.panel.classList.remove('on');
    if (this.table.discardMarks.size || this.table.handOpen) {
      this.table.discardMarks.clear();
    }
    this.table.handOpen = false;
    this.table.sync();
  }

  /** Mostra a carta piscando na vaga escolhida e o botão para confirmar. */
  private chooseSlot(slot: number): void {
    const t = this.table;
    const req = this.pending?.req;
    if (!req || req.kind !== 'slot') return;
    const id = t.aside !== null ? t.hand.get(t.aside)?.id : undefined;
    const moving = req.moving !== undefined ? this.e.unit(req.moving)?.id : undefined;
    t.previewSlot(slot, id ?? moving, req.owner);
    sfx.click();
    this.showPanel('', `<button data-a="${slot}" class="btn-orange">${req.moving !== undefined ? 'Mover para cá' : 'Baixar aqui'}</button>` + (req.cancel ? `<button data-a="-1" class="btn-gray">Cancelar</button>` : ''), true);
  }

  private showPanel(title: string, buttons: string, compact = false): void {
    const pn = this.el.panel;
    pn.innerHTML = (title ? `<div class="ptitle">${title}</div>` : '') + `<div class="pbtns">${buttons}</div>`;
    pn.classList.toggle('compact', compact);
    pn.classList.remove('react');
    pn.classList.toggle('on', !!(title || buttons));
    pn.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) =>
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.answer(Number(b.dataset.a));
      }),
    );
  }

  private onBig(): void {
    const r = this.pending?.req;
    if (!r) return;
    if (r.kind === 'order') {
      if (this.sub) {
        this.sub = null;
        this.enter(r);
        return;
      }
      this.answer(-1);
    } else if (r.kind === 'discard') this.answer([...this.table.discardMarks]);
  }

  // ------------------------------------------------------------------ toque na mesa

  private cancelPress(): void {
    if (this.down) clearTimeout(this.down.long);
    this.down = null;
  }

  private onDown(ev: PointerEvent): void {
    if (ev.button !== 0) return; // botões direito e do meio são da câmera
    const r = (ev.target as HTMLElement).getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    this.el.emotes.classList.remove('on');
    const pick = this.table.pick(x, y);
    const long = window.setTimeout(() => {
      if (this.down && !this.down.moved) {
        this.down = null;
        this.zoomPick(pick);
      }
    }, 430);
    this.down = { x, y, t: performance.now(), pick, long, moved: false };
  }

  private onMove(ev: PointerEvent): void {
    const d = this.down;
    if (!d) return;
    const r = (ev.target as HTMLElement).getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    if (!d.moved && Math.hypot(x - d.x, y - d.y) > 14) {
      d.moved = true;
      clearTimeout(d.long);
      if (d.pick.type === 'hand' && this.pending?.req.kind === 'order' && this.cardOrders(d.pick.uid!).length) {
        this.table.dragging = { uid: d.pick.uid!, sx: x, sy: y };
        this.table.selected = null;
        this.closeMenus();
        // mostra quem pode receber o item / usar a ação
        const targets = this.cardOrders(d.pick.uid!).map(([o]) => o.unitUid).filter((v): v is number => v !== undefined);
        if (targets.length) this.table.setGlow(targets, 0xffd060, false);
      } else if (d.pick.type === 'unit' && this.maneuverOf(d.pick.uid!) !== null) {
        this.cancelGhost();
        this.unitDrag = d.pick.uid!;
        this.closeMenus();
      }
    }
    if (this.table.dragging) this.table.dragTo(this.table.dragging.uid, x, y);
    if (this.unitDrag !== null) this.table.setGhost(this.unitDrag, x / this.table.w, y / this.table.h);
  }

  private onUp(ev: PointerEvent): void {
    if (ev.button !== 0) return;
    const d = this.down;
    this.down = null;
    if (!d) return;
    clearTimeout(d.long);
    const r = (ev.target as HTMLElement).getBoundingClientRect();
    const x = ev.clientX - r.left;
    const y = ev.clientY - r.top;
    if (this.table.dragging) {
      const uid = this.table.dragging.uid;
      this.table.dragging = null;
      this.drop(uid, x, y);
      this.table.sync();
      if (this.pending) this.enter(this.pending.req);
      return;
    }
    if (this.unitDrag !== null) {
      const uid = this.unitDrag;
      this.unitDrag = null;
      this.dropUnit(uid, x / this.table.w, y / this.table.h);
      return;
    }
    if (!d.moved) this.tap(d.pick);
  }

  /** Índice da ordem de manobra desse personagem, se puder manobrar agora. */
  private maneuverOf(uid: number): number | null {
    const m = this.unitOrders(uid).find(([o]) => o.kind === 'maneuver');
    return m ? m[1] : null;
  }

  /**
   * Soltou o personagem arrastado: descobre a fileira de destino (uma para a frente, uma
   * para trás ou a mesma em outro lugar, regra 507.5), deixa a sombra lá e pede confirmação.
   */
  private dropUnit(uid: number, sx: number, sy: number): void {
    const u = this.e.unit(uid);
    const order = this.maneuverOf(uid);
    if (!u || order === null) return this.cancelGhost();
    const rows = this.table.rowLayout(this.me);
    const r = this.e.pos(u).r;
    // fileira mais perto do ponto solto (a "depois da última" também vale, para recuar)
    let best = r;
    let bd = 1e9;
    rows.forEach((row, k) => {
      const dd = Math.abs(sy - row.cy);
      if (dd < bd) {
        bd = dd;
        best = k;
      }
    });
    const last = rows[rows.length - 1];
    if (last && sy > last.top + last.th * 1.05) best = rows.length;
    const delta = best - r;
    const opts = this.pending?.req.kind === 'order' ? this.unitOrders(uid) : [];
    const ok = (delta === -1 && r > 0) || delta === 1 || (delta === 0 && (rows[r]?.units.length ?? 0) > 1);
    if (!ok || !opts.length) {
      this.toast(delta === 0 ? 'Solte em outro lugar da fileira, ou uma fileira à frente ou atrás' : 'A manobra só vai uma fileira para a frente ou para trás');
      return this.cancelGhost();
    }
    const nm = esc(def(u.id).name);
    const what = delta < 0 ? `avançar ${nm} para a ${best + 1}ª fileira` : delta > 0 ? `recuar ${nm} para a ${best + 1}ª fileira` : `mudar ${nm} de lugar na fileira`;
    this.showPanel(`Manobra: ${what}? (o personagem fica gasto)`, `<button data-g="1" class="btn-orange">Confirmar</button><button data-g="0" class="btn-gray">Cancelar</button>`);
    this.el.panel.querySelectorAll<HTMLButtonElement>('button[data-g]').forEach((b) =>
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.el.panel.classList.remove('on');
        if (b.dataset.g !== '1') return this.cancelGhost();
        this.autoOption = delta < 0 ? /^Avançar/ : delta > 0 ? /^Recuar/ : /^Mudar/;
        this.dropX = sx;
        this.table.setGhost(null);
        this.answer(order);
      }),
    );
  }

  private cancelGhost(): void {
    this.unitDrag = null;
    this.table.setGhost(null);
    if (this.pending) this.enter(this.pending.req);
  }

  private drop(uid: number, x: number, y: number): void {
    const req = this.pending?.req;
    if (!req || req.kind !== 'order') return;
    if (y / this.table.h > 0.86) return;
    const opts = this.cardOrders(uid);
    const play = opts.find(([o]) => o.kind === 'play');
    if (play) {
      this.dropX = x / this.table.w;
      this.table.selected = uid; // fica de lado enquanto escolhe a vaga
      this.answer(play[1]);
      return;
    }
    const hit = this.table.pick(x, y);
    if (hit.type === 'unit') {
      const m = opts.find(([o]) => o.unitUid === hit.uid);
      if (m) {
        this.answer(m[1]);
        return;
      }
    }
    if (opts.length === 1) this.answer(opts[0][1]);
    else this.selectCard(uid);
  }

  private cardOrders(uid: number): [OrderOpt, number][] {
    const req = this.pending?.req;
    if (!req || req.kind !== 'order') return [];
    return req.orders.map((o, i) => [o, i] as [OrderOpt, number]).filter(([o]) => o.cardUid === uid);
  }

  private unitOrders(uid: number): [OrderOpt, number][] {
    const req = this.pending?.req;
    if (!req || req.kind !== 'order') return [];
    return req.orders.map((o, i) => [o, i] as [OrderOpt, number]).filter(([o]) => o.cardUid === undefined && o.unitUid === uid);
  }

  private tap(pick: ReturnType<Table['pick']>): void {
    const t = this.table;
    const req = this.pending?.req;
    if (this.el.zoom.classList.contains('on')) {
      this.el.zoom.classList.remove('on');
      return;
    }
    this.closeMenus();
    if (pick.type === 'pile') {
      this.openPile(pick.pile!.p, pick.pile!.what);
      return;
    }
    if (pick.type === 'item') {
      this.zoomItem(pick.uid!, t.items.get(pick.uid!)!.id);
      return;
    }
    // a mão abre e fecha a qualquer momento, mesmo quando a mesa pede uma escolha
    const handAnswers = (req?.kind === 'unit' && req.uids.includes(pick.uid!)) || req?.kind === 'order' || req?.kind === 'discard';
    if (pick.type === 'hand' && !handAnswers) {
      if (!t.handOpen) {
        t.handOpen = true;
        sfx.card();
        t.sync();
      } else this.zoomCard(t.hand.get(pick.uid!)!.id);
      return;
    }
    if (pick.type === 'none' && t.handOpen && req?.kind !== 'discard') {
      t.handOpen = false;
      t.selected = null;
      t.sync();
      return;
    }
    if (req?.kind === 'unit') {
      if ((pick.type === 'unit' || pick.type === 'hand') && req.uids.includes(pick.uid!)) this.answer(pick.uid!);
      else if (pick.type === 'unit') this.zoomUnit(this.e.unit(pick.uid!)!);
      return;
    }
    if (req?.kind === 'slot') {
      if (pick.type === 'slot') {
        if (t.slotSel === pick.slot) this.answer(pick.slot!);
        else this.chooseSlot(pick.slot!);
      }
      return;
    }
    if (req?.kind === 'discard') {
      if (pick.type === 'hand') {
        const m = t.discardMarks;
        if (m.has(pick.uid!)) m.delete(pick.uid!);
        else m.add(pick.uid!);
        t.sync();
        this.refreshBig();
      }
      return;
    }
    if (req?.kind === 'order' && this.sub) {
      if (pick.type === 'unit' && this.sub.map.has(pick.uid!)) this.answer(this.sub.map.get(pick.uid!)!);
      else {
        this.sub = null;
        this.enter(req);
      }
      return;
    }
    if (pick.type === 'hand') {
      if (!t.handOpen) {
        t.handOpen = true;
        sfx.card();
        t.sync();
        return;
      }
      if (req?.kind === 'order') this.selectCard(pick.uid!);
      else this.zoomCard(t.hand.get(pick.uid!)!.id);
      return;
    }
    if (pick.type === 'unit') {
      const u = this.e.unit(pick.uid!);
      if (!u) return;
      // 1º toque seleciona (e mostra as ordens dele); 2º toque na mesma carta abre a carta
      if (this.selUnit === u.uid) {
        this.selUnit = null;
        t.markUnit(null);
        this.zoomUnit(u);
        return;
      }
      this.selUnit = u.uid;
      t.markUnit(u.uid);
      sfx.card();
      const opts = this.unitOrders(u.uid);
      if (req?.kind === 'order' && opts.length) this.unitMenu(u, opts);
      return;
    }
    if (this.selUnit !== null) {
      this.selUnit = null;
      t.markUnit(null);
    }
    if (t.handOpen || t.selected !== null) {
      t.handOpen = false;
      t.selected = null;
      t.sync();
    }
  }

  private closeMenus(): void {
    this.el.umenu.classList.remove('on');
  }

  private menuAt(x: number, y: number, html: string): void {
    const m = this.el.umenu;
    m.innerHTML = html;
    m.classList.add('on');
    const w = m.offsetWidth;
    const h = m.offsetHeight;
    m.style.left = Math.min(this.table.w - w - 8, Math.max(8, x - w / 2)) + 'px';
    m.style.top = Math.min(this.table.h - h - 8, Math.max(8, y - h - 12)) + 'px';
  }

  private unitMenu(u: Unit, opts: [OrderOpt, number][]): void {
    const p = this.table.floatAt(u.uid)!;
    const label = (o: OrderOpt) => esc(o.kind === 'attack' ? `Atacar (${this.e.strikes(u)} golpe${this.e.strikes(u) > 1 ? 's' : ''})` : o.kind === 'maneuver' ? 'Manobrar' : o.label.replace(/^[^:]+: /, ''));
    const html =
      `<div class="mtitle">${esc(def(u.id).name)}</div>` +
      opts.map(([o, i]) => `<button data-i="${i}" class="${o.kind === 'attack' ? 'btn-orange' : 'btn-blue'}">${label(o)}${o.kind === 'item' ? `<small>${esc(o.label.split(':')[0])}</small>` : ''}</button>`).join('') +
      `<button data-z="1" class="btn-gray">Ver carta</button>`;
    this.menuAt(p.x, p.y - this.table.h * 0.06, html);
    this.bindMenu(() => this.zoomUnit(u));
  }

  private bindMenu(onZoom: () => void): void {
    this.el.umenu.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.closeMenus();
        if (b.dataset.z) onZoom();
        else if (b.dataset.i) this.answer(Number(b.dataset.i));
        else if (b.dataset.pick) this.startPerformer(b.dataset.pick, Number(b.dataset.card));
      }),
    );
  }

  private selectCard(uid: number): void {
    const t = this.table;
    const o = t.hand.get(uid);
    if (!o) return;
    t.selected = uid;
    t.sync();
    const opts = this.cardOrders(uid);
    const d = def(o.id);
    const play = opts.filter(([x]) => x.kind === 'play');
    const equip = opts.filter(([x]) => x.kind === 'equip');
    const act = opts.filter(([x]) => x.kind === 'action');
    let html = `<div class="mtitle">${esc(d.name)}</div>`;
    if (play.length) html += `<button data-i="${play[0][1]}" class="btn-orange">Jogar na fileira ${d.level}</button>`;
    if (equip.length) html += equip.length === 1 ? `<button data-i="${equip[0][1]}" class="btn-orange">Equipar em ${esc(this.e.name(this.e.unit(equip[0][0].unitUid!)!))}</button>` : `<button data-pick="equip" data-card="${uid}" class="btn-orange">Equipar…</button>`;
    if (d.type === 'dungeon' && act.length) html += `<button data-i="${act[0][1]}" class="btn-orange">Pôr a masmorra em jogo</button>`;
    else if (act.length) html += act.length === 1 ? `<button data-i="${act[0][1]}" class="btn-orange">Usar com ${esc(this.e.name(this.e.unit(act[0][0].unitUid!)!))}</button>` : `<button data-pick="action" data-card="${uid}" class="btn-orange">Usar…</button>`;
    if (!opts.length) html += `<div class="mnote">${this.whyNot(o.id)}</div>`;
    html += `<button data-z="1" class="btn-gray">Ver carta</button>`;
    const pos = t.toScreen(o.tpos, true);
    this.menuAt(pos.x, t.h * 0.3, html);
    this.bindMenu(() => this.zoomCard(o.id));
  }

  private whyNot(id: string): string {
    const d = def(id);
    if (d.type === 'character') return `Precisa de espaço na fileira ${d.level}: ela não pode ficar maior que a fileira da frente.`;
    if (d.type === 'dungeon') return 'Só cabe uma masmorra por vez na mesa. Castle Loranth pede 12 níveis de Paladinos prontos; Troll\'s Warren pede um Vidente pronto.';
    if (d.type === 'item') return 'Nenhum personagem pode equipar agora (classe, nível + fileira ≥ nível do item).';
    if (id === '177' || id === '186') return 'É uma Reação: aparece sozinha na hora certa, durante um golpe.';
    if (id === '247') return 'Como Ordem, só avança quem não está na 1ª fileira. Também é Reação quando um inimigo erra.';
    return 'Nenhum personagem pode usar agora (classe e nível ≥ nível da ação).';
  }

  private startPerformer(kind: string, cardUid: number): void {
    const opts = this.cardOrders(cardUid).filter(([o]) => o.kind === kind);
    const map = new Map<number, number>();
    for (const [o, i] of opts) map.set(o.unitUid!, i);
    this.sub = { kind: 'performer', map, label: kind };
    this.table.selected = null;
    this.table.handOpen = false;
    this.table.sync();
    this.table.setGlow(map.keys(), 0xffd060, false);
    const nm = def(this.table.hand.get(cardUid)?.id ?? this.e.s.players[this.me].hand.find((c) => c.uid === cardUid)!.id).name;
    this.setPrompt(kind === 'equip' ? `Toque em quem vai equipar ${nm}` : `Toque em quem vai usar ${nm}`);
    this.showPanel('', `<button data-x="1" class="btn-gray">Cancelar</button>`, true);
    this.el.panel.querySelector('button')!.addEventListener('click', () => {
      this.sub = null;
      this.el.panel.classList.remove('on');
      if (this.pending) this.enter(this.pending.req);
    });
  }

  // ------------------------------------------------------------------ ampliar carta

  zoomPick(pick: ReturnType<Table['pick']>): void {
    if (pick.type === 'unit') {
      const u = this.e.unit(pick.uid!);
      if (u) this.zoomUnit(u);
    } else if (pick.type === 'hand') {
      const o = this.table.hand.get(pick.uid!);
      if (o) this.zoomCard(o.id);
    } else if (pick.type === 'item') {
      const o = this.table.items.get(pick.uid!);
      if (o) this.zoomItem(pick.uid!, o.id);
    } else if (pick.type === 'pile') this.openPile(pick.pile!.p, pick.pile!.what);
  }

  /** Cartas da galeria do zoom (o personagem e os itens equipados nele) e a página atual. */
  private zoomPages: { id: string; extra: string; note?: string }[] = [];
  private zoomAt = 0;
  private zoomSwipe: { x: number; moved: boolean } | null = null;

  /** Zona de masmorra (408): carta pequena com Nível de Desafio e Cargas; com Nexus of Secrets mostra a mão do oponente. */
  private updateDungeon(): void {
    const z = this.el.dzone;
    const d = this.e?.s.dungeon;
    if (!z) return;
    if (!d) {
      z.classList.remove('on');
      z.innerHTML = '';
      return;
    }
    const opp = this.e.s.players[1 - this.me];
    const nexus = d.id === 'DG13' ? opp.hand.filter((c) => c.id) : [];
    const html = `<img src="${cardImageSmall(d.id)}" alt="${esc(def(d.id).name)}"><span class="dcr" title="Nível de Desafio">ND ${crOf(this.e)}</span>${d.charges ? `<span class="dch" title="Cargas">◆ ${d.charges}</span>` : ''}${nexus.length ? `<div class="dhand"><small>Mão do ${esc(this.oppLabel.toLowerCase())}</small>${nexus.map((c) => `<img src="${cardImageSmall(c.id)}" data-zid="${c.id}" alt="">`).join('')}</div>` : ''}`;
    if (z.dataset.h !== html) {
      z.innerHTML = html;
      z.dataset.h = html;
      z.querySelectorAll<HTMLImageElement>('.dhand img').forEach((i) => i.addEventListener('click', () => this.zoomCard(i.dataset.zid!)));
    }
    z.classList.add('on');
  }

  zoomCard(id: string, extra = '', more: ZoomMore[] = []): void {
    this.zoomPages = [{ id, extra }, ...more.map((m) => ({ ...m, extra: '' }))];
    this.zoomAt = 0;
    this.renderZoom();
    this.el.zoom.classList.add('on');
  }

  private renderZoom(): void {
    const pages = this.zoomPages;
    const { id, extra } = pages[this.zoomAt];
    const many = pages.length > 1;
    const nav = many
      ? `<button class="znav prev" data-zn="-1" ${this.zoomAt === 0 ? 'disabled' : ''}>‹</button><button class="znav next" data-zn="1" ${this.zoomAt === pages.length - 1 ? 'disabled' : ''}>›</button>
         <div class="zdots">${pages.map((_, i) => `<i class="${i === this.zoomAt ? 'on' : ''}"></i>`).join('')}</div>`
      : '';
    // 1ª página: o personagem, com as miniaturas do que está nele; nas outras, o que é cada carta.
    const equipNote = !many
      ? ''
      : this.zoomAt === 0
        ? `<div class="zequip">Nesta carta há ${pages.length - 1} ${pages.length > 2 ? 'cartas' : 'carta'} (itens e magias guardadas): deslize para o lado ou toque em ›<span>${pages.slice(1).map((p, i) => `<img src="cartas/m/${p.id}.webp" data-zgo="${i + 1}" alt="">`).join('')}</span></div>`
        : `<div class="zequip">${this.zoomAt} de ${pages.length - 1} · ${esc(pages[this.zoomAt].note ?? '')}</div>`;
    this.el.zoom.innerHTML = cardZoomHtml(id, { nav, note: equipNote, extra });
    const z = this.el.zoom;
    z.querySelectorAll<HTMLElement>('[data-zn]').forEach((b) =>
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.zoomGo(this.zoomAt + Number(b.dataset.zn));
      }),
    );
    z.querySelectorAll<HTMLElement>('[data-zgo]').forEach((b) =>
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.zoomGo(Number(b.dataset.zgo));
      }),
    );
    bindKeywords(z);
  }

  /** Item ampliado: ele e o que está guardado nele (ou, se é o item que dá Escriba, as magias escritas pelo portador). */
  private zoomItem(uid: number, id: string): void {
    const owner = this.e.units().find((u) => u.items.some((x) => x.uid === uid));
    const it = owner?.items.find((x) => x.uid === uid);
    const name = def(id).name;
    this.zoomCard(id, '', [
      ...(it?.attached ?? []).map((c) => ({ id: c.id, note: `guardada em ${name}` })),
      ...(def(id).scribe !== undefined ? (owner?.scribed ?? []).map((c) => ({ id: c.id, note: `escrita com ${name} (Escriba)` })) : []),
    ]);
  }

  private zoomGo(i: number): void {
    if (i < 0 || i >= this.zoomPages.length || i === this.zoomAt) return;
    this.zoomAt = i;
    sfx.card();
    this.renderZoom();
  }

  zoomUnit(u: Unit): void {
    const e = this.e;
    const d = def(u.id);
    const atkB = e.atkBonus(u);
    const atk = (d.atk.length ? d.atk : [0]).map((a) => e.fmt(a + atkB)).join(' / ');
    const st = u.orient === 'ready' ? 'Pronto' : u.orient === 'spent' ? 'Gasto' : 'Atordoado';
    const ac = e.ac(u);
    const hp = e.hp(u);
    // Valor alterado aparece em verde (melhor) ou vermelho (pior), com o impresso embaixo.
    const stat = (val: string, label: string, delta: number, printed: string) =>
      `<div class="${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}"><b>${val}</b><small>${label}${delta ? ` <s>${printed}</s>` : ''}</small></div>`;
    const items = u.items.map((it) => `<li><b>${esc(def(it.id).name)}</b> <em>${it.orient === 'ready' ? 'pronto' : 'gasto'}</em></li>`).join('');
    const mods = e.modifiers(u);
    // Magias do Escriba (603.10) e cartas anexadas ao personagem ou a um item dele: não ocupam lugar na mesa.
    const held: ZoomMore[] = [
      ...(u.scribed ?? []).map((c) => ({ id: c.id, note: `escrita em ${d.name} (Escriba)` })),
      ...(u.attached ?? []).map((c) => ({ id: c.id, note: `anexada a ${d.name}` })),
      ...u.items.flatMap((it) => (it.attached ?? []).map((c) => ({ id: c.id, note: `guardada em ${def(it.id).name}` }))),
    ];
    const extra = `
      <div class="zstats">
        ${stat(atk, 'ATK', atkB, (d.atk.length ? d.atk : [0]).map((a) => e.fmt(a)).join('/'))}
        ${stat(String(ac), 'CA', ac - d.ac, String(d.ac))}
        ${stat(`${Math.max(0, hp - u.wounds)}/${hp}`, 'PV', hp - d.hp, String(d.hp))}
        <div><b>${e.rankNo(u)}ª</b><small>fileira</small></div>
        <div class="st-${u.orient}"><b>${st}</b><small>estado</small></div>
      </div>
      ${mods.length ? `<div class="zmods"><b>O que está mudando os números</b><ul>${mods.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div>` : ''}
      ${u.warlord ? '<div class="zwar">Este é o Warlord: se ele morrer, a partida acaba.</div>' : ''}
      ${u.heroi ? `<div class="zitems"><b>Herói${u.heroi.rotulo ? ` · ${esc(u.heroi.rotulo)}` : ''}</b><ul><li><b>${NOME_PERICIA[u.heroi.pericia]}</b> <em>${esc(TEXTO_PERICIA[u.heroi.pericia])}</em></li>${u.heroi.distancia !== undefined ? `<li><b>Golpe à distância ${e.fmt(u.heroi.distancia)}</b> <em>Ordem de Gastar.</em></li>` : ''}</ul></div>` : ''}
      ${items ? `<div class="zitems"><b>Itens equipados</b><ul>${items}</ul></div>` : ''}
      ${held.length ? `<div class="zitems"><b>Guardadas nesta carta</b><ul>${held.map((h) => `<li><b>${esc(def(h.id).name)}</b> <em>${esc(h.note ?? '')}</em></li>`).join('')}</ul></div>` : ''}`;
    this.zoomCard(u.id, extra, [...u.items.map((it) => ({ id: it.id, note: `item equipado em ${d.name}` })), ...held]);
  }

  openPile(p: number, what: string): void {
    const pl = this.e.s.players[p];
    const mine = p === this.me;
    if (what === 'deck') {
      this.toast(`${mine ? 'Seu baralho' : 'Baralho do ' + this.oppLabel.toLowerCase()}: ${pl.deckCount ?? pl.deck.length} cartas`);
      return;
    }
    const cards = [...pl.discard].reverse();
    this.el.sheet.innerHTML = `<div class="sheetbox"><h3>${mine ? 'Seu descarte' : 'Descarte do ' + esc(this.oppLabel.toLowerCase())} (${cards.length})</h3>
      <div class="sheetgrid">${cards.map((c) => `<img src="${cardImageSmall(c.id)}" data-id="${c.id}">`).join('') || '<p>Vazio.</p>'}</div>
      <button class="btn-orange close">Pronto</button></div>`;
    this.el.sheet.classList.add('on');
    this.el.sheet.querySelector('.close')!.addEventListener('click', () => this.el.sheet.classList.remove('on'));
    this.el.sheet.querySelectorAll<HTMLImageElement>('img').forEach((im) => im.addEventListener('click', () => this.zoomCard(im.dataset.id!)));
  }

  openLog(): void {
    const lines = this.e.s.log.slice(-60).reverse();
    this.el.sheet.innerHTML = `<div class="sheetbox"><h3>Histórico</h3><div class="loglist">${lines.map((l) => `<div>${esc(l)}</div>`).join('')}</div><button class="btn-orange close">Pronto</button></div>`;
    this.el.sheet.classList.add('on');
    this.el.sheet.querySelector('.close')!.addEventListener('click', () => this.el.sheet.classList.remove('on'));
  }

  /** Botão voltar do celular: fecha carta ampliada ou janela; sem nada aberto, abre as Opções. */
  back(): boolean {
    for (const k of ['zoom', 'sheet'])
      if (this.el[k].classList.contains('on')) {
        this.el[k].classList.remove('on');
        return true;
      }
    this.openGear();
    return true;
  }

  openGear(): void {
    this.el.sheet.innerHTML = `<div class="sheetbox small"><h3>Opções</h3>
      ${volumeHtml()}
      <button class="btn-gray rules">Como jogar</button>
      <button class="btn-red quit">Desistir da partida</button>
      <button class="btn-orange close">Voltar ao jogo</button></div>`;
    this.el.sheet.classList.add('on');
    const q = (s: string) => this.el.sheet.querySelector<HTMLButtonElement>(s)!;
    q('.close').onclick = () => this.el.sheet.classList.remove('on');
    bindVolume(this.el.sheet);
    q('.rules').onclick = () => {
      this.el.sheet.classList.remove('on');
      document.dispatchEvent(new CustomEvent('wl-rules'));
    };
    q('.quit').onclick = () => {
      this.el.sheet.classList.remove('on');
      if (this.over) this.onExit?.();
      else this.doConcede();
    };
  }
}
