// Mapa grande do Capítulo 1 — arrasto (mouse/dedo), zoom (roda + pinça),
// inércia ao soltar, limites do mundo, POIs fixos com destaque por proximidade,
// marcadores por tipo, fog of war pela história, rotas, viagem animada e
// calendário. Toca no ponto → ficha (briefing/requisito/recompensa/estado).
import { CARDS, cardImage } from '../engine/cards.ts';
import type { CampanhaSave } from './tipos.ts';
import { saveSave } from './save.ts';
import dados from './dados.json';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

interface Poi {
  id: string;
  nome: string;
  tipo: string;
  x: number;
  y: number;
  fog?: string;
  briefing: string;
  requisito: string;
  recompensa: string;
  acao: string;
}
interface Regiao {
  id: string;
  nome: string;
  x: number;
  y: number;
  w: number;
  h: number;
  checkpoint: string;
  importante: boolean;
  nota: string;
}
interface MapaDados {
  largura: number;
  altura: number;
  fundo: string;
  calendario: { dia0: number; mes: string };
  legenda: Record<string, string>;
  pontos: Poi[];
  rotas: string[][];
  regioes?: Regiao[];
}
const M = (dados as { mapa: MapaDados }).mapa;

export interface AcoesMapa {
  onCena: () => void;
  onExploracao: () => void;
  onM3: () => void;
  onM4: () => void;
  onGuilda: () => void;
  onCriacao: () => void;
  onReset: () => void;
  onLoja: () => void;
  onTaverna: () => void;
  onFerreiro: () => void;
  onRuinas: () => void;
  onDeck: () => void;
  onPausa: () => void;
  /** Volta ao menu do jogo (ausente na entrada de teste). */
  onMenu?: () => void;
}

/** Estado do ponto: concluído | disponível | travado (+ visibilidade por fog). */
function estadoPoi(save: CampanhaSave, p: Poi): 'done' | 'ativo' | 'locked' {
  switch (p.id) {
    case 'market':
      return save.m4Completed ? 'done' : 'ativo';
    case 'trail':
      return save.m2Completed ? 'done' : 'ativo';
    case 'camp':
      return save.m3Completed ? 'done' : 'ativo';
    case 'vila':
      return save.m4Completed ? 'done' : save.m3Completed ? 'ativo' : 'locked';
    default:
      return 'ativo';
  }
}

function visivel(save: CampanhaSave, p: Poi): boolean {
  if (!p.fog) return true;
  const v =
    p.fog === 'sceneCompleted' ? save.sceneCompleted :
    p.fog === 'clueFound' ? save.clueFound :
    p.fog === 'm2Completed' ? !!save.m2Completed :
    p.fog === 'm3Completed' ? !!save.m3Completed :
    false;
  return v;
}

/** Market vira Loja depois da M1. */
function acaoReal(save: CampanhaSave, p: Poi): string {
  if (p.id === 'market' && save.sceneCompleted) return 'loja';
  return p.acao;
}

