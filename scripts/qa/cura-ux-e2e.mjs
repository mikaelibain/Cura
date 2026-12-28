import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const baseURL = process.env.CURA_BASE_URL ?? 'http://127.0.0.1:4173/';
const outputDir = resolve(process.env.CURA_UX_OUTPUT ?? 'artifacts/ux-e2e');
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const viewports = [
  { name: 'foldable-portrait', width: 280, height: 653, touch: true },
  { name: 'small-phone-portrait', width: 320, height: 568, touch: true },
  { name: 'phone-portrait', width: 390, height: 844, touch: true },
  { name: 'large-phone-portrait', width: 430, height: 932, touch: true },
  { name: 'narrow-desktop-window', width: 500, height: 930, touch: false },
  { name: 'phone-landscape', width: 844, height: 390, touch: true },
  { name: 'small-tablet-portrait', width: 768, height: 1024, touch: true },
  { name: 'tablet-portrait', width: 820, height: 1180, touch: true },
  { name: 'tablet-landscape', width: 1024, height: 768, touch: true },
  { name: 'short-laptop', width: 1280, height: 650, touch: false },
  { name: 'laptop', width: 1440, height: 900, touch: false },
  { name: 'desktop', width: 1920, height: 1080, touch: false },
  { name: 'large-desktop', width: 2560, height: 1440, touch: false },
];

const results = [];
const actionInventory = new Map();
const consoleErrors = [];
await mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  ...(executablePath ? { executablePath } : {}),
});

const record = (area, check, status, detail = '', device = '') => {
  results.push({ area, check, status, detail, device });
  if (status === 'FAIL') console.error(device, check, detail);
};

const safe = async (area, check, device, fn) => {
  try {
    const detail = await fn();
    record(area, check, 'PASS', detail ?? '', device);
  } catch (error) {
    record(area, check, 'FAIL', String(error?.message ?? error).replace(/\s+/g, ' ').slice(0, 1200), device);
  }
};

async function pageFor(device, storage = null) {
  const context = await browser.newContext({
    viewport: { width: device.width, height: device.height },
    hasTouch: device.touch,
    isMobile: device.touch && device.width <= 430,
    deviceScaleFactor: device.width >= 1920 ? 2 : 1,
    colorScheme: 'light',
    reducedMotion: 'no-preference',
  });
  if (storage) await context.addInitScript(({ key, value }) => localStorage.setItem(key, value), storage);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  await page.route('**/api/exchange-rates', route => route.fulfill({ json: { base: 'USD', rates: { USD: 1, CAD: 1.35 } } }));
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push({ device: device.name, text: message.text(), url: message.location().url }); });
  page.on('pageerror', error => consoleErrors.push({ device: device.name, text: error.message }));
  await page.goto(baseURL, { waitUntil: 'domcontentloaded' });
  const edit = page.getByRole('button', { name: 'Edit mode', exact: true });
  if (await edit.isVisible()) await edit.click();
  return { context, page };
}

async function screenshot(page, name) {
  await page.screenshot({ path: resolve(outputDir, `${name}.png`), fullPage: false, animations: 'disabled' });
}

function visible(locator) {
  return locator.filter({ visible: true });
}

async function inventory(page, state, device) {
  const controls = await page.locator('button, a[href], input, select, textarea, summary, [role="button"]').evaluateAll(nodes => nodes
    .filter(node => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
    })
    .map(node => ({
      role: node.getAttribute('role') || node.tagName.toLowerCase(),
      name: node.getAttribute('aria-label') || node.getAttribute('title') || node.textContent?.trim().replace(/\s+/g, ' ').slice(0, 90) || node.getAttribute('name') || '',
      disabled: Boolean(node.disabled || node.getAttribute('aria-disabled') === 'true'),
    })));
  actionInventory.set(`${device}:${state}`, controls);
}

