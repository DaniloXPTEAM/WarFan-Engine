// Monta as cartas pintadas de Ártia: texto e números vêm de src/engine/cards.ts, o recorte de cada
// ilustração vem de arte-fonte/manifesto.json e as pinturas ficam em arte-fonte/pinturas/.
//   node scripts/cartas/gerar.mjs                          todas as do manifesto
//   node scripts/cartas/gerar.mjs --apenas 047,299         só essas
//   node scripts/cartas/gerar.mjs --saida /tmp/teste       sem tocar em public/
// Grava public/{cartas,cartas/m,arte}/<id>.webp, por cima da imagem antiga da carta, e o resultado
// vai no git: o jogo e o APK não precisam rodar este script.
// Manifesto: { "<id>": { "p": "<pintura>", "c": [cx, cy, h], "a": [cx, cy, h], "f": "frase" } }, com centro
// e altura do recorte em fração da pintura; `c` é a janela da carta, `a` (opcional) o recorte largo dos
// retratos e `f` (opcional) a frase em itálico no pé da carta. `folga` (opcional) deixa o recorte passar do
// topo da pintura, para a cabeça não ficar atrás do nome. Vale para as cartas da campanha também.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { CARDS } from '../../src/engine/cards.ts';
import { registraCartasCampanha } from '../../src/campanha/cartas.ts';

// as cartas da campanha entram no banco em tempo de jogo; são fichas, mas sem o selo na carta
const antes = new Set(Object.keys(CARDS));
registraCartasCampanha();
const DA_CAMPANHA = new Set(Object.keys(CARDS).filter((id) => !antes.has(id)));

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const opcao = (nome) => {
  const i = args.indexOf(nome);
  return i >= 0 ? (args[i + 1] ?? '') : null;
};
const SAIDA = resolve(RAIZ, opcao('--saida') ?? 'public');

const manifesto = JSON.parse(readFileSync(join(RAIZ, 'arte-fonte/manifesto.json'), 'utf8'));
const icones = JSON.parse(readFileSync(join(RAIZ, 'node_modules/@iconify-json/game-icons/icons.json'), 'utf8')).icons;
const icone = (nome) => {
  if (!icones[nome]) throw new Error('ícone inexistente: ' + nome);
  return icones[nome].body;
};

const SIMBOLO_FACCAO = { nothrog: 'orc-head', forges: 'anvil', deverenian: 'queen-crown', mercenary: 'gears', freekingdoms: 'three-leaves', elves: 'moon', chosen: 'third-eye' };
const SIMBOLO_CLASSE = { fighter: 'crossed-swords', rogue: 'cloak-dagger', cleric: 'holy-symbol', wizard: 'pointy-hat' };

function especificacao(id) {
  const c = CARDS[id];
  const a = manifesto[id];
  if (!c) throw new Error(`carta inexistente: ${id}`);
  if (!a) throw new Error(`sem arte no manifesto: ${id} ${c.name}`);
  if (c.img) throw new Error(`${id} usa a imagem de ${c.img}: ponha ${c.img} no manifesto`);
  const outra = Object.entries(CARDS).find(([, x]) => x.img === id);
  if (outra) console.warn(`aviso: ${outra[0]} ${outra[1].name} também mostra a imagem de ${id} ${c.name}, com o nome dela impresso`);
  const classes = c.classes.filter((k) => k !== 'classless');
  const cor = c.faction ?? (c.type === 'item' ? 'item' : c.type === 'dungeon' ? 'dungeon' : (classes[0] ?? 'none'));
  return {
    spec: {
      id, nome: c.name, tipo: c.type, nivel: c.level, cr: c.cr, atk: c.atk, ac: c.ac, skill: c.skill, hp: c.hp, hpBonus: c.hpBonus,
      typeline: c.typeline, texto: c.text, warlord: c.warlord, unique: c.unique, epic: c.epic, token: c.token && !DA_CAMPANHA.has(id), cor, frase: a.f,
      arte: { img: `/arte-fonte/pinturas/${a.p}.webp`, c: a.c, a: a.a, folga: a.folga },
    },
    simbolos: {
      faccoes: [c.faction, c.faction2].filter(Boolean).map((k) => ({ k, corpo: icone(SIMBOLO_FACCAO[k]) })),
      classes: classes.filter((k, i) => classes.indexOf(k) === i).map((k) => ({ k, corpo: icone(SIMBOLO_CLASSE[k]) })),
    },
  };
}

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2' };

async function abrirPagina(navegador) {
  const pagina = await navegador.newPage();
  pagina.on('pageerror', (e) => console.error(e.message));
  await pagina.route('http://cartas.local/**', (rota) => {
    const caminho = resolve(RAIZ, '.' + decodeURIComponent(new URL(rota.request().url()).pathname));
    if (!caminho.startsWith(RAIZ + sep) || !existsSync(caminho)) return rota.fulfill({ status: 404, body: '' });
    return rota.fulfill({ body: readFileSync(caminho), contentType: TIPOS[extname(caminho)] ?? 'application/octet-stream' });
  });
  await pagina.goto('http://cartas.local/scripts/cartas/pagina.html');
  await pagina.waitForFunction(() => window.desenho);
  return pagina;
}

const webp = (url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');

const ids = opcao('--apenas')?.split(',') ?? Object.keys(manifesto);
const fila = ids.map((id) => ({ id, ...especificacao(id) }));
for (const d of ['cartas/m', 'arte']) mkdirSync(join(SAIDA, d), { recursive: true });
const navegador = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}).catch((e) => {
  throw new Error(`Não abriu o Chromium para desenhar as cartas. Rode "npx playwright install chromium".\n${e.message}`);
});
const pagina = await abrirPagina(navegador);
for (const { id, spec, simbolos } of fila) {
  const r = await pagina.evaluate(([s, sm]) => window.desenho.desenhar(s, sm), [spec, simbolos]).catch((e) => {
    throw new Error(`${id}: ${e.message}`);
  });
  writeFileSync(join(SAIDA, 'cartas', `${id}.webp`), webp(r.carta));
  writeFileSync(join(SAIDA, 'cartas/m', `${id}.webp`), webp(r.mini));
  writeFileSync(join(SAIDA, 'arte', `${id}.webp`), webp(r.arte));
}
await navegador.close();
console.log(`cartas: ${fila.length} geradas em ${SAIDA}`);
