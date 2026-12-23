import { Coach } from './ui/coach.ts';
import { applyTextSize } from './ui/volume.ts';
// Ponto de entrada: menus do jeito do Arena, a mesa 3D e os três modos de jogo
// (contra o computador, criar sala, entrar com código).

import './styles.css';
import '@fontsource/oxanium/latin-600.css';
import '@fontsource/oxanium/latin-700.css';
import '@fontsource/oxanium/latin-800.css';
import '@fontsource/alegreya/latin-400-italic.css';
import '@fontsource/alegreya/latin-500.css';
import '@fontsource/alegreya/latin-700.css';
import './site.css';
import { Engine, GameOver } from './engine/engine.ts';
import { criarIA } from './engine/ai-fabrica.ts';
import { semCanceladas } from './engine/ai-senso.ts';
import { CARDS, deckByKey, isCustomDeck, registerDeck } from './engine/cards.ts';
import type { DeckDef } from './engine/cards.ts';
import type { IO } from './engine/types.ts';
import { preloadCards, portraitStyle } from './view/assets.ts';
import { Match } from './view/match.ts';
import { Menus, telaDoEndereco } from './ui/menus.ts';
import type { StartMode } from './ui/menus.ts';
import { hostRoom, joinRoom, newCode } from './net/online.ts';
import type { OnlineMode } from './net/online.ts';
import { sfx, playMusic } from './audio.ts';
import { initCampanha, fluxoCampanha, voltarCampanha } from './campanha/index.ts';

const canvas = document.getElementById('mesa') as HTMLCanvasElement;
const hud = document.getElementById('hud')!;
const menusEl = document.getElementById('menus')!;
const overlay = document.getElementById('overlay')!;

const match = new Match(canvas, hud);
const menus = new Menus(menusEl);
let inMatch = false;
let cancelOnline: (() => void) | null = null;
let rankedMatch = false;

declare global {
  interface Window {
    __wl?: { match: Match; menus: Menus; start: (m: StartMode) => void };
  }
}

