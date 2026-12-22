# Plano: levar o layout e as funções do The Forgotten Accord para o nosso jogo

Referência: https://forgottenaccord.com (chamado de **TFA** abaixo). Versão 1, 22/12/2026.

## Andamento (22/12/2026)

- **Fase 1 (base): feita**, com uma diferença: **sem React**. As telas continuam em TypeScript puro e cada página tem o seu endereço (`#/jogar`, `#/regras/8.3`, `#/lore`…).
- **Fase 2 (páginas abertas): quase toda.** Início, Cartas (contador, ordenação, busca e filtros), Eventos (modos sempre abertos), Lore (facções, Warlords, 6 estantes, Grandes Casas, o Patreon da Kingswood e as páginas ligadas de personagens, lugares, facções e Casas, montadas só com os dados das cartas) e Regras (guia do jogo em 13 capítulos numerados, com busca por palavra, número ou carta e link para cada regra). Faltam as regras oficiais completas (precisam do PDF) e 6 estantes (Atlas, Crônica, Panteão, Sagas, Os escribas discordam e A Teia): o Atlas pede o mapa e as outras pediriam história que as cartas não contam.
- **Fase 3 (telas do jogador): feita sem os prints.** Jogar e Tutorial têm página própria e o Decks importa e exporta lista. O desenho final de Jogar, Montador, Pacotes e Perfil espera os prints.
- **Fase 4 (mesa): só ajustes.** No computador a partida começa com a mesa inteira na tela (◆ aproxima), parar o mouse numa carta mostra ela grande, e a capa escolhida vale só nas suas cartas. A posição das zonas espera os prints.
- **Fases 5 a 7:** não começaram (servidor a escolher; IA por último).
- **Artes (seção 6):** feitos o logo, os 7 pacotes, o verso e os 2 protetores, o banner do Jogar e 3 dos 7 estandartes. Faltam 4 estandartes, as capas das estantes, o mapa do Atlas e os fundos da mesa (pedidos em `artes.md`). Selos de maestria, prêmios e molduras não foram revistos.
- As telas novas têm teste em `tests/paginas.spec.ts`; a lista de deck, em `src/ui/listatest.ts`.
- Créditos e artes em `creditos.md` e `artes.md`.

## 1. Regras deste plano

1. Copiar **todo o layout e todas as funções** do TFA.
2. As imagens do site eu não consigo baixar daqui (e são deles ou da Kingswood): **crio equivalentes nossas**.
3. **IA é o último item**, depois do layout refeito e melhorado.
4. O que se copia: telas, organização, fluxos e funções. Código, textos do site e contos da Kingswood não são copiados: fazemos os nossos. As cartas continuam sendo as imagens que o jogo já usa.

## 2. O que já vi e o que falta ver

- **Vi:** o texto e a ordem das seções de Início, Cartas, Regras, Lore e Eventos, e a chamada da Taverna.
- **Abri e não mostraram nada próprio:** Tutorial, Jogar, Decks, Pacotes, Ligas e a página de uma carta. Para a minha ferramenta, todos exibem só a página inicial.
- **Não vi:** cores, tamanhos e posições de nenhuma página, nem as telas que pedem conta (jogar, mesa, decks, pacotes, perfil, Taverna por dentro).
- Onde aparece **[print]**, o desenho final depende de capturas suas (lista na seção 9).

## 3. Mapa do site novo

```
Início
├── Jogar ............. contra o computador · online · tutorial · (campanha)
├── Decks ............. meus decks → montador
├── Cartas ............ todas as cartas → carta aberta
├── Pacotes ........... abrir pacotes · moeda · loja
├── Eventos e ligas ... abertos · em andamento · encerrados
├── Taverna ........... fórum dos jogadores
├── Regras ............ regras completas com busca
├── Lore .............. enciclopédia do mundo
└── Conta ............. entrar · perfil · mensagens · configurações
```

O que só o nosso jogo tem continua, dentro das telas equivalentes: Maestria e Conquistas (no Perfil), Loja (em Pacotes), 4 jogadores, 2x2, ranked, espelho e treino (em Jogar), campanha e app Android. Se quiser tirar algo, é só dizer.

## 4. Visão geral

