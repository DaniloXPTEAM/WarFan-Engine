// Celular: entrada nova, botão Voltar, botão voltar do aparelho (adb) e tirar carta no montador.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const out = 'artifacts/voltar';
fs.mkdirSync(out, { recursive: true });
const adb = process.env.LOCALAPPDATA + '/Android/Sdk/platform-tools/adb.exe';
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const page = browser.contexts()[0].pages()[0];
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const isOpen = () => page.evaluate(() => !!document.querySelector('[data-k="modal"].on'));
await page.reload();
await wait(2500);
await page.evaluate(() => document.querySelectorAll('.modal.on').forEach((m) => m.classList.remove('on')));
await wait(300);
await shot('1-inicio');
// Coleção -> Voltar na tela
await page.click('[data-go="collection"]');
await wait(800);
await shot('2-colecao');
const r1 = await isOpen();
if (await page.$('.mback')) {
  await page.click('.mback');
  await wait(500);
}
console.log('Coleção abriu:', r1, '| fechou com Voltar:', !(await isOpen()));
// Regras -> botão voltar do celular
await page.click('[data-top="book"]');
await wait(700);
const r2 = await isOpen();
execFileSync(adb, ['shell', 'input', 'keyevent', '4']);
await wait(900);
console.log('Regras abriu:', r2, '| fechou com o voltar do celular:', !(await isOpen()), '| app continua aberto:', await page.evaluate(() => document.visibilityState));
// Montador: tirar uma carta
await page.click('[data-tab="decks"]');
await wait(700);
await page.click('[data-deckview="deveren"]');
await wait(700);
await page.click('[data-edit]');
await wait(900);
const before = await page.textContent('.bcount b');
await page.click('.brow button[data-sub]');
await wait(400);
const after = await page.textContent('.bcount b');
await shot('3-montador-tirou');
await page.click('.bcard .bplus:not([disabled])');
await wait(400);
const back = await page.textContent('.bcount b');
console.log(`Montador: ${before} cartas -> tirou uma: ${after} -> pôs uma: ${back}`);
execFileSync(adb, ['shell', 'input', 'keyevent', '4']);
await wait(800);
console.log('Montador fechou com o voltar do celular:', !(await isOpen()));
await page.click('[data-tab="home"]');
await wait(600);
console.log('erros:', errors.length ? errors : 'nenhum');
await browser.close();