async function geometry(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const shown = element => {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
    };
    const controls = [...document.querySelectorAll('button,a[href],input,select,textarea,summary,[role="button"]')].filter(shown);
    const surfaces = [...document.querySelectorAll('[role="dialog"],[role="alertdialog"],.workspace-menu,.inspector,.template-gallery,.saved-collections-panel,.closet-drawer,.share-link-toast,.canvas-toolbar')].filter(shown);
    const rect = element => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom }; };
    return {
      viewport: [vw, vh],
      bodyOverflowX: document.documentElement.scrollWidth > vw + 1,
      controlsUnder24: controls.filter(element => { const r = element.getBoundingClientRect(); return r.width < 24 || r.height < 24; }).map(element => ({ name: element.getAttribute('aria-label') || element.textContent?.trim().slice(0, 50), rect: rect(element) })),
      touchTargetsUnder44: controls.filter(element => matchMedia('(pointer: coarse)').matches && (() => { const r = element.getBoundingClientRect(); return r.width < 44 || r.height < 44; })()).map(element => ({ name: element.getAttribute('aria-label') || element.textContent?.trim().slice(0, 50), rect: rect(element) })),
      clippedSurfaces: surfaces.filter(element => { const r = element.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1; }).map(element => ({ name: element.getAttribute('aria-label') || element.className || element.getAttribute('role'), rect: rect(element) })),
      tinyText: [...document.querySelectorAll('body *')].filter(element => shown(element) && element.children.length === 0 && element.textContent?.trim() && parseFloat(getComputedStyle(element).fontSize) < 12).map(element => ({ text: element.textContent.trim().slice(0, 60), px: parseFloat(getComputedStyle(element).fontSize) })).slice(0, 60),
      layoutState: document.querySelector('.app-shell')?.getAttribute('data-layout-state') ?? null,
    };
  });
}

async function auditAxe(page, state, device) {
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const serious = audit.violations.filter(item => item.impact === 'serious' || item.impact === 'critical');
  record('Accessibility', `${state} axe scan`, serious.length ? 'FAIL' : audit.violations.length ? 'WARN' : 'PASS', JSON.stringify(audit.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => ({ target: node.target, reason: node.failureSummary })) }))), device);
}

async function runResponsiveShell(device) {
  const { context, page } = await pageFor(device);
  await safe('Responsive shell', 'viewport geometry and control reachability', device.name, async () => {
    const data = await geometry(page);
    assert.equal(data.bodyOverflowX, false, `body horizontal overflow: ${JSON.stringify(data)}`);
    assert.equal(data.controlsUnder24.length, 0, `controls below WCAG minimum: ${JSON.stringify(data.controlsUnder24)}`);
    assert.equal(data.clippedSurfaces.length, 0, `clipped surfaces: ${JSON.stringify(data.clippedSurfaces)}`);
    assert.equal(data.touchTargetsUnder44.length, 0, JSON.stringify(data.touchTargetsUnder44));
    assert.equal(data.tinyText.length, 0, JSON.stringify(data.tinyText));
    return JSON.stringify(data);
  });
  await safe('Responsive shell', 'all four workspace actions visible without opening a menu', device.name, async () => {
    const nav = page.getByRole('navigation', { name: 'Canvas and workspace actions' });
    const names = [/^New board$/, /^Share$/, /^My Purchases/, /^Saved Collections/];
    for (const name of names) {
      const control = nav.getByRole('button', { name });
      assert.ok(await control.isVisible(), `Hidden control: ${name}`);
      const box = await control.boundingBox();
      assert.ok(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= device.width + 1 && box.y + box.height < device.height,
        `${name} outside viewport: ${JSON.stringify(box)}`);
      assert.ok(box.height >= 44 - 1, `Touch target height for ${name}: ${box.height}`);
    }
    assert.equal(await nav.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true, 'Navigation horizontally overflows');
    if (device.name === 'narrow-desktop-window' || device.name === 'phone-portrait') {
      const boxes = await Promise.all(names.map(name => nav.getByRole('button', { name }).boundingBox()));
      assert.ok(boxes.every(box => Math.abs(box.y - boxes[0].y) <= 1), 'Expected four actions in one row');
    }
    return 'All four direct actions fit in the header';
  });
  await safe('Default canvas', 'first-use routes and visual hierarchy', device.name, async () => {
    const starter = page.locator('.empty-canvas-start');
    await starter.waitFor({ state: 'visible' });
    const routes = await starter.getByRole('button').allTextContents();
    assert.deepEqual(routes.map(text => text.trim()), ['Paste or add a product', 'Use a template', 'New board']);
    const buttons = starter.getByRole('button');
    for (const button of await buttons.all()) await button.click({ trial: true });
    const images = starter.locator('figure img');
    assert.equal(await images.count(), 4);
    await images.evaluateAll(nodes => Promise.all(nodes.map(image => image.decode())));
    assert.equal(await page.locator('.canvas-toolbar').isVisible(), false);
    assert.equal(await page.locator('.canvas-horizontal-scroll').isVisible(), false);
    await buttons.first().focus();
    for (const next of [1, 2]) {
      await page.keyboard.press('Tab');
      assert.ok(await buttons.nth(next).evaluate(button => button === document.activeElement));
    }
    return routes.join(' | ');
  });
  await inventory(page, 'empty-canvas', device.name);
  await auditAxe(page, 'empty canvas', device.name);
  await screenshot(page, `${device.name}--empty-canvas`);
  await context.close();
}