// ------------------------------------------------------------------ laço de desenho

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (inMatch) {
    match.table.update(dt);
    match.table.render();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function fit() {
  if (inMatch) {
    match.table.resize();
    match.table.sync();
  }
}
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', () => setTimeout(fit, 250));

// ------------------------------------------------------------------ telas de transição

function showOverlay(html: string): HTMLElement {
  overlay.innerHTML = html;
  overlay.classList.add('on');
  return overlay;
}
function hideOverlay() {
  overlay.classList.remove('on');
  overlay.innerHTML = '';
}

let emCampanha = false; // partidas da campanha não contam no perfil do jogo

async function versus(myDeck: string, oppDeck: string, myName: string, oppName: string): Promise<void> {
  if (myDeck === 'campanha-heroi') emCampanha = true;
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

/** Mesa em pé (opção nas Configurações): só durante a partida; os menus continuam deitados. */
function applyOrientation() {
  const up = inMatch && localStorage.getItem('wl-orient') === 'portrait';
  document.body.classList.toggle('vertical', up);
  const nat = (window as unknown as { WLNative?: { setOrientation(o: string): void } }).WLNative;
  if (nat) nat.setOrientation(up ? 'portrait' : 'landscape');
  else {
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    o?.lock?.(up ? 'portrait' : 'landscape').catch(() => {});
  }
  setTimeout(fit, 400);
}
window.addEventListener('wl-orient', applyOrientation);
// ao abrir (ou recarregar no meio de uma partida em pé), a tela volta a ficar deitada
applyOrientation();
// aviso "vire o celular": um toque também destrava a tela
document.getElementById('rotate')?.addEventListener('click', applyOrientation);

function enterMatch(e: Engine, me: number) {
  menus.hide();
  hideOverlay();
  inMatch = true;
  applyOrientation();
  document.body.classList.add('playing');
  match.table.resize();
  match.start(e, me);
  playMusic('mesa');
}

/** Fecha a mesa de uma partida da campanha: sem registrar no perfil e sem voltar ao menu. */
function encerraCampanha() {
  emCampanha = false;
  inMatch = false;
  applyOrientation();
  document.body.classList.remove('playing');
  match.table.clearAll();
  match.onEmote = null;
  match.onConcede = null;
  document.querySelector('[data-k="end"]')?.classList.remove('on');
  playMusic('menu');
}

function leaveMatch() {
  if (emCampanha) {
    encerraCampanha();
    hideOverlay();
    return;
  }
  coach?.stop();
  coach = null;
  if (match.over && match.e) {
    const w = match.e.s.winner;
    const venci = w !== null && w >= 0 && match.e.team(w) === match.e.team(match.me);
    const ganho = menus.record(w === null || w < 0 ? null : venci, rankedMatch);
    if (rankedMatch && w !== null && w >= 0) setTimeout(() => match.toast(`Ranked: ${venci ? 'vitória' : 'derrota'}, +${ganho} de ouro`, false), 400);
  }
  cancelOnline?.();
  cancelOnline = null;
  rankedMatch = false;
  inMatch = false;
  applyOrientation();
  document.body.classList.remove('playing');
  match.table.clearAll();
  match.onEmote = null;
  match.onConcede = null;
  hideOverlay();
  menus.show('home');
  playMusic('menu');
}
match.onExit = leaveMatch;

// Campanha: telas próprias no #overlay; as missões rodam no mesmo motor e na mesma mesa.
initCampanha({
  versus,
  enterMatch,
  encerra: encerraCampanha,
  match,
  showOverlay,
  hideOverlay,
  sair: () => {
    menus.show('home');
    playMusic('menu');
  },
});

// ------------------------------------------------------------------ modos

let coach: Coach | null = null;

async function startAI(deck: string, oppDeck: string, levelKey: 'facil' | 'normal' | 'avancado' | 'llm', training = false, ranked = false, ghostName = 'Computador') {
  rankedMatch = ranked;
  // "Aleatório": sorteia entre os decks em que a IA daquele nível joga melhor. Deck escolhido pelo jogador é respeitado.
  if (oppDeck === 'random') {
    const { sortearDeck } = await import('./engine/deck-por-nivel.ts');
    oppDeck = sortearDeck(levelKey);
  }
  const name = menus.p.name;
  await versus(deck, oppDeck, name, ghostName);
  let ai: any;
  const io: IO = {
    ask: async (req) => {
      if (req.player === 0) return match.ask(req);
      if (match.concede) throw new GameOver(1); // quem desistiu foi o jogador 0
      await match.table.wait(req.kind === 'order' ? 650 : 380);
      return ai.answer(req);
    },
    fx: (ev, state) => {
      coach?.onFx(ev);
      return match.fx(ev, state);
    },
  };
  const e = new Engine(io, [deck, oppDeck], { names: [name, ghostName], maxTurns: 80 });
  
  if (levelKey === 'llm') {
    // 4ª IA: LLM pela internet (chave do jogador). Qualquer falha cai no bot avançado, nativo.
    const { createLLMAIPlayerIfConfigured } = await import('./engine/llm/index.ts');
    const llmAI = await createLLMAIPlayerIfConfigured(e, 1, menus.p);
    if (llmAI) {
      ai = semCanceladas(llmAI);
      match.oppLabel = 'IA LLM';
      llmAI.onStatus = (st: 'ok' | 'fallback', detalhe?: string) => {
        if (st === 'ok') {
          match.oppLabel = 'IA LLM';
          match.toast('IA LLM conectada: o oponente está usando o modelo escolhido.', false);
        } else {
          match.oppLabel = 'Computador (IA LLM fora do ar)';
          match.toast(`A IA LLM não está funcionando${detalhe ? ' (' + detalhe + ')' : ''}. Operando por ora com o bot avançado.`, false);
        }
      };
    } else {
      ai = criarIA(e, 1, 'avancado');
      match.oppLabel = 'Computador (IA LLM sem chave)';
      match.toast('IA LLM sem chave configurada (Opções). Operando com o bot avançado.', false);
    }
  } else {
    ai = criarIA(e, 1, levelKey);
    match.oppLabel = ghostName;
  }
  match.onEmote = (t) => {
    const replies = ['Boa!', 'Hmm…', 'Bom jogo.', 'Sua vez.'];
    setTimeout(() => match.showEmote(1, replies[Math.floor(Math.random() * replies.length)]), 900);
    void t;
  };
  enterMatch(e, 0);
  coach?.stop();
  coach = training ? new Coach(match) : null;
  e.run().catch((err) => {
    console.error(err);
    match.toast('Erro no motor de regras: ' + String(err));
  });
}

function startOnline(m: StartMode) {
  if (m.kind === 'campanha') return;
  const name = menus.p.name;
  const isHost = m.kind === 'host';
  const code = isHost ? newCode() : (m as { code: string }).code;
  const mode: OnlineMode = (m.kind === 'host' ? m.mode : undefined) ?? 'x2';
  const box = showOverlay(`<div class="lobby">
    <h2>${isHost ? 'Sala criada' : 'Entrando na sala'}${mode === 'x4' ? ' · X4, cada um por si' : mode === 'duo' ? ' · 2x2' : ''}</h2>
    <p>Jogando como <b>${name.replace(/[&<>"]/g, '')}</b></p>
    ${isHost ? `<div class="bigcode">${code}</div><p>Passe este código para ${mode === 'x2' ? 'o outro jogador' : 'os outros 3 jogadores'}.</p>` : `<div class="bigcode">${code}</div>`}
    <p class="lstatus">Conectando…</p>
    <ol class="lplayers"></ol>
    <div class="spinner"></div>
    <button class="btn-gray lcancel">Cancelar</button>
  </div>`);
  const status = (t: string) => {
    const s = box.querySelector('.lstatus');
    if (s) s.textContent = t;
  };
  box.querySelector('.lcancel')!.addEventListener('click', () => {
    cancelOnline?.();
    cancelOnline = null;
    hideOverlay();
    menus.show('home');
    playMusic('menu');
  });
  const t0 = Date.now();
  const hooks = {
    status,
    lobby: (names: string[], total: number, md: OnlineMode) => {
      if (total < 3) return;
      const h = box.querySelector('h2')!;
      h.textContent = `${isHost ? 'Sala criada' : 'Na sala'} · ${md === 'x4' ? 'X4, cada um por si' : '2x2, duplas sorteadas'}`;
      box.querySelector('.lplayers')!.innerHTML = Array.from({ length: total }, (_, i) => `<li class="${names[i] ? 'ok' : ''}">${names[i] ? names[i].replace(/[&<>"]/g, '') : 'aguardando…'}</li>`).join('');
      status(`Aguardando jogadores entrarem (${names.length} de ${total}). A partida começa sozinha quando a sala completar.`);
    },
    failed: (t: string) => {
      status(`${t} (após ${Math.round((Date.now() - t0) / 1000)} s)`);
      box.querySelector('.spinner')?.remove();
    },
    ready: async (e: Engine, me: number) => {
      if (e.s.players.length === 2) {
        const opp = e.s.players[1 - me];
        await versus(e.s.players[me].deckKey, opp.deckKey, e.s.players[me].name, opp.name);
      } else {
        // X4/2x2: sem a tela de duelo; as imagens dos quatro decks precisam estar carregadas antes da mesa.
        const ids = new Set<string>();
        for (const pl of e.s.players) for (const [id] of deckByKey(pl.deckKey).cards) ids.add(id);
        await preloadCards([...ids]);
      }
      enterMatch(e, me);
    },
  };
  cancelOnline = isHost ? hostRoom(code, name, m.deck, match, hooks, mode) : joinRoom(code, name, m.deck, match, hooks);
}

// Ranked sem servidor próprio: o código da sala é fixo. Quem chega primeiro cria a sala (anfitrião);
// quem chega depois vê que o código está em uso e entra nela. Passado 1 minuto sem ninguém,
// joga contra um "fantasma": a IA difícil com o deck do último adversário do ranked.
const RANK_CODE = 'RANK1';
const RANK_WAIT_MS = 60000;
const RLAST = 'wl-ranked-last';

function startRanked(m: StartMode) {
  if (m.kind === 'campanha') return;
  rankedMatch = true;
  const name = menus.p.name;
  const box = showOverlay(`<div class="lobby">
    <h2>Ranked</h2>
    <p>Jogando como <b>${name.replace(/[&<>"]/g, '')}</b></p>
    <p class="lstatus">Procurando um adversário…</p>
    <p class="lcount">Se ninguém entrar em 1 minuto, você joga contra um fantasma.</p>
    <div class="spinner"></div>
    <button class="btn-gray lcancel">Cancelar</button>
  </div>`);
  const status = (t: string) => {
    const s = box.querySelector('.lstatus');
    if (s) s.textContent = t;
  };
  let done = false;
  let tries = 0;
  const stop = () => {
    done = true;
    clearTimeout(ghostTimer);
    cancelOnline?.();
    cancelOnline = null;
  };
  box.querySelector('.lcancel')!.addEventListener('click', () => {
    stop();
    rankedMatch = false;
    hideOverlay();
    menus.show('home');
    playMusic('menu');
  });
  const ghostTimer = window.setTimeout(() => {
    if (done) return;
    stop();
    let oppDeck = '';
    let ghost = 'Fantasma';
    try {
      const last = JSON.parse(localStorage.getItem(RLAST) ?? 'null') as { name: string; deck: string; def?: DeckDef } | null;
      if (last) {
        if (last.def && isCustomDeck(last.def.key)) registerDeck(last.def);
        if (CARDS[deckByKey(last.deck)?.warlord ?? '']) {
          oppDeck = last.deck;
          ghost = `${last.name} (fantasma)`;
        }
      }
    } catch {
      /* sem registro: usa um deck aleatório */
    }
    void startAI(m.deck, oppDeck || 'random', 'avancado', false, true, ghost);
  }, RANK_WAIT_MS);
  const hooks = {
    status,
    ready: async (e: Engine, me: number) => {
      if (done) return;
      done = true;
      clearTimeout(ghostTimer);
      const opp = e.s.players[1 - me];
      try {
        localStorage.setItem(RLAST, JSON.stringify({ name: opp.name, deck: opp.deckKey, def: isCustomDeck(opp.deckKey) ? deckByKey(opp.deckKey) : undefined }));
      } catch {
        /* sem espaço: ignora */
      }
      await versus(e.s.players[me].deckKey, opp.deckKey, e.s.players[me].name, opp.name);
      enterMatch(e, me);
    },
    failed: (t: string) => {
      if (done) return;
      // sala ocupada -> entra nela; sala sumiu -> cria de novo (algumas tentativas)
      if (++tries <= 4 && (t.includes('em uso') || t.includes('peer-unavailable') || t.includes('Não achei'))) {
        cancelOnline?.();
        setTimeout(() => !done && attempt(t.includes('em uso')), 800);
      } else status(t);
    },
  };
  const attempt = (join: boolean) => {
    status(join ? 'Achei alguém esperando, entrando…' : 'Procurando um adversário…');
    cancelOnline = join ? joinRoom(RANK_CODE, name, m.deck, match, hooks) : hostRoom(RANK_CODE, name, m.deck, match, hooks);
  };
  attempt(false);
}

menus.onStart = (m) => {
  if (m.kind === 'ranked') startRanked(m);
  else if (m.kind === 'ai') void startAI(m.deck, m.oppDeck, m.level, m.training);
  else if (m.kind === 'campanha') fluxoCampanha();
  else startOnline(m);
};

window.__wl = { match, menus, start: (m) => menus.onStart?.(m) };

// Botão voltar do celular (chamado pelo MainActivity): fecha o que estiver aberto.
// Na mesa, sem nada aberto, abre as Opções em vez de sair do jogo. Devolve false para o app sair.
(window as unknown as { __wlBack: () => boolean }).__wlBack = () => {
  if (document.body.classList.contains('playing')) return match.back();
  if (voltarCampanha()) return true;
  return menus.closeTop();
};

// Tela cheia ao primeiro toque (navegador do celular; no aplicativo já é tela cheia).
// Clique de mouse não conta: no computador o site fica na janela.
document.addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType === 'mouse') return;
    const d = document.documentElement;
    if (!document.fullscreenElement && d.requestFullscreen && !(window as unknown as { Capacitor?: unknown }).Capacitor) d.requestFullscreen().catch(() => {});
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    o?.lock?.('landscape').catch(() => {});
  },
  { once: true },
);

applyTextSize();
// um link como …/#/regras abre direto naquela página
menus.show(telaDoEndereco());
menus.askNameIfNew();
playMusic('menu');
