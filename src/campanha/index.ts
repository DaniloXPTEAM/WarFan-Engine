// Modo Campanha — orquestrador de telas (DOM, sem React).
// Ponto de entrada: botão "Campanha" no menu inicial → initCampanha/fluxoCampanha.
// Missões rodam pelo contrato em dados.json (sem lógica de missão espalhada).
import { saveSave, loadSave } from './save.ts';
import { registraCartasCampanha } from './cartas.ts';
import { initMissao, jogarMissao, contratoDe } from './missao.ts';
import type { CampanhaCtx } from './missao.ts';
import { telaMapa } from './mapa.ts';
import { telaMissao } from './cena.ts';
import { fluxoExploracao } from './exploracao.ts';
import { fluxoCriacao } from './criacao.ts';
import { telaGuilda } from './guilda.ts';
import { telaDeck } from './deck.ts';
import { telaLoja, telaFerreiro } from './comercio.ts';
import { telaSideQuests } from './sidequest.ts';
import { telaDialogo } from './dialogo.ts';
import { telaLivro } from './livro.ts';
import { telaPausa } from './mapa.ts';
import { ESTILO_CAMPANHA } from './estilo.ts';
import { marcaCheckpoint, restauraCheckpoint } from './save.ts';
import { contaReais } from './cartas.ts';
import type { ContextoEfeitos } from './efeitos.ts';
import { cardImage, CARDS } from '../engine/cards.ts';
import { deckCampanha } from './cartas.ts';
import type { BonusAbordagem, CampanhaSave } from './tipos.ts';
import dados from './dados.json';

