// Treino guiado: a partida é de verdade (contra um bot fácil), mas um cartão em português vai passo a passo.
// Cada passo concluído libera o próximo, e uma mão (ou círculo) mostra onde clicar.

import type { Fx } from '../engine/types.ts';
import type { Match } from '../view/match.ts';
import { CARDS, CLASS_NAMES } from '../engine/cards.ts';

interface Passo {
  titulo: string;
  texto: string | ((m: Match) => string);
  /** Onde apontar (coordenadas da tela) ou null para só mostrar o cartão. */
  alvo?: (m: Match) => { x: number; y: number } | null;
  /** Elemento do DOM a apontar, se for um botão. */
  seletor?: string;
  /** Quando o passo conta como feito. Sem isso, o passo avança no botão "Entendi". */
  feito?: (ev: Fx, m: Match) => boolean;
  dom?: 'zoom' | 'camera';
}

let turno0 = 0;
const meu = (m: Match, uid: number) => m.e.unit(uid)?.owner === m.me;

function minhaUnidade(m: Match, pronto: boolean): { x: number; y: number } | null {
  const e = m.e;
  const us = e.units(m.me).filter((u) => (pronto ? u.orient === 'ready' : true));
  const u = us.sort((a, b) => e.pos(a).r - e.pos(b).r)[0];
  if (!u) return null;
  const o = m.table.units.get(u.uid);
  return o ? m.table.toScreen(o.pos) : null;
}

const PASSOS: Passo[] = [
  { titulo: 'Bem-vindo ao treino', texto: 'Esta é uma partida de verdade contra um computador fácil. O seu exército fica embaixo e o dele, em cima. Para vencer, mate o Warlord inimigo. Eu vou te guiando.' },
  { titulo: 'Mexa a câmera', texto: 'Os botões do lado direito mudam a visão da mesa: ▲ olha o inimigo, ◆ as linhas de frente, ▼ o seu exército e ⤢ a mesa toda. Toque em um deles.', seletor: '[data-cam]', dom: 'camera' },
  { titulo: 'Veja uma carta', texto: 'Toque num personagem seu e escolha “Ver carta” (ou segure o toque). O número de ATK soma ao d20 no ataque; a CA é a defesa; a gota mostra os ferimentos.', alvo: (m) => minhaUnidade(m, false), dom: 'zoom' },
  {
    titulo: 'As classes',
    texto: (m) => {
      const u = m.e.units(m.me).sort((a, b) => m.e.pos(a).r - m.e.pos(b).r)[0];
      const cls = u ? CARDS[u.id].classes.map((c) => CLASS_NAMES[c]).join(' / ') : '';
      return `Todo personagem tem uma ou mais classes (Guerreiro, Ladrão, Mago, Clérigo...). Ela fica na faixa do meio da carta e define quem pode usar certos itens e ações.${cls ? ` O seu personagem da frente, por exemplo, é ${cls}.` : ''}`;
    },
  },
  { titulo: 'Baixe um personagem', texto: 'Arraste uma carta de personagem da sua mão para a mesa e toque em “Baixar aqui”. Se ainda não for a sua vez, espere um instante.', feito: (ev, m) => ev.t === 'play' && ev.player === m.me, seletor: '.hand' },
  { titulo: 'Ataque!', texto: 'Toque num personagem seu que esteja pronto (em pé), escolha “Atacar” e depois o alvo. O jogo rola um d20 e soma o ATK: se o total for igual ou maior que a CA do alvo, ele leva 1 ferimento.', alvo: (m) => minhaUnidade(m, true), feito: (ev, m) => ev.t === 'strike' && meu(m, ev.attacker) },
  { titulo: 'Gasto e atordoado', texto: 'Quem agiu fica “gasto” (deitado): não age de novo até o próximo turno. Atordoado (deitado para o outro lado) demora um turno a mais para voltar. Toque em “Entendi” para seguir.' },
  { titulo: 'Passe a vez', texto: 'Quando não quiser fazer mais nada, toque no botão laranja “Passar”. Quando os dois passam seguidos, o turno acaba.', seletor: '.bigbtn', feito: (ev) => ev.t === 'phase' && ev.phase === 'ready' && ev.turn > turno0 },
  { titulo: 'Treino concluído', texto: 'Pronto! Continue a partida do seu jeito. Para sair, use a engrenagem e “Desistir”. Para ver o jogo explicado em vídeo, abra Jogar › Tutorial.' },
];

