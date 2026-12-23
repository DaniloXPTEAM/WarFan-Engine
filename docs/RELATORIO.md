# Warlord Mesa: tudo o que foi feito

22/12/2026 · [PR #1](https://github.com/DaniloXPTEAM/WarFan-Engine/pull/1) (rascunho, sem merge) · branch `arena/223ffdbb-warfan-engine`, criada a partir da `main` (`349c3a2`, de 21/12)

## Resumo

O jogo ganhou um layout de site no modelo do The Forgotten Accord (TFA), com uma página por assunto,
artes e logo próprios, uma Lore montada a partir das cartas, ajustes na mesa e um APK de teste que o
GitHub gera sozinho. Também corrigi um erro em que o computador ficava preso repetindo uma ordem
cancelada.

As telas continuam em TypeScript puro, sem React, ao contrário do que o plano previa. O motor de
regras só mudou no conserto do computador preso.

## 1. Como testar

**No celular**

1. Logado no GitHub, abra [a execução do APK](https://github.com/DaniloXPTEAM/WarFan-Engine/actions/runs/51193348212).
2. Em *Artifacts*, baixe **warlord-teste** (cerca de 180 MB), abra o `.zip` e toque no APK. O Android
   pode pedir para permitir a instalação.
3. Ele instala como **Warlord Teste**, ao lado do jogo que você já tem, sem mexer nos seus dados.

O arquivo fica disponível até 21/01/2027. Se um APK de teste novo der erro de assinatura ao instalar,
desinstale o Warlord Teste e instale de novo.

**No computador** (Node 24)

```bash
npm ci --ignore-scripts
npm run dev      # abre em http://127.0.0.1:5188
```

## 2. O que mudou na tela

**Em todas as páginas**

- Menu no topo com nove abas (Início, Jogar, Decks, Cartas, Pacotes, Eventos, Taverna, Regras, Lore),
  mais ouro, cristais, mensagens, ajuda, opções e avatar.
- Cada página tem o seu endereço (`#/cartas`, `#/lore`…), e o Voltar do celular e do navegador
  funcionam.
- Títulos na fonte Cinzel, ícones novos, ilustração no alto das páginas principais e rodapé com o
  aviso de direitos da Kingswood.
- Tela cheia só no toque; o aviso para virar o celular só aparece em tela de toque.

| Tela | Situação | O que tem |
|---|---|---|
| Início | visual novo | abertura com logo e botões, 9 atalhos, missões e maestria, carrossel (o slide "Vem aí: 4 jogadores" virou "4 jogadores", porque o modo já existe) |
| Jogar | página nova | seu deck; contra o computador (Fácil, Normal, Avançado, IA LLM); contra outra pessoa (X2, X4, 2x2, sala com código); Ranked, Tutorial, Espelho e Ranking local |
| Tutorial | página nova | treino guiado, dois vídeos e o essencial |
| Decks | visual novo | novidade: copiar a lista do deck em texto e importar de volta (avisa o que ficar de fora) |
| Cartas | ampliada (era a Coleção) | 663 cartas, contador, busca por nome ou texto, filtros por tipo, facção, classe, nível e traço, ordenação |
| Pacotes e Loja | visual novo | arte própria em cada pacote; 2 capas de carta grátis (Tempestade e Forja), além das capas de Warlord |
| Eventos | página nova | modos sempre abertos; torneios e ligas aparecem como ainda indisponíveis |
| Taverna | página nova, só a fachada | quatro mesas "em breve" e atalho para criar sala; o fórum depende de servidor |
| Regras | ampliada | guia em 13 capítulos numerados, busca por palavra, número (8.3) ou carta, link para cada regra. É o guia do jogo, não o livro oficial |
| Lore | página nova | ver abaixo |
| Conta, Maestria e Conquistas | visual novo | |

**Lore**

- Página principal com as 7 facções e seus líderes, os Warlords da era, as Grandes Casas e o link do
  Patreon da Kingswood.
- Páginas ligadas umas às outras: 341 personagens, 24 masmorras, 7 facções e 7 Casas, com caminho de
  volta, anterior e próximo, e busca de personagem.
- 12 estantes: 6 abrem (Quem anda pelas Accordlands, Grandes Casas, Bestiário, Relíquias, Heráldica e
  Masmorras) e 6 aparecem como "Em breve" (Atlas, Crônica, Panteão e Cosmos, Sagas, Os escribas
  discordam e A Teia).
- Tudo sai dos dados das cartas. Não copiei textos do TFA nem contos da Kingswood.

**Mesa de partida**

- No computador a partida começa com a mesa inteira, sem cortar fileiras (◆ ou a tecla 2 aproximam).
- Parar o mouse sobre uma carta da mesa ou da mão mostra a carta grande.
- Verso de carta novo. A capa escolhida vale só nas suas cartas.

**App Android**

- Ícone e tela de abertura com o logo novo (antes eram o escudo antigo e a imagem padrão).
- A cada envio, o GitHub compila o APK de teste e roda os testes de regras.

## 3. Artes

| Arte | Quantidade | Como foi feita |
|---|---|---|
| Logo | 1 | IA de imagem; você escolheu entre duas |
| Abertura do Início | 1 | IA; você escolheu |
| Topo das páginas | 7 | IA |
| Topo do Jogar | 1 | montagem com as artes dos pacotes |
| Pacotes das facções | 7 | IA; você escolheu o modelo |
| Estandartes (Nothrog, Forjas, Império) | 3 | IA |
| Verso e capas de carta | 3 | montagem com o logo e os estandartes |
| Ícones e abertura do Android | 26 arquivos | a partir do logo |

Os pedidos enviados à IA na segunda leva (logo, pacotes e estandartes) estão em [`artes.md`](artes.md).
Os da primeira (abertura e topos) não foram guardados; lá há só a descrição de cada cena.

## 4. Erros corrigidos

**Durante a construção**

- O computador escolhia de novo a ordem que tinha acabado de cancelar, e a fase de ordens só
  terminava no limite de segurança. Agora há um teste para isso.
- No computador, a mesa começava com fileiras cortadas.
- O adversário aparecia com a capa de carta que você escolheu.
- O botão "Pular" aparecia antes de abrir o pacote.

**Na revisão de botões, janelas, partida e pacotes**

Alguns já existiam antes das minhas mudanças.

- O verso das suas cartas podia ficar no desenho provisório quando a imagem demorava a carregar.
- Quatro suítes de regras terminavam como "tudo certo" mesmo com falha, e o APK de teste passaria
  assim.
- Nas opções da partida não dava para rolar até "Voltar ao jogo".
- No computador, o botão "Vez do computador" saía cortado, e os contadores apareciam por cima da
  carta grande.
- No celular, "Conheça como jogar" escondia os controles do vídeo, e o "Continuar" do pacote cobria
  duas cartas.
- Os vídeos do Tutorial mostravam a tela antiga na capa e nos primeiros segundos; agora começam
  depois dela.
- Na vista do deck, os botões cobriam a lista, por causa do "Copiar lista" novo, e o ícone dele
  virava um quadrado.
- Perfil: dois avatares "Taoth" iguais para decks diferentes, e nomes cortados. Agora cada um leva o
  nome do deck.
- Ranking: título embaixo do "‹ Voltar" e avatar enorme.
- Montador no celular: "Classe: todas" cortado.
- "Como jogar" (botão "?"): título "Objetivo" deslocado.
- Textos errados: o Contra-ataque vale depois de você ser alvo de um golpe corpo a corpo, acerte ou
  não; a classe é "Ladino", não "Ladrão"; o atordoado fica de cabeça para baixo; o pacote tem 5
  personagens, 2 ações e 1 item; só as capas de Warlord custam cristais; o código da sala tem letras
  e números; a "IA LLM" não avisava que precisa de chave.
- A aba Regras e o "Como jogar" citavam regras que o jogo não tem (a proteção do Medusan Lord, por
  exemplo). No "Como jogar", a parte "Regras avançadas" saiu inteira e aponta para a aba Regras, que
  já tem as notas sobre cartas antigas. O que só estava lá eram os tipos (Overlord, Dragon Lord…) e o
  Formato Aliança, que o jogo não tem.

**Encontrei e não mudei**

- Maestria: os prêmios desenhados na trilha não são entregues por nenhuma parte do código. Já era
  assim.
- Nos dois vídeos, o áudio é mais curto que a imagem (116 s de 135 s no primeiro, 263 s de 306 s no
  segundo). Não conferi a sincronia.
- "Ver as regras completas", no Tutorial, abre o nosso guia, não o livro oficial.

## 5. Força do computador (medido, sem mudança)

Em 1.200 partidas entre decks diferentes, já com o conserto do item anterior:

| Confronto | Vitórias |
|---|---|
| Normal contra Fácil | 49,8% (±2,8) |
| IA "aprendida" (hoje usada dentro do Avançado) contra Fácil | 62,4% (±2,7) |

Ou seja, o nível Normal está praticamente igual ao Fácil, e usar a IA aprendida nele já o deixaria
mais forte. Não mudei, porque a IA é o último item do plano.

## 6. Testes

- Regras: 6 suítes, 1.513 verificações, nenhuma falha.
- Telas: 27 testes passaram e 3 são pulados no celular (só valem no computador).
- Partidas automáticas entre computadores: 300 de 2 jogadores e 100 de 4, sem erro.
- Roteiros antigos de navegador (`tests/*.mjs`, 28 rodados): 12 passam; 6 não rodam neste ambiente
  (girar a janela, servidor de salas fora de alcance, áudios que não estão no repositório); 10 falham
  ou não terminam em 100 s, do mesmo jeito no código de antes das mudanças. Um desses (`deep`) passa
  com mais tempo.
- APK compilado no GitHub com sucesso.
- Não instalei o APK em um aparelho: confira o ícone, a abertura e o toque.

## 7. O que saiu e créditos

- Apaguei `public/demo-arena/`: eram ícones do Magic: The Gathering Arena, marcas de outra empresa.
- Ícones novos do game-icons.net (CC BY 3.0, autores citados no rodapé) e fonte Cinzel (licença OFL).
  Detalhes em [`creditos.md`](creditos.md).
- As duas imagens antigas de pacote continuam em `public/boosters/`, sem uso.

## 8. O que falta

- **Artes:** 4 estandartes (Guildas Mercenárias, Reinos Livres, Ramos Élficos e The Chosen), capas das
  estantes, mapa do Atlas e fundos da mesa. Selos de maestria, prêmios e molduras não foram revistos.
- **Depende de material seu:** prints do TFA (Jogar, montador, Pacotes, Perfil e mesa), para o
  acabamento; o PDF das regras oficiais; o banco das outras cartas (o TFA mostra 4.908, e o jogo tem
  663 mais 11 fichas).
- **Depende de servidor:** contas e salvar na nuvem, lista de partidas online, torneios, ligas,
  replays e o fórum da Taverna.
- **Depois:** as 6 estantes da Lore e a IA.
- **Campanha:** entra como um botão em Jogar quando você mandar o código.

## 9. Decisões com você

1. A carta DG09 se chama "Castle Lorath" (como na imagem) ou "Castle Loranth" (como nos dados)?
2. Servidor: o seu domínio (se aceitar Node) ou Supabase?
3. Gero os 4 estandartes que faltam?

## 10. O que consultei (só leitura)

- As páginas públicas do TFA, só o texto. As telas de jogo pedem conta e não foram vistas.
- Os seus repositórios `warfan` (vazio) e `Warfanwarlord`.
- O seu Google Drive: entre outros, `MD-RESPOSTA`, `MD-TECNICO`, `REL-CAMANHA-8-ITENS.md` e
  `PROGRESSO.md`. Não achei prints do TFA nem as regras. Nada foi alterado.

## 11. Histórico e arquivos

| Commit | O que fez |
|---|---|
| `49a905f` | corrige o computador preso numa ordem cancelada |
| `eda7418` | novo layout em formato de site |
| `365dccd`, `56ab574` | APK de teste no GitHub |
| `b45972a` | mesa inteira na tela do computador |
| `5b89290` | Jogar, Tutorial, regras numeradas, lista de deck e Grandes Casas |
| `d7c74a2` | Lore com páginas ligadas, artes novas, prévia da carta e capas |
| `f3fce06` | este relatório |
| `9dc6a56` | revisão de botões, janelas, partida e pacotes |

Até o `9dc6a56`, foram 105 arquivos alterados. Os principais:

- `src/ui/`: `site.ts` (páginas), `lore.ts`, `regras.ts`, `lista.ts`, `icones.ts` e `menus.ts`
  (navegação)
- `src/site.css` (visual novo) e `src/view/` (mesa)
- `tests/paginas.spec.ts` (testes de tela) e `.github/workflows/apk.yml` (APK)
- [`PLANO-TFA.md`](PLANO-TFA.md): o plano completo, tela por tela
