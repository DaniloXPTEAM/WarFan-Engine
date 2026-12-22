// Adversário do computador: avalia cada ordem possível por uma estimativa simples de valor
// (chance de acerto x valor do ferimento) e escolhe a melhor, passando quando nada vale a pena.

import { altarPick } from './olhos.ts';
import { def } from './engine.ts';
import * as NV from './novas.ts';
import { EQUIP_LOCATIONS } from './cards.ts';
import type { Engine } from './engine.ts';
import type { Answer, OrderOpt, Req, Unit } from './types.ts';

export class AIOriginal {
  e: Engine;
  me: number;
  /** 0 = fácil (erra mais), 1 = normal. */
  skill: number;

  constructor(e: Engine, me: number, skill = 1) {
    this.e = e;
    this.me = me;
    this.skill = skill;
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
    if (wounds >= left) return 3 + e.level(t) + (t.warlord ? 100 : 0);
    return 1 + (t.warlord ? 5 : 0) + e.level(t) * 0.2;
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
    const u = o.unitUid !== undefined ? e.unit(o.unitUid) : undefined;
    const card = o.cardUid !== undefined ? e.s.players[this.me].hand.find((c) => c.uid === o.cardUid) : undefined;
    const ready = !!u && u.orient === 'ready';
    const front = !!u && e.pos(u).r === 0;
    switch (o.kind) {
      case 'play': {
        const d = def(card!.id);
        if (d.id === '133' && !e.units(1 - this.me).some((t) => e.pos(t).r === 0)) return -1;
        return 4 + d.level;
      }
      case 'equip': {
        const d = def(card!.id);
        if (d.id === '351') return 0.6;
        const itemV = (x: ReturnType<typeof def>) => 1 + (x.atk[0] ?? 0) * 0.5 + x.ac * 0.6 + (x.hpBonus ?? 0) * 1.5;
        let v = itemV(d);
        const locs = d.traits.filter((t) => EQUIP_LOCATIONS.includes(t));
        for (const ex of u!.items) {
          const xd = def(ex.id);
          if (xd.traits.some((t) => locs.includes(t))) v -= itemV(xd) + 0.5;
        }
        if (v <= 0) return -1;
        if (front) v *= 1.4;
        if (u!.warlord) v += 0.5;
        return v;
      }
      case 'attack':
        return this.attackValue(u!) + 0.2;
      case 'maneuver':
        return -0.5;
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
            const foes = e.units(1 - this.me).filter((x) => e.dist(u, x) <= 2);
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
    let best = -1;
    let bestV = 0.25;
    orders.forEach((o, i) => {
      const noise = (this.e.rng() - 0.5) * (this.skill >= 1 ? 0.3 : 1.2);
      const v = this.scoreOrder(o) + noise;
      if (v > bestV) {
        bestV = v;
        best = i;
      }
    });
    return best;
  }

  // ---------------------------------------------------------- escolhas durante a resolução

  chooseUnit(uids: number[], purpose: string, actor?: number): number {
    const e = this.e;
    const us = uids.map((x) => e.unit(x)).filter((x): x is Unit => !!x);
    if (!us.length) return uids[0];
    const mine = us.filter((x) => x.owner === this.me);
    const pool = mine.length ? mine : us;
    if (purpose === 'generic') {
      const al = e.units(this.me).find((x) => x.id === 'X185');
      if (al && uids.every((id) => e.unit(id)?.owner === this.me)) {
        const v = altarPick(e, al, uids);
        if (v !== undefined) return v;
      }
    }
    const by = (f: (u: Unit) => number, list = pool) => list.reduce((a, b) => (f(b) > f(a) ? b : a)).uid;
    switch (purpose) {
      case 'strike': {
        const a = actor !== undefined ? e.unit(actor) : undefined;
        if (!a) return by((t) => (t.warlord ? 10 : 0) - e.ac(t), us);
        const bonus = e.meleeBonus(a);
        return by((t) => this.hitProb(bonus, e.ac(t)) * this.targetValue(t, 1), us);
      }
      case 'heal':
        return by((u) => u.wounds * 3 + (u.orient !== 'ready' ? 1 : 0) + e.level(u) * 0.1);
      case 'buff':
        return by((u) => (u.orient === 'ready' && e.meleeTargets(u).length ? 5 : 0) + e.meleeBonus(u) * 0.1);
      case 'ready':
      case 'unstun':
        return by((u) => (u.orient === 'stunned' ? 3 : u.orient === 'spent' ? 2 : 0) + e.level(u) * 0.3);
      case 'move':
        return by((u) => (e.hasClass(u, 'fighter') ? 2 : 0) - (u.warlord ? 5 : 0));
      case 'fall':
      case 'spendCost':
        return by((u) => -e.level(u) - (u.warlord ? 10 : 0) - (e.meleeTargets(u).length ? 2 : 0));
      case 'mugg':
        return by((u) => e.hp(u) - u.wounds - (u.warlord ? 10 : 0));
      case 'selfStrike':
        return by((u) => -e.level(u) - (u.warlord ? 10 : 0) + (e.hp(u) - u.wounds));
      case 'enemyItem':
        return by((u) => u.items.reduce((sum, i) => sum + def(i.id).level, 0) + (e.pos(u).r === 0 ? 1 : 0), us);
      case 'equip':
        return by((u) => (e.pos(u).r === 0 ? 2 : 0) + e.level(u) * 0.2);
    }
    return pool[0].uid;
  }

  chooseSlot(owner: number, rank: number, count: number, moving?: number): number {
    const e = this.e;
    const row = e.s.players[owner].ranks[rank] ?? [];
    const m = moving !== undefined ? e.unit(moving) : undefined;
    if (m && def(m.id).faction === 'nothrog') {
      const j = row.findIndex((x) => x.id === '141');
      if (j >= 0) return j + 1;
    }
    return Math.floor(e.rng() * (count + 1));
  }

  chooseOption(purpose: string | undefined, options: string[]): number {
    if (purpose === 'holy') return 0;
    if (purpose === 'bwJourney') return 1;
    // Lights of Revealing Sword: +5 de ATK quando há alguém pronto para golpear, senão busca uma Arma.
    if (purpose === 'lights') return this.e.units(this.me).some((x) => x.orient === 'ready' && this.e.meleeTargets(x).length) ? 1 : 0;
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
    if (purpose === 'ablung') return [3, 1, 0][this.e.s.turn % 3];
    return options.length ? 0 : -1;
  }
}
