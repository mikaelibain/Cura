import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
try {
  for (const width of [320, 844, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: width === 844 ? 390 : 844 } });
    await page.goto(process.env.CURA_BASE_URL ?? 'http://127.0.0.1:4173/');
    await page.getByRole('heading', { name: 'This canvas is empty' }).waitFor();
    assert.equal(await page.locator('.empty-canvas-routes button').count(), 0);
    assert.equal(await page.locator('.visitor-preview-note').innerText().then(text => /double-click|open a product/i.test(text)), false);
    assert.equal(await page.locator('.canvas-toolbar').isVisible(), false);
    await page.getByRole('button', { name: 'Edit mode', exact: true }).click();
    await page.getByRole('button', { name: 'Paste or add a product' }).click();
    assert.ok(await page.getByRole('dialog').isVisible());
    console.log(width + 'px visitor empty state and creator transition passed');
    await page.close();
  }
} finally { await browser.close(); }