let ctx: CampanhaCtx | null = null;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const ESTILO = `
<style id="camp-style">
.cAMP-root{position:absolute;inset:0;z-index:60;overflow:auto;background:
  linear-gradient(180deg,rgba(15,12,26,.94),rgba(20,16,34,.97)),url(mesa/fundo.webp);background-size:cover;
  color:#e8e5f6;font-family:Alegreya,Georgia,serif;padding:clamp(12px,3vw,34px);}
.cAMP{max-width:1060px;margin:0 auto;padding-bottom:40px;animation:campIn .25s ease}
@keyframes campIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.cAMP-center{text-align:center;max-width:720px}
.cAMP-eyebrow{font-size:11px;letter-spacing:.24em;text-transform:uppercase;color:#5fd9c5;margin-bottom:6px}
.cAMP h1{font-size:clamp(24px,4vw,40px);margin:2px 0 10px;color:#f4f1ff;font-weight:700}
.cAMP-lead{font-size:16px;line-height:1.5;color:#c6c3dc;margin:6px 0}
.cAMP-lead.ok{color:#8fd39a}.cAMP-lead.bad{color:#e58b7b}
.cAMP-flavor{font-size:14px;line-height:1.55;color:#a29fbe;font-style:italic;margin:8px 0}
.cAMP-note{display:inline-block;margin:8px 0;padding:8px 14px;border:1px solid rgba(95,217,197,.45);
  background:rgba(95,217,197,.09);border-radius:4px;font-size:13px;color:#bff5ea}
.cAMP-note.dim{display:block;border-color:rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#9591b0;font-style:italic}
.cAMP-row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px}
.cAMP-btn{cursor:pointer;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.05);color:#e8e5f6;
  font:700 13px/1 Oxanium,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;padding:13px 22px;border-radius:4px}
.cAMP-btn:hover{background:rgba(255,255,255,.1)}
.cAMP-btn:disabled{opacity:.45;cursor:default}
.cAMP-btn.cAMP-primary{background:#5fd9c5;border-color:#5fd9c5;color:#04201b}
.cAMP-btn.cAMP-primary:hover{background:#8aeedd}
.cAMP-btn.full{display:block;width:100%;margin-top:10px}
.cAMP-btn.ghost{border-color:transparent;background:none;color:#85819f;font-size:11px}
.cAMP-choices{display:grid;gap:10px;margin-top:14px}
.cAMP-choice{text-align:left;cursor:pointer;border:1px solid rgba(255,255,255,.16);background:rgba(0,0,0,.28);
  color:#e8e5f6;padding:14px 16px;border-radius:6px;font-family:inherit}
.cAMP-choice:hover{border-color:#5fd9c5;background:rgba(95,217,197,.08)}
.cAMP-choice small{display:block;font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:#5fd9c5;margin-bottom:4px}
.cAMP-choice b{display:block;font-size:16px;margin-bottom:4px;color:#f4f1ff}
.cAMP-choice span{display:block;font-size:13px;color:#aca9c6;line-height:1.45}
.cAMP-choice em{display:block;font-size:12px;color:#8b88a8;margin-top:6px;font-style:italic}
.cAMP-input{width:100%;max-width:460px;margin-top:16px;padding:14px 16px;font:18px Alegreya,Georgia,serif;background:rgba(0,0,0,.4);
  border:1px solid rgba(255,255,255,.25);border-radius:4px;color:#f4f1ff;letter-spacing:.02em}
.cAMP-file{display:block;margin-top:14px;font-size:13px;color:#aca9c6}
.cAMP-file input{display:block;margin-top:8px;color:#aca9c6}
.cAMP-avatarPrev img{width:96px;height:96px;object-fit:cover;border-radius:6px;margin-top:10px;border:1px solid rgba(255,255,255,.2)}
.cAMP-prog{height:4px;background:rgba(255,255,255,.1);border-radius:2px;overflow:hidden;max-width:520px;margin:0 auto 8px}
.cAMP-prog i{display:block;height:100%;background:#5fd9c5;transition:width .3s}
.cAMP-stepNum{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:#8b88a8;text-align:center;margin-bottom:16px}
.cAMP-die{display:inline-grid;place-items:center;min-width:54px;height:54px;padding:0 8px;background:#5fd9c5;color:#04201b;
  border-radius:10px;font-size:28px;font-weight:700;margin:0 4px;box-shadow:0 4px 14px rgba(0,0,0,.4)}
.cAMP-dieroll{display:flex;align-items:center;gap:12px;justify-content:center;margin:12px 0;font-size:15px;color:#c6c3dc}
.cAMP-drawCard{width:min(300px,70vw);border-radius:10px;margin:14px auto;box-shadow:0 12px 40px rgba(0,0,0,.55);display:block}
.cAMP-top{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;flex-wrap:wrap;margin-bottom:16px}
.cAMP-heroChip{display:flex;gap:10px;align-items:center;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.14);
  padding:8px 12px;border-radius:6px}
.cAMP-heroChip img{width:44px;height:60px;object-fit:cover;border-radius:3px}
.cAMP-heroChip b{display:block;font-size:14px;color:#f4f1ff}
.cAMP-heroChip small{display:block;font-size:11px;color:#a29fbe;margin-top:2px}
.cAMP-grid{display:grid;grid-template-columns:1.4fr 1fr;gap:14px}
@media(max-width:820px){.cAMP-grid{grid-template-columns:1fr}}
.cAMP-map{position:relative;background:linear-gradient(160deg,#241c40,#120e22);border:1px solid rgba(255,255,255,.14);
  border-radius:8px;min-height:380px;overflow:hidden}
.cAMP-map:before{content:"";position:absolute;inset:0;background:url(mesa/fundo.webp);background-size:cover;opacity:.28}
.cAMP-locis{position:relative;display:flex;flex-direction:column;gap:10px;padding:18px}
.cAMP-loci{text-align:left;cursor:pointer;border:1px solid rgba(95,217,197,.4);background:rgba(15,12,26,.72);color:#e8e5f6;
  padding:12px 14px;border-radius:6px;font-family:inherit}
.cAMP-loci b{display:block;font-size:15px;color:#f4f1ff}
.cAMP-loci small{display:block;font-size:11px;color:#5fd9c5;letter-spacing:.06em;margin-top:3px}
.cAMP-loci:hover{border-color:#5fd9c5;background:rgba(95,217,197,.12)}
.cAMP-loci.done{border-color:rgba(143,211,154,.5)}
.cAMP-loci.done small{color:#8fd39a}
.cAMP-loci.locked{opacity:.55;cursor:default}
.cAMP-side{display:flex;flex-direction:column;gap:12px}
.cAMP-panel{background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.13);border-radius:8px;padding:14px}
.cAMP-panelTitle{font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#5fd9c5;margin-bottom:8px}
.cAMP-deckRow{display:flex;gap:8px;flex-wrap:wrap;margin:6px 0}
.cAMP-deckRow.dim,.cAMP-miniList{font-size:12px;color:#8b88a8}
.cAMP-chip{display:inline-block;padding:4px 10px;border:1px solid rgba(255,255,255,.2);border-radius:20px;font-size:11px;color:#c6c3dc}
.cAMP-chip.gold{border-color:rgba(95,217,197,.55);color:#bff5ea}
.cAMP-miniList{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.cAMP-rank{display:flex;gap:10px;align-items:center;padding:5px 0;font-size:13px;color:#67638a}
.cAMP-rank b{width:26px;color:#8b88a8}
.cAMP-rank.on{color:#e8e5f6}.cAMP-rank.on b{color:#5fd9c5}
.cAMP-nodes{display:grid;gap:8px;margin-top:14px}
.cAMP-node{display:flex;gap:12px;align-items:center;text-align:left;cursor:pointer;width:100%;
  border:1px solid rgba(95,217,197,.4);background:rgba(0,0,0,.3);color:#e8e5f6;padding:12px 14px;border-radius:6px;font-family:inherit}
.cAMP-node:hover{border-color:#5fd9c5;background:rgba(95,217,197,.08)}
.cAMP-node.done{border-color:rgba(143,211,154,.5);background:rgba(143,211,154,.06)}
.cAMP-node.locked{opacity:.55;cursor:default}
.cAMP-nodeMark{width:30px;text-align:center;font-size:15px;color:#5fd9c5}
.cAMP-node.done .cAMP-nodeMark{color:#8fd39a}
.cAMP-nodeBody b{display:block;font-size:15px;color:#f4f1ff}
.cAMP-nodeBody small{display:block;font-size:11px;color:#a29fbe;margin-top:3px}
.cAMP-test{font-size:14px;color:#c6c3dc;margin:10px 0}
.cAMP-heroArt{width:110px;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.5)}
.cAMP-companions{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:14px}
@media(max-width:760px){.cAMP-companions{grid-template-columns:1fr}}
.cAMP-companion{cursor:pointer;border:1px solid rgba(255,255,255,.16);background:rgba(0,0,0,.3);border-radius:8px;
  padding:12px;color:#e8e5f6;font-family:inherit}
.cAMP-companion:hover{border-color:#5fd9c5;background:rgba(95,217,197,.08)}
.cAMP-companion img{width:100%;border-radius:6px;display:block;margin-bottom:8px}
.cAMP-companion b{display:block;font-size:15px;color:#f4f1ff;margin-bottom:4px}
.cAMP-companion span{font-size:12px;color:#aca9c6;line-height:1.45;display:block}
</style>`;