/** Nomes dos passos, para a página Tutorial. */
export const PASSOS_DO_TREINO = PASSOS.map((p) => p.titulo);

export class Coach {
  private i = 0;
  private card: HTMLElement;
  private hand: HTMLElement;
  private ring: HTMLElement;
  private timer = 0;
  private stopped = false;
  private passos: Passo[] = PASSOS;
  private pend = false;
  private click = (ev: Event) => {
    const p = this.passos[this.i];
    if (p?.dom === 'camera' && (ev.target as HTMLElement).closest?.('[data-cam]')) this.later(400);
  };

  constructor(private m: Match) {
    turno0 = m.e.s.turn;
    // sem mouse (celular/tablet) não há como mexer a câmera pelos botões do passo: pula esse passo
    if (window.matchMedia?.('(pointer: coarse)').matches) this.passos = PASSOS.filter((p) => p.dom !== 'camera');
    this.card = document.createElement('div');
    this.card.className = 'coach';
    this.hand = document.createElement('div');
    this.hand.className = 'coach-hand';
    this.hand.textContent = '👆';
    this.ring = document.createElement('div');
    this.ring.className = 'coach-ring';
    document.body.append(this.card, this.hand, this.ring);
    document.addEventListener('click', this.click, true);
    this.timer = window.setInterval(() => this.tick(), 250);
    this.render();
  }

  private render(): void {
    const p = this.passos[this.i];
    if (!p) return this.stop();
    this.pend = false;
    const pct = Math.round((this.i / (this.passos.length - 1)) * 100);
    const auto = !!(p.feito || p.dom);
    this.card.innerHTML = `<div class="ctop"><span>Passo ${this.i + 1} de ${this.passos.length}</span><i><u style="width:${pct}%"></u></i></div>
      <h4>${p.titulo}</h4><p>${typeof p.texto === 'function' ? p.texto(this.m) : p.texto}</p>
      <div class="cbtns">${this.i === this.passos.length - 1 ? '' : '<button class="btn-gray small" data-c="skip">Pular passo</button>'}<button class="btn-orange small" data-c="ok">${this.i === this.passos.length - 1 ? 'Fechar' : auto ? 'Já fiz' : 'Entendi'}</button></div>`;
    this.card.querySelector('[data-c="ok"]')!.addEventListener('click', () => (this.i === this.passos.length - 1 ? this.stop() : this.next()));
    this.card.querySelector('[data-c="skip"]')?.addEventListener('click', () => this.next());
    this.point();
  }

  private later(ms: number): void {
    if (this.pend) return;
    this.pend = true;
    setTimeout(() => this.next(), ms);
  }

  private next(): void {
    if (this.stopped) return;
    this.i++;
    this.render();
  }

  private point(): void {
    const p = this.passos[this.i];
    let pos: { x: number; y: number } | null = null;
    try {
      if (p?.seletor) {
        const r = document.querySelector(p.seletor)?.getBoundingClientRect();
        if (r && r.width) pos = { x: r.left + r.width / 2, y: r.top + r.height * 0.35 };
      }
      if (!pos && p?.alvo) pos = p.alvo(this.m);
    } catch {
      pos = null;
    }
    const show = !!pos && !this.stopped;
    for (const el of [this.hand, this.ring]) el.style.display = show ? '' : 'none';
    if (pos) {
      this.hand.style.left = pos.x + 'px';
      this.hand.style.top = pos.y + 'px';
      this.ring.style.left = pos.x + 'px';
      this.ring.style.top = pos.y + 'px';
    }
  }

  private tick(): void {
    if (this.stopped) return;
    if (this.m.over) return this.stop();
    const p = this.passos[this.i];
    this.point();
    if (p?.dom === 'zoom' && document.querySelector('.zoom')) this.later(700);
  }

  /** Chamado a cada evento do motor. */
  onFx(ev: Fx): void {
    if (this.stopped) return;
    const p = this.passos[this.i];
    if (p?.feito?.(ev, this.m)) this.later(700);
  }

  stop(): void {
    this.stopped = true;
    clearInterval(this.timer);
    document.removeEventListener('click', this.click, true);
    this.card.remove();
    this.hand.remove();
    this.ring.remove();
  }
}
