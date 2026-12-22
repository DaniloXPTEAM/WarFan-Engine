// Ações da Expansão 2026 (X375-X426) com efeito simples. Ordem de Gasto + ação via withActionCard.
import type { Card, Unit } from './types.ts';
import type { Engine } from './engine.ts';
import * as FX5 from './fx5.ts';

export interface Act {
  usable: (e: Engine, u: Unit) => boolean;
  run: (e: Engine, p: number, u: Unit, card: Card) => Promise<boolean>;
  ai?: (e: Engine, u: Unit) => number;
}

async function spend(e: Engine, u: Unit): Promise<void> {
  if (u.orient === 'ready') {
    u.orient = 'spent';
    await e.emit({ t: 'orient', unit: u.uid });
  }
}

const hurt = (e: Engine, u: Unit, range: number) => e.friendUnits(u.owner).filter((x) => x.wounds > 0 && e.dist(u, x) <= range);

/** Golpe à distância +base, escolhendo o alvo antes (bônus e efeito dependem dele). */
const rangedPick = (base: number, label: string, bonus: (t: Unit) => number, after?: (e: Engine, p: number, u: Unit, t: Unit, adj: Unit[]) => Promise<void>): Act => ({
  usable: (e, u) => u.orient === 'ready' && e.rangedTargets(u).length > 0,
  run: async (e, p, u, card) => {
    const t = await e.pickUnit(p, e.rangedTargets(u), `${label}: alvo do golpe`, 'strike', { cancel: true, actor: u.uid });
    if (!t) return false;
    const adj = e.adjacent(t);
    await e.withActionCard(p, u, card, async () => {
      await spend(e, u);
      await e.strike(u, { ranged: true, base: base + bonus(t), spell: true, target: t });
      if (after) await after(e, p, u, t, adj);
    });
    return true;
  },
  ai: () => 1 + base * 0.1,
});

export const ACTS: Record<string, Act> = {
  ...FX5.ACTS,
  // Lightning Blast: +5 à distância (o +5 contra Encumbered não foi ligado).
  X415: rangedPick(5, 'Lightning Blast', (t) => (t.items.length >= 3 ? 5 : 0)),
  // Fireball: +4 à distância; o dano nos adjacentes ao alvo não foi ligado.
  X426: rangedPick(4, 'Fireball', () => 0, async (e, p, u, _t, adj) => {
    for (const x of adj) {
      if (!e.inPlay(x) || (x.owner !== p && (await e.auraOfProtection(x, p, u)))) continue;
      if (!(await e.save(x, 9, 'Teste de magia (Fireball)'))) await e.applyWounds(x, 1, u);
    }
  }),
  // Close Wounds: cura um personagem seu a 1 fileira (+1 PV neste turno não ligado).
  X396: {
    usable: (e, u) => u.orient === 'ready' && hurt(e, u, 1).length > 0,
    run: async (e, p, u, card) => {
      const t = await e.pickUnit(p, hurt(e, u, 1), 'Close Wounds: quem você cura?', 'heal', { cancel: true, actor: u.uid });
      if (!t) return false;
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        await e.heal(t);
        t.temp.hp += 1;
      });
      return true;
    },
    ai: (e, u) => (hurt(e, u, 1).length ? 1 : -1),
  },
  // Revitalizing Roots: cura até três personagens.
  X376: {
    usable: (e, u) => u.orient === 'ready' && e.friendUnits(u.owner).some((x) => x.wounds > 0),
    run: async (e, p, u, card) => {
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        const left = e.friendUnits(p).filter((x) => x.wounds > 0);
        for (let n = 0; n < 3 && left.length; n++) {
          const t = await e.pickUnit(p, left, 'Revitalizing Roots: quem você cura?', 'heal', { skip: 'Parar', actor: u.uid });
          if (!t) break;
          left.splice(left.indexOf(t), 1);
          await e.heal(t);
        }
      });
      return true;
    },
    ai: (e, u) => 0.6 + 0.4 * Math.min(3, e.friendUnits(u.owner).filter((x) => x.wounds > 0).length),
  },
  // Spit Fire: teste de reflexos CD 13 ou 1 ferimento (alcance 2 fileiras; Dragão dois alvos não ligado).
  X385: {
    usable: (e, u) => u.orient === 'ready' && e.foeUnits(u.owner).some((x) => e.dist(u, x) <= 2),
    run: async (e, p, u, card) => {
      const cands = () => e.foeUnits(p).filter((x) => e.dist(u, x) <= 2 && !e.warded(x, p));
      const picks: Unit[] = [];
      const max = e.hasTrait(u, 'Dragon') ? 2 : 1;
      while (picks.length < max) {
        const t = await e.pickUnit(p, cands().filter((x) => !picks.includes(x)), 'Spit Fire: quem?', 'strike', { cancel: !picks.length, skip: picks.length ? 'Só um alvo' : undefined, actor: u.uid });
        if (!t) {
          if (!picks.length) return false;
          break;
        }
        picks.push(t);
      }
      await e.withActionCard(p, u, card, async () => {
        await spend(e, u);
        for (const t of picks) {
          if (!e.inPlay(t) || (await e.auraOfProtection(t, p, u))) continue;
          if (!(await e.save(t, 13, 'Teste de reflexos (Spit Fire)'))) await e.applyWounds(t, 1, u);
        }
      });
      return true;
    },
    ai: () => 0.9,
  },
};