| Tela | Nosso jogo hoje | Fase | Print? |
|---|---|---|---|
| Início | Parcial (lobby) | 2 | do logado |
| Entrar / criar conta | Falta (só nome no aparelho) | 5 | sim |
| Tutorial | Parcial (treino guiado) | 3 | sim |
| Jogar contra o computador | Temos, refazer no layout deles | 3 | sim |
| Jogar online | Parcial (sala com código) | 3 e 5 | sim |
| Mesa de partida | Temos (3D), refazer no layout deles | 4 | sim |
| Decks e montador | Temos, refazer no layout deles | 3 | sim |
| Cartas | Parcial (Coleção) | 2 | só o visual |
| Regras completas | Parcial (resumo) | 2 | só o visual |
| Lore | Falta | 2 | só o visual |
| Eventos e ligas | Falta | 2 e 6 | sim |
| Taverna (fórum) | Falta | 6 | sim |
| Pacotes e moeda | Temos, refazer no layout deles | 3 | sim |
| Perfil e configurações | Temos, refazer no layout deles | 3 | sim |

## 5. Tela por tela

Todas as páginas públicas do TFA seguem o mesmo padrão: título, uma frase de ambientação, o conteúdo e um rodapé com o aviso de direitos da Kingswood Games. Vamos repetir esse padrão.

### 5.1 Início
- **TFA:** logos (Warlord e das duas coleções), nome, descrição curta, chamada para a conta grátis, lista do que dá para fazer e atalhos para Tutorial, Cartas, Regras e Lore.
- **Fazer:** essa mesma estrutura para quem chega; lobby de quem já entrou conforme o **[print]**.

### 5.2 Conta
- **TFA:** conta grátis obrigatória para jogar, montar decks e entrar em eventos.
- **Fazer:** entrar e criar conta com servidor. O modo convidado continua funcionando sem internet, e os dados salvos hoje no aparelho sobem para a conta no primeiro login.

### 5.3 Tutorial **[print]**
- **TFA:** dá para fazer sem conta.
- **Fazer:** página própria, reaproveitando o treino guiado e os vídeos que já temos, no roteiro deles.

### 5.4 Jogar **[print]**
- **TFA:** contra o computador e contra outros jogadores online.
- **Hoje:** três níveis de bot mais IA por LLM, escolha do deck do adversário, sala com código (2, 4 jogadores ou 2x2), ranked e espelho.
- **Fazer:** lobby no layout deles; lista de partidas abertas e busca automática quando houver servidor.

### 5.5 Mesa de partida **[print]**
- **Fazer:** reposicionar zonas, mão, botões, registro da partida e avisos como no deles. O motor de regras não muda. Aproveito para acabar com os cortes que a nossa mesa tem hoje em 1280×720.

### 5.6 Decks e montador **[print]**
- **TFA:** montar e salvar decks.
- **Hoje:** grade de decks, visão do deck, montador com filtros.
- **Fazer:** layout deles; salvar na nuvem; importar e exportar lista.

### 5.7 Cartas
- **TFA:** contador ("4,908 cards"), "Ordenar por", grade de imagens e selo "Preview" nas cartas da coleção que ainda vai sair.
- **Hoje:** 674 cartas (663 mais 11 fichas); a Coleção filtra só por tipo e Warlord.
- **Fazer:** mesma página, com contador, ordenação, filtros (os do montador), carta ampliada, selo de prévia e carregamento aos poucos para aguentar milhares de cartas.
- **Atenção:** mostrar uma carta é simples; para jogar com ela, o efeito precisa ser programado no motor. Trazer as outras 4 mil e tantas como jogáveis é um trabalho à parte, e não sei quantas delas o TFA roda numa partida.

### 5.8 Regras
- **TFA:** Regras Completas 2.0.9 com 592 regras numeradas, 30 palavras-chave e façanhas, glossário e 10 capítulos (Fundamentos; Partes da carta; Tipos de carta; Zonas de jogo; Como jogar; Tipos de dano, traços, palavras-chave e façanhas; Mecânicas adicionais; Multijogador e formatos; Glossário; Apêndices). Busca por palavra-chave, número de regra ou nome de carta.
- **Hoje:** resumo "Como jogar" e dicas nas palavras-chave.
- **Fazer:** leitor completo com a mesma busca, índice de palavras-chave e link direto para cada regra. O texto sai do PDF oficial da Kingswood (é deles, como as cartas).