async function runNavigationJourney(device) {
  const { context, page } = await pageFor(device);
  await page.getByRole('button', { name: 'Use a template' }).click();
  const picker = page.getByRole('dialog', { name: 'Choose a canvas template' });
  await picker.waitFor();
  const firstPreview = picker.getByRole('button', { name: /Preview Capsule Wardrobe,/ });
  await firstPreview.click();
  await picker.getByRole('button', { name: /Use (this )?template/ }).click();
  await page.locator('.outfit-frame').first().waitFor();
  await safe('Canvas navigation', 'wheel pans without changing zoom', device.name, async () => {
    const before = await page.locator('.world').evaluate(element => getComputedStyle(element).transform);
    await page.locator('.board').hover();
    await page.mouse.wheel(0, 240);
    await page.waitForFunction(initial => getComputedStyle(document.querySelector('.world')).transform !== initial, before);
    const after = await page.locator('.world').evaluate(element => getComputedStyle(element).transform);
    const parse = value => {
      const match = value.match(/^matrix\(([^)]+)\)$/);
      assert.ok(match, `expected a 2D transform matrix, received ${value}`);
      const [a, b, c, d, e, f] = match[1].split(',').map(Number);
      return { a, b, c, d, e, f };
    };
    const a = parse(before); const b = parse(after);
    assert.equal(a.a, b.a);
    assert.notEqual(a.f, b.f);
    return `${before} -> ${after}`;
  });
  await safe('Canvas navigation', 'direct zoom controls reset fit and overview', device.name, async () => {
    const level = page.locator('.zoom-level-button');
    const start = await level.innerText();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    const zoomed = await level.innerText();
    await level.click();
    assert.equal(await level.innerText(), '100%');
    await page.getByRole('button', { name: 'Show all canvas content' }).click();
    const all = await level.innerText();
    await page.getByRole('button', { name: 'Fit current board' }).click();
    const fit = await level.innerText();
    assert.notEqual(start, zoomed);
    assert.equal(await page.locator('.outfit-frame').count(), 5);
    assert.ok(parseInt(fit, 10) > parseInt(all, 10), JSON.stringify({ all, fit }));
    const frames = await page.locator('.outfit-frame').evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().toJSON()));
    assert.ok(frames.some(r => r.left >= -1 && r.right <= device.width + 1 && r.top >= -1 && r.bottom <= device.height + 1), JSON.stringify(frames));
    return JSON.stringify({ start, zoomed, all, fit });
  });
  await safe('Canvas navigation', 'Move mode drags canvas without moving objects', device.name, async () => {
    await page.getByRole('button', { name: 'Move canvas' }).click();
    const world = page.locator('.world');
    const before = await world.getAttribute('style');
    const board = await page.locator('.board').boundingBox();
    assert.ok(board);
    const objects = page.locator('.outfit-frame, .sticker, .board-element');
    const positions = () => objects.evaluateAll(nodes => nodes.map(el => [el.style.left, el.style.top]));
    const originalPositions = await positions();
    const x = board.x + board.width / 2;
    const y = board.y + board.height / 2;
    if (device.touch) {
      const session = await context.newCDPSession(page);
      try {
        const send = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
        await send('touchStart', [{ x, y }]);
        for (let step = 1; step <= 5; step++) await send('touchMove', [{ x: x + step * 18, y: y + step * 9 }]);
        await send('touchEnd', []);
      } finally { await session.detach(); }
    } else {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 90, y + 45, { steps: 5 });
      await page.mouse.up();
    }
    assert.deepEqual(await positions(), originalPositions);
    await page.waitForFunction(previous => document.querySelector('.world').getAttribute('style') !== previous, before);
    const after = await world.getAttribute('style');
    assert.notEqual(before, after);
    await page.getByRole('button', { name: 'Stop moving canvas' }).click();
    return 'world transform changed while canvas navigation mode was active';
  });
  await inventory(page, 'template-canvas', device.name);
  await auditAxe(page, 'populated template canvas', device.name);
  await screenshot(page, `${device.name}--navigation`);
  await context.close();
}

