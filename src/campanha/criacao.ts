// Criação de herói (8 passos do quiz) + sorteio da Carta do Destino
// no banco real do jogo (a carta sorteada É o herói/protagonista na mesa).
import { CARDS, cardImage, isFaction } from '../engine/cards.ts';
import type { CardDef, Faction, Klass } from '../engine/cards.ts';
import { NOME_PERICIA, TEXTO_PERICIA } from '../engine/heroi.ts';
import { classeDe, fichaDoHeroi } from './cartas.ts';
import { novaCampanha } from './save.ts';
import type { Alignment, CampanhaSave, ClassId, HeroCampanha } from './tipos.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

type Answers = Record<string, string>;

const RACE_OPTIONS: [string, string, string][] = [
  ['Dwarf', 'Anão das Forjas', 'Resistência e tradição'],
  ['Elf', 'Elfo do Crepúsculo', 'Agilidade e sentidos aguçados'],
  ['Nothrog', 'Orc da Ferrugem', 'Força e tenacidade'],
  ['Deverenian', 'Filho de Aurivale', 'Disciplina imperial'],
  ['Free Kingdoms', 'Aldeão de Lumeira', 'Liberdade e diversidade'],
  ['Mercenary', 'Catador das Guildas', 'Sobrevivência e contratos'],
  ['The Chosen', 'Ouvinte da Voz', 'Uma origem singular'],
];

// `povo` é a facção do próprio povo; `aparentados` só entram quando o povo não tem carta para o pedido.
const RACE_MAP: Record<string, { raceId: string; raceLabel: string; povo: Faction; aparentados: Faction[] }> = {
  Dwarf: { raceId: 'humano', raceLabel: 'Anão das Forjas', povo: 'forges', aparentados: ['freekingdoms', 'deverenian', 'chosen', 'mercenary'] },
  Deverenian: { raceId: 'humano', raceLabel: 'Filho de Aurivale', povo: 'deverenian', aparentados: ['freekingdoms', 'mercenary'] },
  'The Chosen': { raceId: 'humano', raceLabel: 'Ouvinte da Voz', povo: 'chosen', aparentados: ['freekingdoms'] },
  Elf: { raceId: 'selvano', raceLabel: 'Elfo do Crepúsculo', povo: 'elves', aparentados: ['freekingdoms'] },
  'Free Kingdoms': { raceId: 'selvano', raceLabel: 'Aldeão de Lumeira', povo: 'freekingdoms', aparentados: ['elves'] },
  Nothrog: { raceId: 'dhalir', raceLabel: 'Orc da Ferrugem', povo: 'nothrog', aparentados: ['mercenary'] },
  Mercenary: { raceId: 'dhalir', raceLabel: 'Catador das Guildas', povo: 'mercenary', aparentados: ['nothrog', 'deverenian'] },
};

const CLASS_MAP: Record<string, ClassId> = { Fighter: 'guerreiro', Rogue: 'patrulheiro', Cleric: 'devoto', Wizard: 'devoto' };
const KLASS_MAP: Record<string, Klass> = { Fighter: 'fighter', Rogue: 'rogue', Cleric: 'cleric', Wizard: 'wizard' };

interface StepDef {
  key: string;
  group: string;
  title: string;
  hint: string;
  kind: 'name' | 'race' | 'class' | 'align' | 'avatar';
  answers?: [string, string, string][];
}

