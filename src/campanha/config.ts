// Campanha no menu do jogo. Antes era um modo de teste (só com ?campanha=1 na URL);
// para escondê-la de novo, troque para false (campanha.html continua abrindo direto nela).
export const CAMPANHA_NO_MENU = true;

export function temCampanha(): boolean {
  return CAMPANHA_NO_MENU;
}
