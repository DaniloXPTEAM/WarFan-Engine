// Motor genérico de LIVRO (dados.json → livros.*): páginas com imagem, texto,
// escolhas, teste d20 e consequências, com transição de página. Cena 2D.
import type { CampanhaSave } from './tipos.ts';
import { skillBonus } from './save.ts';
import dados from './dados.json';
import { aplicaAcao } from './efeitos.ts';
import type { ContextoEfeitos } from './efeitos.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

interface Escolha {
  rotulo: string;
  prox?: string;
  fim?: boolean;
  acao?: string;
  acao_if_ok?: string;
  teste?: { cd: number; rotulo: string };
}
interface Pagina {
  imagem?: string;
  texto: string;
  escolhas: Escolha[];
}
interface Livro {
  id: string;
  titulo: string;
  abertura?: string;
  paginas: Pagina[];
}

const LIV = (dados as { livros: Record<string, Livro> }).livros;

/** Abre o livro na página 1 e resolve em onFim quando o leitor termina. */
export function telaLivro(
  save: CampanhaSave,
  mostra: (html: string) => void,
  livroId: string,
  ctx: ContextoEfeitos,
  onFim: () => void,
): void {
  const l = LIV[livroId];
  if (!l) return onFim();
  let idx = 0;
  let nota: string | undefined;

  const render = () => {
    const p = l.paginas[idx];
    if (!p) return onFim();
    mostra(`
      <div class="cAMP cAMP-center cAMP-fade">
        <div class="cAMP-book">
          <div class="cAMP-eyebrow">${esc(l.titulo)} · página ${idx + 1}/${l.paginas.length}</div>
          ${idx === 0 && l.abertura ? `<p class="cAMP-flavor">${esc(l.abertura)}</p>` : ''}
          <div class="cAMP-bookPage" key="${idx}">
            ${p.imagem ? `<img src="${p.imagem}" alt="">` : ''}
            <div class="cAMP-bookBody">
              <p class="texto">${esc(p.texto)}</p>
              ${nota ? `<p class="cAMP-lead ok" style="margin-top:10px">${esc(nota)}</p>` : ''}
              <div class="cAMP-choices" style="margin-top:14px">
                ${p.escolhas.map((e, i) => `<button class="cAMP-choice" data-i="${i}"><b>${esc(e.rotulo)}</b>${e.teste ? `<span>${esc(e.teste.rotulo)}</span>` : ''}</button>`).join('')}
              </div>
              <div class="cAMP-bookDots">${l.paginas.map((_, i) => `<i class="${i === idx ? 'on' : ''}"></i>`).join('')}</div>
            </div>
          </div>
          <div class="cAMP-row"><button class="cAMP-btn ghost" data-act="sair">Fechar o livro</button></div>
          <div class="cAMP-mark">Ártia · Campanha</div>
        </div>
      </div>`);
    document.querySelectorAll<HTMLElement>('.cAMP-book .cAMP-choice').forEach((b) => {
      b.addEventListener('click', () => {
        const e = p.escolhas[Number(b.dataset.i)];
        if (e.teste) {
          // Teste d20 + HAB vs CD — consequência só em caso de sucesso.
          const hab = skillBonus(save.hero.classId);
          const roll = 1 + Math.floor(Math.random() * 20);
          const total = roll + hab;
          const ok = roll === 20 || (roll !== 1 && total >= e.teste.cd);
          if (ok) aplicaAcao(save, e.acao_if_ok, ctx);
          nota = `Teste: d20 ${roll}${hab ? ' +' + hab : ''} = ${total} vs CD ${e.teste.cd} — ${ok ? 'sucesso' : 'falha'}`;
          if (!ok) nota += '. A consequência fica para a próxima vez.';
          if (e.prox) {
            const alvo = l.paginas.findIndex((_, i) => `p${i + 1}` === e.prox);
            idx = alvo >= 0 ? alvo : idx + 1;
          } else if (e.fim) {
            return onFim();
          }
          render();
          return;
        }
        aplicaAcao(save, e.acao, ctx);
        if (e.fim) return onFim();
        if (e.prox) {
          const alvo = l.paginas.findIndex((_, i) => `p${i + 1}` === e.prox);
          if (alvo >= 0) {
            idx = alvo;
            nota = undefined;
            render();
            return;
          }
        }
        onFim();
      });
    });
    document.querySelector<HTMLElement>('.cAMP-book [data-act="sair"]')?.addEventListener('click', onFim);
  };

  render();
}
