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
    assert.deepEqual(errors, [], 'errors on the page');
    files.clear();
    console.log('ok   ' + label);
  } catch (error) { failed += 1; console.log(`FAIL ${label}: ${error.message.slice(0, 900)}`); }
  await browser.close();
}
server.close();
process.exit(failed ? 1 : 0);