### 5.9 Lore
- **TFA**, nesta ordem:
  1. Abertura "The Fourth Act · The Storm Returns / The Accordlands".
  2. Chamada para o Patreon da Kingswood, onde saem as histórias.
  3. Últimos contos, numerados e datados.
  4. As potências da era: 7 facções, cada uma com seu líder.
  5. Warlords da era atual.
  6. Onde a história está.
  7. Estantes: Atlas, Crônica, Quem anda pelas Accordlands, Grandes Casas, Panteão e Cosmos, Bestiário, Relíquias, Sagas, Os escribas discordam, A Teia (relações) e Heráldica.
  8. Uma página das estantes em destaque.
  9. Páginas de personagens e lugares ligadas umas às outras.
- **Fazer:** a mesma estrutura, com verbetes **nossos** montados a partir dos dados das cartas (nome, facção, traços, frase de ambientação) e link para o Patreon. Não copiamos os textos deles nem os contos da Kingswood.

### 5.10 Eventos e ligas
- **TFA:** torneios e eventos da comunidade. Inscrição com um deck, partidas quando cada rodada abre, classificação; ao terminar, todos os decks e partidas ficam para consulta. Seções "Rolando agora" e "Inscrições abertas".
- **Fazer:** a página (fase 2) e depois o sistema (fase 6): criar evento, inscrição com deck travado, rodadas suíças, emparelhamento, classificação, ligas, listas de deck e replays.

### 5.11 Taverna **[print]**
- **TFA:** fórum com dúvidas de regras, decks e histórias, em tópicos (não é chat).
- **Fazer:** categorias, tópicos e respostas, deck anexado ao post, denúncia e moderação.

### 5.12 Pacotes e moeda **[print]**
- **TFA:** abrir pacotes e ganhar **Kahu**.
- **Hoje:** pacotes de 8 cartas com animação, loja, ouro ganho jogando.
- **Fazer:** telas e regras de ganho no padrão deles; saldo guardado no servidor para quem tem conta.

### 5.13 Perfil, mensagens e configurações **[print]**
- **Fazer:** layout deles, mantendo nome, vitórias, avatar, maestria, conquistas, coleção e as opções atuais (som, tamanho do texto, orientação e fundo da mesa, cor dos dados d20, chave da IA).

## 6. Artes equivalentes

Tudo feito por nós: ilustrações geradas por IA de imagem e ícones desenhados em vetor. Nas peças principais (logo, fundo do início, estilo dos pacotes) você escolhe entre duas opções antes de eu fazer a série.

| Arte | Qtde | Formato | Fase |
|---|---|---|---|
| Logo do nosso jogo (topo e início) | 1 | SVG/WebP | 1 |
| Ícones de navegação e menu | ~15 | SVG | 1 |
| Moeda, gema, selos de maestria e prêmios | ~10 | SVG/WebP | 1 |
| Molduras, painéis, botões e texturas | conjunto | CSS/SVG | 1 |
| Fundo do Início | 1 | 1920×1080 | 2 |
| Abertura da Lore | 1 | 1920×800 | 2 |
| Estandartes das 7 facções | 7 | 1600×900 | 2 |
| Capas das estantes da Lore | 11 | 800×500 | 2 |
| Mapa do Atlas (ilustrativo, não oficial) | 1 | 2400×1500 | 2 |
| Fundos de Jogar, Eventos e Taverna | 3 | 1920×600 | 2–3 |
| Pacotes por facção | 7 | 768×1280 | 3 |
| Verso de carta e protetores | 3 | 744×1039 | 3 |
| Fundo da mesa | 2 | 2048×2048 | 4 |

**Troca obrigatória (feita):** os ícones em `public/demo-arena/` vinham do Magic: The Gathering Arena (símbolo de planeswalker, logo "A", selo de Star Trek). São marcas de outras empresas e podem derrubar o app numa loja. Os ícones novos substituíram todos e a pasta foi apagada.

As imagens vão para `public/ui/`, em WebP, carregadas só quando aparecem. O pedido usado em cada arte fica anotado em `docs/artes.md`, para o estilo não mudar de uma leva para outra.

