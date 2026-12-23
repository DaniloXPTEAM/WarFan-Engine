// Briefing + abordagem + teste d20+HAB vs CD de qualquer missão principal
// (M1/M3/M4): tudo lido do contrato em dados.json — sem lógica de missão no código.
import { skillBonus } from './save.ts';
import type { CampanhaSave, BonusAbordagem, TesteCena } from './tipos.ts';
import { contratoDe } from './missao.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

interface TextoAbordagem {
  id: string;
  titulo: string;
  eyebrow: string;
  descricao: string;
  detalhe: string;
  teste: string;
  sucesso: string;
  falha: string;
}

/** Tela completa da missão (briefing → abordagem → teste). `onPronto` recebe o
 *  bônus do contrato + resultado do teste; o chamador sabe qual missão lutou. */
export function telaMissao(
  save: CampanhaSave,
  mostra: (html: string) => void,
  missaoId: string,
  onPronto: (bonus: BonusAbordagem, teste: TesteCena) => void,
  onVoltar: () => void,
): void {
  const contrato = contratoDe(missaoId);
  const abordagens = Object.entries(contrato.inicio.abordagens ?? {});
  const textos = (contrato.textos?.abordagens ?? []) as TextoAbordagem[];
  const cd = contrato.inicio.teste?.cd ?? 12;
  let escolhaId: string | null = null;

  const intro = () => {
    const it = contrato.textos?.intro as { eyebrow?: string; titulo?: string; narracao?: string; flavor?: string } | undefined;
    const flavor = (it?.flavor ?? '')
      .replaceAll('{heroi}', save.hero.name)
      .replaceAll('{raca}', save.hero.raceLabel)
      .replaceAll('{classe}', classeNome(save));
    mostra(`
      <div class="cAMP cAMP-center">
        <div class="cAMP-eyebrow">${esc(it?.eyebrow ?? contrato.titulo)}</div>
        <h1>${esc(it?.titulo ?? contrato.titulo)}</h1>
        <p class="cAMP-lead">${esc(it?.narracao ?? contrato.titulo)}</p>
        ${flavor ? `<p class="cAMP-flavor">${esc(flavor)}</p>` : ''}
        ${contrato.desbloqueio ? `<div class="cAMP-note dim">Requisito: ${esc(contrato.desbloqueio)}</div>` : ''}
        <div class="cAMP-row">
          <button class="cAMP-btn cAMP-primary" data-act="escolher">Escolher uma abordagem</button>
          <button class="cAMP-btn" data-act="voltar">Voltar ao mapa</button>
        </div>
      </div>`);
    bind({ escolher: escolhas, voltar: onVoltar });
  };

  const escolhas = () => {
    const itens = abordagens
      .map(([id, a]) => {
        const t = textos.find((x) => x.id === id);
        return `
        <button class="cAMP-choice" data-id="${esc(id)}">
          <small>${esc(t?.eyebrow ?? '')}</small>
          <b>${esc(t?.titulo ?? a.nome)}</b>
          <span>${esc(t?.descricao ?? '')}</span>
          <em>${esc(t?.detalhe ?? a.rotulo)}</em>
        </button>`;
      })
      .join('');
    mostra(`
      <div class="cAMP">
        <div class="cAMP-eyebrow">${esc(contrato.titulo)}</div>
        <h1>Escolha uma abordagem</h1>
        <p class="cAMP-flavor">Teste: <b>d20 + HAB vs CD ${cd}</b> — 20 natural vence, 1 natural falha.</p>
        <div class="cAMP-choices">${itens}</div>
        <div class="cAMP-row"><button class="cAMP-btn" data-act="voltar">Voltar</button></div>
      </div>`);
    bind({ voltar: intro });
    document.querySelectorAll<HTMLElement>('.cAMP-choice').forEach((b) =>
      b.addEventListener('click', () => {
        escolhaId = b.dataset.id ?? null;
        rolagem();
      }),
    );
  };

  const rolagem = () => {
    const id = escolhaId!;
    const a = abordagens.find(([k]) => k === id)![1];
    const t = textos.find((x) => x.id === id);
    const hab = skillBonus(save.hero.classId);
    const roll = 1 + Math.floor(Math.random() * 20);
    const total = roll + hab;
    const success = roll === 20 || (roll !== 1 && total >= cd);
    const teste: TesteCena = { roll, total, success };
    const fallback = contrato.inicio.falha_do_teste ?? { iniciativa: 0, efeitos: [], rotulo: '' };
    const bonus: BonusAbordagem = success
      ? { iniciativa: a.iniciativa, efeitos: a.efeitos }
      : { iniciativa: fallback.iniciativa, efeitos: fallback.efeitos };
    const rotulo = success ? a.rotulo : fallback.rotulo;
    const texto = success ? t?.sucesso ?? '' : t?.falha ?? '';
    mostra(`
      <div class="cAMP cAMP-center">
        <div class="cAMP-eyebrow">Teste · ${esc(t?.teste ?? '')}</div>
        <h1>d20: <span class="cAMP-die">${roll}</span> ${hab ? '+' + hab : ''} = ${total}</h1>
        <p class="cAMP-lead ${success ? 'ok' : 'bad'}">${success ? 'Sucesso' : 'Falha'} — CD ${cd}</p>
        <div class="cAMP-note">${esc(rotulo)}</div>
        <p class="cAMP-flavor">${esc(texto)}</p>
        <div class="cAMP-row">
          <button class="cAMP-btn cAMP-primary" data-act="lutar">${success ? 'Iniciar confronto' : 'Seguir sem vantagem'}</button>
        </div>
      </div>`);
    bind({ lutar: () => onPronto(bonus, teste) });
  };

  intro();
}

function classeNome(save: CampanhaSave): string {
  return { guerreiro: 'Guerreiro', patrulheiro: 'Patrulheiro', devoto: 'Devoto' }[save.hero.classId];
}

function bind(mapa: Record<string, () => void>): void {
  document.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => {
    const fn = mapa[b.dataset.act!];
    if (fn) b.addEventListener('click', fn);
  });
}
