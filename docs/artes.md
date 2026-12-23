# Artes do site

## Ártia (23/12/2026)

O tema Ártia substituiu as artes das telas. Os originais em alta ficam na pasta do projeto no
Google Drive (`Arte`); os arquivos do jogo são recortes deles:

| Original | Vira no jogo |
|---|---|
| `emblema.png` (IA) | `marca/logo.webp`, verso das cartas, ícone e abertura do Android |
| `heroi.png` (IA) | `ui/hero-inicio`, `ui/topo-jogar`, `ui/topo-lore`, slide do mundo |
| `faccao-{ferrugem,forjas,aurivale,sucata,lumeira,crepusculo}.png` (IA) | pacote, estandarte, retrato redondo e topos de página de cada facção |
| `faccao-voz.webp` (IA, pintura `voz`) | o mesmo para a Voz Enterrada |
| `mesa.webp` (IA, pintura `mesa`, escurecida) | `mesa/fundo.webp` |
| Recortes das facções | slides do início: "Como jogar" (Lumeira), "Regras" (Crepúsculo) e "4 jogadores" (Ferrugem, Forjas, Aurivale e Crepúsculo) |

## Cartas pintadas (23/12/2026)

As cartas de Ártia são montadas por código: a pintura em `arte-fonte/pinturas/`, o recorte em
`arte-fonte/manifesto.json` e o nome, os números e as regras de `src/engine/cards.ts`.

```
node scripts/cartas/gerar.mjs                  # todas as do manifesto
node scripts/cartas/gerar.mjs --apenas 047     # só uma
```

O resultado (`public/cartas/`, `public/cartas/m/` e `public/arte/`) vai no git, no lugar da imagem
antiga. Para pintar mais cartas: gerar uma cena larga (16:9) com duas ou três figuras bem separadas,
salvar em `arte-fonte/pinturas/`, acrescentar as cartas no manifesto e rodar o script.

Já pintadas: 85 das 663 cartas do jogo (77 das 386 que aparecem nos decks) e as 32 da campanha. Estão
completos os baralhos iniciais das Forjas e da Ferrugem (Nothrog) e todas as cartas que a campanha
pode mostrar: inimigos, loja, ferreiro, guilda, secundárias e as nove candidatas a Carta do Destino
(098, FEL15, X102, X130, X257, X259, X261, X262, X297). As candidatas e o Riding Horse (349) são
recortes de pinturas feitas para outras cartas, até ganharem a sua. Várias pinturas servem a mais de
uma carta.

Cada pedido terminava com `Masterpiece premium fantasy card-game key art, highly detailed painterly
digital illustration, dramatic lighting, rich color. No text, no letters, no logos, no frame, no
border.` e descrevia a cena:

| Pintura | Cena pedida |
|---|---|
| `forjas-conselho` | anciã anã estudiosa com um tomo de luz (centro), anão de vanguarda com escudo de runas, jovem inventora de óculos com mochila de peças |
| `forjas-furia` | anão bárbaro arrombando um portão, berserker de moicano com guaxinins, espírito anão de energia violeta |
| `forjas-estrada` | caravana de suprimentos, anão erguendo uma engrenagem, cavalo de guerra com armadura |
| `forjas-luz` | guerreiro ajoelhado num facho de luz, sacerdotisa com raios, anã descansando |
| `forjas-reliquias` | escudo de runas, cajado com crânio de chifres, elmo dourado, cajado de cristal, caneca de cerveja |
| `voz` | princesa profetisa diante de uma máquina em forma de olho no deserto violeta |
| `batedores` | arqueira, caçador com besta e rastreador com lente antiga (para a campanha) |
| `mesa` | tampo de pedra antiga com anéis gravados e trilhas de luz, sem objetos |
| `mapa` | o mapa da campanha repintado, mantendo a posição de cada lugar |
| `forjas-oficina` | ferreiro na bigorna, engenheira com uma engrenagem de luz e bardo com alaúde |
| `ferrugem-lideres` | xamã orc com fogo violeta, chefe de armadura e goblin com luneta |
| `ferrugem-gigantes` | ogro erguendo uma pedra, rinoceronte de guerra e arqueiro orc |
| `ferrugem-bando` | goblin com cajado de cristal, orc de espada e escudo, goblin com dois machados |
| `ferrugem-montarias` | cavalo negro, grifo com armadura e alabarda cravada no chão |
| `ferrugem-taticas` | três quadros: mãos num punhal, bando avançando, demônio contra espadachim |
| `ferrugem-golpes` | orc de machado e escudo, mago encapuzado num círculo de luz e jovem em investida |
| `campanha-companheiros` | arqueira, rastreador de espada e escudo e caçador com lança |
| `campanha-chefes` | elfo de manto, pirata com um raio na mão e orquisa de duas lâminas |
| `campanha-tropas` | autômato com martelo, guardiã de manto azul e jovem mago com um dragão de névoa |
| `aldeia-vigias` | noviça cantora com lanterna, vigia com corneta de escuta e jovem metade loba |
| `matilha` | lobisomem bárbaro, anciã loba e caçador lobo agachado |
| `videntes` | tático com um mapa de luz, vidente vendada com um orbe e bufão de fogo |
| `contratados` | cavaleira com lança e escudo, atiradora de besta e engenheiro de relíquias |
| `ilusionistas` | ilusionista com duas cópias, ilusionista de fitas violeta e velho com um espelho |
| `corvo` | moça com um corvo, bruxa verde e um ser de vidro e estrelas |
| `automato` | autômato da guilda, torre de arqueiros e exilado na estrada |
| `equipamentos` | adaga, porrete com bobina de cobre e cota de escamas numa oficina |
| `reliquias-vau` | diário com um selo violeta e anel de pedra azul nas ruínas do vau |

`equipamentos-adaga` é o trecho da adaga de `equipamentos`, com o fundo completado nas laterais.

Em `arte-fonte/pinturas/campanha/` ficam as artes que vieram com a campanha (do projeto no Drive):
Joana, Silas, o capanga, a faca de trabalho, as sucatas, a viajante e Elvira.

`faccao-ferrugem`, `faccao-crepusculo`, `faccao-forjas` e `faccao-sucata` são as artes de facção,
reaproveitadas nas cartas.

O texto abaixo é o histórico da leva anterior (tema Warlord); várias dessas artes já foram trocadas.

Ilustrações geradas por IA de imagem em 22/12/2026. Para uma leva nova sair no mesmo estilo,
use `public/ui/hero-inicio.webp` como imagem de referência e comece o pedido pelo texto comum.

> Para as artes da primeira leva (a tabela abaixo) o texto exato de cada geração não ficou
> guardado: as linhas descrevem a cena a partir da imagem pronta. Os pedidos das levas seguintes
> estão copiados por inteiro mais adiante.

## Texto comum

```
Painterly fantasy illustration in the style of a classic trading card game, rich brushwork,
cinematic light at dusk. Palette of deep indigo blue, warm gold and crimson. Candlelight and
stone where indoors. No text, no letters, no logos, no watermark, no UI elements.
Wide banner composition with darker edges and a calm lower area for a page title.
```

## Cenas

| Arquivo | Onde aparece | Cena |
|---|---|---|
| `hero-inicio.webp` (1920×1080) | Início e Conta | dois grupos de guerreiros em penhascos opostos (cavaleiro, rei, anão; elfa, orc), estandartes, raios e o sol se pondo no vale |
| `topo-decks.webp` (1584×672) | Decks | mão de armadura pondo uma carta sobre um mapa de guerra, miniaturas, velas, punhal e selos de cera |
| `topo-cartas.webp` (1376×768) | Cartas | mesa numa torre de pedra: leque de cartas, dado de 20 lados, pergaminho e duas velas diante da janela |
| `topo-pacotes.webp` (1376×768) | Pacotes e Loja | baú aberto com pacotes lacrados, moedas e pedras numa cripta |
| `topo-eventos.webp` (1376×768) | Eventos | arena de torneio lotada, estandartes, dois cavaleiros e uma taça em primeiro plano |
| `topo-taverna.webp` (1376×768) | Taverna | anão, halfling e encapuzado jogando cartas ao lado da lareira |
| `topo-regras.webp` (1376×768) | Regras | grande livro aberto e iluminado sobre a mesa, velas, espada e dado |
| `topo-lore.webp` (1376×768) | Lore | biblioteca gótica com mapa aberto, astrolábio e velas |