export function telaMapa(save: CampanhaSave | null, mostra: (html: string) => void, acoes: AcoesMapa): void {
  if (!save) {
    mostra(`
      <div class="cAMP cAMP-center" data-camp-entrada>
        <div class="cAMP-eyebrow">Ártia · Campanha</div>
        <img class="cAMP-capa" src="campanha/batedores.webp" alt="">
        <h1>A Vila Ameaçada</h1>
        <p class="cAMP-lead">Capítulo 1 da campanha. Crie seu herói, sorteie a Carta do Destino e enfrente o primeiro confronto na feira de Ponte Velha.</p>
        <div class="cAMP-row"><button class="cAMP-btn cAMP-primary" data-act="nova">Nova campanha</button>${acoes.onMenu ? '<button class="cAMP-btn ghost" data-act="menu">Voltar ao menu</button>' : ''}</div>
        <div class="cAMP-mark">Ártia</div>
      </div>`);
    document.querySelector<HTMLElement>('.cAMP [data-act="nova"]')?.addEventListener('click', acoes.onCriacao);
    document.querySelector<HTMLElement>('.cAMP [data-act="menu"]')?.addEventListener('click', () => acoes.onMenu?.());
    return;
  }

  const titulos = (dados as { progressao: { rank: number; titulo: string }[] }).progressao;
  const tit = titulos.find((t) => t.rank === save.hero.rank)?.titulo ?? '';
  const visiveis = M.pontos.filter((p) => visivel(save, p));

  const REGIOES = M.regioes ?? [];
  const cpDePoi = new Set(REGIOES.map((r) => r.checkpoint));
  const regioesHtml = REGIOES.map((r) => `
    <rect class="cAMP-regionBox" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="26" />
    <text class="cAMP-regionName" x="${r.x + 26}" y="${r.y + 54}">${esc(r.nome)}</text>
    <text class="cAMP-regionSub" x="${r.x + 28}" y="${r.y + 94}">${esc(r.nota)}</text>`).join('');

  const poisHtml = visiveis
    .map((p) => {
      const est = estadoPoi(save, p);
      const tipo = p.id === 'market' && save.sceneCompleted ? 'loja' : p.tipo;
      const icone = { principal: '⚔', secundaria: '!', loja: '⚖', guilda: '⛨', ferreiro: '⚒', exploracao: '⌖', perigo: '☠', bloqueado: '🔒' }[tipo] ?? '◆';
      const reg = REGIOES.find((r) => r.checkpoint === p.id);
      const cp = cpDePoi.has(p.id);
      const selo = cp ? `<span class="cAMP-poiCp" title="Checkpoint">${reg?.importante ? '⚑' : '⚐'}${est === 'done' ? '✓' : ''}</span>` : '';
      return `
      <button class="cAMP-poi tipo-${tipo} ${est} ${reg?.importante ? 'cpImportante' : ''}" data-poi="${p.id}" style="left:${(p.x / M.largura) * 100}%;top:${(p.y / M.altura) * 100}%">
        <span class="cAMP-poiDot">${icone}${selo}</span>
        <span class="cAMP-poiLabel">${esc(p.nome)}</span>
      </button>`;
    })
    .join('');

  const rotasHtml = M.rotas
    .map(([a, b]) => {
      const pa = M.pontos.find((x) => x.id === a);
      const pb = M.pontos.find((x) => x.id === b);
      if (!pa || !pb) return '';
      const mx = (pa.x + pb.x) / 2 + (pa.y - pb.y) * 0.08;
      const my = (pa.y + pb.y) / 2 + (pb.x - pa.x) * 0.08;
      return `<path d="M ${pa.x} ${pa.y} Q ${mx} ${my} ${pb.x} ${pb.y}" />`;
    })
    .join('');

  const legenda = Object.entries(M.legenda)
    .map(([k, v]) => {
      const cor = { principal: '#b999ff', secundaria: '#5fd9c5', loja: '#7fc4e8', guilda: '#c99ae8', ferreiro: '#f0954a', exploracao: '#8fd39a', perigo: '#ff7a6a', bloqueado: '#85819f' }[k] ?? '#5fd9c5';
      return `<span><i style="border-color:${cor}"></i>${esc(v)}</span>`;
    })
    .join('');

  mostra(`
    <div class="cAMP-mapScreen" id="campMap">
      <div class="cAMP-world" id="campWorld" style="width:${M.largura}px;height:${M.altura}px">
        <img class="cAMP-worldBg" src="${M.fundo}" alt="" draggable="false">
        <svg class="cAMP-roads" viewBox="0 0 ${M.largura} ${M.altura}" preserveAspectRatio="none">${regioesHtml}${rotasHtml}</svg>
        ${poisHtml}
      </div>
      <div class="cAMP-fogLayer"></div>

      <div class="cAMP-mapHud">
        <div class="cAMP-heroChip">
          <img src="${cardImage(save.drawnId)}" alt="">
          <div><b>${esc(save.hero.name)}</b><small>Rank ${save.hero.rank} · ${esc(tit)}</small></div>
        </div>
        <div class="cAMP-cal"><span>📅</span><b>Dia ${save.dia ?? 12}</b> · ${esc(M.calendario.mes)}</div>
        <div class="cAMP-res">
          <span>🪙 <b>${save.hero.gold}</b></span>
          <span>⚒ <b>${save.materiais ?? 0}</b></span>
          <span>🧭 <b>${save.pistas ?? 0}</b></span>
          <span>✦ <b>${save.hero.xp}</b> XP</span>
        </div>
        <div class="cAMP-res">
          <button class="cAMP-btn" data-act="deck" style="padding:8px 14px">Deck</button>
          <button class="cAMP-btn" data-act="pausa" style="padding:8px 14px">II</button>
          ${acoes.onMenu ? '<button class="cAMP-btn" data-act="menu" style="padding:8px 14px">Menu</button>' : ''}
        </div>
      </div>

      <div class="cAMP-legend">${legenda}</div>

      <div class="cAMP-res" style="position:absolute;right:12px;bottom:12px;z-index:5;flex-direction:column">
        <button class="cAMP-btn" data-zoom="1" style="padding:10px 14px">+</button>
        <button class="cAMP-btn" data-zoom="-1" style="padding:10px 14px">−</button>
      </div>

      <div class="cAMP-sheet" id="campSheet"></div>
    </div>`);

  // ------------------------------------------------------------------ estado
  const screen = document.getElementById('campMap')!;
  const world = document.getElementById('campWorld')!;
  const sheet = document.getElementById('campSheet')!;
  let tx = 0;
  let ty = 0;
  let sc = 0.6;
  let poiSel: Poi | null = null;

  const vw = () => screen.clientWidth;
  const vh = () => screen.clientHeight;

  function clamp(): void {
    const w = M.largura * sc;
    const h = M.altura * sc;
    if (w <= vw()) tx = (vw() - w) / 2;
    else tx = Math.min(0, Math.max(vw() - w, tx));
    if (h <= vh()) ty = (vh() - h) / 2;
    else ty = Math.min(0, Math.max(vh() - h, ty));
  }
  function apply(): void {
    world.style.transform = `translate(${tx}px, ${ty}px) scale(${sc})`;
  }

  // encaixa a vila na tela inicial
  sc = Math.min(1, Math.max(0.45, vw() / 1700));
  tx = vw() / 2 - 700 * sc;
  ty = vh() / 2 - 950 * sc;
  clamp();
  apply();

  // ------------------------------------------------------------------ pinça/arrasto
  const ponteiros = new Map<number, { x: number; y: number }>();
  let arrastando = false;
  let movido = 0;
  let ultimo = { x: 0, y: 0, t: 0 };
  let vel = { x: 0, y: 0 };
  let pinca: { d: number; sc: number; mx: number; my: number } | null = null;
  let inercia = 0;

  const posPoi = (p: Poi) => ({ x: p.x * sc + tx, y: p.y * sc + ty });

  function proximidade(px: number, py: number): void {
    world.querySelectorAll<HTMLElement>('.cAMP-poi').forEach((el) => {
      const p = M.pontos.find((x) => x.id === el.dataset.poi)!;
      const { x, y } = posPoi(p);
      const d = Math.hypot(x - px, y - py);
      el.classList.toggle('perto', d < 110);
    });
  }

  screen.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.cAMP-mapHud, .cAMP-sheet, .cAMP-legend, [data-zoom]')) return;
    ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    cancelAnimationFrame(inercia);
    movido = 0;
    if (ponteiros.size === 1) {
      arrastando = true;
      world.classList.add('arrastando');
      ultimo = { x: e.clientX, y: e.clientY, t: performance.now() };
      vel = { x: 0, y: 0 };
    } else if (ponteiros.size === 2) {
      const [a, b] = [...ponteiros.values()];
      const r = screen.getBoundingClientRect();
      pinca = {
        d: Math.hypot(a.x - b.x, a.y - b.y),
        sc,
        mx: (a.x + b.x) / 2 - r.left,
        my: (a.y + b.y) / 2 - r.top,
      };
      arrastando = false;
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!document.getElementById('campMap')) return;
    const r = screen.getBoundingClientRect();
    if (ponteiros.has(e.pointerId)) ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pinca && ponteiros.size === 2) {
      const [a, b] = [...ponteiros.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const novo = Math.min(2.2, Math.max(0.4, pinca.sc * (d / Math.max(1, pinca.d))));
      const f = novo / sc;
      tx = pinca.mx - (pinca.mx - tx) * f;
      ty = pinca.my - (pinca.my - ty) * f;
      sc = novo;
      clamp();
      apply();
      proximidade(e.clientX - r.left, e.clientY - r.top);
      return;
    }

    if (arrastando && ponteiros.size === 1) {
      const dx = e.clientX - ultimo.x;
      const dy = e.clientY - ultimo.y;
      movido += Math.abs(dx) + Math.abs(dy);
      const agora = performance.now();
      const dt = Math.max(1, agora - ultimo.t);
      vel = { x: dx / dt, y: dy / dt };
      ultimo = { x: e.clientX, y: e.clientY, t: agora };
      tx += dx;
      ty += dy;
      clamp();
      apply();
    }
    proximidade(e.clientX - r.left, e.clientY - r.top);
  });

  function solta(e: PointerEvent): void {
    if (!ponteiros.has(e.pointerId)) return;
    ponteiros.delete(e.pointerId);
    if (ponteiros.size < 2) pinca = null;
    if (ponteiros.size === 0) {
      arrastando = false;
      world.classList.remove('arrastando');
      if (movido > 8) return; // arrastou — não é clique
      // inércia ao soltar
      let vx = vel.x;
      let vy = vel.y;
      if (Math.hypot(vx, vy) > 0.15) {
        const passo = () => {
          tx += vx * 16;
          ty += vy * 16;
          vx *= 0.93;
          vy *= 0.93;
          clamp();
          apply();
          if (Math.hypot(vx, vy) > 0.05) inercia = requestAnimationFrame(passo);
        };
        inercia = requestAnimationFrame(passo);
      }
    }
  }
  window.addEventListener('pointerup', solta);
  window.addEventListener('pointercancel', solta);

  screen.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = screen.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      const f = Math.min(2.2, Math.max(0.4, sc * Math.exp(-e.deltaY * 0.0016)));
      const k = f / sc;
      tx = px - (px - tx) * k;
      ty = py - (py - ty) * k;
      sc = f;
      clamp();
      apply();
      proximidade(px, py);
    },
    { passive: false },
  );

  document.querySelectorAll<HTMLElement>('[data-zoom]').forEach((b) =>
    b.addEventListener('click', () => {
      const f = Math.min(2.2, Math.max(0.4, sc * (Number(b.dataset.zoom) > 0 ? 1.25 : 0.8)));
      const px = vw() / 2;
      const py = vh() / 2;
      const k = f / sc;
      tx = px - (px - tx) * k;
      ty = py - (py - ty) * k;
      sc = f;
      clamp();
      apply();
    }),
  );

  // ------------------------------------------------------------------ ficha do ponto
  function abrirFicha(p: Poi): void {
    poiSel = p;
    const est = estadoPoi(save!, p);
    const rotulo = est === 'done' ? 'Concluído' : est === 'ativo' ? 'Disponível' : 'Travado';
    const podeIr = est !== 'locked';
    sheet.innerHTML = `
      <div class="cAMP-sheetHead">
        <div>
          <div class="cAMP-eyebrow">${esc(M.legenda[p.id === 'market' && save!.sceneCompleted ? 'loja' : p.tipo] ?? p.tipo)}</div>
          <h2>${esc(p.nome)}</h2>
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <span class="cAMP-chipEstado ${est}">${rotulo}</span>
          <button class="cAMP-btn ghost" data-fechar>✕</button>
        </div>
      </div>
      <p class="cAMP-flavor">${esc(p.briefing)}</p>
      <div class="cAMP-sheetMeta">
        ${(() => {
          const reg = (M.regioes ?? []).find((r) => r.checkpoint === p.id);
          return reg ? `<span>📍 ${esc(reg.nome)} · checkpoint ${reg.importante ? 'importante' : 'de exploração'}${est === 'done' ? ' · ✓ salvo' : ''}</span>` : '';
        })()}
        <span>Requisito: ${esc(p.requisito)}</span>
        <span>Recompensa: ${esc(p.recompensa)}</span>
        <span>Dia ${save!.dia ?? 12} · viagem +1 dia</span>
      </div>
      <div class="cAMP-row cAMP-viajar" style="justify-content:flex-start">
        <button class="cAMP-btn ${podeIr ? 'cAMP-primary' : ''}" data-viajar ${podeIr ? '' : 'disabled'}>
          ${podeIr ? 'Viajar e abrir' : 'Indisponível'}
        </button>
      </div>`;
    sheet.classList.add('on');
    sheet.querySelector('[data-fechar]')?.addEventListener('click', () => sheet.classList.remove('on'));
    sheet.querySelector('[data-viajar]')?.addEventListener('click', () => viajar(p));
  }

  function viajar(p: Poi): void {
    const alvoX = vw() / 2 - p.x * sc;
    const alvoY = vh() / 2 - p.y * sc;
    const iniX = tx;
    const iniY = ty;
    const t0 = performance.now();
    const dur = 450;
    const passo = (agora: number) => {
      const k = Math.min(1, (agora - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      tx = iniX + (alvoX - iniX) * e;
      ty = iniY + (alvoY - iniY) * e;
      clamp();
      apply();
      if (k < 1) requestAnimationFrame(passo);
      else {
        // calendário avança com a viagem
        save!.dia = (save!.dia ?? 12) + 1;
        saveSave(save!);
        sheet.classList.remove('on');
        despacha(acaoReal(save!, p));
      }
    };
    requestAnimationFrame(passo);
  }

  function despacha(acao: string): void {
    const mapa: Record<string, () => void> = {
      cena: acoes.onCena,
      exploracao: acoes.onExploracao,
      m3: acoes.onM3,
      m4: acoes.onM4,
      guilda: acoes.onGuilda,
      loja: acoes.onLoja,
      taverna: acoes.onTaverna,
      ferreiro: acoes.onFerreiro,
      ruins: acoes.onRuinas,
    };
    mapa[acao]?.();
  }

  world.querySelectorAll<HTMLElement>('.cAMP-poi').forEach((b) => {
    b.addEventListener('click', () => {
      if (movido > 8) return; // arrasto, não clique
      const p = M.pontos.find((x) => x.id === b.dataset.poi)!;
      abrirFicha(p);
    });
  });

  document.querySelector<HTMLElement>('#campMap [data-act="deck"]')?.addEventListener('click', acoes.onDeck);
  document.querySelector<HTMLElement>('#campMap [data-act="pausa"]')?.addEventListener('click', acoes.onPausa);
  document.querySelector<HTMLElement>('#campMap [data-act="menu"]')?.addEventListener('click', () => acoes.onMenu?.());

  // primeira dobra: abre a ficha do ponto da missão atual (atalho de leitura)
  if (poiSel) abrirFicha(poiSel);
}

/** Tela de pausa: salvamento manual + checkpoint + sair (nunca toca no save normal). */
export function telaPausa(
  save: CampanhaSave,
  mostra: (html: string) => void,
  acoes: { onVoltar: () => void; onCheckpoint: () => void; onSair: () => void },
): void {
  const data = save.manualEm ? new Date(save.manualEm).toLocaleString('pt-BR') : '—';
  mostra(`
    <div class="cAMP cAMP-center cAMP-fade">
      <div class="cAMP-eyebrow">Ártia · Pausa</div>
      <h1>Campanha pausada</h1>
      <p class="cAMP-flavor">A vila espera. Salve quando quiser — o progresso da campanha é guardado à parte do jogo normal.</p>
      <div class="cAMP-continueCard">
        <div class="cAMP-continueRow"><span>Herói</span><b>${esc(save.hero.name)}</b></div>
        <div class="cAMP-continueRow"><span>Rank</span><b>${save.hero.rank}</b></div>
        <div class="cAMP-continueRow"><span>Ouro · materiais · pistas</span><b>${save.hero.gold} · ${save.materiais ?? 0} · ${save.pistas ?? 0}</b></div>
        <div class="cAMP-continueRow" style="border:0"><span>Último salvamento manual</span><b>${esc(data)}</b></div>
      </div>
      <div class="cAMP-pauseRow">
        <button class="cAMP-btn cAMP-primary" data-act="salvar">Salvar agora</button>
        <button class="cAMP-btn" data-act="checkpoint">Marcar checkpoint aqui</button>
        <button class="cAMP-btn" data-act="voltar">Voltar ao mapa</button>
        <button class="cAMP-btn ghost" data-act="sair">Sair para a tela de continuar</button>
      </div>
      <div class="cAMP-saveNote" id="saveNote"></div>
    </div>`);
  bind({
    salvar: () => {
      save.manualEm = new Date().toISOString();
      saveSave(save);
      const n = document.getElementById('saveNote');
      if (n) n.textContent = `Salvo às ${new Date(save.manualEm).toLocaleTimeString('pt-BR')} ✓`;
    },
    checkpoint: () => {
      acoes.onCheckpoint();
      const n = document.getElementById('saveNote');
      if (n) n.textContent = 'Checkpoint marcado ✓';
    },
    voltar: acoes.onVoltar,
    sair: acoes.onSair,
  });
}

function bind(mapa: Record<string, () => void>): void {
  document.querySelectorAll<HTMLElement>('.cAMP [data-act]').forEach((b) => {
    const fn = mapa[b.dataset.act!];
    if (fn) b.addEventListener('click', fn);
  });
}
