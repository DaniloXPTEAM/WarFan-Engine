// Partida online pelo código da sala (PeerJS, servidor público gratuito de sinalização).
// Quem cria a sala roda o motor de regras ("anfitrião") e manda para o outro aparelho
// cada efeito com o estado já filtrado (sem a mão do anfitrião nem os baralhos).
// O convidado só mostra a mesa e devolve as próprias escolhas.

import Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import { Engine, GameOver, sanitizeFor } from '../engine/engine.ts';
import type { Answer, Fx, IO, Req, State } from '../engine/types.ts';
import { deckByKey, isCustomDeck, registerDeck } from '../engine/cards.ts';
import type { DeckDef } from '../engine/cards.ts';
import type { Match } from '../view/match.ts';

const PREFIX = 'warlord-sots-mesa-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

type Msg =
  | { t: 'hello'; name: string; deck: string; def?: DeckDef; small?: boolean }
  | { t: 'lobby'; names: string[]; total: number; mode: OnlineMode }
  | { t: 'no'; why: string }
  | { t: 'start'; decks: string[]; names: string[]; state: State; defs?: DeckDef[]; me: number; teams?: number[] }
  | { t: 'fx'; ev: Fx; state: State }
  | { t: 'ask'; id: number; req: Req }
  | { t: 'answer'; id: number; a: Answer }
  | { t: 'emote'; text: string }
  | { t: 'concede' }
  | { t: 'bye' };

