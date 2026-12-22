// Palavras-chave e feats das cartas, com a explicação que aparece ao passar o mouse ou tocar
// (Regras Completas Kingswood 2.0.9; número da regra entre parênteses).

interface Kw {
  /** Como aparece no texto das cartas (já em português). */
  re: RegExp;
  name: string;
  tip: string;
}

const KW: Kw[] = [
  { re: /Ordem de Destruição/g, name: 'Ordem de Destruição', tip: 'Ordem em que você destrói esta própria carta (item) como custo para usar o efeito.' },
  { re: /\bSupport\b|\bApoio\b/g, name: 'Apoio (Support)', tip: 'Os personagens adjacentes ao personagem com Apoio ganham +2 de ATK, CA e perícia (BGC).' },
  { re: /Consume(?: \d+)?/g, name: 'Consume (Consumir)', tip: 'Você pode jogar a carta do descarte tirando N outras cartas do descarte do jogo. Na próxima vez que ela sair de jogo, é banida.' },
  { re: /\bTrade\b/g, name: 'Trade (Troca)', tip: 'Compre uma carta e depois descarte uma carta.' },
  { re: /\bban(?:ir|id[oa]s?|a|e|em)\b/gi, name: 'Banir', tip: 'A carta sai do jogo: não vai ao descarte e não pode ser recuperada até o fim da partida. Aparece como "Tirada do jogo".' },
  { re: /Tirada do jogo|sai(?:r|em)? do jogo/gi, name: 'Tirada do jogo', tip: 'Zona das cartas que saíram do jogo (banidas). Nenhum efeito de descarte, tutor ou retorno as alcança até o fim da partida.' },
  { re: /contadores? de recompensa/gi, name: 'Contador de recompensa', tip: 'Bounty: marcador posto num personagem. Cartas como Marca do Caçador, Sussurrar um Nome e Muerta miram ou ganham bônus contra personagens com contador.' },
  { re: /Speed \d+/g, name: 'Speed (Velocidade)', tip: 'Habilidade de Bhaine of Miscaris: até duas vezes por turno ele pode fazer um ataque extra de +1 ATK contra um alvo em fileira adjacente.' },
  { re: /Reavers?/g, name: 'Reaver', tip: 'Traço das criaturas dos Eyestalks. As cartas "Só Reaver" só podem ser equipadas por quem tem este traço.' },
  { re: /Servi[çc]al|Servos?/g, name: 'Serviçal (Servant)', tip: 'Traço (Servant). Não faz nada sozinho: outras cartas olham para ele.' },
  { re: /Ninfa/g, name: 'Ninfa (Nymph)', tip: 'Traço (Nymph). Não faz nada sozinho: outras cartas olham para ele.' },
  { re: /Cantor/g, name: 'Cantor (Cantor)', tip: 'Traço (Cantor). Outras cartas dão efeitos extras quando o lançador é Cantor.' },
  { re: /Vidente/g, name: 'Vidente (Seer)', tip: 'Traço (Seer). Outras cartas dão efeitos extras quando o alvo ou o lançador é Vidente.' },
  { re: /Montarias?/g, name: 'Montaria (Steed)', tip: 'Item com o traço Steed. O feat Cavalgar pode deixá-la pronta de novo.' },
  { re: /Amanhecer|Daybreak/g, name: 'Amanhecer (Daybreak)', tip: 'Efeito que vale se for o primeiro turno do jogo.' },
  { re: /magias? escritas?/g, name: 'Magia escrita', tip: 'Magia guardada no personagem pelo feat Escriba (Scribe), que pode ser lançada depois.' },
  { re: /Ordem de Rolagem de Gasto/g, name: 'Ordem de Rolagem de Gasto', tip: 'Ordem de Rolagem que também deixa o personagem gasto (510.6 e 510.19).' },
  { re: /Vistoriar/g, name: 'Vistoriar (Survey)', tip: 'Veja as cartas do topo do deck (o número vem no texto, em geral 2) e ponha cada uma no topo ou no fundo, na ordem que quiser.' },
  { re: /Golpe Certeiro/g, name: 'Golpe Certeiro (True Strike)', tip: 'O golpe não pode ser cancelado nem desviado para outro alvo.' },
  { re: /Amaldiçoad[oa]/g, name: 'Amaldiçoado', tip: 'Quem tem um item Amaldiçoado não equipa outro no mesmo lugar de equipamento (602.2.1).' },
  { re: /Prestidigitação [+−-]\d+/g, name: 'Prestidigitação (Sleight of Hand)', tip: 'Feat. Habilidade de furto e truques de mão; o número é o bônus nos testes dela.' },
  { re: /Resistência a Fogo/g, name: 'Resistência a Fogo', tip: 'Golpes de Fogo contra o personagem sofrem desvantagem e ele tem vantagem nos testes contra ações de dano de Fogo.' },
  { re: /Ordem Limitada de Gast(?:o|ar)/g, name: 'Ordem Limitada de Gasto', tip: 'Uma vez por turno, no lugar da sua ordem. O personagem fica gasto ao fazer (510.7).' },
  { re: /Ordem Limitada/g, name: 'Ordem Limitada', tip: 'Uma ordem que este personagem só pode fazer uma vez por turno (510.7). Não precisa estar pronto, a menos que diga "de Gasto".' },
  { re: /Ordem de Gast(?:o|ar)/g, name: 'Ordem de Gasto', tip: 'Ordem que exige o personagem pronto e o deixa gasto (510.6).' },
  { re: /Ordem de Rolagem/g, name: 'Ordem de Rolagem', tip: 'Ordem em que você rola um d20 e o resultado decide o efeito (510.19).' },
  { re: /Reação Limitada de Gast(?:o|ar)/g, name: 'Reação Limitada de Gasto', tip: 'Uma vez por turno, na hora indicada; o personagem fica gasto ao reagir (510.7).' },
  { re: /Reação Limitada/g, name: 'Reação Limitada', tip: 'Uma reação que este personagem só pode fazer uma vez por turno (510.7). O jogo pergunta na hora certa.' },
  { re: /Reação de Gast(?:o|ar)/g, name: 'Reação de Gasto', tip: 'Reação que exige o personagem pronto e o deixa gasto (510.6).' },
  { re: /Reação de Matar/g, name: 'Reação de Matar', tip: 'Acontece logo depois que este personagem mata alguém, quando o morto já foi para o descarte (508.6.2).' },
  { re: /Reação de Morte/g, name: 'Reação de Morte', tip: 'Feita pelo próprio personagem que está morrendo, antes de ele sair da mesa (508.6.1).' },
  { re: /Reação de Entrada/g, name: 'Reação de Entrada', tip: 'Acontece logo depois que o personagem entra em jogo (508.6.3).' },
  { re: /Reação/g, name: 'Reação', tip: 'Feita fora da sua vez, quando algo acontece. O jogo abre a caixa "Reação" e você escolhe se quer usar (508).' },
  { re: /Ordem/g, name: 'Ordem', tip: 'O que você faz na sua vez: cada ordem gasta a sua jogada. Ordens sem "Limitada" podem ser repetidas em outras vezes (507).' },
  { re: /Carisma [+−-]\d+/g, name: 'Carisma', tip: 'Feat. Reação Limitada: antes de um personagem a até duas fileiras rolar um golpe, teste CD 20 (d20 + perícia + bônus). Se passar, ele rola com vantagem (se for seu) ou desvantagem (se for inimigo) (603.2).' },
  { re: /Escriba [+−-]\d+/g, name: 'Escriba', tip: 'Feat. Ordem Limitada: mostre uma magia da mão que ele pode lançar e teste CD 20 para guardá-la presa a ele e usar depois. (603.10).' },
  { re: /Medicina [+−-]\d+/g, name: 'Medicina', tip: 'Feat. Ordem Limitada: escolha um personagem ferido nesta fileira e teste CD 20: tire um ferimento dele (603.6).' },
  { re: /Ataque Poderoso [+−-]\d+/g, name: 'Ataque Poderoso', tip: 'Feat. Reação Limitada: antes de rolar um golpe corpo a corpo, teste CD 20: se passar, o golpe causa um ferimento a mais (603.7).' },
  { re: /Furtividade [+−-]\d+/g, name: 'Furtividade', tip: 'Feat. Reação Limitada: depois de ser alvo de um golpe, teste CD 20 (d20 + perícia + bônus) para cancelar o golpe (603.12).' },
  { re: /Contra-ataque [+−-]\d+/g, name: 'Contra-ataque', tip: 'Feat (Riposte). Reação Limitada: depois que alguém golpear este personagem corpo a corpo, teste CD 20 para golpear de volta. Esse golpe não pode ser desviado (603.9).' },
  { re: /Marksmanship [+−-]\d+|Pontaria [+−-]\d+/g, name: 'Pontaria (Marksmanship)', tip: 'Feat. Reação Limitada: antes de mirar um golpe à distância que não seja magia, teste CD 20: escolha um — o golpe alcança uma fileira a mais, ganha +5 na rolagem, ou causa um ferimento a mais (603.5).' },
  { re: /Magic Resistance [+−-]\d+|Resistência a Magia [+−-]\d+/g, name: 'Resistência a Magia', tip: 'Feat. Reação Limitada: depois de ser alvo de uma magia, teste CD 20: se passar, cancela a magia (603.4).' },
  { re: /Defender [+−-]\d+|Defend [+−-]\d+/g, name: 'Defender', tip: 'Feat. Reação Limitada: depois que um personagem adjacente for alvo de um golpe ou ação, teste CD 20: se passar, o golpe ou a ação passa a mirar este personagem (603.3).' },
  { re: /Riding [+−-]\d+|Cavalgar [+−-]\d+/g, name: 'Cavalgar (Riding)', tip: 'Feat. Ordem Limitada: escolha uma Montaria gasta ou atordoada equipada neste personagem e teste CD 20: se passar, ela fica pronta (603.8).' },
  { re: /Duas Armas/g, name: 'Duas Armas', tip: 'Pode equipar duas Armas em vez de uma, mas não duas Armas e um Escudo (602.12).' },
  { re: /Desarmad[oa]/g, name: 'Desarmado', tip: 'Não pode equipar itens (602.15).' },
  { re: /Planar/g, name: 'Planar', tip: 'Golpes contra ele erram se o dado natural for ímpar, mesmo que a soma passe da CA (602.5).' },
  { re: /Alcance/g, name: 'Alcance', tip: 'Golpes corpo a corpo podem mirar até duas fileiras de distância (602.16).' },
  { re: /Proteção/g, name: 'Proteção', tip: 'Ward: não pode ser alvo de ações inimigas que não sejam golpe (602.19).' },
  { re: /Reservad[oa]/g, name: 'Reservado', tip: 'Não pode começar a partida no exército inicial (602.3).' },
  { re: /Únic[oa]/g, name: 'Único', tip: 'Você não pode pôr em jogo uma carta com este nome se já tiver outra igual em jogo (602.7).' },
  { re: /Épica/g, name: 'Épica', tip: 'Só uma cópia desta carta por baralho (602.8).' },
  { re: /\bprepar(?:e|ar|a|ado|ada|ados|adas)\b/gi, name: 'Preparar (Ready)', tip: 'Virar a carta de gasto ou atordoada para pronta. Se estava atordoada, vai direto a pronta (não só desatordoa).' },
  { re: /\bfichas?\b/gi, name: 'Ficha (Token)', tip: 'Personagem ou item criado por uma carta, sem carta de baralho por baixo. Ao sair de jogo, some: não vai ao descarte.' },
  { re: /\bCargas?\b|contadores? de carga/g, name: 'Carga (Charge)', tip: 'Marcador posto em um item ou carta. Cada carta diz quando ganha, gasta ou perde Cargas.' },
  { re: /Sobrecarregad[oa]/g, name: 'Sobrecarregado', tip: 'Personagem com 3 ou mais itens equipados. Sozinho não faz nada; outras cartas olham para isso (602.20).' },
  { re: /lealdade/gi, name: 'Lealdade', tip: 'Personagem de outra facção que o seu Warlord entra em jogo atordoado. Mercenários nunca sofrem essa penalidade (507.1.10).' },
  { re: /\bviaj(?:e|a|ar)\b|\bJourney\b/gi, name: 'Viajar', tip: 'Journey: mova o personagem uma fileira para a frente ou para trás (602.4).' },
  { re: /teste de (?:vontade|fortitude|veneno|magia|reflexos|vigor|medo|destino|percepção|Destreza)/gi, name: 'Teste de resistência', tip: 'O alvo rola d20 + perícia e precisa chegar na CD indicada para escapar do efeito (106).' },
  { re: /vantagem/g, name: 'Vantagem', tip: 'Rola dois d20 e fica com o maior. Desvantagem: fica com o menor. As duas juntas se anulam.' },
  { re: /Falha Cr[ií]tica/g, name: 'Falha Crítica', tip: 'O golpe erra automaticamente, qualquer que seja a rolagem (1 natural e golpe forçado a errar).' },
  { re: /contadores? de carga|\bcargas?\b/gi, name: 'Carga (Charge)', tip: 'Marcador posto num item. Cada carta diz quando ganha e quando gasta cargas.' },
  { re: /atordoad[oa]|atordoamento|atordoe/gi, name: 'Atordoado', tip: 'Carta virada de cabeça para baixo: não age, não reage e só volta a pronto passando por gasto.' },
  { re: /\bgast[oa]\b/g, name: 'Gasto', tip: 'Carta deitada: já agiu neste turno. Fica pronta de novo no começo do próximo turno.' },
  { re: /corpo a corpo/g, name: 'Corpo a corpo', tip: 'Golpe contra quem está a até uma fileira, normalmente a primeira fileira inimiga.' },
  { re: /à distância/g, name: 'À distância', tip: 'Golpe que mira longe: a distância vem do texto da carta ou do item.' },
];

/** Nomes das palavras-chave que aparecem no texto, sem repetir, na ordem do glossário. */
export function keywordsIn(text: string): Kw[] {
  return KW.filter((k) => new RegExp(k.re.source, k.re.flags.replace('g', '')).test(text));
}

/** Marca as palavras-chave num texto JÁ ESCAPADO para HTML. Cada trecho vira <span class="kw">. */
export function markKeywords(html: string): string {
  // Marca do mais específico para o mais geral; trecho marcado vira um marcador que nenhuma regra casa.
  const parts: string[] = [];
  let out = html;
  for (const [i, k] of KW.entries()) {
    out = out.replace(k.re, (m) => {
      parts.push(`<span class="kw" data-kw="${i}">${m}</span>`);
      return `\u0001${parts.length - 1}\u0002`;
    });
  }
  return out.replace(/\u0001(\d+)\u0002/g, (_, n) => parts[Number(n)]);
}

export function keywordTip(i: number): { name: string; tip: string } {
  return KW[i];
}

export function keywordIndex(k: Kw): number {
  return KW.indexOf(k);
}

/** Glossário inteiro (para a página de Regras). */
export function listaPalavrasChave(): { name: string; tip: string }[] {
  return KW;
}