export function initCampanha(c: CampanhaCtx): void {
  ctx = c;
  registraCartasCampanha();
  initMissao(c);
  if (!document.getElementById('camp-style')) document.head.insertAdjacentHTML('beforeend', ESTILO);
  if (!document.getElementById('camp-style-x')) document.head.insertAdjacentHTML('beforeend', ESTILO_CAMPANHA);
  // Gancho de teste/verificação (mesmo padrão do __combat): usado pelo Playwright.
  (window as unknown as Record<string, unknown>).__camp = {
    abrir: (o: string) => {
      if (o === 'mapa') mapa();
      else if (o === 'exploracao') exploracao();
      else if (o === 'guilda') guilda();
      else if (o === 'm3') missaoFluxo('m3');
      else if (o === 'm4') missaoFluxo('m4');
      else if (o === 'm1') missaoFluxo('m1');
      else if (o === 'deck') deck();
      else if (o === 'pausa') pausa();
      else if (o === 'loja') loja();
      else if (o === 'taverna') sideLocal('taverna');
      else if (o === 'ferreiro') ferreiro();
      else if (o === 'ruins') sideLocal('ruins');
      else if (o === 'inicio') fluxoCampanha();
      else if (o.startsWith('side:')) sideQuest(o.slice(5));
      else if (o.startsWith('livro:')) rodaCena({ tipo: 'livro', id: o.slice(6) }, () => mapa());
      else if (o.startsWith('dlg:')) rodaCena({ tipo: 'dialogo', id: o.slice(4) }, () => mapa());
    },
    estado: () => loadSave(),
    semear: (patch: Partial<CampanhaSave>) => {
      const s = loadSave();
      if (s) {
        Object.assign(s, patch);
        saveSave(s);
      }
      return s;
    },
  };
}

