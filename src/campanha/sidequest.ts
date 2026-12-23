// Side quests do Capítulo 1 (criadas — não estão no PDF; listadas no relatório).
// Cada uma nasce de um lugar da história (flag), com briefing, requisito,
// recompensa e estado. Roda por diálogo, livro ou teste d20 — dados.json.
import type { CampanhaSave } from './tipos.ts';
import { skillBonus, saveSave, temFlag } from './save.ts';
import { telaDialogo } from './dialogo.ts';
import { telaLivro } from './livro.ts';
import type { ContextoEfeitos } from './efeitos.ts';
import { aplicaAcao } from './efeitos.ts';
import { CARDS, cardImage } from '../engine/cards.ts';
import dados from './dados.json';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

interface Recompensa {
  ouro?: number;
  xp?: number;
  materiais?: number;
  pistas?: number;
  cartas?: string[];
  texto: string;
}
interface SideQuest {
  id: string;
  nome: string;
  local: string;
  cond: string;
  requisito: string;
  tipo: 'carta' | 'recurso' | 'historia';
  briefing: string;
  dialogo?: string;
  livro?: string;
  teste?: { cd: number; rotulo: string };
  cond_pistas?: number;
  recompensa: Recompensa;
}

const SQ = (dados as { sideQuests: Record<string, SideQuest> }).sideQuests;

export function sideQuestsDoLocal(local: string): SideQuest[] {
  return Object.values(SQ).filter((q) => q.local === local);
}

function condOk(save: CampanhaSave, q: SideQuest): boolean {
  const f = q.cond;
  const flagOk =
    f === 'sceneCompleted' ? save.sceneCompleted :
    f === 'm2Completed' ? !!save.m2Completed :
    f === 'm3Completed' ? !!save.m3Completed :
    f === 'clueFound' ? save.clueFound :
    temFlag(save, f);
  if (!flagOk) return false;
  if (q.cond_pistas && (save.pistas ?? 0) < q.cond_pistas) return false;
  return true;
}

function recompensaPaga(save: CampanhaSave, r: Recompensa): void {
  if (r.ouro) save.hero.gold += r.ouro;
  if (r.xp) save.hero.xp += r.xp;
  if (r.materiais) save.materiais = (save.materiais ?? 0) + r.materiais;
  if (r.pistas) save.pistas = (save.pistas ?? 0) + r.pistas;
  for (const id of r.cartas ?? []) if (!save.extra.includes(id)) save.extra.push(id);
  saveSave(save);
}

