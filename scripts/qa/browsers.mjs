// A quick walk-through of the built site in several browsers, on a computer and a phone size.
// Usage: npm run build, then npm run test:browsers. Add names to choose: node scripts/qa/browsers.mjs chromium
import http from 'node:http';
import assert from 'node:assert/strict';
import * as playwright from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import worker from '../../dist/server/index.js';

const wanted = process.argv.slice(2);
const files = new Map();
const BUCKET = {
  head: async key => files.get(key) ?? null, delete: async key => { files.delete(key); },
  get: async key => files.has(key) ? { ...files.get(key), text: async () => files.get(key).body } : null,
  put: async (key, body, options = {}) => { if (options.onlyIf && files.has(key)) return null; files.set(key, { body, customMetadata: options.customMetadata }); return {}; },
  list: async ({ prefix }) => ({ truncated: false, objects: [...files].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({ key, customMetadata: value.customMetadata })) }),
};
const server = http.createServer(async (request, response) => {
  const parts = []; for await (const part of request) parts.push(part);
  const answer = await worker.fetch(new Request('http://localhost:5199' + request.url, { method: request.method, headers: request.headers, ...(parts.length ? { body: Buffer.concat(parts) } : {}) }), { BUCKET, LINK_FILTER: 'off' });
  response.writeHead(answer.status, Object.fromEntries(answer.headers)); response.end(Buffer.from(await answer.arrayBuffer()));
});
await new Promise(resolve => server.listen(5199, 'localhost', resolve));
let failed = 0;
for (const name of wanted.length ? wanted : ['chromium', 'firefox', 'webkit']) for (const phone of [false, true]) {
  const label = `${name}, ${phone ? 'phone' : 'computer'}`;
  const browser = await playwright[name].launch();
  try {
    const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, hasTouch: phone, ...(phone && name !== 'firefox' ? { isMobile: true } : {}) });
    // Only this copy of the site may be reached.
    await context.route(url => url.hostname !== 'localhost', route => route.abort());
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(15_000);
    const accessible = async where => {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      assert.deepEqual(violations.map(found => `${found.id}: ${found.nodes[0].target}`), [], `accessibility on ${where}`);
    };
    await page.goto('http://localhost:5199/');
    await page.getByRole('button', { name: 'New board' }).click();
    await page.locator('.outfit-label').first().waitFor();
    await page.locator('.account-note').waitFor();
    await accessible('the canvas');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scrolling');
    await page.waitForTimeout(700);
    await page.reload();
    await page.locator('.outfit-label').first().waitFor(); // the board survived a reload
    // Touch screens open locked. Editing takes a press on Edit, and ends with Done.
    if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
      const name = page.locator('.outfit-label').first();
      await name.tap();
      assert.equal(await page.locator('.is-board-selected').count(), 0, 'nothing can be picked while viewing');
      await accessible('the canvas while viewing');
      await page.getByRole('button', { name: 'Edit', exact: true }).tap();
      await name.tap();
      await page.locator('.is-board-selected').waitFor();
      await accessible('the canvas while editing');
      await page.getByRole('button', { name: 'Done', exact: true }).tap();
      assert.equal(await page.locator('.is-board-selected').count(), 0, 'Done lets go of everything');
    }
    await page.getByRole('button', { name: /canvas menu/ }).click();
    await page.getByRole('button', { name: /New canvas/ }).click();
    await page.getByRole('heading', { name: 'Keep your boards' }).waitFor();
    await accessible('sign-in');
    await page.getByRole('button', { name: 'Not now' }).click();
    await page.getByRole('button', { name: 'Share', exact: true }).click();
    await page.getByRole('button', { name: 'Create share link' }).click();
    await page.getByText('Your read-only link is ready.').waitFor();
    await accessible('the share window');
    const id = [...files.keys()].find(key => key.startsWith('shares/')).slice(7);
    await page.goto('http://localhost:5199/?share=' + id);
    await page.getByRole('button', { name: /View board/ }).click();
    await page.getByRole('button', { name: 'Save link' }).click();
    await accessible('a shared board');
    for (const path of ['help', 'privacy', 'terms', 'copyright']) { await page.goto(`http://localhost:5199/${path}.html`); await page.locator('h1').waitFor(); await accessible(path); }
    await page.goto('http://localhost:5199/');
    await page.getByRole('button', { name: /Saved Collections \(1\)/ }).click();
    await page.locator('.saved-link').waitFor();
    // Boards stay whole and apart at every window size, and can go anywhere on screen when zoomed out.
    const wide = await context.newPage(), board = (id, x, y, width, height) => ({ id, name: id, budget: null, itemIds: [], customLeft: x, customTop: y, customWidth: width, customHeight: height, preserveWhenEmpty: true });
    wide.on('pageerror', error => errors.push(error.message));
    await wide.addInitScript(canvas => localStorage.setItem('cura-link-only-board-v3', canvas), JSON.stringify({ items: [], sections: [], canvasSize: { width: 1800, height: 1400 }, outfits: [board('Clothes', 20, 24, 325, 413), board('Makeup', 388, 30, 257, 477), board('Skincare', 20, 524, 650, 304), board('Haircare', 712, 40, 483, 783)] }));
    await wide.goto('http://localhost:5199/');
    await wide.locator('.outfit-frame').nth(3).waitFor();
    const boards = async where => {
      await wide.waitForTimeout(600);
      const found = await wide.locator('.outfit-frame').evaluateAll(nodes => nodes.map(node => { const { left, right, top, bottom } = node.getBoundingClientRect(); return { left, right, top, bottom }; }));
      const { width } = wide.viewportSize();
      assert.ok(found.every(one => one.left >= -1 && one.right <= width + 1), `boards cut off ${where}`);
      assert.ok(found.every((a, i) => found.slice(i + 1).every(b => a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1)), `boards on top of each other ${where}`);
      return found;
    };
    // The first tab is still open. It keeps up with this one, and closing it saves nothing old over what is here.
    await page.locator('.outfit-frame').nth(3).waitFor();
    await page.goto('http://localhost:5199/help.html');
    assert.equal(await wide.evaluate(() => JSON.parse(localStorage.getItem('cura-link-only-board-v3')).outfits.length), 4, 'an older tab does not undo a newer one');
    const first = await boards('at first');
    for (const [width, height] of phone ? [[844, 390], [390, 844]] : [[1000, 800], [620, 800], [420, 800], [1440, 900]]) { await wide.setViewportSize({ width, height }); await boards(`at ${width} wide`); }
    if (!phone) {
      const back = await boards('after coming back');
      assert.ok(first.every((one, i) => Math.abs(one.left - back[i].left) < 2 && Math.abs(one.top - back[i].top) < 2), `the first layout comes back: ${JSON.stringify([first[0], back[0]])}`);
      for (let i = 0; i < 3; i++) await wide.getByRole('button', { name: 'Zoom out' }).last().click();
      const [clothes] = await boards('zoomed out');
      await wide.mouse.move(clothes.right - 12, clothes.bottom - 12); await wide.mouse.down(); await wide.mouse.move(clothes.right - 200, clothes.bottom - 12, { steps: 5 }); await wide.mouse.move(clothes.right - clothes.left - 100, clothes.bottom - 12, { steps: 5 }); await wide.mouse.up();
      assert.ok((await boards('after dragging'))[0].left < 40, 'a board can be dragged to the edge of the window');
      for (let i = 0; i < 3; i++) await wide.getByRole('button', { name: 'Zoom in' }).last().click();
      await boards('zoomed in again');
    }
    assert.deepEqual(errors, [], 'errors on the page');
    files.clear();
    console.log('ok   ' + label);
  } catch (error) { failed += 1; console.log(`FAIL ${label}: ${error.message.slice(0, 900)}`); }
  await browser.close();
}
server.close();
process.exit(failed ? 1 : 0);
