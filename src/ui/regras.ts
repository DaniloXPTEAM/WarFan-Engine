// Guia de regras da página Regras: texto nosso, escrito a partir de como o motor do jogo resolve cada caso
// (src/engine). Os números entre capítulos são os deste guia, não os das regras oficiais da Kingswood.
// Cada regra tem endereço próprio: …/#/regras/8.3

import { CARDS } from '../engine/cards.ts';
import { listaPalavrasChave } from '../view/keywords.ts';

export interface Capitulo {
  titulo: string;
  regras: string[];
  /** Conteúdo que não é regra numerada (tabelas, listas). */
  extra?: () => string;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function palavrasChave(): string {
  const unicas = [...new Map(listaPalavrasChave().map((k) => [k.name, k.tip])).entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return `<h4>Palavras-chave</h4><dl class="kws">${unicas.map(([n, d]) => `<div><dt>${esc(n)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`;
}

function masmorras(): string {
  return `<h4>Todas as masmorras</h4><table>
    <tr><th>Masmorra</th><th>ND</th><th>Cargas</th><th>Efeito</th></tr>
    ${Object.values(CARDS)
      .filter((c) => c.type === 'dungeon')
      .map((c) => `<tr><td><b>${esc(c.name)}</b></td><td>${c.cr ?? ''}</td><td>${c.dcharges ?? '—'}</td><td>${esc(c.text)}</td></tr>`)
      .join('')}
  </table>`;
}

export const CAPITULOS: Capitulo[] = [
  {
    titulo: 'Fundamentos',
    regras: [
      'Cada jogador comanda um exército liderado por um <b>Warlord</b>. Você vence quando o Warlord inimigo morre e perde quando o seu morre.',
      'Os sorteios usam um dado de 20 faces (d20).',
      '<b>Teste:</b> role um d20 e some a Perícia do personagem e os bônus. Se o total alcançar a CD (Classe de Dificuldade), passou. 1 natural sempre falha e 20 natural sempre passa.',
      'Quando o texto de uma carta contradiz uma regra, vale a carta.',
      'Na engrenagem da mesa há <b>Desistir</b>, que encerra a partida.',
    ],
  },
  {
    titulo: 'A carta',
    regras: [
      '<b>Nível:</b> diz em que fileira o personagem entra e o que ele consegue usar.',
      '<b>Classe:</b> Guerreiro, Ladrão, Mago ou Clérigo (um personagem pode ter mais de uma). Itens e ações “sem classe” servem a qualquer um.',
      '<b>Facção:</b> define a lealdade ao Warlord (regra 9.8).',
      '<b>ATK:</b> um número por golpe. Quem tem dois números dá dois golpes quando ataca.',
      '<b>CA</b> (Classe de Armadura): o total que um golpe precisa alcançar para acertar.',
      '<b>Perícia:</b> soma ao d20 nos testes.',
      '<b>PV:</b> quantos ferimentos o personagem aguenta.',
      'Traços e palavras-chave ficam na linha do meio e no texto, e muitas cartas os citam.',
      'Toque num personagem e escolha <i>Ver carta</i>, ou segure o dedo, para ver a carta grande.',
    ],
  },
  {
    titulo: 'Tipos de carta',
    regras: [
      '<b>Personagem:</b> entra numa fileira e luta.',
      '<b>Item:</b> é equipado num personagem e fica atrás dele na mesa.',
      '<b>Ação:</b> um personagem seu a realiza; depois a carta vai para o descarte.',
      '<b>Reação:</b> ação ou habilidade que só vale num momento certo. Quando você pode usar uma, o jogo pergunta <i>Reagir?</i>',
      '<b>Masmorra:</b> fica numa zona própria, dividida por todos (capítulo 11).',
      '<b>Warlord:</b> o personagem que lidera o exército inicial. Outro Warlord no deck entra em jogo como um personagem comum.',
      'Toda ação de Clérigo ou de Mago é uma <b>magia</b>.',
      'De uma carta <b>Única</b> você não pode ter duas cópias em jogo. De uma carta <b>Épica</b> o deck só leva uma cópia.',
    ],
  },
  {
    titulo: 'Montar o deck',
    regras: [
      'O deck tem no mínimo <b>50 cartas</b>.',
      'Até <b>3 cópias</b> de cada carta, salvo as que dizem poder vir em qualquer quantidade.',
      'Personagens, itens e ações: nenhum desses três tipos pode passar da metade do deck.',
      'O deck precisa ter o seu Warlord. Personagens de outras facções podem entrar, mas sofrem a regra de lealdade (9.8).',
      '<b>Exército inicial:</b> três personagens de nível 1 na 1ª fileira, dois de nível 2 na 2ª e o Warlord na 3ª.',
      'Os do exército inicial são da facção do Warlord e não podem ser <b>Reservados</b>. Alguns Warlords abrem exceções no próprio texto.',
      'O montador escolhe o exército sozinho; toque numa carta do exército para trocá-la.',
    ],
  },
  {
    titulo: 'Preparação da partida',
    regras: [
      'Os exércitos iniciais entram em jogo. Cada jogador embaralha o resto do deck e compra <b>5 cartas</b>.',
      'Efeitos que acontecem “depois que os exércitos forem revelados” são resolvidos antes do primeiro turno.',
    ],
  },
  {
    titulo: 'O turno',
    regras: [
      '<b>Preparar:</b> quem estava gasto fica pronto; quem estava atordoado fica gasto.',
      '<b>Comprar:</b> do 2º turno em diante você pode descartar as cartas que quiser; depois compra até ter 5 na mão. Se o deck acabar, apenas não compra.',
      '<b>Iniciativa:</b> cada jogador rola um d20 e o maior começa. Em caso de empate, todos rolam de novo.',
      '<b>Ordens:</b> a partir de quem ganhou a iniciativa, em sentido horário, um jogador por vez dá uma ordem ou passa.',
      'As ordens são: jogar um personagem, equipar um item, realizar uma ação, usar uma habilidade, atacar, manobrar, ou pôr e derrotar uma masmorra.',
      'A fase termina quando todos passam em sequência. Se alguém agir, quem já tinha passado pode agir de novo.',
      '<b>Fim do turno:</b> acabam os bônus “até o fim do turno”, fileiras ilegais se ajeitam e os efeitos de fim de turno acontecem.',
    ],
  },
  {
    titulo: 'Fileiras e movimento',
    regras: [
      'A 1ª fileira é a que fica de frente para o inimigo.',
      'Uma fileira não pode ter mais personagens que a fileira da frente.',
      'Se uma fileira ficar maior que a da frente, o dono escolhe quem <b>cai para a frente</b>: quem estava pronto fica gasto e quem estava gasto fica atordoado.',
      '<b>Manobrar:</b> um personagem pronto avança uma fileira, recua uma ou troca de lugar na própria fileira, e fica gasto.',
      '<b>Adjacentes</b> são os vizinhos imediatos na mesma fileira.',
      '<b>Distância</b> entre inimigos: fileira de um + fileira do outro − 1. Entre personagens do mesmo lado: a diferença entre as fileiras.',
    ],
  },
  {
    titulo: 'Combate',
    regras: [
      'Atacar é uma ordem de um personagem pronto que tenha um inimigo ao alcance. Ele fica gasto.',
      'Cada número de ATK é um golpe. Você escolhe o alvo de cada um e pode parar antes do próximo.',
      'O golpe <b>corpo a corpo</b> alcança distância 1; com <b>Alcance</b>, 2.',
      'O golpe <b>à distância</b> vem de habilidades e ações e mira exatamente a distância 2. Algumas cartas aumentam esse alcance.',
      'Role d20 e some o ATK. Se o total for igual ou maior que a CA do alvo, acertou. 20 natural sempre acerta; 1 natural sempre erra.',
      '<b>Vantagem:</b> role dois d20 e fique com o maior. <b>Desvantagem:</b> fique com o menor. As duas juntas se anulam.',
      'Um golpe que acerta causa 1 ferimento, mais o que as cartas somarem.',
      'Morre o personagem com ferimentos iguais aos PV ou mais, ou com nível 0: vai para o descarte. Quem é <b>banido</b> sai do jogo.',
      'Contra um personagem <b>Planar</b>, rolagem natural ímpar erra (golpes de magia ignoram isso).',
    ],
  },
  {
    titulo: 'Equipar, agir e jogar personagens',
    regras: [
      '<b>Equipar:</b> o personagem precisa ser de uma classe do item e ter <b>nível + número da fileira ≥ nível do item</b>.',
      'Cada lugar de equipamento (arma, armadura, escudo, elmo…) leva um item; o novo destrói o antigo. Só quem luta com duas armas usa duas.',
      'De um item Único o exército só tem um. Um item <b>Amaldiçoado</b> não dá lugar a outro no mesmo lugar do corpo.',
      '<b>Ações:</b> quem realiza precisa ser de uma classe da ação (ou a ação não ter classe) e ter nível igual ou maior que o dela.',
      'Personagens <b>atordoados</b> não equipam, não realizam ações e não golpeiam.',
      'Habilidades <b>Limitadas</b> podem ser usadas uma vez por turno.',
      '<b>Jogar um personagem:</b> ele entra na fileira igual ao seu nível, se ela puder receber mais um sem ficar maior que a da frente.',
      '<b>Lealdade:</b> personagem de facção diferente da do seu Warlord entra em jogo atordoado. Mercenários nunca sofrem isso.',
    ],
  },
  {
    titulo: 'Testes, talentos e palavras-chave',
    regras: [
      '<b>Marksmanship +N:</b> antes de mirar um golpe à distância que não seja magia, uma vez por turno, faça um teste CD 20. Passando, escolha: +1 ferimento se acertar, +5 na rolagem, ou mirar uma fileira a mais.',
      '<b>Carisma +N:</b> quando um personagem a até distância 2 vai rolar um golpe, uma vez por turno, faça um teste CD 20 para dar vantagem (a um aliado) ou desvantagem (a um inimigo).',
      '<b>Contra-ataque +N:</b> depois de sofrer um golpe corpo a corpo, uma vez por turno, faça um teste CD 20 para golpear de volta.',
    ],
    extra: palavrasChave,
  },
  {
    titulo: 'Masmorras',
    regras: [
      'Masmorra é um <b>quarto tipo de carta</b>: não é personagem, item nem ação. Só há <b>uma em jogo</b> por vez e o efeito vale para todos.',
      '<b>Pôr em jogo (ordem):</b> sem masmorra em jogo, um personagem seu põe uma da sua mão na zona de masmorra. Toque na carta na mão e escolha <i>Pôr a masmorra em jogo</i>. Algumas cobram um custo.',
      '<b>Nível de Desafio (ND):</b> o número que diz quanto é difícil derrotá-la. Em algumas, as Cargas mudam o ND.',
      '<b>Derrotar (ordem do Warlord):</b> gaste personagens prontos do seu exército com níveis somados iguais ou maiores que o ND. A masmorra é banida, e algumas dão um prêmio.',
      'Algumas saem do jogo sozinhas, por exemplo quando as Cargas acabam.',
      '<b>Amanhecer e Anoitecer:</b> nas ilhas (<i>Isle of…</i>), o efeito de Amanhecer vale no primeiro turno e o de Anoitecer nos outros.',
      'No montador, o filtro <b>Dungeon</b> mostra todas. Elas entram no deck como qualquer carta.',
    ],
    extra: masmorras,
  },
  {
    titulo: 'Vários jogadores',
    regras: [
      '<b>Quatro jogadores, cada um por si:</b> a vez roda em sentido horário e todos os outros são adversários. Quem perde o Warlord sai; vence o último.',
      '<b>2x2:</b> as duplas jogam cruzadas, com o parceiro de frente para você. Curas e bônus alcançam o parceiro. A dupla vence quando os dois adversários saem.',
      'Quando uma carta fala em “um oponente”, quem a usa escolhe qual.',
      'As partidas de quatro pedem tela grande: use o site no computador.',
    ],
  },
  {
    titulo: 'Novidades das regras oficiais',
    regras: [
      '<b>Tipos de personagem:</b> Warlord, Overlord, Dragon Lord, Daemonlord e Medusan Lord aparecem na linha de título e muitas cartas os citam. São no máximo dois por personagem, um deles Warlord; Medusan Lord vence os outros.',
      '<b>Medusan Lord:</b> cartas do inimigo não podem atordoar, matar, mover nem banir um deles, nem destruir os itens “Medusan” que ele usa.',
      '<b>Elementos:</b> Água passou a ser <b>Gelo</b>, Terra virou <b>Física</b> e Ar virou <b>Raio</b>.',
      '<b>Tipo da ação e tipo do dano</b> são coisas diferentes: um golpe de dano Físico não torna a ação Física. Com uma Flame Blade, porém, as ações com golpe viram ações de Fogo.',
      '<b>Carta anexada ao inimigo:</b> quem a anexou continua sendo o dono, salvo se a carta disser outra coisa.',
      'Um bônus “enquanto houver uma ou mais cópias” vale uma vez só.',
      'Os efeitos de uma ação acontecem na ordem escrita, e é obrigatório cumprir tudo o que for possível.',
    ],
  },
];

/** "8.3" → capítulo 8, regra 3. */
export const idDaRegra = (n: string) => `reg-${n.replace('.', '-')}`;

export function guiaDeRegras(): { indice: string; corpo: string } {
  const indice = CAPITULOS.map((c, i) => `<button data-sec="cap-${i + 1}">${i + 1}. ${c.titulo}</button>`).join('');
  const corpo = CAPITULOS.map(
    (c, i) => `<section id="cap-${i + 1}" class="cap">
      <h3>${i + 1}. ${c.titulo}</h3>
      <ol class="rl">${c.regras.map((r, j) => `<li id="${idDaRegra(`${i + 1}.${j + 1}`)}" data-n="${i + 1}.${j + 1}"><button class="rn" aria-label="Link da regra ${i + 1}.${j + 1}">${i + 1}.${j + 1}</button><span>${r}</span></li>`).join('')}</ol>
      ${c.extra ? `<div class="rextra">${c.extra()}</div>` : ''}
    </section>`,
  ).join('');
  return { indice, corpo };
}
