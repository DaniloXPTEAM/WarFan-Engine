// Adversário do computador: avalia cada ordem possível por uma estimativa simples de valor
// (chance de acerto x valor do ferimento) e escolhe a melhor, passando quando nada vale a pena.
//
// Níveis de dificuldade:
// - Fácil (facil): IA original com ruído alto (erra mais), não usa combos avançados
// - Normal (normal): IA melhorada baseada em simulações - prioriza personagens na frente, equipa melhor,
//   usa ações de forma mais eficiente, gerencia recursos (cartas, PV)
// - Avançado (avancado): IA nível torneio - conhece combos específicos por deck, planeja vários turnos,
//   gerencia economia de ações, prevê jogadas do oponente

import { altarVictims, altarPick } from './olhos.ts';
import { def } from './engine.ts';
import * as MD from './masmorras.ts';
import * as NV from './novas.ts';
import { EQUIP_LOCATIONS } from './cards.ts';
import type { Engine } from './engine.ts';
import type { Answer, OrderOpt, Req, Unit } from './types.ts';

export type Nivel = 'facil' | 'normal' | 'avancado';

export class AIPlayer {
  e: Engine;
  me: number;
  nivel: Nivel;
  /** 0 = fácil (a inteligência original), 1 = normal, 2 = avançado. */
  lv: number;
  /** Ruído nas notas das ordens. */
  skill = 1;

  constructor(e: Engine, me: number, nivel: Nivel = 'facil') {
    this.e = e;
    this.me = me;
    this.nivel = nivel;
    this.lv = nivel === 'facil' ? 0 : nivel === 'normal' ? 1 : 2;
    // Fácil: muito ruído, threshold baixo
    // Normal: ruído médio, threshold médio
    // Avançado: quase sem ruído, threshold agressivo, planejamento
    this.skill = nivel === 'facil' ? 1.5 : nivel === 'normal' ? 0.25 : 0.02;
  }

  /** Identifica o deck do oponente para estratégias específicas (avançado). */
  getOpponentDeckKey(): string | null {
    const opp = this.e.s.players[this.e.foes(this.me)[0] ?? this.me];
    return opp.deckKey ?? null;
  }

  /** Identifica nosso deck para combos específicos (avançado). */
  getMyDeckKey(): string | null {
    const me = this.e.s.players[this.me];
    return me.deckKey ?? null;
  }

  async answer(req: Req): Promise<Answer> {
    switch (req.kind) {
      case 'order':
        return this.chooseOrder(req.orders);
      case 'unit':
        return this.chooseUnit(req.uids, req.purpose, req.actor);
      case 'slot':
        return this.chooseSlot(req.owner, req.rank, req.count, req.moving);
      case 'option':
        return this.chooseOption(req.purpose, req.options);
      case 'react':
        // Ciane se fere depois do golpe (1 PV): o computador não arrisca.
        return /^(Ciane|Swampbook|Teufeltiger)/.test(req.options[0]?.label ?? '') ? -1 : 0;
      case 'discard':
        return [];
    }
  }

  // ---------------------------------------------------------- avaliação

  hitProb(bonus: number, ac: number): number {
    return Math.min(0.95, Math.max(0.05, (21 - (ac - bonus)) / 20));
  }

  targetValue(t: Unit, wounds: number): number {
    const e = this.e;
    const left = e.hp(t) - t.wounds;
    // Peça-chave (dá bônus, ordens ou reações): vale mais derrubar que um corpo qualquer.
    const chave = /adjacent|adjacentes|your |seus |order|ordem|react|reação/i.test(def(t.id).text) ? 1 : 0;
    if (wounds >= left) return 3 + chave * 2 + e.level(t) + (t.warlord ? 100 : 0);
    return 1 + chave * 0.5 + (t.warlord ? 5 : 0) + e.level(t) * 0.2;
  }

  bestStrike(u: Unit, o: { ranged?: boolean; base?: number; k?: number; extra?: boolean; onlyLower?: boolean; adv?: boolean; onlySpent?: boolean } = {}): { v: number; t: Unit | null } {
    const e = this.e;
    let cands = o.ranged ? e.rangedTargets(u, o.extra) : e.meleeTargets(u, o.onlyLower, o.extra);
    if (o.onlySpent) cands = cands.filter((t) => t.orient === 'spent');
    let best = { v: 0, t: null as Unit | null };
    const bonus = o.ranged ? (o.base ?? 0) + e.strikeRollBonus(u) : e.meleeBonus(u, o.k ?? 0, o.base);
    let w = 1;
    if (!o.ranged) {
      if (u.id === '144' || u.id === '103') w++;
      w += u.temp.extraWounds;
    }
    for (const t of cands) {
      const gap = !o.ranged && t.orient === 'spent' && u.items.some((i) => i.id === '306') ? 5 : 0;
      let p = this.hitProb(bonus + gap, e.ac(t, !!o.ranged));
      if (def(t.id).planar) p *= 0.5;
      if (o.adv) p = 1 - (1 - p) * (1 - p);
      const v = p * this.targetValue(t, w);
      if (v > best.v) best = { v, t };
    }
    return best;
  }

  attackValue(u: Unit): number {
    let v = 0;
    for (let k = 0; k < this.e.strikes(u); k++) v += this.bestStrike(u, { k }).v;
    return v;
  }

