// Efeitos sintetizados na hora + música de fundo (faixas CC0, ver public/musica/CREDITOS.txt).

let ctx: AudioContext | null = null;
let enabled = localStorage.getItem('wl-sound') !== 'off';

export function soundOn(): boolean {
  return enabled;
}
export function setSound(on: boolean): void {
  enabled = on;
  localStorage.setItem('wl-sound', on ? 'on' : 'off');
}

// volumes (0 a 1), guardados no aparelho
const vol = (k: string, d: number) => {
  const v = Number(localStorage.getItem(k));
  return localStorage.getItem(k) === null || Number.isNaN(v) ? d : Math.min(1, Math.max(0, v));
};
let sfxVol = vol('wl-sfx-vol', 0.8);
let musVol = vol('wl-music-vol', 0.5);
let duck = 1; // 1 = normal; menor enquanto uma voz/vídeo fala por cima da música
let master: GainNode | null = null;

export function sfxVolume(): number {
  return sfxVol;
}
export function setSfxVolume(v: number): void {
  sfxVol = Math.min(1, Math.max(0, v));
  localStorage.setItem('wl-sfx-vol', String(sfxVol));
  if (master) master.gain.value = sfxVol;
}
/** Abaixa (ou volta) a música sem mexer no ajuste do jogador. */
export function duckMusic(f: number): void {
  duck = Math.min(1, Math.max(0, f));
  if (cur && !cur.el.paused) cur.el.volume = MUSIC_VOL * musVol * duck;
}
export function musicVolume(): number {
  return musVol;
}
export function setMusicVolume(v: number): void {
  musVol = Math.min(1, Math.max(0, v));
  localStorage.setItem('wl-music-vol', String(musVol));
  if (cur && !cur.el.paused) cur.el.volume = MUSIC_VOL * musVol * duck;
}

/** Saída dos efeitos (passa pelo volume de efeitos). */
function out(c: AudioContext): AudioNode {
  if (!master) {
    master = c.createGain();
    master.gain.value = sfxVol;
    master.connect(c.destination);
  }
  return master;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function noise(dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass'): void {
  const c = ac();
  if (!c) return;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(out(c));
  src.start();
}

function tone(f0: number, f1: number, dur: number, gain: number, type: OscillatorType = 'sine', delay = 0): void {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out(c));
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  card: () => noise(0.12, 2400, 0.8, 0.35),
  play: () => {
    noise(0.18, 900, 0.7, 0.5);
    tone(180, 90, 0.2, 0.25, 'triangle');
  },
  dice: () => {
    for (let k = 0; k < 6; k++) setTimeout(() => noise(0.04, 3000 - k * 200, 2, 0.25), k * 70);
  },
  hit: () => {
    noise(0.25, 700, 0.6, 0.8);
    tone(140, 50, 0.25, 0.4, 'square');
  },
  miss: () => noise(0.3, 5000, 0.5, 0.25, 'highpass'),
  death: () => {
    tone(300, 60, 0.7, 0.35, 'sawtooth');
    noise(0.6, 400, 0.5, 0.4);
  },
  magic: () => {
    tone(600, 1200, 0.35, 0.15, 'sine');
    tone(900, 1800, 0.35, 0.1, 'sine', 0.08);
  },
  click: () => tone(900, 700, 0.06, 0.12, 'triangle'),
  turn: () => {
    tone(392, 392, 0.18, 0.15, 'triangle');
    tone(523, 523, 0.25, 0.15, 'triangle', 0.15);
  },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.4, 0.18, 'triangle', i * 0.14)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, f * 0.98, 0.45, 0.16, 'triangle', i * 0.2)),
};

// ------------------------------------------------------------------ música de fundo

type Track = 'menu' | 'mesa' | null;
const PLAYLIST: Record<Exclude<Track, null>, string[]> = {
  menu: ['musica/menu.ogg', 'musica/menu-2.ogg', 'musica/menu-3.ogg'],
  mesa: ['musica/mesa-1.ogg', 'musica/mesa-2.ogg', 'musica/mesa-3.ogg', 'musica/mesa-4.ogg', 'musica/mesa-5.ogg'],
};
const MUSIC_VOL = 0.38;
let musicEnabled = localStorage.getItem('wl-music') !== 'off';
let wanted: Track = null;
let cur: { el: HTMLAudioElement; track: Track } | null = null;
let nextIdx = 0;

export function musicOn(): boolean {
  return musicEnabled;
}
export function setMusicOn(on: boolean): void {
  musicEnabled = on;
  localStorage.setItem('wl-music', on ? 'on' : 'off');
  if (!on) fadeOut(cur?.el ?? null);
  else if (cur) {
    cur.el.volume = MUSIC_VOL * musVol * duck;
    cur.el.play().catch(() => {});
  } else playMusic(wanted);
}

function fade(el: HTMLAudioElement, to: number, ms: number, done?: () => void): void {
  const from = el.volume;
  const t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    el.volume = from + (to - from) * k;
    if (k < 1) requestAnimationFrame(step);
    else done?.();
  };
  requestAnimationFrame(step);
}
function fadeOut(el: HTMLAudioElement | null): void {
  if (!el) return;
  fade(el, 0, 700, () => el.pause());
}

/** Troca a música com transição. 'mesa' alterna entre as faixas da partida. */
export function playMusic(track: Track): void {
  wanted = track;
  if (!musicEnabled) return;
  if (cur && cur.track === track && !cur.el.paused) return;
  const old = cur?.el ?? null;
  cur = null;
  fadeOut(old);
  if (!track) return;
  const list = PLAYLIST[track];
  const src = list[nextIdx++ % list.length];
  const el = new Audio(src);
  el.volume = 0;
  el.loop = list.length === 1;
  el.addEventListener('ended', () => {
    if (cur?.el === el) {
      cur = null;
      playMusic(track);
    }
  });
  cur = { el, track };
  el.play()
    .then(() => fade(el, MUSIC_VOL * musVol * duck, 1200))
    .catch(() => {
      // O navegador só deixa tocar depois do primeiro toque: tenta de novo nesse momento.
      cur = null;
      const retry = () => playMusic(wanted);
      document.addEventListener('pointerdown', retry, { once: true });
    });
}

// Pausa a música quando o app vai para o fundo (tela desligada, outro app).
document.addEventListener('visibilitychange', () => {
  if (!cur) return;
  if (document.hidden) cur.el.pause();
  else if (musicEnabled) cur.el.play().catch(() => {});
});
