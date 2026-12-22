// Uma prova por tela nova: abre a página, faz o que ela promete e não pode haver erro no console.
import { expect, test as base } from '@playwright/test';
import type { Page } from '@playwright/test';

const test = base.extend<{ erros: string[] }>({
  erros: async ({ page }, use) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await use(erros);
    expect(erros).toEqual([]);
  },
});

test.beforeEach(async ({ page, isMobile }) => {
  // o celular joga deitado (em pé, a tela pede para girar)
  if (isMobile) await page.setViewportSize({ width: 844, height: 390 });
  // perfil já criado: sem a janela de boas-vindas por cima
  await page.addInitScript(() => {
    if (!localStorage.getItem('wl-profile')) localStorage.setItem('wl-profile', JSON.stringify({ name: 'Teste', claimed: ['boas-vindas'] }));
  });
});

const abrir = (page: Page, rota = '') => page.goto(`/#/${rota}`);
const perfil = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('wl-profile')!));

test('Início: menu e atalho para jogar', async ({ page, erros }) => {
  await abrir(page);
  await expect(page.locator('.topbar.site .tabs button')).toHaveCount(9);
  await page.click('.tabs [data-tab="play"]');
  await expect(page).toHaveURL(/#\/jogar$/);
});

test('Jogar: escolhas ficam salvas e a partida começa', async ({ page, erros }) => {
  await abrir(page, 'jogar');
  await page.click('[data-jdeck="nothrog"]');
  await page.click('[data-jlv="facil"]');
  await page.selectOption('.jg-opp', 'anoes');
  expect(await perfil(page)).toMatchObject({ deck: 'nothrog', aiLevel: 'facil', oppDeck: 'anoes' });
  await page.click('.jg-amigos [data-jjoin]'); // sem código: marca o campo
  await expect(page.locator('.jg-amigos .code')).toHaveClass(/bad/);
  await page.click('[data-jai]');
  await page.waitForFunction(() => (window as any).__wl.match?.e?.s.players.length === 2);
  await expect(page.locator('#menus')).not.toHaveClass(/\bon\b/);
});

test('Mesa: no computador começa com a mesa inteira', async ({ page, erros, isMobile }) => {
  test.skip(isMobile, 'no celular a câmera é fixa');
  await abrir(page);
  await page.evaluate(() => (window as any).__wl.start({ kind: 'ai', deck: 'anoes', oppDeck: 'nothrog', level: 'facil' }));
  await page.waitForFunction(() => (window as any).__wl.match?.table.units.size > 0);
  expect(await page.evaluate(() => (window as any).__wl.match.table.camCtl.tz)).toBe(1);
});

test('Tutorial: treino guiado e vídeos', async ({ page, erros }) => {
  await abrir(page, 'tutorial');
  await expect(page.locator('.tut-videos video')).toHaveCount(2);
  await page.click('.tut-treino [data-ev="train"]');
  await expect(page.locator('.coach h4')).toHaveText('Bem-vindo ao treino');
});

test('Regras: busca e link para uma regra', async ({ page, erros }) => {
  await abrir(page, 'regras/9.8');
  await expect(page.locator('#reg-9-8')).toHaveClass(/alvo/);
  await page.fill('.rq', '8.3');
  await expect(page.locator('.rl li:visible')).toHaveCount(1);
  await page.fill('.rq', 'zzzz');
  await expect(page.locator('.rvazio')).toBeVisible();
});

test('Cartas: contador e filtros', async ({ page, erros }) => {
  await abrir(page, 'cartas');
  const contador = page.locator('.fcount');
  await expect(contador).toHaveText(/\d+ cartas/);
  const todas = await contador.textContent();
  await page.click('[data-filter="dungeon"]');
  await expect(contador).not.toHaveText(todas!);
  await page.click('.fx-limpar');
  await expect(contador).toHaveText(todas!);
});

test('Decks: copiar a lista e importar de volta', async ({ page, erros }) => {
  await abrir(page, 'decks');
  await page.click('.deckbox[data-deckview="anoes"]');
  await page.click('[data-lista]');
  const lista = await page.inputValue('.mbox.lista textarea');
  expect(lista).toContain('Warlord: Memoriam [038]');
  await page.click('.mbox.lista .mclose');
  await page.click('[data-importar]');
  await page.fill('.mbox.lista textarea', lista.replace('# Forjas Anãs', '# Importado no teste'));
  await page.click('[data-ler]');
  await page.click('[data-save]');
  const meus = await page.evaluate(() => JSON.parse(localStorage.getItem('wl-decks')!));
  expect(meus).toHaveLength(1);
  expect(meus[0]).toMatchObject({ name: 'Importado no teste', warlord: '038' });
});

test('Lore: casas, estantes e filtro de facção', async ({ page, erros }) => {
  await abrir(page, 'lore');
  await expect(page.locator('.sec-casas h3')).toHaveCount(7);
  await page.click('[data-lore="casas"]');
  await expect(page.locator('.sec-casas h3').first()).toBeInViewport();
  await page.click('[data-lore^="fac:"] >> nth=0');
  await expect(page).toHaveURL(/#\/cartas$/);
});

test('Eventos e Taverna abrem pelo menu', async ({ page, erros }) => {
  await abrir(page);
  await page.click('.tabs [data-tab="events"]');
  await expect(page.locator('.screen.s-events')).toBeVisible();
  await page.click('.tabs [data-tab="inn"]');
  await expect(page.locator('.screen.s-inn')).toBeVisible();
});
