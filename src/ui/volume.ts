// Controles de volume (música e efeitos), usados nas Opções da partida e nas Configurações.
import { musicOn, musicVolume, setMusicOn, setMusicVolume, setSfxVolume, setSound, sfxVolume, soundOn, sfx } from '../audio.ts';

export function volumeHtml(): string {
  const row = (k: string, label: string, v: number, on: boolean) => `
    <label class="volrow" data-vol="${k}">
      <span>${label}</span>
      <input type="range" min="0" max="100" step="5" value="${on ? Math.round(v * 100) : 0}">
      <b>${on ? Math.round(v * 100) : 0}%</b>
    </label>`;
  const t = textSize();
  const sizes: [string, string][] = [
    ['1', 'Normal'],
    ['1.25', 'Grande'],
    ['1.5', 'Muito grande'],
  ];
  return `<div class="volbox"><h4 class="optsec">Som</h4>${row('mus', 'Música', musicVolume(), musicOn())}${row('sfx', 'Efeitos', sfxVolume(), soundOn())}
    <h4 class="optsec">Tela</h4>
    <div class="txtrow"><span>Tamanho do texto</span><div class="seg">${sizes.map(([k, n]) => `<button data-txt="${k}" class="${String(t) === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <div class="txtrow"><span>Mesa da partida</span><div class="seg">${[['landscape', 'Deitada'], ['portrait', 'Em pé (cartas maiores)']].map(([k, n]) => `<button data-orient="${k}" class="${(localStorage.getItem('wl-orient') || 'landscape') === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <div class="txtrow"><span>Fundo da mesa</span><div class="seg">${[['mesa', 'Gravura de batalha'], ['warlord', 'Fundo do Warlord']].map(([k, n]) => `<button data-fundo="${k}" class="${(localStorage.getItem('wl-fundo') || 'mesa') === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
    <h4 class="optsec">Dados</h4>
    <div class="txtrow"><span>Cor dos seus dados</span><div class="seg dicecols">${DICE_COLORS.map((c) => `<button data-dice="${c.key}" class="${diceColor().key === c.key ? 'on' : ''}" title="${c.name}"><i style="background:${c.css}"></i>${c.name}</button>`).join('')}</div></div></div>`;
}

/** Cores para os dados do jogador (o oponente usa sempre o salmão). "glass" = transparente. */
export const DICE_COLORS = [
  { key: 'gelo', name: 'Gelo', hex: 0xd8efff, css: '#d8efff', glass: false },
  { key: 'rubi', name: 'Rubi', hex: 0xb3121f, css: 'rgba(179,18,31,0.8)', glass: true },
  { key: 'safira', name: 'Safira', hex: 0x1f4fb8, css: 'rgba(31,79,184,0.8)', glass: true },
  { key: 'esmeralda', name: 'Esmeralda', hex: 0x138a4a, css: 'rgba(19,138,74,0.8)', glass: true },
  { key: 'ametista', name: 'Ametista', hex: 0x7a2fb8, css: 'rgba(122,47,184,0.8)', glass: true },
  { key: 'ouro', name: 'Ouro', hex: 0xe8b84a, css: '#e8b84a', glass: false },
  { key: 'onix', name: 'Ônix', hex: 0x3a3a42, css: '#3a3a42', glass: false },
  { key: 'marfim', name: 'Marfim', hex: 0xf2e2c0, css: '#f2e2c0', glass: false },
];
export function diceColor(): (typeof DICE_COLORS)[number] {
  const k = localStorage.getItem('wl-dice');
  return DICE_COLORS.find((c) => c.key === k) ?? DICE_COLORS[0];
}

/** Tamanho dos avisos e textos da partida (para quem enxerga pouco). Fica salvo no aparelho. */
export function textSize(): number {
  return Number(localStorage.getItem('wl-txt') || '1') || 1;
}
export function applyTextSize(v = textSize()): void {
  document.documentElement.style.setProperty('--txt', String(v));
}

/** Liga os controles: 0% desliga, qualquer outro valor liga e ajusta. */
export function bindVolume(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.volrow').forEach((r) => {
    const input = r.querySelector('input')!;
    const out = r.querySelector('b')!;
    input.addEventListener('input', () => {
      const v = Number(input.value) / 100;
      out.textContent = `${input.value}%`;
      if (r.dataset.vol === 'mus') {
        if (v > 0) setMusicVolume(v);
        if ((v > 0) !== musicOn()) setMusicOn(v > 0);
      } else {
        if (v > 0) setSfxVolume(v);
        if ((v > 0) !== soundOn()) setSound(v > 0);
      }
    });
    input.addEventListener('change', () => {
      if (r.dataset.vol === 'sfx') sfx.click();
    });
  });
  root.querySelectorAll<HTMLElement>('[data-orient]').forEach((b) =>
    b.addEventListener('click', () => {
      localStorage.setItem('wl-orient', b.dataset.orient!);
      root.querySelectorAll('[data-orient]').forEach((x) => x.classList.toggle('on', x === b));
      sfx.click();
      window.dispatchEvent(new Event('wl-orient'));
    }),
  );
  root.querySelectorAll<HTMLElement>('[data-fundo]').forEach((b) =>
    b.addEventListener('click', () => {
      localStorage.setItem('wl-fundo', b.dataset.fundo!);
      root.querySelectorAll('[data-fundo]').forEach((x) => x.classList.toggle('on', x === b));
      sfx.click();
      window.dispatchEvent(new Event('wl-fundo'));
    }),
  );
  root.querySelectorAll<HTMLElement>('[data-dice]').forEach((b) =>
    b.addEventListener('click', () => {
      localStorage.setItem('wl-dice', b.dataset.dice!);
      root.querySelectorAll('[data-dice]').forEach((x) => x.classList.toggle('on', x === b));
      sfx.click();
    }),
  );
  root.querySelectorAll<HTMLElement>('[data-txt]').forEach((b) =>
    b.addEventListener('click', () => {
      localStorage.setItem('wl-txt', b.dataset.txt!);
      applyTextSize(Number(b.dataset.txt));
      root.querySelectorAll('[data-txt]').forEach((x) => x.classList.toggle('on', x === b));
      sfx.click();
    }),
  );
}