const STEPS: StepDef[] = [
  { key: 'name', group: 'A identidade', title: 'Toda lenda começa com um nome.', hint: 'Como a vila de Ponte Velha vai se lembrar de você?', kind: 'name' },
  { key: 'race', group: 'A origem', title: 'De que povo você vem?', hint: 'A sua origem pesa no sorteio da Carta do Destino.', kind: 'race', answers: RACE_OPTIONS },
  { key: 'class1', group: 'Seu chamado', title: 'Quando o perigo rompe o silêncio, qual é seu primeiro impulso?', hint: 'Escolha a ação que mais parece sua — não existe resposta errada.', kind: 'class', answers: [
    ['Fighter', 'Tomar a linha de frente', 'Proteger os outros e encarar a ameaça de frente.'],
    ['Cleric', 'Manter o grupo unido', 'Amparar os feridos e invocar uma força maior.'],
    ['Rogue', 'Encontrar o ponto fraco', 'Mover-se com astúcia e atacar no instante perfeito.'],
    ['Wizard', 'Ler os sinais da relíquia', 'Usar conhecimento e magia para mudar o rumo.'],
  ] },
  { key: 'class2', group: 'Seu chamado', title: 'Qual legado antigo você teria coragem de despertar?', hint: 'Sua escolha ajuda a revelar o estilo de herói que existe em você.', kind: 'class', answers: [
    ['Fighter', 'A lâmina que nunca se curva', 'Treino, vigor e coragem diante do impossível.'],
    ['Cleric', 'O símbolo que restaura a esperança', 'Proteção, fé e cuidado com quem caminha ao seu lado.'],
    ['Rogue', 'A chave que abre caminhos secretos', 'Discrição, precisão e pensamento rápido.'],
    ['Wizard', 'O códice que dobra as leis do mundo', 'Estudo, magia e preparação estratégica.'],
  ] },
  { key: 'class3', group: 'Seu chamado', title: 'Que frase você gostaria de ouvir depois da primeira vitória?', hint: 'A classe com mais escolhas será seu caminho. Empates são sorteados.', kind: 'class', answers: [
    ['Fighter', '“Você segurou a passagem.”', 'A firmeza de quem protege a linha de frente.'],
    ['Cleric', '“Sua luz nos trouxe de volta.”', 'A presença que cura, fortalece e inspira.'],
    ['Rogue', '“Ninguém viu você chegar.”', 'A esperteza que encontra uma saída improvável.'],
    ['Wizard', '“Como você sabia que isso aconteceria?”', 'A mente que transforma mistério em vantagem.'],
  ] },
  { key: 'align1', group: 'Seu código', title: 'Você encontra um rival ferido, sem armas e sem saída. O que faz?', hint: 'Em Ártia, cada escolha pende para o bem ou para o mal.', kind: 'align', answers: [
    ['Good', 'Ofereço ajuda e uma chance de recomeçar', 'Mesmo em uma terra dura, a compaixão tem valor.'],
    ['Evil', 'Uso a vantagem para garantir meus objetivos', 'A sobrevivência vem antes da piedade.'],
  ] },
  { key: 'align2', group: 'Seu código', title: 'Uma relíquia pode salvar sua aldeia, mas alguém terá de pagar o preço.', hint: 'As duas respostas juntas determinam seu alinhamento predominante.', kind: 'align', answers: [
    ['Good', 'Procuro outro caminho — ninguém fica para trás', 'Há limites que o poder não deve ultrapassar.'],
    ['Evil', 'Aceito o custo se o resultado salvar os meus', 'Às vezes, vencer exige decisões cruéis.'],
  ] },
  { key: 'avatar', group: 'A imagem do herói', title: 'Agora, mostre quem vai entrar para a lenda.', hint: 'Opcional: anexe um retrato (a arte da carta sorteada continua na mesa).', kind: 'avatar' },
];

function winnerOf(kind: 'class' | 'align', answers: Answers): string {
  const score: Record<string, number> = {};
  for (const step of STEPS) {
    if (step.kind !== kind || !step.answers) continue;
    const a = answers[step.key];
    if (a) score[a] = (score[a] ?? 0) + 1;
  }
  const best = Math.max(...Object.values(score));
  const tied = Object.keys(score).filter((k) => score[k] === best);
  return tied[Math.floor(Math.random() * tied.length)];
}

function alinhamentoDe(answers: Answers): Alignment {
  const votos = STEPS.filter((s) => s.kind === 'align').map((s) => answers[s.key]);
  const good = votos.filter((a) => a === 'Good').length;
  const evil = votos.filter((a) => a === 'Evil').length;
  return good > evil ? 'Good' : evil > good ? 'Evil' : 'Neutro';
}

export interface PedidoDestino {
  klass: Klass;
  povo: Faction;
  aparentados: Faction[];
  alinhamento: Alignment;
}

/** Nível 1, mas não servem de protagonista: se o herói sai da mesa, a campanha acaba. */
const NAO_SERVEM = new Set([
  '133', // Ac'Vuk morre no fim do turno se não ferir ninguém
  'X335', // Muddflek: a ordem dele mata o próprio
  'TK03', // Llyr Militia: a única habilidade é voltar ao deck
]);

/** Regra do dono: a Carta do Destino é um personagem de nível 1, nunca Monstro nem Morto-vivo.
 *  Também ficam de fora as sem classe (o sorteio pede uma classe) e as Reservadas (não podem
 *  começar em jogo, e o herói começa sempre na mesa). */
export function candidatasDestino(): CardDef[] {
  return Object.values(CARDS).filter(
    (c) =>
      c.type === 'character' && c.level === 1 && !c.token && !c.reserved && !NAO_SERVEM.has(c.id) &&
      !c.classes.includes('classless') && !c.traits.includes('Monster') && !c.traits.includes('Undead'),
  );
}

/** O que a carta atende do pedido. Alinhamento Neutro aceita qualquer carta. */
export function atende(c: CardDef, p: PedidoDestino): { classe: boolean; povo: boolean; alinhamento: boolean } {
  return {
    classe: c.classes.includes(p.klass),
    povo: isFaction(c, p.povo),
    alinhamento: p.alinhamento === 'Neutro' || c.align === p.alinhamento.toLowerCase(),
  };
}