## 7. Como vou construir

- **Telas em React, com uma URL por página** (`/cards`, `/rules`, `/lore`…), como no TFA. Antes eu recomendei não reescrever; com o site inteiro para refazer, as telas serão escritas de novo de qualquer jeito, então vale fazer em React.
- **A mesa 3D e o motor de regras continuam como estão.** Mudam os botões e painéis em volta.
- **Troca sem quebrar:** as telas atuais continuam funcionando dentro do menu novo até cada uma ser refeita.
- **Organização das pastas:**
  ```
  src/app/          rotas, menu e layout geral
  src/pages/        uma pasta por tela
  src/components/   peças repetidas (carta, grade, filtros, zoom, janela)
  src/data/         regras, lore e lista de artes
  src/engine/       motor de regras (igual)
  src/view/         mesa 3D (igual)
  server/           contas, decks, eventos, fórum e partidas (fase 5)
  ```
- **Servidor (fase 5):** Node com WebSocket e banco de dados, ou Supabase. Guarda contas, decks, coleção, moeda, partidas (para replay), eventos e fórum.
- **Sem perder o que existe:** os dados salvos hoje continuam valendo, o jogo segue funcionando sem internet e o APK Android sai do mesmo código.
- **Testes:** cada tela nova ganha um teste automático, e os do motor continuam rodando.

## 8. Fases

| Fase | Entrega | Pronto quando | Depende de |
|---|---|---|---|
| 1. Base | React, rotas, menu novo, visual e ícones próprios | tudo o que o jogo faz hoje abre pelo menu novo, sem perder dados | nada |
| 2. Páginas abertas | Início, Cartas, Regras, Lore, Eventos (página) | todas as seções da seção 5 existem, com busca e filtros | nada (regras completas pedem o PDF) |
| 3. Telas do jogador | Jogar, Tutorial, Decks, Montador, Pacotes, Perfil | cada print tem a sua tela correspondente | prints |
| 4. Mesa | layout da partida | a mesa bate com os prints e nada fica cortado | prints |
| 5. Servidor | contas, salvar na nuvem, jogo online | você entra em outro aparelho e os decks estão lá | escolha do servidor |
| 6. Comunidade | eventos, ligas, replays, Taverna | um torneio roda do começo ao fim | fase 5 |
| 7. IA (último) | jogadas, reações e força de cada nível de bot | medido em milhares de partidas | fases 1 a 6 |

Sem os prints, as fases 1 e 2 montam a estrutura e o conteúdo; o acabamento visual é ajustado quando eles chegarem.

A campanha (no seu Drive) entra como um botão em Jogar quando você mandar o código.

## 9. O que preciso de você

### Prints do TFA (anexe aqui na conversa)
Precisa da conta grátis de lá. De preferência no computador; se você joga no celular, mande os do celular também.

- [ ] Início depois de entrar
- [ ] Jogar: contra o computador e contra jogador
- [ ] Mesa: começo, meio, escolha de alvo e fim de partida
- [ ] Tutorial (não precisa de conta)
- [ ] Meus decks e montador com os filtros abertos
- [ ] Cartas: lista, "Sort by" aberto e uma carta ampliada
- [ ] Pacotes: loja e abertura
- [ ] Perfil e configurações
- [ ] Eventos (um evento aberto, se houver)
- [ ] Taverna: lista de tópicos e um tópico
- [ ] Regras e Lore (um de cada, pelo visual)

### Decisões (se não responder, sigo o padrão)
| Pergunta | Padrão |
|---|---|
| Idioma das telas, regras e lore | Português |
| Telas novas em React | Sim |
| Cartas além das nossas 674 | Primeiro só para consulta |
| Nome da moeda: "ouro" ou "Kahu" | Ouro |
| Onde o servidor vai rodar (seu domínio aceita Node?) ou Supabase | decidir antes da fase 5 |

### Arquivos
- **PDF das Regras Completas**, baixado em warlordsots.com/rules.
- **As outras cartas:** temos 674 e o TFA mostra 4.908. Se você tiver o banco (dados e imagens), eu importo. Sem isso, a página de Cartas mostra as 674.