/** Fecha a campanha e volta ao menu do jogo. */
function sairCampanha(): void {
  document.body.classList.remove('cAMP-on');
  ctx?.hideOverlay();
  ctx?.sair?.();
}

/** Botão voltar do celular: volta uma tela dentro da campanha; na abertura e no mapa, sai para o menu.
 *  Devolve false quando a campanha não está aberta. */
export function voltarCampanha(): boolean {
  if (!ctx || !document.body.classList.contains('cAMP-on')) return false;
  const ficha = document.querySelector('.cAMP-sheet.on');
  if (ficha) ficha.classList.remove('on');
  else if (document.getElementById('campMap') || document.querySelector('[data-camp-entrada]')) sairCampanha();
  else document.querySelector<HTMLElement>('.cAMP [data-act="voltar"], .cAMP [data-act="volta"], .cAMP [data-act="prev"], .cAMP [data-act="cancel"], .cAMP [data-act="lista"], .cAMP [data-act="hub"], .cAMP [data-act="sair"]')?.click();
  return true;
}

/** Ponto de entrada chamado pelo menu ("Campanha"). */
export function fluxoCampanha(): void {
  if (!ctx) return;
  const save = loadSave();
  if (save) telaContinuar(save);
  else mapa();
}

/** Tela de continuar: herói, Rank, missão atual, data e resumo do deck. */
function telaContinuar(save: CampanhaSave): void {
  const missaoAtual = save.m4Completed ? 'Capítulo 1 concluído'
    : !save.sceneCompleted ? 'Missão 1 · O Primeiro Confronto'
    : !save.m2Completed ? 'Missão 2 · O Amigo Desaparecido'
    : !save.m3Completed ? 'Missão 3 · O Acampamento dos Ladrões'
    : 'Missão 4 · A Defesa da Vila';
  const data = (save.manualEm ?? save.createdAt);
  mostra(`
    <div class="cAMP cAMP-center cAMP-fade" data-camp-entrada>
      <div class="cAMP-eyebrow">Ártia · Campanha</div>
      <img class="cAMP-capa" src="campanha/batedores.webp" alt="">
      <h1>Continuar campanha</h1>
      <div class="cAMP-continueCard">
        <div class="cAMP-continueRow"><span>Herói</span><b>${esc(save.hero.name)}</b></div>
        <div class="cAMP-continueRow"><span>Rank</span><b>${save.hero.rank}</b></div>
        <div class="cAMP-continueRow"><span>Missão atual</span><b>${esc(missaoAtual)}</b></div>
        <div class="cAMP-continueRow"><span>Deck</span><b>${contaReais(save)} cartas reais · meta 20+</b></div>
        <div class="cAMP-continueRow" style="border:0"><span>Salvo em</span><b>${esc(new Date(data).toLocaleString('pt-BR'))}</b></div>
      </div>
      <div class="cAMP-pauseRow">
        <button class="cAMP-btn cAMP-primary" data-act="continuar">Continuar</button>
        <button class="cAMP-btn ghost" data-act="reset">Recomeçar do zero</button>
        ${ctx!.sair ? '<button class="cAMP-btn ghost" data-act="menu">Voltar ao menu</button>' : ''}
      </div>
      <div class="cAMP-mark">Capítulo 1 · A Vila Ameaçada</div>
    </div>`);
  bind({
    continuar: mapa,
    menu: sairCampanha,
    reset: () => {
      if (confirm('Apagar o save da campanha e recomeçar?')) acoesReset();
    },
  });
}

function acoesReset(): void {
  localStorage.removeItem('warlord-campanha-v1');
  mapa();
}

function mostra(html: string): void {
  document.body.classList.add('cAMP-on'); // campanha em retrato OK (sem aviso de giro)
  ctx!.showOverlay(`<div class="cAMP-root">${html}</div>`);
}