Todas em WebP, qualidade 80.

## Logo, pacotes, estandartes e cartas (segunda leva)

| Arquivo | Onde aparece | Como foi feito |
|---|---|---|
| `marca/logo.webp` (512×512, fundo transparente) | barra do topo, Início, ícone da aba, ícone e tela de abertura do app Android | gerado (2ª de duas opções), fundo branco recortado |
| `ui/pacote-<facção>.webp` (600×1000), sete | Pacotes, Loja e abertura | Forjas gerada (1ª de duas opções); as outras seis a partir dela |
| `ui/estandarte-{nothrog,forges,deverenian}.webp` (1600×900) | Lore: quadro da facção e cabeçalho das páginas dela | gerados |
| `ui/verso.webp`, `ui/protetor-{tempestade,forja}.webp` (744×1039) | verso das cartas na mesa e na abertura; Loja | montados com o logo e recortes dos estandartes, sem geração |
| `ui/topo-jogar.webp` (1600×900) | Jogar | duelo montado com as artes dos pacotes Nothrog e Reinos Livres, sem geração |

A facção é `nothrog`, `forges`, `deverenian`, `mercenary`, `freekingdoms`, `elves` ou `chosen`.

### Logo

```
Logo emblem (crest only, no lettering) for a fantasy card battle game about warlords and their armies. One bold heraldic crest: a horned warlord helm over a shield, two crossed swords behind it, and a single golden storm lightning bolt on the shield. Colors: deep indigo blue, crimson and warm gold, with a strong dark outline around the whole emblem. Compact, symmetrical, simple shapes and a clear silhouette that still reads when shrunk to 32 pixels. Painterly metallic finish. Centered on a plain pure white background with generous margin, nothing else in the image. No text, no letters, no numbers, no watermark.
```

### Pacote das Forjas (o modelo dos outros)

```
Flat printed front artwork of a trading card booster pack for a fantasy card game, tall vertical 3:5 composition, seen perfectly straight on and filling the whole image edge to edge (this is the artwork itself, not a photo or 3D render of a package, no background around it). Theme: the Dwarven Forges. A proud veteran dwarf warrior with a long braided beard and rune-etched armor holds a heavy forge hammer, with glowing furnaces and anvils behind; warm amber and bronze against deep indigo shadows. Ornamental golden frame details at the very top and bottom. The dwarf's face and hammer sit in the upper two thirds; the lower third is calmer and darker so a name ribbon can be placed over it. Painterly classic fantasy card game illustration, rich brushwork, cinematic light. No text, no letters, no numbers, no logos, no watermark.
```

### Os outros seis pacotes

Imagem de referência: a arte das Forjas cortada em 3:5 (só o texto, sem a referência, saiu quadrada).

```
Same vertical booster pack front design as the reference image: keep its golden ornamental frame (top corners, the pointed divider below the character, the bottom arches), its painterly brushwork, its tall format and the calm darker lower area. Replace only the character and the upper background. New character, centered with margin on both sides: {PERSONAGEM}. Upper part in {CORES}; lower area in {BASE}. No text, no letters, no numbers, no logos.
```

