// Pacotes (boosters) por facção e a animação de abertura no estilo do Magic: Arena:
// o pacote balança, a parte de cima rasga e voa, um clarão sai, as cartas são distribuídas viradas para baixo
// e cada uma vira com um toque (as raras ganham brilho dourado). O pacote usa uma arte nossa por
// facção (não é a embalagem oficial), com o emblema da facção na fita.

import { CARDS, cardImageSmall } from '../engine/cards.ts';
import type { CardDef, Faction } from '../engine/cards.ts';
import { sfx } from '../audio.ts';

export const FACOES: { k: Faction; nome: string; emb: string; cor: string; cor2: string; lema: string }[] = [
  { k: 'nothrog', nome: 'Legiões da Ferrugem', emb: '154', cor: '#c4411f', cor2: '#5a1408', lema: 'Clãs de guerra que desmontam máquinas antigas para fazer armas e aríetes. Nada que enferruja se perde.' },
  { k: 'forges', nome: 'Clãs das Forjas', emb: '038', cor: '#d19a35', cor2: '#5a3a0a', lema: 'Artífices anões que martelam relíquias até elas obedecerem. Às vezes obedecem.' },
  { k: 'deverenian', nome: 'Império de Aurivale', emb: '006', cor: '#b3283a', cor2: '#4a0d17', lema: 'A cidade branca governa em nome de videntes que leem máquinas antigas como se fossem profecias.' },
  { k: 'mercenary', nome: 'Guildas da Sucata', emb: '098', cor: '#4f7cb5', cor2: '#122a4a', lema: 'Catadores que vendem o que acham nas ruínas. Arma, remédio ou bomba: o preço é o mesmo.' },
  { k: 'freekingdoms', nome: 'Aldeias de Lumeira', emb: '075', cor: '#3f9b66', cor2: '#0f3a24', lema: 'Aldeias livres onde a mata engoliu as ruínas, e os guardiões carregam a luz que nasce delas.' },
  { k: 'elves', nome: 'Corte do Crepúsculo', emb: '061', cor: '#7a55c2', cor2: '#2a1650', lema: 'Uma corte que ainda lembra o mundo anterior e não deixa que os mortos parem de trabalhar.' },
  { k: 'chosen', nome: 'Voz Enterrada', emb: 'chosen', cor: '#a0196f', cor2: '#2a0a22', lema: 'Um culto que escuta uma máquina soterrada. Ela responde, e esse é o problema.' },
];
export const PRECO_PACOTE = 1000;

/** Folio (carta metalizada): só sai de booster, nunca de baralho. A imagem do folio é a do próprio usuário: `cartas/<id>F.webp` e
 *  `cartas/m/<id>F.webp`; enquanto ela não existir, aparece a imagem normal. Começo: as 2 cartas mais raras de cada uma das 5 facções
 *  dos decks prontos (10 cartas). */
export const CHANCE_FOLIO = 0.1;
export const FOLIO: Partial<Record<Faction, string[]>> = (() => {
  const out: Partial<Record<Faction, string[]>> = {};
  for (const k of ['nothrog', 'forges', 'deverenian', 'mercenary', 'freekingdoms'] as Faction[]) {
    out[k] = Object.values(CARDS)
      .filter((c) => !c.token && c.type === 'character' && (c.faction === k || c.faction2 === k) && (c.warlord || c.unique || c.epic || c.level >= 5))
      .sort((a, b) => Number(!!b.warlord) - Number(!!a.warlord) || b.level - a.level || a.id.localeCompare(b.id))
      .slice(0, 2)
      .map((c) => c.id);
  }
  return out;
})();
/** Imagem pequena da carta; no folio tenta `<id>F` e cai na normal se o arquivo ainda não existe. */
export const imgFolio = (id: string, foil: boolean): string => {
  const n = cardImageSmall(id);
  return foil ? `<img src="${n.replace(/\.webp/, 'F.webp')}" onerror="this.onerror=null;this.src='${n}'" alt="">` : `<img src="${n}" alt="">`;
};