function bind(mapa: Record<string, () => void>): void {
  document.querySelectorAll<HTMLElement>('.cAMP [data-act]').forEach((b) => {
    const fn = mapa[b.dataset.act!];
    if (fn) b.addEventListener('click', fn);
  });
}

function mapa(): void {
  const save = loadSave();
  telaMapa(save, mostra, {
    onCena: cena,
    onExploracao: exploracao,
    onM3: m3,
    onM4: m4,
    onGuilda: guilda,
    onLoja: loja,
    onTaverna: () => sideLocal('taverna'),
    onFerreiro: ferreiro,
    onRuinas: () => sideLocal('ruins'),
    onDeck: deck,
    onPausa: pausa,
    onMenu: ctx?.sair ? sairCampanha : undefined,
    onCriacao: () =>
      fluxoCriacao(
        mostra,
        () => mapa(),
        mapa,
      ),
    onReset: acoesReset,
  });
}

// ------------------------------------------------------------------ telas novas
function deck(): void {
  const save = loadSave();
  if (!save) return mapa();
  telaDeck(save, mostra, { onVoltar: mapa });
}

function loja(): void {
  const save = loadSave();
  if (!save) return mapa();
  telaLoja(save, mostra, { onVoltar: mapa });
}

function ferreiro(): void {
  const save = loadSave();
  if (!save) return mapa();
  telaFerreiro(save, mostra, { onVoltar: mapa, onSideQuests: () => sideLocal('smith') });
}

function sideLocal(local: string): void {
  const save = loadSave();
  if (!save) return mapa();
  telaSideQuests(save, mostra, local, { onVoltar: mapa, ctx: efeitos() });
}

function sideQuest(id: string): void {
  const save = loadSave();
  if (!save) return mapa();
  const q = (dados as { sideQuests: Record<string, { local: string }> }).sideQuests[id];
  if (!q) return mapa();
  telaSideQuests(save, mostra, q.local, { onVoltar: mapa, ctx: efeitos() });
}

function pausa(): void {
  const save = loadSave();
  if (!save) return mapa();
  telaPausa(save, mostra, {
    onVoltar: mapa,
    onCheckpoint: () => marcaCheckpoint(save),
    onSair: fluxoCampanha,
  });
}

/** Contexto dos efeitos de diálogo/livro (setFlag/darCarta/abrirMissao…). */
function efeitos(): ContextoEfeitos {
  return {
    abrirMissao: (id) => {
      if (id === 'm1') missaoFluxo('m1');
      else if (id === 'm3') missaoFluxo('m3');
      else if (id === 'm4') missaoFluxo('m4');
    },
  };
}

type CenaRef = { tipo: 'dialogo' | 'livro'; id: string };

function visto(id: string): boolean {
  return !!loadSave()?.flags?.includes('vista:' + id);
}
function marcaVista(id: string): void {
  const save = loadSave();
  if (!save) return;
  if (!save.flags) save.flags = [];
  if (!save.flags.includes('vista:' + id)) save.flags.push('vista:' + id);
  saveSave(save);
}

/** Roda uma cena de dados (diálogo/livro) e chama onFim ao terminar. */
function rodaCena(cena: CenaRef, onFim: () => void): void {
  const save = loadSave();
  if (!save) return onFim();
  marcaVista(cena.id); // marcado no início: abrirMissao dentro da cena não reentra
  const fim = () => {
    marcaCheckpoint(loadSave() ?? save);
    onFim();
  };
  if (cena.tipo === 'dialogo') telaDialogo(save, mostra, cena.id, efeitos(), fim);
  else telaLivro(save, mostra, cena.id, efeitos(), fim);
}

function rodaCenaSePrecisa(cena: CenaRef | undefined, onFim: () => void): void {
  if (cena && !visto(cena.id)) rodaCena(cena, onFim);
  else onFim();
}

function guilda(): void {
  const save = loadSave();
  if (!save) return mapa();
  telaGuilda(save, mostra, { onVoltar: mapa, grava: () => saveSave(save), onSideQuests: () => sideLocal('guild') });
}