async function runCreationJourney(device) {
  const { context, page } = await pageFor(device);
  await page.route('**/api/extract-product', route => {
    if (route.request().postDataJSON()?.url !== 'https://example.com/cura-ux-test') return route.continue();
    return route.fulfill({ json: { title: 'UX test product', price: '12', currency: 'CAD', resolutionStatus: 'PARTIAL' } });
  });
  await safe('Product creation', 'empty validation is associated and announced', device.name, async () => {
    await page.getByRole('button', { name: 'Paste or add a product' }).click();
    await page.locator('.add-product-modal .submit-button').click();
    const field = page.locator('.primary-link-field input');
    assert.equal(await field.getAttribute('aria-describedby'), 'add-url-error');
    assert.ok(await page.locator('#add-url-error').isVisible());
    return await page.locator('#add-url-error').innerText();
  });
  await page.getByRole('button', { name: /add details manually instead/i }).click();
  await page.getByPlaceholder(/^https:\/\/www\.zara\.com\//).fill('https://example.com/cura-ux-test');
  await page.getByPlaceholder('Linen trousers').fill('UX test product');
  await page.getByRole('button', { name: /add to board/i }).click();
  await page.locator('.sticker:not(.template-placeholder)').waitFor();
  const inspector = page.getByRole('complementary', { name: 'Product inspector' });
  const products = page.locator('.sticker:not(.template-placeholder)');
  const menu = page.getByRole('group', { name: 'Product actions', exact: true });
  await safe('Product editing', 'rename added product', device.name, async () => {
    await inspector.getByLabel('Title', { exact: true }).fill('Edited UX product');
    await inspector.getByRole('button', { name: 'Close inspector' }).click();
    await page.getByRole('article', { name: /Edited UX product/ }).waitFor();
  });
  await safe('Product editing', 'duplicate selected product', device.name, async () => {
    await products.first().click({ button: 'right' });
    await menu.getByRole('button', { name: 'Duplicate', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('.sticker').length === 2);
  });
  await safe('Product editing', 'delete duplicate and retain original', device.name, async () => {
    const original = await page.locator('.sticker').first().getAttribute('data-item-id');
    assert.equal(await products.count(), 2);
    await products.last().click({ button: 'right' });
    await menu.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('.sticker').length === 1);
    assert.equal(await page.locator('.sticker').getAttribute('data-item-id'), original);
  });
  await safe('History', 'undo and redo a deletion', device.name, async () => {
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll('.sticker').length === 2);
    await page.keyboard.press('Control+Shift+z');
    await page.waitForFunction(() => document.querySelectorAll('.sticker').length === 1);
  });
  await safe('Product editing', 'cancel and confirm bulk deletion', device.name, async () => {
    await page.locator('.board').focus();
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => document.querySelectorAll('.sticker').length === 2);
    const canvas = page.locator('.board');
    await canvas.focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
    const confirmation = page.locator('.delete-confirmation');
    await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal(await products.count(), 2);
    await canvas.focus();
    await page.keyboard.press('Delete');
    await confirmation.locator('.confirm-delete').click();
    await page.waitForFunction(() => document.querySelectorAll('.sticker').length === 0);
  });
  await context.close();
}

async function runBoardJourney(device) {
  const { context, page } = await pageFor(device);
  await page.locator('.empty-canvas-start').getByRole('button', { name: 'New board' }).click();
  const inspector = page.getByRole('complementary', { name: 'Board inspector' });
  await safe('Board lifecycle', 'rename new board', device.name, async () => {
    await inspector.getByLabel('Board title').fill('QA test board');
    await page.locator('.outfit-label').filter({ hasText: 'QA test board' }).waitFor();
  });
  await safe('Board lifecycle', 'save and reopen budget', device.name, async () => {
    await inspector.getByRole('button', { name: 'Set budget' }).click();
    const dialog = page.getByRole('dialog', { name: /budget/i });
    await dialog.getByRole('spinbutton').fill('75');
    await dialog.getByRole('button', { name: 'Save budget' }).click();
    await inspector.getByRole('button', { name: 'Change budget' }).click();
    assert.equal(Number(await dialog.getByRole('spinbutton').inputValue()), 75);
    await dialog.getByRole('button', { name: 'Close budget' }).click();
  });
  await safe('Board lifecycle', 'change board appearance', device.name, async () => {
    await inspector.getByRole('tab', { name: 'Look' }).click();
    await inspector.getByLabel('Background', { exact: true }).selectOption('sage');
    await inspector.locator('summary').filter({ hasText: 'Advanced' }).click();
    await inspector.getByLabel('Title alignment').selectOption('right');
    assert.equal(await page.locator('.outfit-label strong').evaluate(el => getComputedStyle(el).textAlign), 'right');
  });
  await screenshot(page, device.name + '--board-editing');
  await context.close();
}

