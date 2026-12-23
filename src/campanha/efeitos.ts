// Efeitos genéricos de escolhas (dados.json → save): setFlag, darCarta, darItem,
// darOuro, xp, darMateriais, abrirMissao. Usado pelos motores de livro e diálogo.
import type { CampanhaSave } from './tipos.ts';
import { setFlag, saveSave } from './save.ts';

export interface ContextoEfeitos {
  /** Abre a missão principal (abrirMissao:m1|m3|m4). */
  abrirMissao: (id: string) => void;
}

/** Aplica uma ação composta (ex.: "setFlag:x+darCarta:274+darMateriais:3") e grava. */
export function aplicaAcao(save: CampanhaSave, acao: string | undefined, ctx: ContextoEfeitos): void {
  if (!acao) return;
  for (const parte of acao.split('+')) {
    const [op, valor] = parte.split(':');
    switch (op) {
      case 'setFlag':
        if (valor) setFlag(save, valor);
        break;
      case 'darCarta':
      case 'darItem':
        if (valor && !save.extra.includes(valor)) save.extra.push(valor);
        break;
      case 'darOuro':
        save.hero.gold += Number(valor ?? 0);
        break;
      case 'xp':
        save.hero.xp += Number(valor ?? 0);
        break;
      case 'darMateriais':
        save.materiais = (save.materiais ?? 0) + Number(valor ?? 0);
        break;
      case 'abrirMissao':
        saveSave(save);
        ctx.abrirMissao(valor ?? '');
        return; // abrirMissao assume o fluxo — para as demais ações já aplicadas
      default:
        break;
    }
  }
  saveSave(save);
}