| Facção | PERSONAGEM | CORES | BASE |
|---|---|---|---|
| nothrog | a fierce horned orc warlord of a savage legion, tusks, scarred green-grey skin, spiked dark iron armor, gripping a huge jagged battle axe, with red war fires and a smoke-filled sky behind | blazing red and orange | deep dark red |
| deverenian | a stern human knight-inquisitor of an empire, crimson and gold plate armor, red cloak, holding a raised longsword, with a tall stone tower struck by lightning behind | crimson and storm light | deep wine red |
| mercenary | a cunning mercenary guild captain, a woman with a confident half smile, leather coat with a blue hooded cloak, two curved daggers, a few flying gold coins, with a harbor city at night and ship masts behind | moonlit blue with warm lantern light | deep navy blue |
| freekingdoms | a brave young human warrior woman with braided auburn hair, silver armor over a green tabard, holding a shining sword, with a large grey werewolf ally at her shoulder and a golden dawn over forested hills behind | golden orange and leaf green | deep forest green |
| elves | an elegant dark elf necromancer with long white hair and pointed ears, black and silver robes, raising a skull glowing with pale green light, with a misty ancient forest and ghostly spirits behind | pale silver and eerie green | deep violet black |
| chosen | a mysterious desert priestess-dancer of a secret chosen order, purple and gold silks, gold circlet, hands weaving glowing violet magic runes, with sandstone temples under a purple twilight sky behind | violet and gold | deep purple |

O de The Chosen saiu com letras no círculo de magia ("magic runes") e passou por uma correção:

```
Edit only the glowing magic circle in the woman's hands: replace every letter-like symbol with smooth abstract swirls and ribbons of violet light, with no letters, no runes, no characters of any alphabet. Keep everything else exactly as it is.
```

### Estandartes

```
Painterly fantasy illustration in the style of a classic trading card game, rich brushwork, {LUZ}, {PALETA} palette. Wide 16:9 banner: {CENA}. Darker edges and a calm lower area for a page title. No text, no letters, no logos, no watermark.
```

`LUZ` é `cinematic light at dusk` e `PALETA` é `deep indigo, warm gold and crimson`, salvo onde a tabela diz outra coisa.

| Facção | CENA | Situação |
|---|---|---|
| nothrog | the war standard of a savage orc legion, a tattered red-orange banner bearing a black crescent with a single eye, planted on a scorched ridge, horned orc warriors with axes gathered around war fires, a dark volcanic horizon | feito |
| forges (`LUZ`: cinematic light) | the great standard of the dwarven forges, a bronze and brown banner bearing a black war hammer, hanging in a vast underground forge hall, dwarf smiths and armored dwarves, rivers of molten metal and glowing anvils | feito |
| deverenian | the standard of a proud human empire, a long crimson banner bearing a black stone tower struck by a golden lightning bolt, before a cathedral city with tall spires, ranks of red-armored knights and a high priest, storm clouds gathering | feito |
| mercenary | the standard of the mercenary guilds, a blue banner bearing two crossed black swords, hanging over a busy harbor tavern square at night, a mixed company of sellswords, a masked mage, a half-orc and an archer counting coins by lantern light, ship masts behind | falta |
| freekingdoms (`LUZ`: cinematic light at golden hour; `PALETA`: deep indigo, warm gold and green) | the standard of the free kingdoms, a golden-orange banner bearing a black crown, raised on a green hill, human knights on horseback and a pack of great wolves and lycanthrope allies, white stone castles and forests in the valley | falta |
| elves (`LUZ`: cool moonlight; `PALETA`: deep indigo, pale silver and eerie green) | the standard of the elven branches, a white banner bearing a black horned skull, in an ancient moonlit forest with elven ruins, elven archers, druids and a necromancer with pale green spirit lights | falta |
| chosen (`LUZ`: twilight; `PALETA`: deep purple, indigo and gold) | the standard of a secret chosen order, a long purple banner bearing a black symbol shaped like a tall pointed arch with a standing figure inside, in a sandstone desert temple, hooded disciples, bards and dancers around braziers with violet fire | falta |

## Ainda sem arte própria

- **Estandartes** de Guildas Mercenárias, Reinos Livres, Ramos Élficos e The Chosen: por enquanto
  aparece a arte do pacote da facção. Ao gerar, grave em `public/ui/estandarte-<facção>.webp` e
  acrescente a facção em `COM_ESTANDARTE` (`src/ui/lore.ts`).
- **Capas das estantes da Lore:** usam ilustrações das cartas.
- **Mapa do Atlas** (ilustrativo, não oficial).
- **Cartas:** fora as pintadas acima, o jogo ainda usa as imagens antigas.