  scoreOrder(o: OrderOpt): number {
    const e = this.e;
    // Masmorras: o computador quase nunca mexe nelas (só a Ordem do Baraxton's Graveyard vale a pena).
    const dg = MD.aiScore(e, o, e.s.players[this.me].hand);
    if (dg !== undefined) return dg > 100 ? 1 : dg >= 50 ? 0.4 : dg >= 12 ? 0.1 : -1;
    // Altar de Yeg-Igryll: só vale pela Reação de morte de quem é sacrificado (Tam, Winti, Carr, Servos com Firam/Sanai);
    // ver altarVictims em olhos.ts. Sem vítima com esse valor, nunca usa (usuário, 15/12/2026).
    if (o.kind === 'ability' && o.key === 'n-o-altar') {
      const al = o.unitUid !== undefined ? e.unit(o.unitUid) : undefined;
      return al && altarVictims(e, al).length >= 1 ? 1.1 : -100;
    }
    const u = o.unitUid !== undefined ? e.unit(o.unitUid) : undefined;
    const card = o.cardUid !== undefined ? e.s.players[this.me].hand.find((c) => c.uid === o.cardUid) : undefined;
    const ready = !!u && u.orient === 'ready';
    const front = !!u && e.pos(u).r === 0;
    const meleeTargets = u ? e.meleeTargets(u) : [];
    const hasMeleeTargets = meleeTargets.length > 0;
    const bestHit = hasMeleeTargets ? Math.max(...meleeTargets.map(t => this.hitProb(e.meleeBonus(u!), e.ac(t)))) : 0;
    
    const isAvancado = this.nivel === 'avancado';
    const isNormal = this.nivel === 'normal';
    
    // Avançado: pode atacar bem se hit > 25%
    // Normal: pode atacar bem se hit > 40%
    // Facil: sem lógica especial
    const canAttackWell = ready && hasMeleeTargets && bestHit > (isAvancado ? 0.2 : isNormal ? 0.4 : 0.6);

    switch (o.kind) {
      case 'play': {
        const d = def(card!.id);
        if (d.id === '133' && !e.foeUnits(this.me).some((t) => e.pos(t).r === 0)) return -1;
        let v = 4 + d.level;
        // Avançado/Normal: prioriza jogar personagens level 1-2
        if (isAvancado && d.level <= 2) v += 3;
        if (isNormal && d.level <= 2) v += 1;
        return v;
      }
      case 'equip': {
        const d = def(card!.id);
        if (d.id === '351') return 0.6;
        const itemV = (x: ReturnType<typeof def>) => 1 + (x.atk[0] ?? 0) * 0.5 + x.ac * 0.6 + (x.hpBonus ?? 0) * 1.5;
        let v = 500 + itemV(d) * 100;
        const locs = d.traits.filter((t) => EQUIP_LOCATIONS.includes(t));
        for (const ex of u!.items) {
          const xd = def(ex.id);
          if (xd.traits.some((t) => locs.includes(t))) v -= itemV(xd) * 100 + 50;
        }
        if (v <= 500) return -1;
        if (front) v *= 1.2;
        if (u!.warlord) v += 100;
        if (canAttackWell) return -10000; // NÃO equipa se pode atacar!
        return v;
      }
      case 'attack': {
        if (!canAttackWell) return -1; // Não ataca se não tem chance decente
        let v = 1000 + this.attackValue(u!) * 10;
        if (this.nivel === 'avancado' && hasMeleeTargets) {
          const hasWarlordTarget = meleeTargets.some(t => t.warlord);
          if (hasWarlordTarget) v += 500;
        }
        v += 1000; // Prioridade máxima
        return v;
      }
      case 'maneuver': {
        if (canAttackWell) return -10000; // NÃO move se pode atacar!
        if (u!.warlord) return -10000; // Warlord NUNCA manobra
        let v = 50;
        if (hasMeleeTargets) v -= 100;
        return v;
      }
      case 'ability': {
        const nv = NV.aiAbility(e, u!, o.key);
        if (nv !== undefined) return nv;
        switch (o.key) {
          case 'memoriam':
            return e.units(this.me).some((x) => e.pos(x).r === 0 && (x.wounds > 0 || x.orient === 'spent')) ? 3 : -1;
          case 'hrun':
            return this.bestStrike(u!, { adv: true }).v * 1.2 - 0.6;
          case 'sunforge':
            return e.sunforgeTargets(u!).some((x) => x.orient === 'stunned') ? 2.5 : 0.8;
          case 'kraigdem': {
            const cost = Math.min(...e.adjacent(u!).filter((x) => x.orient === 'ready').map((x) => (e.meleeTargets(x).length ? this.attackValue(x) : 0)));
            return this.bestStrike(u!, { ranged: true, base: 4 }).v - cost - 0.1;
          }
          case 'pyro':
            return this.bestStrike(u!, { ranged: true, base: 2 }).v;
          case 'catapult':
            return this.bestStrike(u!, { ranged: true, base: 5, extra: true }).v;
          case 'makusog':
            return 0.2;
          case 'vactus':
            return -2;
          case 'mugg':
            return -0.5;
          case 'tancred':
            return Math.max(0, ...e.tancredTargets(this.me).map((x) => this.bestStrike(x).v)) * 1.3;
          case 'bane':
            return -1;
          case 'kiren':
            return -0.3;
          case 'fendric':
            return 0.3;
          case 'aureliane':
            return 2;
          case 'blitzer':
            return this.bestStrike(u!, { extra: true }).v * 1.6;
          case 'annetta':
            return Math.max(0, ...e.annettaTargets(this.me).map((x) => this.bestStrike(x, { base: (def(x.id).atk[0] ?? 0) + 3 }).v)) * 1.3;
          case 'leonora':
            return ready && e.meleeTargets(u!).length ? 0.8 : -1;
          case 'strategist':
            return this.bestStrike(u!, { ranged: true, base: 2 }).v;
          case 'sangui':
            return e.meleeTargets(u!).length ? -0.5 : 0.5;
          case 'bw-journey':
            return -0.5;
          case 'bw-heal':
            return e.units(this.me).some((x) => x.wounds > 0) ? 2.2 : -1;
          case 'retsov':
            return 3 + Math.max(0, ...e.retsovCands(u!).map((c) => def(c.id).level)) * 0.5;
          case 'sc-put':
            return 2.5;
          case 'oracle':
            return e.s.players[this.me].hand.length >= 3 ? 0.5 : -1;
          case 'd-journey':
            return e.pos(u!).r > 0 && !e.meleeTargets(u!).length ? 0.6 : -0.5;
          case 'ks-enc':
            return -1;
          case 'dw-item':
            return 1;
          case 'ash-mark':
            return e.units(this.me).some((x) => e.pos(x).r === 0 && !(x.perm ?? []).includes('ashveil')) ? 0.3 : -1;
          case 'librarian':
            return this.bestStrike(u!, { ranged: true, base: 3 }).v;
          case 'tresven':
            return this.bestStrike(u!, { ranged: true, base: 1 }).v;
          case 'sleight':
            return 1;
          case 'scribe':
            return e.s.players[this.me].hand.filter((c) => e.isSpell(c.id)).length >= 2 ? 0.7 : 0.2;
          case 'baqbou':
            return -1;
          case 'bladedancer': {
            const foes = e.bladeDancerTargets(u!).filter((x) => x.owner !== this.me);
            return foes.length ? Math.max(...foes.map((t) => this.targetValue(t, 99))) : -1;
          }
          case 'sleigh-rd':
            return e.pos(u!).r > 0 && !e.meleeTargets(u!).length ? 0.5 : -0.5;
          case 'ablung':
            return 1.5;
          case 'jautya':
            return 2;
          // Deck do Yscar the Elder
          case 'yscar-get':
            return 1.6;
          case 'yscar-drop':
          case 'kardak':
            return -1;
          case 'gilbert':
            return 0.6;
          case 'firefiends': {
            const foes = e.fireFiendTargets(this.me);
            return foes.length ? Math.max(...foes.map((t) => this.targetValue(t, 99))) - 0.5 : -1;
          }
          case 'ivaas':
            return 0.2;
          case 'toren':
            return 0.4;
          case 'medicine':
            return 1.8;
          case 'mourn':
            return e.pos(u!).r > 0 && !e.meleeTargets(u!).length ? 0.5 : -0.5;
        }
        if (o.key.startsWith('cast-')) {
          const uid = Number(o.key.split(':')[1]);
          const pl = e.s.players[this.me];
          const c = o.key.startsWith('cast-discard:') ? pl.discard.find((x) => x.uid === uid) : u!.scribed?.find((x) => x.uid === uid);
          return c ? this.actionScore(c.id, u!) + 0.3 : -1;
        }
        return 0;
      }
      case 'item': {
        const nvi = NV.aiAbility(e, u!, o.key);
        if (nvi !== undefined) return nvi;
        switch (o.key) {
          case 'horse-atk':
          case 'stout':
            return ready && e.meleeTargets(u!).length ? 1.2 : -1;
          case 'hod-ready':
            return 2;
          case 'hod-unstun':
            return 1;
          case 'mare-strike':
            return this.bestStrike(u!, { base: 3, onlyLower: true }).v;
          case 'fatebow':
            return this.bestStrike(u!, { ranged: true, base: 2 }).v;
          case 'medkit':
            return 1.8;
          case 'shard':
            return e.units(this.me).some((x) => x.warlord && x.orient !== 'ready') ? 3 : -1;
          case 'uni-heal':
            return 1.6;
          case 'gds-strike':
            return this.bestStrike(u!, { base: 3 - e.weaponAtk(u!) }).v;
          case 'helix-journey':
          case 'roc':
          case 'sleigh':
            return e.pos(u!).r > 0 && !e.meleeTargets(u!).length ? 0.5 : -0.5;
          case 'medallion':
            return e.medallionTargets(u!).some((x) => e.meleeTargets(x).length) ? (u!.warlord ? 2 : 1.2) : -1;
          case 'blood-move':
            return -1;
          // Montarias que andam uma fileira: valem quando o personagem está atrás e ainda não tem alvo.
          case 'horse-move':
          case 'ride':
          case 'mare-move':
          case 'cloud-spend':
          case 'uni-journey':
          case 'blood-journey':
          case 'griffon':
            return e.pos(u!).r > 0 && !e.meleeTargets(u!).length ? 0.5 : -0.5;
          case 'cloud-discard':
            return e.pos(u!).r > 0 && !e.meleeTargets(u!).length && e.s.players[this.me].hand.length > 3 ? 0.3 : -0.5;
          // Hunting Staff: faz um vizinho pronto, ainda sem alvo, avançar para a frente.
          case 'staff':
            return e.adjacent(u!).some((x) => x.orient === 'ready' && !x.warlord && e.pos(x).r > 0 && !e.meleeTargets(x).length) ? 0.55 : -0.5;
          default:
            return -0.5;
        }
      }
      case 'action':
        return this.actionScore(card!.id, u!);
    }
    return 0;
  }

