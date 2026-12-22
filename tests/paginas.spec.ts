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

test('Mesa: no computador, o mouse sobre uma carta mostra a carta grande', async ({ page, erros, isMobile }) => {
  test.skip(isMobile, 'no celular se segura a carta');
  await page.addInitScript(() => localStorage.setItem('wl-profile', JSON.stringify({ name: 'Teste', claimed: ['boas-vindas'], sleeve: 'protetor-forja' })));
  await abrir(page);
  await page.evaluate(() => (window as any).__wl.start({ kind: 'ai', deck: 'anoes', oppDeck: 'nothrog', level: 'facil' }));
  await page.waitForFunction(() => (window as any).__wl.match?.table.units.size > 0);
  // a capa vale só para as suas cartas
  expect(
    await page.evaluate(() => {
      const t = (window as any).__wl.match.table;
      const cartas = [...t.units.values()];
      const verso = (meu: boolean) => cartas.find((o: any) => (o.owner === t.me) === meu).back.material.map;
      return verso(true) === verso(false);
    }),
  ).toBe(false);
  await expect(async () => {
    const p = await page.evaluate(() => {
      const t = (window as any).__wl.match.table;
      return t.toScreen([...t.units.values()].find((o: any) => o.owner === t.me).pos);
    });
    await page.mouse.move(p.x - 2, p.y);
    await page.mouse.move(p.x, p.y);
    await expect(page.locator('.peek.on img')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 30_000 });
  await page.mouse.down();
  await expect(page.locator('.peek')).not.toHaveClass(/\bon\b/);
  await page.mouse.up();
});

test('Mesa: no computador, o botão grande não sai da tela', async ({ page, erros, isMobile }) => {
  test.skip(isMobile, 'no celular o botão tem outra posição');
  await abrir(page);
  await page.evaluate(() => (window as any).__wl.start({ kind: 'ai', deck: 'anoes', oppDeck: 'nothrog', level: 'facil' }));
  await page.waitForFunction(() => (window as any).__wl.match?.table.units.size > 0);
  // o texto mais comprido do botão, medido na hora (a partida pode trocar o texto logo depois)
  const sobra = await page.locator('[data-k="big"]').evaluate((b) => {
    b.textContent = 'Vez do computador';
    return b.getBoundingClientRect().right - window.innerWidth;
  });
  expect(sobra).toBeLessThanOrEqual(0);
});

test('Mesa: nas opções, "Voltar ao jogo" fica à vista', async ({ page, erros }) => {
  await abrir(page);
  await page.evaluate(() => (window as any).__wl.start({ kind: 'ai', deck: 'anoes', oppDeck: 'nothrog', level: 'facil' }));
  await page.waitForFunction(() => (window as any).__wl.match?.table.units.size > 0);
  await page.click('[data-k="gear"]');
  await expect(page.locator('.sheet.on .close')).toBeInViewport({ ratio: 1 });
  await page.click('.sheet.on .close');
  await expect(page.locator('.sheet')).not.toHaveClass(/\bon\b/);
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
  await page.click('.tabs [data-tab="lore"]');
  await page.click('.fac[data-pag="faccao/nothrog"]');
  await page.click('[data-lore="fac:nothrog"]');
  await expect(page).toHaveURL(/#\/cartas$/);
});

test('Lore: páginas ligadas, Voltar e busca de personagem', async ({ page, erros }) => {
  await abrir(page, 'lore');
  await page.click('.fac[data-pag="faccao/freekingdoms"]');
  await page.click('.wls .wl[data-pag="personagem/075"]');
  await expect(page.locator('.pg-head h1')).toHaveText('Annetta Yscar');
  await expect(page.locator('.wl[data-pag="personagem/X295"]')).toBeVisible(); // a outra Annetta
  await page.click('[data-pag="casa/yscar"]');
  await expect(page).toHaveURL(/#\/lore\/casa\/yscar$/);
  await page.goBack();
  await expect(page.locator('.pg-head h1')).toHaveText('Annetta Yscar');
  // o Voltar do celular sobe uma página de cada vez, sem cair no Início
  expect(await page.evaluate(() => (window as any).__wlBack())).toBe(true);
  await expect(page.locator('.pg-head h1')).toHaveText('Reinos Livres');
  await page.click('.tabs [data-tab="lore"]');
  await expect(page.locator('.pg-head h1')).toHaveText('As Accordlands');

  await abrir(page, 'lore/personagens');
  await page.fill('.lq', 'annetta');
  await expect(page.locator('.gente .wl:visible')).toHaveCount(2);
  await abrir(page, 'lore/lugar/DG09');
  await expect(page.locator('.pg-head h1')).toHaveText('Castle Loranth');
});

test('Loja: capa de carta própria', async ({ page, erros }) => {
  await abrir(page, 'loja');
  await page.click('[data-sleeve="protetor-forja"]');
  expect(await perfil(page)).toMatchObject({ sleeve: 'protetor-forja' });
  await expect(page.locator('[data-sleeve="none"]')).toBeVisible();
});

test('Eventos e Taverna abrem pelo menu', async ({ page, erros }) => {
  await abrir(page);
  await page.click('.tabs [data-tab="events"]');
  await expect(page.locator('.screen.s-events')).toBeVisible();
  await page.click('.tabs [data-tab="inn"]');
  await expect(page.locator('.screen.s-inn')).toBeVisible();
});
