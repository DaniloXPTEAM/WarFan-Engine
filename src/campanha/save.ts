// Save da campanha: chave própria `warlord-campanha-v1`, sem merge com o save do jogo.
import type { CampanhaSave, HeroCampanha } from './tipos.ts';

export const SAVE_KEY = 'warlord-campanha-v1';

export function loadSave(): CampanhaSave | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as CampanhaSave;
    if (!s || s.v !== 1 || !s.hero || !s.drawnId) return null;
    s.explored = Array.isArray(s.explored) ? s.explored : [];
    s.extra = Array.isArray(s.extra) ? s.extra : [];
    s.flags = Array.isArray(s.flags) ? s.flags : [];
    s.sideDone = Array.isArray(s.sideDone) ? s.sideDone : [];
    s.deckFora = Array.isArray(s.deckFora) ? s.deckFora : [];
    s.junkFora = Array.isArray(s.junkFora) ? s.junkFora : [];
    s.dia = typeof s.dia === 'number' ? s.dia : 12;
    s.materiais = typeof s.materiais === 'number' ? s.materiais : 0;
    s.pistas = typeof s.pistas === 'number' ? s.pistas : 0;
    return s;
  } catch {
    return null;
  }
}

export function saveSave(s: CampanhaSave): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* sem espaço: a campanha segue em memória */
  }
}

export function novaCampanha(hero: HeroCampanha, drawnId: string): CampanhaSave {
  const s: CampanhaSave = {
    v: 1,
    createdAt: new Date().toISOString(),
    hero,
    drawnId,
    extra: [],
    sceneCompleted: false,
    clueFound: false,
    explored: [],
    flags: [],
    sideDone: [],
    dia: 12,
    materiais: 0,
    pistas: 0,
    deckFora: [],
    junkFora: [],
  };
  marcaCheckpoint(s);
  return s;
}

/** Snapshot do estado para o checkpoint (sem aninhar o próprio cp). */
function snapshot(s: CampanhaSave): CampanhaSave {
  const clone = JSON.parse(JSON.stringify(s)) as CampanhaSave;
  delete clone.cp;
  return clone;
}

/** Checkpoint automático: guarda o estado atual (chamar ao iniciar/concluir missões). */
export function marcaCheckpoint(s: CampanhaSave): void {
  s.cp = snapshot(s);
  saveSave(s);
}

/** Volta ao último checkpoint (derrota → recomeçar missão). Devolve null se não há. */
export function restauraCheckpoint(): CampanhaSave | null {
  const s = loadSave();
  if (!s || !s.cp) return null;
  const cp = s.cp;
  const restaurado: CampanhaSave = { ...s, ...cp, cp };
  saveSave(restaurado);
  return restaurado;
}

/** Marca uma flag de história (setFlag dos diálogos/livros). */
export function setFlag(s: CampanhaSave, flag: string): void {
  if (!s.flags) s.flags = [];
  if (!s.flags.includes(flag)) s.flags.push(flag);
}
export function temFlag(s: CampanhaSave, flag: string): boolean {
  return !!s.flags?.includes(flag);
}

/** Bônus de habilidade da classe para o teste d20+HAB (exploração/cena). */
export function skillBonus(classId: HeroCampanha['classId']): number {
  if (classId === 'patrulheiro' || classId === 'devoto') return 2;
  return 0;
}