export type Raridade = 'comum' | 'incomum' | 'rara';
export function raridade(c: CardDef): Raridade {
  if (c.warlord || c.unique || c.epic || c.level >= 5) return 'rara';
  if (c.level >= 3) return 'incomum';
  return 'comum';
}

const pick = <T,>(a: T[], n: number): T[] => {
  const pool = [...a];
  const out: T[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
};

/** 8 cartas: 3 personagens comuns, 1 incomum, 2 ações, 1 item e 1 rara da facção. */
export function sortearPacote(k: Faction): CardDef[] {
  const all = Object.values(CARDS).filter((c) => !c.token);
  const nac = (c: CardDef) => c.faction === k || c.faction2 === k;
  const chars = all.filter((c) => c.type === 'character' && nac(c));
  const out = [
    ...pick(chars.filter((c) => raridade(c) === 'comum'), 3),
    ...pick(chars.filter((c) => raridade(c) === 'incomum'), 1),
    ...pick(all.filter((c) => c.type === 'action' && !c.faction), 2),
    ...pick(all.filter((c) => c.type === 'item' && !c.faction), 1),
    ...pick(chars.filter((c) => raridade(c) === 'rara' && !c.warlord).concat(chars.filter((c) => c.warlord)), 1),
  ];
  while (out.length < 8) out.push(...pick(all, 1));
  return out.sort(() => Math.random() - 0.5);
}

/** O pacote: a arte da facção (public/ui/pacote-*.webp) com a fita do nome por cima. */
export function pacoteHtml(f: (typeof FACOES)[number], extra = ''): string {
  return `<div class="pkbox ${extra}" style="--c:${f.cor};--c2:${f.cor2}">
    <img class="pkimg" src="ui/pacote-${f.k}.webp" alt="" draggable="false"><i class="pkfoil"></i>
    <div class="pkfita"><img src="faccoes/${f.emb}.webp" alt=""><b>${f.nome}</b></div>
  </div>`;
}

/** Toca a abertura. `onZoom` amplia uma carta; `onDone` roda ao clicar em Continuar. */
export function abrirPacote(host: HTMLElement, f: (typeof FACOES)[number], onZoom: (id: string) => void, onDone: () => void, onCards: (ids: string[], foils: string[]) => void = () => {}): void {
  const cartas = sortearPacote(f.k);
  const foils = new Set<string>();
  const lista = FOLIO[f.k] ?? [];
  const ir = cartas.findIndex((c) => raridade(c) === 'rara');
  if (ir >= 0 && lista.length && Math.random() < CHANCE_FOLIO) {
    const id = lista[Math.floor(Math.random() * lista.length)];
    if (!cartas.some((c) => c.id === id)) cartas[ir] = CARDS[id];
    foils.add(id);
  }
  onCards(cartas.map((c) => c.id), [...foils]);
  const el = document.createElement('div');
  el.className = 'pkfx';
  el.style.setProperty('--c', f.cor);
  el.style.setProperty('--c2', f.cor2);
  el.innerHTML = `<div class="pk-bg"></div>
    <div class="pk-stage"><div class="pk-pack" role="button" tabindex="0" aria-label="Abrir pacote">
        <div class="pk-half top">${pacoteHtml(f)}</div><div class="pk-half bot">${pacoteHtml(f)}</div><i class="pk-sheen"></i>
      </div><p class="pk-hint"><b>${f.nome}</b><br>Toque no pacote para abrir</p></div>
    <div class="pk-flash"></div><div class="pk-cards"></div>
    <div class="pk-btns"><button class="btn-blue" data-r="all">Pular</button><button class="btn-orange big" data-r="done" disabled>Continuar</button></div>`;
  host.appendChild(el);
  const pack = el.querySelector<HTMLElement>('.pk-pack')!;
  const cards = el.querySelector<HTMLElement>('.pk-cards')!;
  const done = el.querySelector<HTMLButtonElement>('[data-r="done"]')!;
  const skip = el.querySelector<HTMLButtonElement>('[data-r="all"]')!;
  skip.textContent = 'Pular';
  skip.hidden = true;
  let aberto = false;
  const timers: number[] = [];
  const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
  const fim = () => {
    if ([...cards.children].every((x) => x.classList.contains('up'))) {
      done.disabled = false;
      skip.hidden = true;
    }
  };
  const virar = (c: HTMLElement) => {
    if (c.classList.contains('up')) return;
    c.classList.add('up');
    if (c.classList.contains('rara')) {
      sfx.win();
      el.classList.add('rarefx');
      at(700, () => el.classList.remove('rarefx'));
    } else sfx.card();
    fim();
  };
  /** faíscas que saem do pacote (vetores sorteados, animadas por CSS). */
  const faiscas = (n: number) => {
    const box = el.querySelector('.pk-stage')!;
    for (let i = 0; i < n; i++) {
      const sp = document.createElement('i');
      sp.className = 'pk-spark';
      const ang = Math.random() * Math.PI * 2;
      const d = 90 + Math.random() * 260;
      sp.style.cssText = `--dx:${Math.cos(ang) * d}px;--dy:${Math.sin(ang) * d - 40}px;--s:${0.5 + Math.random() * 1.2};--t:${0.7 + Math.random() * 0.9}s`;
      box.appendChild(sp);
      setTimeout(() => sp.remove(), 1800);
    }
  };
  const abrir = () => {
    if (aberto) return;
    aberto = true;
    el.querySelector('.pk-hint')!.remove();
    pack.classList.add('shake');
    sfx.magic();
    faiscas(10);
    // 1) o pacote treme e vaza luz; 2) raios e clarão, a embalagem rasga; 3) as cartas saem uma a uma; 4) viram em sequência
    at(850, () => {
      pack.classList.add('rip');
      el.classList.add('burst');
      faiscas(34);
      sfx.win();
    });
    at(1500, () => {
      const ord = [...cartas].sort((x, y) => (raridade(x) === 'rara' ? 1 : 0) - (raridade(y) === 'rara' ? 1 : 0));
      cards.innerHTML = ord
        .map((c, i) => {
          const r = raridade(c);
          const fo = foils.has(c.id);
          return `<button class="pk-card ${r === 'rara' ? 'rara' : ''} ${fo ? 'foil' : ''}" style="--i:${i}" data-id="${c.id}" aria-label="Carta ${i + 1}"><span class="pk-in"><span class="pk-back" style="background-image:url(ui/verso.webp)"></span><span class="pk-front">${imgFolio(c.id, fo)}</span></span><em>${r === 'rara' ? `<i>★</i>${fo ? 'Folio' : 'Rara'}<i>★</i>` : ''}</em></button>`;
        })
        .join('');
      cards.querySelectorAll<HTMLElement>('.pk-card').forEach((c) =>
        c.addEventListener('click', () => (c.classList.contains('up') ? onZoom(c.dataset.id!) : virar(c))),
      );
      skip.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => cards.classList.add('deal')));
      // cada carta chega à grade a cada 0,26 s; depois viram na mesma ordem (a rara por último)
      const chegada = 700 + ord.length * 260;
      [...cards.children].forEach((c, i) => {
        at(i * 260 + 120, () => sfx.card());
        at(chegada + 250 + i * 340, () => virar(c as HTMLElement));
      });
    });
  };
  pack.addEventListener('click', abrir);
  pack.addEventListener('keydown', (ev) => (ev.key === 'Enter' || ev.key === ' ') && abrir());
  skip.addEventListener('click', () => {
    if (!aberto) return abrir();
    timers.forEach(clearTimeout);
    cards.classList.add('deal', 'rapido');
    [...cards.children].forEach((c, i) => setTimeout(() => virar(c as HTMLElement), i * 90));
  });
  done.addEventListener('click', () => {
    timers.forEach(clearTimeout);
    el.remove();
    onDone();
  });
}
