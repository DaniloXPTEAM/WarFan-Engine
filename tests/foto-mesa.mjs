// Celular: começa uma partida contra o computador e fotografa a mesa pela tela do aparelho (adb screencap).
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const adb = process.env.LOCALAPPDATA + '/Android/Sdk/platform-tools/adb.exe';
const out = process.argv[2] ?? 'artifacts/ampliar/00-mesa.png';
const b = await chromium.connectOverCDP('http://127.0.0.1:9333');
const p = b.contexts()[0].pages()[0];
await p.evaluate(() => window.__wl.start({ kind: 'ai', deck: 'deveren', oppDeck: 'nothrog', level: 'normal' }));
await p.waitForFunction(() => window.__wl.match.pending?.req?.kind === 'order', null, { timeout: 60000 });
await p.waitForTimeout(1500);
fs.writeFileSync(out, execFileSync(adb, ['exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
await b.close();
