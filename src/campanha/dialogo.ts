// Motor genérico de DIÁLOGO (dados.json → dialogos.*): árvore de respostas,
// condições por flag, ações setFlag/darCarta/darItem/darOuro/xp/darMateriais/
// abrirMissao e retrato do personagem. Cena 2D — sem lógica de missão aqui.
import { cardImage } from '../engine/cards.ts';
import type { CampanhaSave } from './tipos.ts';
import dados from './dados.json';
import { aplicaAcao } from './efeitos.ts';
import type { ContextoEfeitos } from './efeitos.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

interface Opcao {
  texto: string;
  prox?: string;
  fim?: boolean;
  acao?: string;
  /** Só aparece se a flag estiver no save (condição por flag). */
  cond?: string;
}
interface No {
  fala: string;
  opcoes: Opcao[];
}
interface Dialogo {
  id: string;
  retrato: string;
  nome: string;
  abertura?: string;
  nos: Record<string, No>;
}

const DLG = (dados as { dialogos: Record<string, Dialogo> }).dialogos;

/** Roda o diálogo até o fim; `onFim` é chamado quando todas as respostas terminam. */
export function telaDialogo(
  save: CampanhaSave,
  mostra: (html: string) => void,
  dlgId: string,
  ctx: ContextoEfeitos,
  onFim: () => void,
): void {
  const d = DLG[dlgId];
  if (!d) return onFim();
  let atual = 'inicio';

  const render = (nota?: string) => {
    const no = d.nos[atual];
    if (!no) return onFim();
    const ops = no.opcoes.filter((o) => !o.cond || save.flags?.includes(o.cond));
    mostra(`
      <div class="cAMP cAMP-center">
        <div class="cAMP-book cAMP-fade">
          <div class="cAMP-dlg">
            <div class="cAMP-dlgHead">
              <img src="${cardImage(d.retrato)}" alt="${esc(d.nome)}">
              <div><small>Diálogo</small><b>${esc(d.nome)}</b></div>
            </div>
            ${d.abertura && atual === 'inicio' ? `<p class="cAMP-flavor" style="padding:0 22px">${esc(d.abertura)}</p>` : ''}
            <p class="cAMP-dlgFala">“${esc(no.fala)}”</p>
            ${nota ? `<p class="cAMP-flavor" style="padding:0 22px 4px;color:#8fd39a">${esc(nota)}</p>` : ''}
            <div class="cAMP-dlgOps">
              ${ops.map((o, i) => `<button class="cAMP-dlgOp" data-i="${i}">${esc(o.texto)}</button>`).join('')}
            </div>
          </div>
          <div class="cAMP-mark">Ártia · Campanha</div>
        </div>
      </div>`);
    document.querySelectorAll<HTMLElement>('.cAMP-dlgOp').forEach((b) => {
      b.addEventListener('click', () => {
        const o = ops[Number(b.dataset.i)];
        aplicaAcao(save, o.acao, ctx);
        if (o.fim) return onFim();
        if (o.prox && d.nos[o.prox]) {
          atual = o.prox;
          render();
        } else {
          onFim();
        }
      });
    });
  };

  render();
}