async function runWorkspaceJourney(device) {
  const { context, page } = await pageFor(device);
  for (const surface of [
    { name: 'My Purchases (0)', expect: '.closet-drawer' },
    { name: 'Saved collections (0)', expect: '.saved-collections-panel' },
    { name: 'Settings', expect: '.settings-modal' },
    { name: 'Share', expect: '.share-link-toast' },
  ]) {
    await safe('Workspace actions', `${surface.name} opens and dismisses`, device.name, async () => {
        await visible(page.getByRole('button', { name: new RegExp(surface.name.replace(/[()]/g, '\\$&'), 'i') })).first().click();
      await page.locator(surface.expect).waitFor({ state: 'visible' });
      await page.keyboard.press('Escape');
      await page.locator(surface.expect).waitFor({ state: 'hidden' });
      return 'opened with the visible action and dismissed with Escape';
    });
  }
  await context.close();
}

async function runTemplateAudit(device) {
  const { context, page } = await pageFor(device);
  await page.getByRole('button', { name: 'Use a template' }).click();
  const dialog = page.getByRole('dialog', { name: 'Choose a canvas template' });
  const previews = dialog.getByRole('button', { name: /Preview / });
  await previews.first().waitFor();
  const categories = dialog.getByRole('navigation', { name: 'Template categories' }).getByRole('button');
  const visited = new Set();
  for (const category of await categories.allTextContents()) {
    await dialog.getByRole('button', { name: category, exact: true }).click();
    for (const name of await previews.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))) {
      if (visited.has(name)) continue;
      visited.add(name);
      await safe('Templates', name, device.name, async () => {
        await dialog.getByRole('button', { name, exact: true }).click();
        const detail = dialog.locator('.template-detail');
        await detail.waitFor();
        await detail.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
        assert.equal(await detail.getByRole('heading').innerText(), name.slice(8).replace(/, \d+ boards?$/, ''));
        const buttons = detail.getByRole('button');
        for (const button of await buttons.all()) {
          await button.scrollIntoViewIfNeeded();
          await button.click({ trial: true });
          const box = await button.boundingBox();
          const min = device.touch ? 44 : 24;
          assert.ok(box && box.width >= min && box.height >= min, (await button.innerText()) + ' ' + JSON.stringify(box));
        }
      });
      const back = dialog.getByRole('button', { name: /All templates/i });
      if (await back.isVisible()) await back.click();
    }
  }
  const { starterTemplates } = await import('../../src/templates.ts');
  assert.equal(visited.size, starterTemplates.length, 'Every template should be reachable');
  await context.close();
}

const journeys = [runResponsiveShell, runNavigationJourney, runCreationJourney, runBoardJourney, runWorkspaceJourney, runTemplateAudit];
async function runDevice(device) {
  for (const journey of journeys) {
    await safe('Journey completion', journey.name, device.name, () => journey(device));
  }
  console.log('Finished ' + device.name);
}
const devices = process.env.CURA_DEVICE ? viewports.filter(device => device.name === process.env.CURA_DEVICE) : viewports;
assert.ok(devices.length, 'Unknown device profile');
for (let index = 0; index < devices.length; index += 3) {
  await Promise.all(devices.slice(index, index + 3).map(runDevice));
}

record('Runtime', 'console and uncaught errors', consoleErrors.length ? 'FAIL' : 'PASS', JSON.stringify(consoleErrors));
const summary = results.reduce((totals, item) => ({ ...totals, [item.status]: (totals[item.status] ?? 0) + 1 }), {});
const report = {
  generatedAt: new Date().toISOString(),
  baseURL,
  viewports: devices,
  summary,
  results,
  actionInventory: Object.fromEntries(actionInventory),
};
await writeFile(resolve(outputDir, 'cura-ux-e2e-results.json'), JSON.stringify(report, null, 2));
await writeFile(resolve(outputDir, 'cura-ux-e2e-results.md'), [
  '# Cura UX and UI automated journey results',
  '',
  `Generated: ${report.generatedAt}`,
  `Summary: ${JSON.stringify(summary)}`,
  '',
  '| Area | Check | Device | Status | Detail |',
  '|---|---|---|---|---|',
  ...results.map(item => `| ${item.area} | ${item.check} | ${item.device} | ${item.status} | ${String(item.detail).replaceAll('|', '\\|').replaceAll('\n', ' ')} |`),
].join('\n'));

console.log(JSON.stringify(summary));
await browser.close();
if (summary.FAIL) process.exitCode = 1;