/** Sorteia entre as melhores ainda não vistas. A classe pesa mais (define habilidade e equipamento),
 *  depois o povo, o povo aparentado e o alinhamento. */
export function sortearDestino(p: PedidoDestino, vistas: Set<string>, rnd: () => number = Math.random): string {
  const pool = candidatasDestino();
  if (pool.every((c) => vistas.has(c.id))) vistas.clear();
  const livres = pool.filter((c) => !vistas.has(c.id));
  const peso = (c: CardDef) => {
    const a = atende(c, p);
    const povo = a.povo ? 4 : p.aparentados.some((f) => isFaction(c, f)) ? 2 : 0;
    return (a.classe ? 8 : 0) + povo + (a.alinhamento ? 1 : 0);
  };
  const melhor = Math.max(...livres.map(peso));
  const topo = livres.filter((c) => peso(c) === melhor);
  const id = topo[Math.floor(rnd() * topo.length)].id;
  vistas.add(id);
  return id;
}

export function fluxoCriacao(
  mostra: (html: string) => void,
  onFim: (save: CampanhaSave) => void,
  onVoltar: () => void,
): void {
  const answers: Answers = {};
  let current = 0;

  const step = (): void => {
    const s = STEPS[current];
    const prog = `<div class="cAMP-prog"><i style="width:${((current + 1) / (STEPS.length + 2)) * 100}%"></i></div>
      <div class="cAMP-stepNum">${String(current + 1).padStart(2, '0')} / ${String(STEPS.length + 2).padStart(2, '0')} · ${esc(s.group)}</div>`;
    let corpo = '';
    if (s.kind === 'name') {
      corpo = `<input class="cAMP-input" id="q-name" placeholder="Ex.: Tomé da Feira" maxlength="24" value="${esc(answers.name ?? '')}">`;
    } else if (s.kind === 'avatar') {
      corpo = `
        <label class="cAMP-file">Retrato (opcional)<input type="file" id="q-avatar" accept="image/*"></label>
        <div class="cAMP-avatarPrev" id="avatarPrev"></div>`;
    } else {
      corpo = `<div class="cAMP-choices">${s.answers!
        .map(
          (a) => `<button class="cAMP-choice" data-v="${esc(a[0])}">
            <b>${esc(a[1])}</b><span>${esc(a[2])}</span></button>`,
        )
        .join('')}</div>`;
    }
    mostra(`
      <div class="cAMP">
        ${prog}
        <div class="cAMP-eyebrow">${esc(s.group)}</div>
        <h1>${esc(s.title)}</h1>
        <p class="cAMP-flavor">${esc(s.hint)}</p>
        ${corpo}
        <div class="cAMP-row">
          ${current > 0 ? '<button class="cAMP-btn" data-act="prev">Voltar</button>' : `<button class="cAMP-btn" data-act="cancel">Cancelar</button>`}
          ${s.kind === 'name' || s.kind === 'avatar' ? '<button class="cAMP-btn cAMP-primary" data-act="next">Continuar</button>' : ''}
        </div>
      </div>`);

    document.querySelectorAll<HTMLElement>('.cAMP-choice').forEach((b) =>
      b.addEventListener('click', () => {
        answers[s.key] = b.dataset.v!;
        current++;
        step();
      }),
    );
    document.querySelector('[data-act="prev"]')?.addEventListener('click', () => {
      current = Math.max(0, current - 1);
      step();
    });
    document.querySelector('[data-act="cancel"]')?.addEventListener('click', onVoltar);
    document.querySelector('[data-act="next"]')?.addEventListener('click', () => {
      if (s.kind === 'name') {
        const v = (document.getElementById('q-name') as HTMLInputElement).value.trim();
        if (!v) return;
        answers.name = v;
      }
      current++;
      if (current >= STEPS.length) sortear();
      else step();
    });
    const file = document.getElementById('q-avatar') as HTMLInputElement | null;
    file?.addEventListener('change', () => {
      const f = file.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const size = Math.min(560, img.width, img.height);
          const cv = document.createElement('canvas');
          cv.width = cv.height = size;
          const g = cv.getContext('2d')!;
          g.drawImage(img, (img.width - size) / 2, (img.height - size) / 2, size, size, 0, 0, size, size);
          answers.avatar = cv.toDataURL('image/jpeg', 0.85);
          const prev = document.getElementById('avatarPrev');
          if (prev) prev.innerHTML = `<img src="${answers.avatar}" alt="">`;
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(f);
    });
  };

  const sortear = (): void => {
    const race = RACE_MAP[answers.race] ?? RACE_MAP['Free Kingdoms'];
    const quizClass = winnerOf('class', answers); // empate sorteado uma única vez
    const classId = CLASS_MAP[quizClass];
    const pedido: PedidoDestino = { klass: KLASS_MAP[quizClass], povo: race.povo, aparentados: race.aparentados, alinhamento: alinhamentoDe(answers) };
    const vistas = new Set<string>();
    let drawn = sortearDestino(pedido, vistas);

    const tela = (): void => {
      const c = CARDS[drawn];
      const a = atende(c, pedido);
      const placar = 1 + [a.classe, a.povo, a.alinhamento].filter(Boolean).length;
      const chip = (ok: boolean, nome: string) => `<span class="cAMP-chip ${ok ? 'gold' : ''}">${ok ? '✓' : '✗'} ${nome}</span>`;
      const f = fichaDoHeroi(drawn, classId);
      mostra(`
        <div class="cAMP cAMP-center">
          <div class="cAMP-prog"><i style="width:${((STEPS.length + 1) / (STEPS.length + 2)) * 100}%"></i></div>
          <div class="cAMP-stepNum">${String(STEPS.length + 1).padStart(2, '0')} / ${String(STEPS.length + 2).padStart(2, '0')} · A Carta do Destino</div>
          <div class="cAMP-eyebrow">Carta do Destino revelada</div>
          <h1>${esc(c.name)}</h1>
          <img class="cAMP-drawCard" src="${cardImage(drawn)}" alt="${esc(c.name)}">
          <p class="cAMP-lead">Placar do sorteio: <b>${placar}/4</b> · ${esc(c.typeline)}</p>
          <div class="cAMP-deckRow" style="justify-content:center">${chip(a.classe, 'classe')}${chip(a.povo, 'povo')}${chip(a.alinhamento, 'alinhamento')}${chip(true, 'nível 1')}</div>
          <p class="cAMP-flavor">Em combate, como ${esc(classeDe(classId).nome)}: <b>${f.hp} PV · CA ${f.ca} · ATK +${f.atk}</b>${f.distancia !== undefined ? ` · golpe à distância +${f.distancia}` : ''}.</p>
          <p class="cAMP-flavor">Esta carta é o seu herói/protagonista — ela sempre entra na mesa (exército inicial), nunca fica na mão.</p>
          <div class="cAMP-row">
            <button class="cAMP-btn" data-act="reroll">Outra carta</button>
            <button class="cAMP-btn cAMP-primary" data-act="escolher">Revelar</button>
          </div>
        </div>`);
      document.querySelector('[data-act="reroll"]')?.addEventListener('click', () => {
        drawn = sortearDestino(pedido, vistas);
        tela();
      });
      document.querySelector('[data-act="escolher"]')?.addEventListener('click', () => skillTela(drawn, classId, tela));
    };
    tela();
  };

  const skillTela = (drawnId: string, classId: ClassId, voltar: () => void): void => {
    const classe = classeDe(classId);
    const pericia = CARDS[drawnId].skill;
    const chance = Math.max(1, Math.min(19, pericia + 1)) * 5;
    mostra(`
      <div class="cAMP">
        <div class="cAMP-prog"><i style="width:100%"></i></div>
        <div class="cAMP-stepNum">${String(STEPS.length + 2).padStart(2, '0')} / ${String(STEPS.length + 2).padStart(2, '0')} · Seu caminho</div>
        <div class="cAMP-eyebrow">Escolha sua skill inicial</div>
        <h1>${esc(classe.nome)}</h1>
        <div class="cAMP-choices">
          ${classe.skills.map((id) => `<button class="cAMP-choice" data-v="${id}"><b>${esc(NOME_PERICIA[id])}</b><span>${esc(TEXTO_PERICIA[id])}</span></button>`).join('')}
        </div>
        <p class="cAMP-flavor">Perícia desta carta: +${pericia}. Um teste d20 + Perícia contra CD 20 passa em ${chance}% das vezes${classe.skills.includes('medicine') ? ' (a Medicina não pede teste)' : ''}.</p>
        <div class="cAMP-row"><button class="cAMP-btn" data-act="prev">Voltar</button></div>
      </div>`);
    document.querySelectorAll<HTMLElement>('.cAMP-choice').forEach((b) =>
      b.addEventListener('click', () => {
        const race = RACE_MAP[answers.race] ?? RACE_MAP['Free Kingdoms'];
        const alignment = alinhamentoDe(answers);
        const hero: HeroCampanha = {
          name: answers.name ?? 'Sem Nome',
          raceId: race.raceId,
          raceLabel: race.raceLabel,
          classId,
          alignment,
          skillId: b.dataset.v!,
          avatar: answers.avatar,
          rank: 1,
          gold: 0,
          xp: 0,
        };
        onFim(novaCampanha(hero, drawnId));
      }),
    );
    document.querySelector('[data-act="prev"]')?.addEventListener('click', voltar);
  };

  step();
}