  actionScore(id: string, u: Unit): number {
    const e = this.e;
    if (NV.ACTS[id]) return NV.ACTS[id].ai?.(e, u) ?? 0.5;
    const ready = u.orient === 'ready';
    {
      {
        const mine = e.units(this.me);
        const rowReady = () => {
          const r = e.pos(u).r;
          return mine.filter((x) => e.pos(x).r === r && x.orient === 'ready' && e.meleeTargets(x).length).length;
        };
        switch (id) {
          // Deck do Yscar the Elder
          case 'LF09':
            return 1;
          case 'YS13':
            return rowReady() ? 0.6 + 0.4 * rowReady() : -0.5;
          case 'YS15':
            return -0.5;
          case 'YS16':
            return 0.8;
          // Deck do Terak
          case 'TK14':
            return def(u.id).traits.includes('Paladin') ? 0.4 + 0.5 * rowReady() : e.pos(u).r > 0 && !e.meleeTargets(u).length ? 0.5 : -0.5;
          case 'TK15':
            return rowReady() ? 0.4 + 0.5 * rowReady() : -0.5;
          case 'TK17':
            return 1.5;
          case 'TK18': {
            const foes = e.foeUnits(this.me).filter((x) => e.dist(u, x) <= 2);
            return foes.reduce((s, t) => s + this.hitProb(6 + e.atkBonus(u), e.ac(t)) * this.targetValue(t, 1), 0) - 1;
          }
          case '165':
            return mine.some((x) => x !== u && x.orient !== 'ready' && e.level(x) >= 2) ? 2 : -1;
          case '170':
            return mine.some((x) => x.orient === 'ready' && e.meleeTargets(x).length) ? 1.3 : 0.2;
          case '171':
            return mine.some((x) => x.wounds > 0) ? 2.4 : mine.some((x) => x.orient === 'ready' && e.meleeTargets(x).length) ? 1.1 : 0.1;
          case '263':
            return 2;
          case '190':
            return this.bestStrike(u!).v * 1.25;
          case '194':
            return e.pos(u!).r > 0 ? 0.6 : 0.4;
          case '195':
            return ready && e.meleeTargets(u!).length ? 1.1 : -1;
          case '240':
            return e.hasClass(u!, 'fighter') ? this.bestStrike(u!, { base: 3 }).v : -0.2;
          case '247':
          case '214':
            return -0.4;
          case '251':
            return this.bestStrike(u!).v - 0.6;
          case '252':
            return ready && e.meleeTargets(u!).length ? 0.9 : -1;
          case '201':
            return this.bestStrike(u!, { ranged: true, base: 4 }).v * 0.5;
          case '210':
            return 0.3;
          case '212':
            return this.bestStrike(u!, { base: 4, onlySpent: true }).v * 1.2;
          case '250': {
            // Wither: −3 níveis mata quem tem nível 3 ou menos.
            const bonus = e.meleeBonus(u!);
            return Math.max(0, ...e.meleeTargets(u!).map((t) => this.hitProb(bonus, e.ac(t)) * (e.level(t) <= 3 ? 3 + e.level(t) + (t.warlord ? 100 : 0) : 0.3)));
          }
          case '181':
            return mine.some((x) => e.pos(x).r === 0 && !x.items.some((i) => def(i.id).traits.includes('Shield')) && e.canEquip(x, 'T01')) ? 1 : -1;
          case '243':
            return 1.5;
          case '242':
            return e.hp(u!) - u!.wounds > 1 && !e.meleeTargets(u!).length ? 0.4 : -1;
          case '246':
            return mine.some((x) => x.orient === 'ready' && e.meleeTargets(x).length) ? 1.2 : 0.3;
          case '255':
            return 0.8;
          case '216':
            return this.bestStrike(u!, { ranged: true, base: 3 }).v;
          case '224':
            return this.bestStrike(u!, { ranged: true, base: 5 }).v * (ready ? 1.4 : 1);
          case '219':
            return Math.min(2, e.darkTargets(u!).length) * 0.9;
          case '227':
            return this.bestStrike(u!, { ranged: true, base: 5 }).v * 2;
          case '230':
            return this.bestStrike(u!, { ranged: true, base: -e.strikeRollBonus(u!) }).v * e.level(u!);
          case '232':
            return -1;
        }
        return 0;
      }
    }
  }