function exploracao(): void {
  const save = loadSave();
  if (!save) return mapa();
  fluxoExploracao(save, mostra, {
    combate: (contratoId) => combateComResultado(contratoId, null),
    escolheCompanheiro: async () => {
      const id = await escolheCompanheiro();
      // Cena de consequência da M2 (diário de Rui) após o resgate.
      const ap = (dados as { missoes: { m2: { cena_apos?: CenaRef } } }).missoes.m2;
      await new Promise<void>((res) => {
        if (ap.cena_apos && !visto(ap.cena_apos.id)) rodaCena(ap.cena_apos, () => res());
        else res();
      });
      return id;
    },
    grava: () => marcaCheckpoint(save),
    onVoltar: mapa,
    aoConcluir: () => concluiM2(save),
  });
}

/** Fluxo de qualquer missão principal (M1/M3/M4): briefing → abordagem → teste → combate. */
function missaoFluxo(missaoId: string): void {
  const save = loadSave();
  if (!save) return mapa();
  marcaCheckpoint(save); // estado conhecido antes da missão (derrota → recomeçar)
  const contrato = contratoDe(missaoId) as unknown as { cena_antes?: CenaRef };
  rodaCenaSePrecisa(contrato.cena_antes, () => briefing(missaoId));
}

function briefing(missaoId: string): void {
  const save = loadSave();
  if (!save) return mapa();
  telaMissao(
    save,
    mostra,
    missaoId,
    (bonus, teste) => {
      // Teste falhou → o contrato manda o "sem vantagem" (falha_do_teste).
      let b = bonus;
      if (teste && !teste.success) {
        const f = contratoDe(missaoId).inicio.falha_do_teste as { iniciativa?: number; efeitos?: typeof bonus.efeitos } | undefined;
        b = { iniciativa: f?.iniciativa ?? 0, efeitos: f?.efeitos ?? [] };
      }
      void batalhaMissao(missaoId, b);
    },
    mapa,
  );
}

function cena(): void {
  missaoFluxo('m1');
}
function m3(): void {
  missaoFluxo('m3');
}
function m4(): void {
  missaoFluxo('m4');
}

/** Partida da missão no motor + recompensas do contrato (1ª vez) + telas do contrato. */
async function batalhaMissao(missaoId: string, bonus: BonusAbordagem): Promise<void> {
  const contrato = contratoDe(missaoId);
  mostra(`
    <div class="cAMP cAMP-center">
      <div class="cAMP-eyebrow">${esc(contrato.textos?.intro?.eyebrow ?? contrato.titulo)}</div>
      <h1>O confronto começa agora…</h1>
      <p class="cAMP-flavor">${esc(contrato.textos?.intro?.narracao ?? 'Joana se posiciona ao seu lado.')}</p>
    </div>`);
  const sl = loadSave();
  if (sl) marcaCheckpoint(sl); // último estado conhecido antes da partida
  const winner = await jogarMissao(missaoId, bonus);
  resultadoMissao(missaoId, winner);
}

