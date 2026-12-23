// Herói da campanha (a Carta do Destino): a habilidade escolhida na criação do herói e o golpe à
// distância do Patrulheiro. Só vale para a unidade que tem `heroi` (o deck da campanha).
// Cada habilidade faz o que a tela de criação descreve. Os testes são os das Reações impressas:
// d20 + Perícia contra CD 20, e cada habilidade sai no máximo uma vez por turno.
import type { Engine } from './engine.ts';
import type { PericiaHeroi, ReactOpt, Unit } from './types.ts';

export const NOME_PERICIA: Record<PericiaHeroi, string> = {
  powerattack: 'Ataque Poderoso',
  riposte: 'Contra-ataque',
  stealth: 'Furtividade',
  marksmanship: 'Pontaria',
  medicine: 'Medicina',
};

export const TEXTO_PERICIA: Record<PericiaHeroi, string> = {
  powerattack: 'Reação: antes de um golpe corpo a corpo, d20 + Perícia vs CD 20: o golpe causa +1 ferimento.',
  riposte: 'Reação: após ser alvo de um golpe corpo a corpo, d20 + Perícia vs CD 20: cause 1 ferimento no atacante.',
  stealth: 'Reação: após ser alvo de um golpe, d20 + Perícia vs CD 20: cancele o golpe.',
  marksmanship: 'Reação: antes de um golpe à distância, d20 + Perícia vs CD 20: +5 na rolagem.',
  medicine: 'Ordem: 1× por turno, tire 1 ferimento de um personagem na sua fileira. Não gasta a carta.',
};

/** Marca do uso da habilidade no turno (`limited` é limpo no fim de cada turno). */
const USADA = 'heroi';

/** A habilidade `p` do herói `u` pode ser usada agora? */
export const pode = (e: Engine, u: Unit, p: PericiaHeroi): boolean => u.heroi?.pericia === p && !u.limited.includes(USADA) && e.canAct(u);

/** Gasta o uso do turno e rola d20 + Perícia contra CD 20. */
export async function teste(e: Engine, u: Unit): Promise<boolean> {
  u.limited.push(USADA);
  const n = e.d20();
  const b = e.skill(u);
  const ok = n !== 1 && (n === 20 || n + b >= 20);
  await e.emit({ t: 'roll', unit: u.uid, dice: [n], kept: n, bonus: b, total: n + b, vs: 20, label: `Teste de ${NOME_PERICIA[u.heroi!.pericia]}`, ok });
  return ok;
}

async function reage(e: Engine, u: Unit, prompt: string, label: string): Promise<boolean> {
  const opcoes: ReactOpt[] = [{ label, unitUid: u.uid }];
  return (await e.askReact(u.owner, prompt, opcoes)) === 0;
}

/** Contra-ataque: depois de ser alvo de um golpe corpo a corpo, 1 ferimento no atacante. */
export async function contraAtaque(e: Engine, x: Unit, a: Unit): Promise<void> {
  if (x.owner === a.owner || !pode(e, x, 'riposte')) return;
  if (!(await reage(e, x, `${e.name(a)} golpeou ${e.name(x)}. Reagir?`, `Contra-ataque: teste CD 20 para ferir ${e.name(a)}`))) return;
  if ((await teste(e, x)) && e.inPlay(a)) await e.applyWounds(a, 1, x);
}

/** Furtividade: depois de ser alvo de um golpe, cancela o golpe. Devolve true se cancelou. */
export async function furtividade(e: Engine, t: Unit, a: Unit): Promise<boolean> {
  if (!pode(e, t, 'stealth')) return false;
  if (!(await reage(e, t, `${e.name(a)} mira ${e.name(t)}. Reagir?`, 'Furtividade: teste CD 20 para cancelar o golpe'))) return false;
  if (!(await teste(e, t))) return false;
  await e.say(`${e.name(t)} some nas sombras: golpe cancelado.`, t.owner);
  return true;
}

/** Pontaria: antes de um golpe à distância. Devolve o bônus na rolagem. */
export async function pontaria(e: Engine, a: Unit): Promise<number> {
  if (!pode(e, a, 'marksmanship')) return 0;
  if (!(await reage(e, a, `${e.name(a)} vai fazer um golpe à distância. Reagir?`, 'Pontaria: teste CD 20 para +5 na rolagem'))) return 0;
  return (await teste(e, a)) ? 5 : 0;
}

const feridos = (e: Engine, u: Unit): Unit[] => (e.s.players[u.owner].ranks[e.pos(u).r] ?? []).filter((x) => x.wounds > 0);

/** Ordens do herói na vez dele. */
export function ordens(e: Engine, u: Unit, ab: (key: string, label: string) => void): void {
  if (!u.heroi) return;
  const d = u.heroi.distancia;
  if (d !== undefined && u.orient === 'ready' && !u.limited.includes('noattack') && !e.cannotAttack(u) && e.rangedTargets(u).length) ab('heroi-tiro', `golpe à distância ${e.fmt(d)}`);
  if (pode(e, u, 'medicine') && feridos(e, u).length) ab('heroi-medicina', 'Medicina: tirar 1 ferimento (sem gastar)');
}

export async function ordem(e: Engine, p: number, u: Unit, key: string): Promise<boolean> {
  if (key === 'heroi-tiro' && u.heroi?.distancia !== undefined) {
    u.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
    await e.strike(u, { ranged: true, base: u.heroi.distancia });
    return true;
  }
  if (key === 'heroi-medicina') {
    const t = await e.pickUnit(p, feridos(e, u), `${e.name(u)}: quem será tratado?`, 'heal', { cancel: true, actor: u.uid });
    if (!t) return false;
    u.limited.push(USADA);
    await e.heal(t);
    return true;
  }
  return false;
}