export function newCode(): string {
  let s = '';
  for (let i = 0; i < 5; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return s;
}

/** x2: um contra um; x4: cada um por si; duo: 2x2 com duplas sorteadas. */
export type OnlineMode = 'x2' | 'x4' | 'duo';
export const SO_NO_SITE = 'Os modos de 4 jogadores (X4 e 2x2) precisam de tela grande. Acesse pelo site warfan.opportunity.ia.br no computador.';
/** App instalado ou tela de celular: não cabe a mesa de 4. */
export const smallScreen = (): boolean => !!(window as unknown as { Capacitor?: unknown }).Capacitor || Math.min(screen.width, screen.height) < 700;

export interface OnlineHooks {
  status: (t: string) => void;
  /** Sala de 4: quem já entrou. */
  lobby?: (names: string[], total: number, mode: OnlineMode) => void;
  /** O motor/espelho está pronto: a tela da partida deve abrir. */
  ready: (e: Engine, me: number) => void | Promise<void>;
  failed: (t: string) => void;
}

/** Cria a sala e espera os outros entrarem. Devolve uma função para cancelar. */
export function hostRoom(code: string, myName: string, myDeck: string, match: Match, hooks: OnlineHooks, mode: OnlineMode = 'x2'): () => void {
  const peer = new Peer(PREFIX + code, { debug: 0 });
  const total = mode === 'x2' ? 2 : 4;
  interface Guest {
    c: DataConnection;
    name: string;
    deck: string;
    def?: DeckDef;
    seat: number;
  }
  const guests: Guest[] = [];
  let engine: Engine | null = null;
  let mySeat = 0;
  let askId = 0;
  const waiting = new Map<number, { seat: number; resolve: (a: Answer) => void; reject: (e: unknown) => void }>();
  let finished = false;

  const send = (g: Guest, m: Msg) => {
    try {
      g.c.send(m);
    } catch {
      /* conexão caiu: tratado em close */
    }
  };
  const names = () => [myName, ...guests.map((g) => g.name)];
  const lobby = () => {
    hooks.lobby?.(names(), total, mode);
    for (const g of guests) send(g, { t: 'lobby', names: names(), total, mode });
  };
  const abortRemote = (winner: number) => {
    for (const w of waiting.values()) w.reject(new GameOver(winner));
    waiting.clear();
  };
  /** O anfitrião vence/termina a partida (o outro saiu no X2). */
  const endNow = (winner: number) => {
    abortRemote(winner);
    match.forced = winner;
    match.concede = true;
    if (match.pending) {
      const p = match.pending;
      match.pending = null;
      p.reject(new GameOver(winner));
    }
  };
  /** Saiu no meio: no X2 a partida acaba; com 4, só ele sai. */
  const left = (g: Guest) => {
    if (!engine || match.over || finished) return;
    match.toast(`${g.name} saiu da sala.`);
    if (total === 2) return endNow(mySeat);
    engine.dropped.add(g.seat);
    for (const [id, w] of waiting)
      if (w.seat === g.seat) {
        waiting.delete(id);
        w.resolve(-1);
      }
  };

  const start = () => {
    // lugares (e, no 2x2, as duplas 0+2 contra 1+3) sorteados; no X2 o anfitrião é o primeiro
    const order = [null, ...guests] as (Guest | null)[];
    if (total > 2)
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    mySeat = order.indexOf(null);
    order.forEach((g, seat) => g && (g.seat = seat));
    const decks = order.map((g) => g?.deck ?? myDeck);
    const who = order.map((g) => g?.name ?? myName);
    const teams = mode === 'duo' ? [0, 1, 0, 1] : undefined;
    const io: IO = {
      ask: (req) => {
        if (req.player === mySeat) return match.ask(req);
        const g = guests.find((x) => x.seat === req.player)!;
        const id = ++askId;
        if (match.concede) return Promise.reject(new GameOver(match.forced ?? 1));
        return new Promise<Answer>((resolve, reject) => {
          waiting.set(id, { seat: g.seat, resolve, reject });
          send(g, { t: 'ask', id, req });
        });
      },
      fx: async (ev, state) => {
        for (const g of guests) send(g, { t: 'fx', ev, state: sanitizeFor(state, g.seat) });
        await match.fx(ev, state);
        if (ev.t === 'gameover') {
          finished = true;
          setTimeout(() => peer.destroy(), 4000);
        }
      },
    };
    engine = new Engine(io, decks, { names: who, teams });
    match.oppLabel = guests[0].name;
    match.onEmote = (text) => guests.forEach((g) => send(g, { t: 'emote', text }));
    match.onConcede = () => abortRemote(engine!.foes(mySeat)[0]);
    const defs = decks.filter(isCustomDeck).map(deckByKey);
    for (const g of guests) send(g, { t: 'start', decks, names: who, state: sanitizeFor(engine.s, g.seat), defs, me: g.seat, teams });
    const eng = engine;
    // A mesa precisa estar aberta antes do primeiro efeito.
    void Promise.resolve(hooks.ready(eng, mySeat)).then(() => eng.run());
  };

  peer.on('open', () => {
    hooks.status(total === 2 ? 'Sala criada. Passe o código para o outro jogador.' : 'Sala criada. Passe o código para os outros 3 jogadores.');
    lobby();
  });
  peer.on('error', (err) => {
    if (finished) return;
    const type = (err as { type?: string }).type;
    if (type === 'unavailable-id') hooks.failed('Esse código já está em uso. Tente de novo.');
    else if (type === 'network' || type === 'server-error' || type === 'socket-error') hooks.failed('Sem conexão com o servidor de salas [' + type + ']. Confira a internet.');
    else if (!engine) hooks.failed('Erro ao criar a sala: ' + (type ?? String(err)));
  });
  peer.on('connection', (c) => {
    let me: Guest | null = null;
    const refuse = (why: string) => {
      try {
        c.send({ t: 'no', why } satisfies Msg);
      } catch {
        /* já caiu */
      }
      setTimeout(() => c.close(), 500);
    };
    c.on('data', (raw) => {
      const m = raw as Msg;
      if (m.t === 'hello' && !me) {
        if (engine || guests.length >= total - 1) return refuse('A sala já está cheia.');
        if (total > 2 && m.small) return refuse(SO_NO_SITE);
        // Deck montado pelo convidado: chega junto no 'hello' e entra na lista deste aparelho.
        if (m.def && isCustomDeck(m.def.key)) registerDeck(m.def);
        let name = m.name || 'Convidado';
        for (let k = 2; names().includes(name); k++) name = `${m.name || 'Convidado'} ${k}`;
        me = { c, name, deck: m.deck, def: m.def, seat: -1 };
        guests.push(me);
        lobby();
        if (guests.length === total - 1) start();
      } else if (!me) return;
      else if (m.t === 'answer') {
        const w = waiting.get(m.id);
        if (w && w.seat === me.seat) {
          waiting.delete(m.id);
          w.resolve(m.a);
        }
      } else if (m.t === 'emote') match.showEmote(me.seat, m.text);
      else if (m.t === 'concede') left(me);
    });
    c.on('close', () => {
      if (!me || finished) return;
      if (engine) return left(me);
      guests.splice(guests.indexOf(me), 1);
      me = null;
      lobby();
    });
  });
  return () => {
    finished = true;
    for (const g of guests) send(g, { t: 'bye' });
    setTimeout(() => peer.destroy(), 300);
  };
}

/** Entra na sala do primo pelo código. */
export function joinRoom(code: string, myName: string, myDeck: string, match: Match, hooks: OnlineHooks): () => void {
  const peer = new Peer({ debug: 0 });
  let conn: DataConnection | null = null;
  let mirror: Engine | null = null;
  let chain: Promise<void> = Promise.resolve();
  let finished = false;
  const send = (m: Msg) => {
    try {
      conn?.send(m);
    } catch {
      /* ignorado */
    }
  };

  let inLobby = false;
  let seat = 1;
  const timer = window.setTimeout(() => {
    if (!mirror && !finished && !inLobby) hooks.failed('Não achei a sala. Confira o código e se o outro celular está com a sala aberta.');
  }, 15000);

  peer.on('error', (err) => {
    if (finished) return;
    const type = (err as { type?: string }).type;
    clearTimeout(timer);
    if (type === 'peer-unavailable') hooks.failed('Sala não encontrada [peer-unavailable]. Confira o código.');
    else if (!mirror) hooks.failed('Erro de conexão: ' + (type ?? String(err)));
  });
  peer.on('open', () => {
    hooks.status('Procurando a sala ' + code + '…');
    conn = peer.connect(PREFIX + code.toUpperCase(), { reliable: true });
    conn.on('open', () => {
      hooks.status('Conectado! Esperando o anfitrião…');
      send({ t: 'hello', name: myName, deck: myDeck, def: isCustomDeck(myDeck) ? deckByKey(myDeck) : undefined, small: smallScreen() });
    });
    conn.on('data', (raw) => {
      const m = raw as Msg;
      if (m.t === 'lobby') {
        inLobby = true;
        if (m.total > 2) hooks.lobby?.(m.names, m.total, m.mode);
      } else if (m.t === 'no') {
        clearTimeout(timer);
        finished = true;
        hooks.failed(m.why);
      } else if (m.t === 'start') {
        clearTimeout(timer);
        const dummy: IO = { ask: () => new Promise(() => {}), fx: async () => {} };
        for (const d of m.defs ?? []) if (isCustomDeck(d.key)) registerDeck(d);
        seat = m.me;
        mirror = new Engine(dummy, m.decks, { names: m.names, teams: m.teams });
        mirror.s = m.state;
        match.oppLabel = m.names[seat === 0 ? 1 : 0];
        match.onEmote = (text) => send({ t: 'emote', text });
        match.onConcede = () => send({ t: 'concede' });
        const mir = mirror;
        chain = chain.then(() => hooks.ready(mir, seat));
      } else if (m.t === 'fx') {
        chain = chain.then(async () => {
          if (!mirror) return;
          mirror.s = m.state;
          await match.fx(m.ev, m.state);
          if (m.ev.t === 'gameover') {
            finished = true;
            setTimeout(() => peer.destroy(), 4000);
          }
        });
      } else if (m.t === 'ask') {
        chain = chain.then(() => {
          match.ask(m.req).then(
            (a) => send({ t: 'answer', id: m.id, a }),
            () => {
              /* desistência: a mensagem 'concede' já foi enviada */
            },
          );
        });
      } else if (m.t === 'emote') match.showEmote(0, m.text);
      else if (m.t === 'bye' && !match.over) match.toast('O anfitrião fechou a sala.');
    });
    conn.on('close', () => {
      if (!finished && mirror && !match.over) {
        match.toast('Conexão perdida com o outro jogador.');
        match.over = true;
        match.endScreen(-1);
      }
    });
  });
  return () => {
    finished = true;
    clearTimeout(timer);
    setTimeout(() => peer.destroy(), 300);
  };
}
