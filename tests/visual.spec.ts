import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';

type CanvasSample = {
  ok: boolean;
  reason: string;
  variance?: number;
  colorBuckets?: number;
};

async function sampleCanvas(page: import('@playwright/test').Page): Promise<CanvasSample> {
  const canvas = page.locator('#mesa');
  const box = await canvas.boundingBox();
  if (!box || box.width < 32 || box.height < 32) {
    return { ok: false, reason: 'canvas-too-small' };
  }

  const buffer = await canvas.screenshot();
  const png = PNG.sync.read(buffer);
  let min = 255;
  let max = 0;
  let alphaPixels = 0;
  const buckets = new Set<string>();
  const stride = Math.max(1, Math.floor((png.width * png.height) / 4096));

  for (let pixel = 0; pixel < png.width * png.height; pixel += stride) {
    const offset = pixel * 4;
    const r = png.data[offset];
    const g = png.data[offset + 1];
    const b = png.data[offset + 2];
    const a = png.data[offset + 3];
    min = Math.min(min, r, g, b);
    max = Math.max(max, r, g, b);
    if (a > 0) alphaPixels += 1;
    buckets.add(`${r >> 4},${g >> 4},${b >> 4},${a >> 6}`);
  }

  const variance = max - min;
  return {
    ok: alphaPixels > 256 && (variance > 8 || buckets.size > 3),
    reason: 'sampled',
    variance,
    colorBuckets: buckets.size,
  };
}

async function startAIGame(page: import('@playwright/test').Page): Promise<void> {
  // Use the exposed API to start an AI game directly
  // This bypasses the fragile UI navigation
  await page.evaluate(() => {
    const wl = (window as any).__wl;
    if (wl && wl.start) {
      // Use first available deck for both players
      const decks = Object.keys((window as any).CARDS || {}).filter(k => /^\d+$/.test(k));
      const deck = decks[0] || '006'; // fallback to Tancred
      wl.start({ kind: 'ai', deck, oppDeck: deck, level: 'facil' });
    }
  });

  // Wait for versus screen to complete and match to start
  await page.waitForFunction(() => document.body.classList.contains('playing'), { timeout: 20000 });

  // Wait for Three.js to render a few frames (table.time increments each frame in update())
  await page.waitForFunction(() => {
    const wl = (window as any).__wl;
    return wl?.match?.table?.time > 0.5; // ~30 frames at 60fps
  }, { timeout: 15000 });
}

test('renders a nonblank interactive game canvas', async ({ page }, testInfo) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto('/');
  await startAIGame(page);
  await expect(page.locator('#mesa')).toBeVisible();

  const sample = await sampleCanvas(page);
  expect(sample, JSON.stringify(sample)).toMatchObject({ ok: true });

  const screenshot = await page.screenshot({ fullPage: true });
  await testInfo.attach(`${testInfo.project.name}-game`, {
    body: screenshot,
    contentType: 'image/png',
  });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