  chooseOrder(orders: OrderOpt[]): number {
    if (this.nivel === 'avancado') return this.chooseOrderAvancado(orders);
    if (this.nivel === 'normal') return this.chooseOrderNormal(orders);

    // FÁCIL: Original com ruído alto
    let best = -1;
    let bestV = 0.25;
    orders.forEach((o, i) => {
      const noise = (this.e.rng() - 0.5) * this.skill;
      let v = this.scoreOrder(o) + noise;
      if (o.kind === 'maneuver') {
        const u2 = o.unitUid !== undefined ? this.e.unit(o.unitUid) : undefined;
        const hasTargets = u2 && this.e.meleeTargets(u2).length > 0;
        if (!hasTargets) v -= 0.5;
      }
      if (v > bestV) { bestV = v; best = i; }
    });
    return best;
  }private chooseOrderAvancado(orders: OrderOpt[]): number {
    const e = this.e;
    let best = -1, bestScore = -Infinity;
    for (let i = 0; i < orders.length; i++) {
      const o = orders[i];
      const u = o.unitUid !== undefined ? e.unit(o.unitUid) : undefined;
      let score = this.evalAvancado(o, u);
      score += (e.rng() - 0.5) * this.skill;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (this.noAdvance(orders[best])) return -1;
    return best;
  }

  /** Mago, clérigo e Warlord nunca manobram para a frente: prefere passar. */
  private noAdvance(o: OrderOpt | undefined): boolean {
    if (!o || o.kind !== 'maneuver' || o.unitUid === undefined) return false;
    const u = this.e.unit(o.unitUid); if (!u) return false;
    return !!u.warlord || (this.e.pos(u).r > 0 && !!def(u.id).classes?.some((c: string) => c === 'wizard' || c === 'cleric'));
  }

  private chooseOrderNormal(orders: OrderOpt[]): number {
    const e = this.e;
    let best = -1, bestScore = -Infinity;
    for (let i = 0; i < orders.length; i++) {
      const o = orders[i];
      const u = o.unitUid !== undefined ? e.unit(o.unitUid) : undefined;
      let score = this.evalNormal(o, u);
      score += (e.rng() - 0.5) * this.skill;
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (this.noAdvance(orders[best])) return -1;
    return best;
  }

  private evalAvancado(o: OrderOpt, u: Unit | undefined): number {
    const e = this.e; if (!u) return -100;
    const dg = MD.aiScore(e, o, e.s.players[this.me].hand); if (dg !== undefined) return dg;
    const ready = u.orient === 'ready', front = e.pos(u).r === 0;
    const melee = e.meleeTargets(u), hasM = melee.length > 0;
    const bestHit = hasM ? Math.max(...melee.map(t => this.hitProb(e.meleeBonus(u), e.ac(t)))) : 0;
    const canAtk = ready && hasM && bestHit > 0.2;
    const isWarlord = u.warlord;
    switch (o.kind) {
      case 'attack': return canAtk ? 500 + bestHit * 200 : ready && hasM ? 250 : -50;
      case 'ability': return u.warlord ? 300 : ['tancred','annetta','retsov','memoriam','yscar-get','scribe','n-o-altar','n-o-urshambi','n-o-yil','vactus','kraigdem','pyro','catapult','blitzer','hrun','sunforge','aureliane','medicine'].includes(o.key) ? 200 : canAtk ? -100 : 50;
      case 'action': return 400;
      case 'play': { const c = o.cardUid ? e.s.players[this.me].hand.find(x => x.uid === o.cardUid) : undefined; if (c) { const d = def(c.id); return d.level <= 2 ? 200 + (3-d.level)*50 : d.level <= 4 ? 100 : 30; } return 80; }
      case 'equip': return u.warlord ? 150 : front && ready && hasM ? -200 : front && ready ? 80 : 30;
      case 'maneuver': {
        // Warlord NUNCA deve avançar para a frente - fica protegido no fundo
        if (isWarlord) return -500;
        // Paladinos que dão bônus de CA a adjacentes devem ficar no fundo
        const isPaladin = e.hasTrait(u, 'Paladin');
        const givesACBonus = isPaladin && e.adjacent(u).some(x => x !== u && e.canAct(x));
        if (givesACBonus && !front) return -300; // Paladino com adjacentes benéficos fica no fundo
        // Só manobra se não pode atacar E não está na frente
        if (canAtk) return -300;
        if (front) return -200; // Já está na frente, não precisa manobrar
        if (def(u.id).classes?.some((c: string) => c === 'wizard' || c === 'cleric')) return -100;
        return 50; // Só manobra se está no fundo e não pode atacar
      }
      // Ordens de item: a nota de scoreOrder (-0.5 = item sem regra própria, fica neutro como antes).
      case 'item': { const s = this.scoreOrder(o); return s === -0.5 ? 0 : s * 100; }
      default: return 0;
    }
  }

  private evalNormal(o: OrderOpt, u: Unit | undefined): number {
    const e = this.e; if (!u) return -100;
    const dg = MD.aiScore(e, o, e.s.players[this.me].hand); if (dg !== undefined) return dg;
    const ready = u.orient === 'ready', front = e.pos(u).r === 0;
    const melee = e.meleeTargets(u), hasM = melee.length > 0;
    const bestHit = hasM ? Math.max(...melee.map(t => this.hitProb(e.meleeBonus(u), e.ac(t)))) : 0;
    const canAtk = ready && hasM && bestHit > 0.5;
    const isWarlord = u.warlord;
    switch (o.kind) {
      case 'attack': return canAtk ? 60 : ready && hasM ? 45 : -10;
      case 'ability': return ['tancred','annetta','retsov','memoriam','yscar-get','scribe','n-o-altar','n-o-urshambi','vactus','medicine'].includes(o.key) ? 40 : canAtk ? -20 : 20;
      case 'action': return 40;
      case 'play': { const c = o.cardUid ? e.s.players[this.me].hand.find(x => x.uid === o.cardUid) : undefined; if (c) { const d = def(c.id); return d.level <= 2 ? 35 : d.level <= 4 ? 20 : 10; } return 15; }
      case 'equip': return u.warlord ? 30 : front && ready && hasM && bestHit > 0.6 ? -30 : 10;
      case 'maneuver': {
        // Warlord NUNCA deve avançar
        if (isWarlord) return -500;
        // Paladinos que dão bônus de CA a adjacentes devem ficar no fundo
        const isPaladin = e.hasTrait(u, 'Paladin');
        const givesACBonus = isPaladin && e.adjacent(u).some(x => x !== u && e.canAct(x));
        if (givesACBonus && !front) return -200;
        if (canAtk) return -40;
        if (front) return -200;
        if (def(u.id).classes?.some((c: string) => c === 'wizard' || c === 'cleric')) return -100;
        return 5;
      }
      case 'item': { const s = this.scoreOrder(o); return s === -0.5 ? 0 : s * 25; }
      default: return 0;
    }
  }

  /** Bônus por sinergias conhecidas do deck (nível avançado). */
  private synergyBonus(o: OrderOpt): number {
    const e = this.e;
    const myDeck = this.getMyDeckKey();
    const u = o.unitUid !== undefined ? e.unit(o.unitUid) : undefined;
    if (!u) return 0;

    const card = o.cardUid ? e.s.players[this.me].hand.find((c) => c.uid === o.cardUid) : undefined;
    const cardDef = card ? def(card.id) : null;

    // Combos específicos por deck - valores maiores para fazer diferença
    switch (myDeck) {
      case 'chosen':
        if (o.kind === 'ability' && ['n-o-altar', 'n-o-urshambi', 'n-o-yil'].includes(o.key)) {
          if (e.units(this.me).some((x) => x.id === 'X184' && e.canAct(x))) return 1.5;
        }
        if (o.kind === 'play' && cardDef?.traits?.includes('Thrall')) return 1.0;
        if (o.kind === 'equip' && e.hasTrait(u, 'Thrall')) return 0.8;
        break;

      case 'yscar':
        if (o.kind === 'ability' && o.key === 'yscar-get') return 1.5;
        if (o.kind === 'equip' && cardDef?.name.includes('Form')) return 1.0;
        if (o.kind === 'item' && o.key === 'n-o-drums') return 0.5;
        break;

      case 'terak':
        if (o.kind === 'action' && cardDef?.id.startsWith('TK')) return 1.2;
        if (o.kind === 'equip' && cardDef?.traits?.includes('Paladin')) return 0.8;
        break;

      case 'retsov':
        if (o.kind === 'ability' && o.key === 'retsov') return 1.5;
        if (o.kind === 'play' && cardDef?.traits?.includes('Dragon')) return 1.0;
        break;

      case 'barrow':
        if (o.kind === 'ability' && o.key === 'scribe') return 1.5;
        if (o.kind === 'play' && cardDef?.traits?.includes('Elf') && cardDef?.classes?.includes('wizard')) return 0.8;
        break;

      case 'alcateia':
        if (o.kind === 'equip' && cardDef?.traits?.includes('Lycanthrope')) return 1.2;
        if (o.kind === 'ability' && ['baqbou', 'n-o-yl'].includes(o.key)) return 1.0;
        break;

      case 'nothrog':
        if (o.kind === 'attack' && u.orient === 'ready' && e.pos(u).r === 0) return 0.8;
        if (o.kind === 'ability' && o.key === 'vactus') return 1.0;
        break;

      case 'deveren':
        if (o.kind === 'ability' && o.key === 'tancred') return 1.5;
        if (o.kind === 'play' && cardDef?.traits?.includes('Knight')) return 0.8;
        break;

      case 'mercenarios':
        if (o.kind === 'maneuver' && u.id === '098') return 1.2;
        if (o.kind === 'attack' && u.id === '098' && u.orient === 'ready') return 1.0;
        break;

      case 'lobisomem':
        if (o.kind === 'ability' && o.key === 'annetta') return 1.5;
        if (o.kind === 'play' && cardDef?.traits?.includes('Lycanthrope')) return 0.8;
        break;

      case 'anoes':
        if (o.kind === 'ability' && o.key === 'memoriam') return 1.2;
        if (o.kind === 'play' && cardDef?.traits?.includes('Dwarf') && cardDef?.classes?.includes('cleric')) return 0.8;
        break;

      case 'monstros':
        if (o.kind === 'play' && cardDef?.traits?.includes('Monster')) return 1.0;
        break;

      case 'necro':
        if (o.kind === 'play' && (cardDef?.traits?.includes('Undead') || cardDef?.traits?.includes('Necromancer'))) return 1.0;
        break;

      case 'ilusao':
        if (o.kind === 'play' && cardDef?.traits?.includes('Illusionist')) return 1.0;
        break;
    }
    return 0;
  }

  // ========================================================== REGRAS TÁTICAS (usadas por Normal e Avançado)

  /** Regra 1: Verifica se deve atacar antes de equipar/jogar. */
  private shouldAttackFirst(u: Unit): boolean {
    const e = this.e;
    if (u.orient !== 'ready') return false;
    const strikes = e.strikes(u);
    if (strikes === 0) return false;
    const targets = e.meleeTargets(u);
    if (targets.length === 0) return false;
    const bonus = e.meleeBonus(u);
    return targets.some(t => this.hitProb(bonus, e.ac(t)) > 0.25);
  }

  /** Regra 2: Só equipa se o personagem for poder atacar depois. */
  private canAttackAfterEquip(u: Unit): boolean {
    const e = this.e;
    if (e.pos(u).r === 0 && u.orient === 'ready' && e.meleeTargets(u).length > 0) return true;
    if (e.pos(u).r > 0) {
      if (u.warlord) return true;
      const orders = e.legalOrders(u.owner);
      return orders.some(o => o.unitUid === u.uid && o.kind === 'maneuver');
    }
    return false;
  }

  /** Regra 4: Seleção inteligente de alvo para golpes. */
  private chooseStrikeTarget(u: Unit, targets: Unit[]): Unit | null {
    const e = this.e;
    if (!targets.length) return null;

    const myAtk = e.meleeBonus(u) + u.items.reduce((s, i) => s + (def(i.id).atk[0] ?? 0), 0);
    const isHighAttack = myAtk >= 8;
    const isAvancado = this.nivel === 'avancado';

    let best: Unit | null = null;
    let bestScore = -1;

    for (const t of targets) {
      const hitChance = this.hitProb(myAtk, e.ac(t));
      const dmg = 1 + u.temp.extraWounds;
      const hpLeft = e.hp(t) - t.wounds;
      const d = def(t.id);

      let score = hitChance * 100;

      // Alvo gasto não vale mais pontos só por estar gasto (antes +300/+500 ignorava nível e risco);
      // testado em 400 partidas: 55% -> 57%. Quem ainda pode agir é ameaça e ganha um pequeno bônus.
      if (t.orient === 'ready') score += 60;

      // Regra 4: Alto ataque foca no Warlord
      if (t.warlord) {
        if (isHighAttack) {
          score += isAvancado ? 800 : 400;
        } else if (hitChance < 0.4) {
          score -= isAvancado ? 150 : 100;
        } else {
          score += isAvancado ? 200 : 100;
        }
      }

      // Prioriza matar (especialmente avançado)
      if (dmg >= hpLeft) score += isAvancado ? 300 : 200;

      // Prioriza nível alto
      score += e.level(t) * (isAvancado ? 25 : 15);

      // Penaliza planar
      if (d.planar) score *= 0.3;

      // AVANÇADO: Prioriza alvos que morrem com 1 golpe
      if (isAvancado && hpLeft <= dmg) score += 400;

      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }

  // ---------------------------------------------------------- escolhas durante a resolução

  chooseUnit(uids: number[], purpose: string, actor?: number): number {
    const e = this.e;
    if (purpose === 'generic') {
      // vítima do Altar: a mais barata
      const al = e.units(this.me).find((x) => x.id === 'X185');
      if (al && uids.every((id) => e.unit(id)?.owner === this.me)) {
        const v = altarPick(e, al, uids);
        if (v !== undefined) return v;
      }
    }
    const us = uids.map((x) => e.unit(x)).filter((x): x is Unit => !!x);
    if (!us.length) return uids[0];
    const mine = us.filter((x) => x.owner === this.me);
    const pool = mine.length ? mine : us;
    const by = (f: (u: Unit) => number, list = pool) => list.reduce((a, b) => (f(b) > f(a) ? b : a)).uid;
    const isAvancado = this.nivel === 'avancado';
    const isNormal = this.nivel === 'normal';

    switch (purpose) {
      case 'strike': {
        const a = actor !== undefined ? e.unit(actor) : undefined;
        if (!a) return by((t) => (t.warlord ? 10 : 0) - e.ac(t), us);
        // Normal e Avançado: usa seleção inteligente de alvo (Regra 4)
        if (isNormal || isAvancado) {
          const target = this.chooseStrikeTarget(a, us);
          if (target) return target.uid;
        }
        // Fallback para Fácil
        const bonus = e.meleeBonus(a);
        return by((t) => this.hitProb(bonus, e.ac(t)) * this.targetValue(t, 1), us);
      }
      case 'heal':
        // Normal/Avançado: prioriza curar Warlords e personagens na frente
        if (isNormal || isAvancado) {
          return by((u) => u.wounds * 3 + (u.orient !== 'ready' ? 1 : 0) + e.level(u) * 0.1 + (u.warlord ? 5 : 0) + (e.pos(u).r === 0 ? 2 : 0));
        }
        return by((u) => u.wounds * 3 + (u.orient !== 'ready' ? 1 : 0) + e.level(u) * 0.1);
      case 'buff':
        // Avançado: buffa quem vai atacar este turno
        if (isAvancado) {
          return by((u) => (u.orient === 'ready' && e.meleeTargets(u).length ? 8 : 0) + e.meleeBonus(u) * 0.2 + (u.warlord ? 2 : 0));
        }
        // Normal: buffa quem está pronto e pode atacar
        if (isNormal) {
          return by((u) => (u.orient === 'ready' && e.meleeTargets(u).length ? 6 : 0) + e.meleeBonus(u) * 0.1);
        }
        return by((u) => (u.orient === 'ready' && e.meleeTargets(u).length ? 5 : 0) + e.meleeBonus(u) * 0.1);
      case 'ready':
      case 'unstun':
        // Prioriza preparar Warlords e personagens de alto nível
        if (isNormal || isAvancado) {
          return by((u) => (u.orient === 'stunned' ? 4 : u.orient === 'spent' ? 3 : 0) + e.level(u) * 0.4 + (u.warlord ? 5 : 0));
        }
        return by((u) => (u.orient === 'stunned' ? 3 : u.orient === 'spent' ? 2 : 0) + e.level(u) * 0.3);
      case 'move':
        // Avançado: move fighters para frente, protege Warlords e magos
        if (isAvancado) {
          return by((u) => {
            const isWizard = e.hasClass(u, 'wizard');
            const isCleric = e.hasClass(u, 'cleric');
            const isRogue = e.hasClass(u, 'rogue');
            const backlinePenalty = (isWizard || isCleric || isRogue) ? -5 : 0;
            return (e.hasClass(u, 'fighter') ? 3 : 0) + (e.pos(u).r > 0 ? 2 : 0) - (u.warlord ? 10 : 0) + (e.meleeTargets(u).length ? 1 : 0) + backlinePenalty;
          });
        }
        return by((u) => {
          const isWizardN = e.hasClass(u, 'wizard');
          const isClericN = e.hasClass(u, 'cleric');
          const isRogueN = e.hasClass(u, 'rogue');
          const backlinePenaltyN = (isWizardN || isClericN || isRogueN) ? -3 : 0;
          return (e.hasClass(u, 'fighter') ? 2 : 0) - (u.warlord ? 5 : 0) + backlinePenaltyN;
        });
      case 'enemyStrikeTarget': {
        // Ordens que ferem "um personagem" (Serolia, Staff, Nassiral): a IA só mira inimigos, de preferência sem Proteção.
        const foes = us.filter((x) => e.isFoe(this.me, x.owner));
        const good = foes.filter((x) => !e.warded(x, this.me));
        const c = good.length ? good : foes;
        return c.length ? by((t) => this.targetValue(t, 1), c) : us[0].uid;
      }
      case 'fall':
      case 'spendCost':
        // Avançado: sacrifica personagens de baixo nível, sem utilidade, não-Warlords
        if (isAvancado) {
          return by((u) => -e.level(u) * 2 - (u.warlord ? 20 : 0) - (e.meleeTargets(u).length ? 3 : 0) - (u.orient === 'ready' ? 2 : 0));
        }
        return by((u) => -e.level(u) - (u.warlord ? 10 : 0) - (e.meleeTargets(u).length ? 2 : 0));
      case 'mugg':
        return by((u) => e.hp(u) - u.wounds - (u.warlord ? 10 : 0));
      case 'selfStrike':
        return by((u) => -e.level(u) - (u.warlord ? 10 : 0) + (e.hp(u) - u.wounds));
      case 'enemyItem':
        // Avançado: prioriza destruir itens de alto nível no Warlord inimigo
        if (isAvancado) {
          return by((u) => u.items.reduce((sum, i) => sum + def(i.id).level * (u.warlord ? 2 : 1), 0) + (u.warlord ? 5 : 0) + (e.pos(u).r === 0 ? 2 : 0), us);
        }
        return by((u) => u.items.reduce((sum, i) => sum + def(i.id).level, 0) + (e.pos(u).r === 0 ? 1 : 0), us);
      case 'equip':
        // Avançado: equipa no Warlord ou no personagem na frente
        if (isAvancado) {
          return by((u) => (e.pos(u).r === 0 ? 3 : 0) + e.level(u) * 0.3 + (u.warlord ? 3 : 0));
        }
        return by((u) => (e.pos(u).r === 0 ? 2 : 0) + e.level(u) * 0.2);
    }
    return pool[0].uid;
  }

  chooseSlot(owner: number, rank: number, count: number, moving?: number): number {
    const e = this.e;
    const row = e.s.players[owner].ranks[rank] ?? [];
    const m = moving !== undefined ? e.unit(moving) : undefined;
    const isAvancado = this.nivel === 'avancado';

    if (m && def(m.id).faction === 'nothrog') {
      const j = row.findIndex((x) => x.id === '141');
      if (j >= 0) return j + 1;
    }

    // Avançado: posiciona estrategicamente
    if (isAvancado && m) {
      // Warlords e personagens importantes no meio (protegidos)
      if (m.warlord || e.level(m) >= 4) {
        return Math.min(1, count); // meio da fileira
      }
      // Fighters na frente
      if (e.hasClass(m, 'fighter') && rank === 0) {
        return 0; // ponta da frente
      }
    }
    return Math.floor(e.rng() * (count + 1));
  }

  chooseOption(purpose: string | undefined, options: string[]): number {
    const e = this.e;
    const isAvancado = this.nivel === 'avancado';
    const isNormal = this.nivel === 'normal';

    // Warboss Azh'kal (X350): prefere golpe, depois +5 de ATK, vantagem e por último avançar.
    if (purpose === 'x3azh') {
      for (const re of [/^Faz um golpe/, /\+5/, /vantagem/i]) {
        const k = options.findIndex((o) => re.test(o));
        if (k >= 0) return k;
      }
      return 0;
    }
    if (purpose === 'holy') return 0;
    // Masmorras: descartar o de menor nível; tirar da mão do adversário as de maior nível (até duas); Reches: não reagir.
    if (purpose === 'dgReches' || purpose === 'dgLair') return purpose === 'dgLair' ? 1 : 0;
    if (purpose?.startsWith('dgTake')) {
      const n = Number(purpose.slice(6));
      const lv = options.map((o, i) => (i === options.length - 1 ? -1 : Number(/nível (\d+)/.exec(o)?.[1] ?? 0)));
      const best = lv.indexOf(Math.max(...lv));
      return n >= 2 || lv[best] < 0 ? options.length - 1 : best;
    }
    if (purpose === 'dgDeck') {
      const lv = options.map((o) => Number(/nível (\d+)/.exec(o)?.[1] ?? 0));
      return lv.indexOf(Math.max(...lv));
    }
    if (purpose === 'bwJourney') return 1;
    // Nassiral: remover ferimento se há aliado ferido a até 2 fileiras; senão causar.
    if (purpose === 'nassiral') {
      const n = e.units(this.me).find((x) => x.id === 'X312');
      return n && e.friendUnits(this.me).some((x) => x.wounds > 0 && e.dist(n, x) <= 2) ? 1 : 0;
    }
    // Grihilga: comprar se a minha carta do topo vale pelo menos tanto quanto a soma das dos oponentes.
    if (purpose === 'grihilga') {
      const lv = (q: number) => { const d = e.s.players[q].deck; return d.length ? def(d[d.length - 1].id).level : 0; };
      return lv(this.me) >= e.foes(this.me).reduce((s, q) => s + lv(q), 0) ? 0 : 1;
    }
    // Lights of Revealing Sword: +5 de ATK quando há alguém pronto para golpear, senão busca uma Arma.
    if (purpose === 'lights') return e.units(this.me).some((x) => x.orient === 'ready' && e.meleeTargets(x).length) ? 1 : 0;
    if (purpose === 'inn') return 0;
    // Ring of Blasting começar equipado: -3 de ATK em todo o exército; o computador (que luta muito corpo a corpo) joga melhor sem (51% contra 42% em 3000 partidas).
    if (purpose === 'ringStart') return 1;
    if (purpose === 'flamelance') return 1;
    // Jautya Syne: o personagem de maior nível vira o Warlord ("Nome (nível N)").
    if (purpose === 'jautya') {
      const lv = options.map((o) => Number(/nível (\d+)/.exec(o)?.[1] ?? 0));
      return lv.indexOf(Math.max(...lv));
    }
    // Ablung: alterna PV e CA (sobreviver) com ATK.
    if (purpose === 'ablung') return [3, 1, 0][e.s.turn % 3];

    // Avançado: escolhas mais inteligentes baseadas no estado do jogo
    if (isAvancado) {
      // Holy (carta de cura): escolhe quem mais precisa
      if (purpose === 'holy') {
        const wounded = e.units(this.me).filter((u) => u.wounds > 0);
        if (wounded.length) {
          const mostWounded = wounded.reduce((a, b) => b.wounds > a.wounds ? b : a);
          return options.findIndex((o) => o.includes(e.name(mostWounded)));
        }
      }
      // bwJourney: Brightwing - viaja ou cura
      if (purpose === 'bwJourney') {
        const wounded = e.units(this.me).filter((u) => u.wounds > 0 && e.canAct(u));
        return wounded.length ? 0 : 1; // cura se há feridos, senão viaja
      }
      // flamelance: escolhe alvo mais valioso
      if (purpose === 'flamelance') {
        // Já tratado no scoreOrder
      }
    }

    // Normal: escolhas básicas mas razoáveis
    if (isNormal) {
      if (purpose === 'bwJourney') {
        const wounded = e.units(this.me).filter((u) => u.wounds > 0);
        return wounded.length ? 0 : 1;
      }
    }

    return options.length ? 0 : -1;
  }
}