function resultadoMissao(missaoId: string, winner: number): void {
  if (missaoId !== 'm1' && missaoId !== 'm3' && missaoId !== 'm4') return mapa();
  const save = loadSave();
  if (!save) return mapa();
  const contrato = contratoDe(missaoId);

  const feita = missaoId === 'm1' ? save.sceneCompleted : missaoId === 'm3' ? save.m3Completed : save.m4Completed;
  if (winner === 0) {
    const primeira = !feita;
    let r: { ouro?: number; xp?: number; rank?: number; cartas?: string[]; materiais?: number } = {};
    if (primeira) {
      r = contrato.vitoria.recompensa;
      save.hero.gold += r.ouro ?? 0;
      save.hero.xp += r.xp ?? 0;
      if (r.rank) save.hero.rank = Math.max(save.hero.rank, Math.min(5, r.rank));
      for (const id of r.cartas ?? []) if (!save.extra.includes(id)) save.extra.push(id);
      if (r.materiais) save.materiais = (save.materiais ?? 0) + r.materiais;
      if (missaoId === 'm1') {
        save.sceneCompleted = true;
        save.clueFound = true;
        save.pistas = (save.pistas ?? 0) + 1;
      } else if (missaoId === 'm3') save.m3Completed = true;
      else save.m4Completed = true;
      saveSave(save);
      marcaCheckpoint(save); // checkpoint automático pós-missão
    }
    const v = contrato.textos?.vitoria;
    const fim = missaoId === 'm4' && primeira;
    const resumo = primeira
      ? `<div class="cAMP-note">+${r.ouro ?? 0} ouro · +${r.xp ?? 0} XP${r.materiais ? ` · +${r.materiais} materiais` : ''}${r.rank ? ` · Rank ${Math.min(5, r.rank)}` : ''}${
          (r.cartas ?? []).length ? ` · ${(r.cartas ?? []).map((c) => esc(CARDS[c]?.name ?? c)).join(', ')}` : ''
        }</div>`
      : '<div class="cAMP-note">Recompensas já concedidas — a estrada segue.</div>';
    mostra(`
      <div class="cAMP cAMP-center">
        <div class="cAMP-eyebrow">${esc(fim ? 'Capítulo 1 concluído · A Vila Ameaçada' : v?.eyebrow ?? 'Vitória')}</div>
        <h1>${esc(fim ? 'A vila está salva' : v?.titulo ?? '')}</h1>
        ${v?.falas ? `<p class="cAMP-flavor">“${esc(v.falas)}”</p>` : ''}
        <p class="cAMP-lead">${esc(v?.narracao ?? '')}</p>
        ${resumo}
        ${fim ? `<div class="cAMP-note dim">Rank 5 · liderança reconhecida · ${contaReais(save)} cartas reais no deck · fim do Capítulo 1</div>` : ''}
        <div class="cAMP-row"><button class="cAMP-btn cAMP-primary" data-act="mapa">${fim ? 'Fim do capítulo · Voltar ao mapa' : 'Concluir missão · Voltar ao mapa'}</button></div>
        <div class="cAMP-mark">Ártia · Campanha</div>
      </div>`);
    document.querySelector('[data-act="mapa"]')?.addEventListener('click', () => {
      // Cena de consequência (livro/diálogo) da missão — 1ª vez só.
      const ap = contratoDe(missaoId) as unknown as { cena_apos?: CenaRef };
      if (primeira && ap.cena_apos && !visto(ap.cena_apos.id)) rodaCena(ap.cena_apos, mapa);
      else mapa();
    });
  } else if (winner === 1) {
    const d = contrato.textos?.derrota;
    mostra(`
      <div class="cAMP cAMP-center">
        <div class="cAMP-eyebrow">${esc(d?.eyebrow ?? 'Derrota')}</div>
        <h1>${esc(d?.titulo ?? '')}</h1>
        <p class="cAMP-lead">${esc(d?.narracao ?? '')}</p>
        <div class="cAMP-row">
          <button class="cAMP-btn cAMP-primary" data-act="retry">Recomeçar a missão (checkpoint)</button>
          <button class="cAMP-btn" data-act="mapa">Voltar ao mapa</button>
        </div>
        <div class="cAMP-note dim">O último checkpoint guarda o progresso anterior — nada antes dele se perde.</div>
      </div>`);
    document.querySelector('[data-act="retry"]')?.addEventListener('click', () => {
      restauraCheckpoint();
      missaoFluxo(missaoId);
    });
    document.querySelector('[data-act="mapa"]')?.addEventListener('click', mapa);
  } else {
    mapa();
  }
}

/** Combate genérico (M2+): loading do contrato → partida → tela de resultado
 *  que só resolve quando o jogador clica (a exploração continua depois). */
