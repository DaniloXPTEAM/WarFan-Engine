// Entrada isolada de TESTE da campanha (regra D do dono): abre direto no modo
// campanha usando o motor, as cartas e as imagens do projeto, SEM passar pelo
// menu do jogo. Nunca escreve no save normal (só warlord-campanha-v1).
// Abrir: campanha.html  ·  comando: npm run campanha  ·  build: npm run build:campanha
import '../styles.css';
import '@fontsource/oxanium/latin-600.css';
import '@fontsource/oxanium/latin-700.css';
import '@fontsource/oxanium/latin-800.css';
import '@fontsource/alegreya/latin-400-italic.css';
import '@fontsource/alegreya/latin-500.css';
import '@fontsource/alegreya/latin-700.css';
import { deckByKey } from '../engine/cards.ts';
import type { Engine } from '../engine/engine.ts';
import { preloadCards, portraitStyle } from '../view/assets.ts';
import { Match } from '../view/match.ts';
import { sfx } from '../audio.ts';
import { initCampanha, fluxoCampanha } from './index.ts';

const canvas = document.getElementById('mesa') as HTMLCanvasElement;
const hud = document.getElementById('hud')!;
const overlay = document.getElementById('overlay')!;

const match = new Match(canvas, hud);
let inMatch = false;

(window as unknown as Record<string, unknown>).__campEntry = true;

// ------------------------------------------------------------------ laço de desenho
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (inMatch) {
    match.table.update(dt);
    match.table.render();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function fit(): void {
  if (inMatch) {
    match.table.resize();
    match.table.sync();
  }
}
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', () => setTimeout(fit, 250));

// ------------------------------------------------------------------ overlay
function showOverlay(html: string): HTMLElement {
  overlay.innerHTML = html;
  overlay.classList.add('on');
  return overlay;
}
function hideOverlay(): void {
  overlay.classList.remove('on');
  overlay.innerHTML = '';
}

// ------------------------------------------------------------------ partida
async function versus(myDeck: string, oppDeck: string, myName: string, oppName: string): Promise<void> {
  const a = deckByKey(myDeck);
  const b = deckByKey(oppDeck);
  showOverlay(`<div class="vs">
    <div class="vside me"><div class="vart" style="${portraitStyle(a.warlord)}"></div><b>${myName}</b><small>${a.name}</small></div>
    <div class="vsword">VS</div>
    <div class="vside opp"><div class="vart" style="${portraitStyle(b.warlord)}"></div><b>${oppName}</b><small>${b.name}</small></div>
    <div class="vtip">Dica: personagens de nível 1 entram na 1ª fileira, de nível 2 na 2ª. A fileira de trás nunca pode ser maior que a da frente.</div>
  </div>`);
  sfx.turn();
  await Promise.all([preloadCards([...new Set([...a.cards, ...b.cards].map(([id]) => id))]), new Promise((r) => setTimeout(r, 1700))]);
}

function enterMatch(e: Engine, me: number): void {
  hideOverlay();
  inMatch = true;
  document.body.classList.add('playing');
  match.table.resize();
  match.start(e, me);
}

/** Fim de partida da campanha: fecha a tela de fim e limpa a mesa, sem menus
 *  do jogo e sem gravar no perfil normal. */
function encerra(): void {
  inMatch = false;
  document.body.classList.remove('playing');
  match.table.clearAll();
  match.onEmote = null;
  match.onConcede = null;
  document.querySelector('[data-k="end"]')?.classList.remove('on');
}

function leaveMatch(): void {
  encerra();
  hideOverlay();
}

match.onExit = leaveMatch;

initCampanha({
  versus,
  enterMatch,
  encerra,
  match,
  showOverlay,
  hideOverlay,
});

// Abre direto na campanha (sem menu).
fluxoCampanha();
