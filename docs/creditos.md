# Créditos do visual

Materiais de terceiros e artes que entraram no redesenho das telas (dezembro de 2026).

## Ícones

Desenhos do conjunto [game-icons.net](https://game-icons.net), licença
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). A licença pede o nome dos autores;
o rodapé do site cita os cinco.

| Autor | Ícones usados (`src/ui/icones.ts`) |
|---|---|
| Lorc (lorcblog.blogspot.com) | beer-stein, castle, cog, conversation, crossed-swords, crystal-ball, dragon-head, envelope, laurels, medal, mirror-mirror, poker-hand, quill-ink, sands-of-time, scroll-unfurled, spider-web, sun, sword-clash, tattered-banner, treasure-map, trophy |
| Delapouite (delapouite.com) | dungeon-gate, knight-banner, person, podium, rolling-dices, round-star, rule-book, shaking-hands, spell-book, teacher, two-coins |
| Sbed | help |
| Faithtoken | card-draw |
| Skoll | open-treasure-chest |

Só o traçado de cada ícone foi copiado, sem mudar o desenho; a cor vem do texto em volta.

As medalhas de facção e de classe das cartas pintadas (`scripts/cartas/gerar.mjs`, pelo pacote
`@iconify-json/game-icons`) usam: `orc-head` (Delapouite); `anvil`, `queen-crown`, `gears`,
`three-leaves`, `moon`, `third-eye`, `crossed-swords`, `cloak-dagger`, `holy-symbol` e
`pointy-hat` (Lorc).

## Fonte dos títulos

[Oxanium](https://github.com/sevmeyer/oxanium), licença SIL Open Font License 1.1, pelo pacote
`@fontsource/oxanium` (vai junto no `npm run build`, funciona sem internet). O texto das cartas
pintadas e a carta de amostra em `docs/amostra-tema/` usam a
[Alegreya](https://github.com/huertatipografica/Alegreya), mesma licença; a campanha também, pelo
pacote `@fontsource/alegreya`.

## Ilustrações

O emblema, a paisagem do início, as sete artes de facção, o fundo da mesa, o mapa da campanha e as
pinturas das cartas de Ártia foram geradas por IA de imagem para este projeto. As imagens dos livros
da campanha e as fontes em `arte-fonte/pinturas/campanha/` vieram da campanha que estava no Drive do
projeto. Detalhes em `artes.md`.

## O que é de outros

Warlord: Saga of the Storm, as cartas e os personagens são da Kingswood Games (as cartas antigas
trazem © AEG). O tema Ártia troca nome, artes e telas, e as primeiras cartas já têm arte e moldura
próprias, mas os nomes, as regras e as demais cartas ainda são de Warlord; o projeto é de fãs, sem
afiliação.

## O que saiu

Os ícones de `public/demo-arena/`, que vinham do Magic: The Gathering Arena, foram apagados.