async function combateComResultado(
  missaoId: string,
  bonus: BonusAbordagem | null,
): Promise<'vitoria' | 'derrota' | 'saiu'> {
  const contrato = contratoDe(missaoId);
  mostra(`
    <div class="cAMP cAMP-center">
      <div class="cAMP-eyebrow">${esc(contrato.textos?.intro?.eyebrow ?? contrato.titulo)}</div>
      <h1>${esc(contrato.textos?.intro?.titulo ?? contrato.titulo)}</h1>
      <p class="cAMP-flavor">${esc(contrato.textos?.intro?.narracao ?? '')}</p>
    </div>`);
  const w = await jogarMissao(missaoId, bonus);
  if (w === -1) return 'saiu';
  const venceu = w === 0;
  const t = venceu ? contrato.textos?.vitoria : contrato.textos?.derrota;
  return new Promise((res) => {
    mostra(`
      <div class="cAMP cAMP-center">
        <div class="cAMP-eyebrow">${esc(t?.eyebrow ?? '')}</div>
        <h1>${esc(t?.titulo ?? '')}</h1>
        <p class="cAMP-lead ${venceu ? 'ok' : 'bad'}">${esc(t?.narracao ?? '')}</p>
        ${venceu && contrato.textos?.vitoria?.rodape ? `<div class="cAMP-note">${esc(contrato.textos.vitoria.rodape)}</div>` : ''}
        <div class="cAMP-row">
          ${venceu
            ? '<button class="cAMP-btn cAMP-primary" data-act="ok">Continuar</button>'
            : '<button class="cAMP-btn cAMP-primary" data-act="ok">Voltar ao hub</button>'}
        </div>
      </div>`);
    document.querySelector('[data-act="ok"]')?.addEventListener('click', () => res(venceu ? 'vitoria' : 'derrota'));
  });
}

/** Escolha do companheiro resgatado (M2): 3 cartas reais no banco. */
function escolheCompanheiro(): Promise<string> {
  const comp = (dados as { missoes: { m2: { conclusao: { companheiros: { id: string; nome: string; descricao: string }[] } } } })
    .missoes.m2.conclusao.companheiros;
  return new Promise((res) => {
    mostra(`
      <div class="cAMP cAMP-center">
        <div class="cAMP-eyebrow">O amigo resgatado</div>
        <h1>Escolha o caminho de Rui</h1>
        <p class="cAMP-flavor">Rui prometeu que a vila vai ouvir a história inteira — e que vai lutar ao seu lado. Escolha por onde ele entra na lenda.</p>
        <div class="cAMP-companions">
          ${comp.map((c) => `
            <button class="cAMP-companion" data-id="${esc(c.id)}">
              <img src="${cardImage(c.id)}" alt="${esc(c.nome)}">
              <b>${esc(c.nome)}</b><span>${esc(c.descricao)}</span>
            </button>`).join('')}
        </div>
      </div>`);
    document.querySelectorAll<HTMLElement>('.cAMP-companion').forEach((b) =>
      b.addEventListener('click', () => res(b.dataset.id!)),
    );
  });
}

/** Conclusão da M2: todos os nós + resgate → Rank 3. Devolve true se mostrou a tela final. */
function concluiM2(save: CampanhaSave): boolean {
  const nos = (dados as { missoes: { m2: { nos: { id: string }[]; conclusao: { recompensa: { rank: number } } } } }).missoes.m2;
  const todos = nos.nos.every((n) => save.explored.includes(n.id));
  if (!todos || save.m2Completed) return false;
  save.m2Completed = true;
  save.hero.rank = Math.max(save.hero.rank, Math.min(5, nos.conclusao.recompensa.rank));
  saveSave(save);
  marcaCheckpoint(save);
  mostra(`
    <div class="cAMP cAMP-center">
      <div class="cAMP-eyebrow">Missão 2 concluída</div>
      <h1>O Amigo Desaparecido</h1>
      <p class="cAMP-lead ok">Rank ${save.hero.rank} — ${esc(nos.conclusao.recompensa.rank >= 3 ? 'O Amigo Desaparecido' : '')}</p>
      <p class="cAMP-flavor">${save.companheiro ? `${esc(CARDS[save.companheiro]?.name ?? '')} agora entra no seu deck com Joana e o herói.` : 'A serra guarda o que os homens esquecem — hoje, ela devolveu o seu amigo.'}</p>
      <div class="cAMP-note">5/5 nós · Rank 3 · companheiro resgatado</div>
      <div class="cAMP-row"><button class="cAMP-btn cAMP-primary" data-act="mapa">Voltar ao mapa</button></div>
    </div>`);
  document.querySelector('[data-act="mapa"]')?.addEventListener('click', mapa);
  return true;
}

/** Total de cartas do deck da campanha (para os resumos). */
function deckCount(save: CampanhaSave): number {
  return deckCampanha(save).cards.reduce((n, [, q]) => n + q, 0);
}

export type { CampanhaSave };