/** Lista as side quests de um local (disponíveis, travadas e concluídas). */
export function telaSideQuests(
  save: CampanhaSave,
  mostra: (html: string) => void,
  local: string,
  acoes: { onVoltar: () => void; ctx: ContextoEfeitos },
): void {
  const todas = sideQuestsDoLocal(local);
  const render = () => {
    const itens = todas.map((q) => {
      const feita = save.sideDone?.includes(q.id);
      const aberta = condOk(save, q);
      const estado = feita ? 'done' : aberta ? 'ativo' : 'locked';
      return `
        <div class="cAMP-sqItem ${estado}">
          <div style="flex:1;min-width:240px">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px">
              <b style="color:#f4ead9">${esc(q.nome)}</b>
              <span class="cAMP-sqTag ${q.tipo}">${q.tipo === 'carta' ? 'Carta' : q.tipo === 'recurso' ? 'Recurso' : 'Só história'}</span>
              <span class="cAMP-sqTag">${feita ? 'Concluída' : aberta ? 'Disponível' : 'Travada'}</span>
            </div>
            <p class="cAMP-flavor" style="margin:0">${esc(q.briefing)}</p>
            <small style="color:#8f857a">Requisito: ${esc(q.requisito)}${q.cond_pistas ? ` · pistas ${(save.pistas ?? 0)}/${q.cond_pistas}` : ''} · Recompensa: ${esc(q.recompensa.texto)}</small>
          </div>
          <button class="cAMP-btn ${aberta && !feita ? 'cAMP-primary' : ''}" data-sq="${q.id}" ${aberta && !feita ? '' : 'disabled'}>
            ${feita ? 'Concluída' : aberta ? 'Aceitar' : 'Indisponível'}
          </button>
        </div>`;
    }).join('');
    mostra(`
      <div class="cAMP">
        <div class="cAMP-eyebrow">Missões secundárias</div>
        <h1>${esc(localNome(local))}</h1>
        <p class="cAMP-flavor">Cada uma nasce de algo que você fez ou descobriu — nada de lista solta.</p>
        ${itens || '<p class="cAMP-note dim">Nada por aqui ainda.</p>'}
        <div class="cAMP-row"><button class="cAMP-btn" data-act="voltar">Voltar ao mapa</button></div>
        <div class="cAMP-mark">Ártia · Campanha</div>
      </div>`);
    document.querySelector<HTMLElement>('.cAMP [data-act="voltar"]')?.addEventListener('click', acoes.onVoltar);
    document.querySelectorAll<HTMLElement>('.cAMP [data-sq]').forEach((b) => {
      b.addEventListener('click', () => {
        const q = todas.find((x) => x.id === b.dataset.sq)!;
        if (save.sideDone?.includes(q.id) || !condOk(save, q)) return;
        briefing(q);
      });
    });
  };

  const briefing = (q: SideQuest) => {
    mostra(`
      <div class="cAMP cAMP-center cAMP-fade">
        <div class="cAMP-eyebrow">Side quest · ${q.tipo === 'carta' ? 'Carta' : q.tipo === 'recurso' ? 'Recurso' : 'Só história'}</div>
        <h1>${esc(q.nome)}</h1>
        <p class="cAMP-flavor">${esc(q.briefing)}</p>
        <div class="cAMP-note">Requisito: ${esc(q.requisito)}${q.cond_pistas ? ` · pistas ${(save.pistas ?? 0)}/${q.cond_pistas}` : ''}</div>
        <div class="cAMP-note">Recompensa: ${esc(q.recompensa.texto)}</div>
        <div class="cAMP-row">
          <button class="cAMP-btn cAMP-primary" data-act="aceitar">Aceitar</button>
          <button class="cAMP-btn" data-act="lista">Voltar</button>
        </div>
      </div>`);
    bind({ lista: render, aceitar: () => executar(q) });
  };

  const concluir = (q: SideQuest) => {
    recompensaPaga(save, q.recompensa);
    if (!save.sideDone) save.sideDone = [];
    save.sideDone.push(q.id);
    saveSave(save);
    mostra(`
      <div class="cAMP cAMP-center cAMP-fade">
        <div class="cAMP-eyebrow">Side quest concluída</div>
        <h1>${esc(q.nome)}</h1>
        <p class="cAMP-lead ok">${esc(q.recompensa.texto)}</p>
        ${(q.recompensa.cartas ?? []).map((id) => `<img class="cAMP-drawCard" src="${cardImage(id)}" alt="${esc(CARDS[id]?.name ?? id)}">`).join('')}
        <div class="cAMP-row"><button class="cAMP-btn cAMP-primary" data-act="lista">Continuar</button></div>
        <div class="cAMP-mark">Ártia · Campanha</div>
      </div>`);
    bind({ lista: render });
  };

  const executar = (q: SideQuest) => {
    if (q.dialogo) {
      telaDialogo(save, mostra, q.dialogo, acoes.ctx, () => concluir(q));
    } else if (q.livro) {
      telaLivro(save, mostra, q.livro, acoes.ctx, () => concluir(q));
    } else if (q.teste) {
      const hab = skillBonus(save.hero.classId);
      const roll = 1 + Math.floor(Math.random() * 20);
      const total = roll + hab;
      const ok = roll === 20 || (roll !== 1 && total >= q.teste.cd);
      mostra(`
        <div class="cAMP cAMP-center cAMP-fade">
          <div class="cAMP-eyebrow">Teste · ${esc(q.nome)}</div>
          <h1>d20: <span class="cAMP-die">${roll}</span> ${hab ? '+' + hab : ''} = ${total}</h1>
          <p class="cAMP-lead ${ok ? 'ok' : 'bad'}">${ok ? 'Sucesso' : 'Falha'} — CD ${q.teste.cd}</p>
          <p class="cAMP-flavor">${esc(q.teste.rotulo)}</p>
          ${ok ? `<div class="cAMP-note">${esc(q.recompensa.texto)}</div>` : '<p class="cAMP-note dim">Sem recompensa — tente de novo quando quiser.</p>'}
          <div class="cAMP-row">
            ${ok ? '' : '<button class="cAMP-btn" data-act="retry">Tentar de novo</button>'}
            <button class="cAMP-btn ${ok ? 'cAMP-primary' : ''}" data-act="fim">${ok ? 'Continuar' : 'Voltar'}</button>
          </div>
        </div>`);
      bind({
        retry: () => executar(q),
        fim: () => (ok ? concluir(q) : render()),
      });
    } else {
      concluir(q); // só história, sem teste
    }
  };

  function bind(mapa: Record<string, () => void>): void {
    document.querySelectorAll<HTMLElement>('.cAMP [data-act]').forEach((b) => {
      const fn = mapa[b.dataset.act!];
      if (fn) b.addEventListener('click', fn);
    });
  }

  render();
}

function localNome(local: string): string {
  return { taverna: 'Taverna do Corvo', smith: 'Bigorna & Cinzel', guild: 'Guilda da Sucata', ruins: 'Ruínas do Vau Antigo' }[local] ?? local;
}

/** Recompensa de side quest usada pelo resto do fluxo (mantém efeitos simples). */
export function aplicaRecompensaSQ(save: CampanhaSave, r: Recompensa): void {
  recompensaPaga(save, r);
}

/** Reexporta para telas que precisam aplicar ações avulsas. */
export { aplicaAcao };
