// Visitor limits, off switches, other-website blocking and the link filter on the hosted server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const shareSource = (await readFile(new URL('../src/publicShare.mjs', import.meta.url), 'utf8')).replace(/^export /gm, '');
const source = (await readFile(new URL('../worker/index.js', import.meta.url), 'utf8'))
  .replace('__CURA_STATIC_ASSETS__', '{}').replace('__CURA_SHARE_SERVICE__', () => `const {handlePublicShare,removeShare}=(()=>{${shareSource}\nreturn {handlePublicShare,removeShare};})();`);
let copy = 0;
// A fresh copy of the server for each test, so counts do not carry over.
const freshWorker = async () => (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64') + '#' + copy++)).default;
const { sanitizeShareSnapshot } = await import('../src/publicShare.mjs');

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0]);
const withFetch = async (fake, run) => { const real = globalThis.fetch; globalThis.fetch = fake; try { return await run(); } finally { globalThis.fetch = real; } };
const noNetwork = () => { throw new Error('must not reach the internet'); };
const off = { LINK_FILTER: 'off' };
const extract = (body, headers = {}) => new Request('https://cura.test/api/extract-product', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const image = (url, headers = {}) => new Request('https://cura.test/api/image-proxy?url=' + encodeURIComponent(url), { headers });
const page = (json, extra = '') => new Response(`<script type="application/ld+json">${JSON.stringify(json)}</script>${extra}`, { headers: { 'content-type': 'text/html' } });
const product = { '@type': 'Product', name: 'Rose Lip Oil', image: 'https://cdn.example.com/oil.jpg', offers: { price: '24.00', priceCurrency: 'CAD' } };

test('other websites cannot use the importer or the image loader', async () => {
  const worker = await freshWorker();
  await withFetch(noNetwork, async () => {
    for (const headers of [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { origin: 'https://evil.example' }]) {
      assert.equal((await worker.fetch(extract({ url: 'https://shop.example.com/p' }, headers), off)).status, 403);
      assert.equal((await worker.fetch(image('https://shop.example.com/a.png', headers), off)).status, 403);
    }
  });
});

test('one visitor is stopped after the limit, and others are not', async () => {
  const worker = await freshWorker();
  await withFetch(async () => new Response('', { status: 403 }), async () => {
    const from = ip => worker.fetch(extract({ url: 'https://shop.example.com/p' }, { 'cf-connecting-ip': ip }), off);
    for (let i = 0; i < 20; i++) assert.equal((await from('203.0.113.5')).status, 200);
    const stopped = await from('203.0.113.5');
    assert.equal(stopped.status, 429);
    assert.equal(stopped.headers.get('retry-after'), '60');
    assert.equal((await from('203.0.113.9')).status, 200);
  });
});

test('the host rate limiter is obeyed when it is set up', async () => {
  const worker = await freshWorker();
  const env = { ...off, IMPORT_LIMITER: { limit: async () => ({ success: false }) } };
  await withFetch(noNetwork, async () => assert.equal((await worker.fetch(extract({ url: 'https://shop.example.com/p' }, { 'cf-connecting-ip': '203.0.113.7' }), env)).status, 429));
});

test('off switches stop each feature without touching the internet', async () => {
  const worker = await freshWorker();
  await withFetch(noNetwork, async () => {
    assert.equal((await worker.fetch(extract({ url: 'https://shop.example.com/p' }), { IMPORTS_OFF: 'on' })).status, 503);
    assert.equal((await worker.fetch(image('https://shop.example.com/a.png'), { IMAGES_OFF: '1' })).status, 503);
    assert.equal((await worker.fetch(new Request('https://cura.test/api/shares', { method: 'POST', body: '{}' }), { SHARING_OFF: 'true' })).status, 503);
  });
});

test('adult sites are refused for links, pictures, redirects and shared boards', async () => {
  const worker = await freshWorker();
  await withFetch(noNetwork, async () => {
    for (const host of ['www.pornhub.com', 'anything.xxx', 'xvideos.com', 'm.onlyfans.com']) {
      assert.equal((await worker.fetch(extract({ url: `https://${host}/x` }), off)).status, 403);
      assert.equal((await worker.fetch(image(`https://${host}/x.png`), off)).status, 403);
    }
  });
  const redirect = await withFetch(async () => new Response(null, { status: 302, headers: { location: 'https://xnxx.com/a.png' } }), () => worker.fetch(image('https://short.example.com/a'), off));
  assert.equal(redirect.status, 422);
  const shared = sanitizeShareSnapshot({ version: 1, boards: [], items: [{ id: 'a', rect: {}, link: 'https://pornhub.com/x', imageUrl: 'https://xvideos.com/a.png' }, { id: 'b', rect: {}, link: 'https://xxxlutz.de/sofa' }] });
  assert.equal(shared.items[0].link, undefined);
  assert.equal(shared.items[0].imageUrl, undefined);
  assert.equal(shared.items[1].link, 'https://xxxlutz.de/sofa');
});

test('a site the family filter blocks is refused, and only its name is sent', async () => {
  const worker = await freshWorker();
  const asked = [];
  const fake = async url => { asked.push(String(url)); assert.ok(String(url).startsWith('https://family.cloudflare-dns.com/dns-query')); return Response.json({ Status: 0, Answer: [{ data: '0.0.0.0' }] }); };
  const response = await withFetch(fake, () => worker.fetch(extract({ url: 'https://blocked.example.com/private/page?me=1' }), {}));
  assert.equal(response.status, 403);
  assert.equal(asked.length, 1);
  assert.ok(!asked[0].includes('private'));
});

test('clear store data is used without paying; anything unsure still goes to the paid reader', async () => {
  const env = { ...off, FIRECRAWL_API_KEY: 'test-only' };
  const run = async (url, html) => {
    const worker = await freshWorker();
    let paid = 0;
    const fake = async input => {
      if (String(input).includes('api.firecrawl.dev')) { paid++; return new Response('', { status: 500 }); }
      return html();
    };
    const result = await (await withFetch(fake, () => worker.fetch(extract({ url }), env))).json();
    return { paid, result };
  };
  const clear = await run('https://shop.example.com/p/oil', () => page(product));
  assert.equal(clear.paid, 0);
  assert.equal(clear.result.importStatus, 'complete');
  assert.equal(clear.result.price, '24.00');
  assert.equal(clear.result.singleOffer, undefined);
  assert.equal((await run('https://shop.example.com/p/oil?color=12', () => page(product))).paid, 1);
  assert.equal((await run('https://shop.example.ca/p/oil', () => page(product))).paid, 0);
  assert.equal((await run('https://shop.example.co.uk/p/oil', () => page(product))).paid, 1);
  assert.equal((await run('https://shop.example.com/p/oil', () => page({ ...product, offers: [{ price: '24', priceCurrency: 'CAD' }, { price: '30', priceCurrency: 'CAD' }] }))).paid, 1);
  assert.equal((await run('https://shop.example.com/p/oil', () => page([product, { ...product, name: 'Another' }]))).paid, 1);
  assert.equal((await run('https://shop.example.com/p/oil', () => new Response('blocked', { status: 403 }))).paid, 1);
});

test('a recent paid answer is reused, so the same link is not paid for twice', async t => {
  const stored = new Map();
  globalThis.caches = { default: { match: async key => stored.get(key)?.clone(), put: async (key, value) => { stored.set(key, value); } } };
  t.after(() => { delete globalThis.caches; });
  const worker = await freshWorker();
  let paid = 0;
  const fake = async input => {
    if (!String(input).includes('api.firecrawl.dev')) return new Response('blocked', { status: 403 });
    paid++;
    return Response.json({ success: true, data: { json: { title: 'Rose Lip Oil', price: '24', currency: 'CAD', imageUrl: 'https://cdn.example.com/oil.jpg' } } });
  };
  const env = { ...off, FIRECRAWL_API_KEY: 'test-only' };
  await withFetch(fake, async () => {
    for (let i = 0; i < 3; i++) assert.equal((await (await worker.fetch(extract({ url: 'https://shop.example.com/p/oil' }), env)).json()).price, '24');
  });
  assert.equal(paid, 1);
});

test('oversized and broken requests get a plain answer, never a crash', async () => {
  const worker = await freshWorker();
  await withFetch(noNetwork, async () => {
    assert.equal((await worker.fetch(extract('x'.repeat(70_000)), off)).status, 413);
    for (const body of ['not json', 'null', '[]', '{"url":5}', '{"url":"javascript:alert(1)"}', '{"url":"http://127.0.0.1/"}']) assert.equal((await worker.fetch(extract(body), off)).status, 400);
    const broken = { fetch: null };
    const failing = await worker.fetch(new Request('https://cura.test/api/shares', { method: 'POST', body: '{}' }), { get SHARING_OFF() { throw new Error('secret detail'); }, ...broken });
    assert.ok(failing.status >= 400);
    assert.ok(!(await failing.text()).includes('secret detail'));
  });
});

test('a page written to stall the server is read quickly', async () => {
  const worker = await freshWorker();
  const fill = text => text.repeat(Math.ceil(300_000 / text.length));
  const named = `<script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: fill('<') })}</script>`;
  for (const html of [fill('<meta '), fill('<h1>'), fill('<title>'), fill('<img '), fill('<script type="application/ld+json">'), named]) {
    const start = performance.now();
    await withFetch(async () => new Response(html, { headers: { 'content-type': 'text/html' } }), () => worker.fetch(extract({ url: 'https://shop.example.com/p' }), off));
    assert.ok(performance.now() - start < 2000);
  }
});

test('an ordinary page is still read the same way', async () => {
  const worker = await freshWorker();
  const html = `<html><head><title>Fallback</title><meta content="Rose Oil &amp; Balm" property="og:title"><meta property="og:image" content="https://cdn.example.com/a.jpg">
    <meta property="product:price:amount" content="18.50"><meta property="product:price:currency" content="cad"></head>
    <body><h1 class="t">Other</h1><img alt="Rose Oil Balm" srcset="https://cdn.example.com/s.jpg 200w, https://cdn.example.com/l.jpg 900w"></body></html>`;
  const result = await (await withFetch(async () => new Response(html, { headers: { 'content-type': 'text/html' } }), () => worker.fetch(extract({ url: 'https://shop.example.com/p' }), off))).json();
  assert.equal(result.title, 'Rose Oil & Balm');
  assert.equal(result.price, '18.50');
  assert.equal(result.currency, 'CAD');
  assert.equal(result.imageUrl, 'https://cdn.example.com/a.jpg');
});

test('picture search stays off without a key and never filters loosely', async () => {
  const worker = await freshWorker();
  const ask = (query, headers = {}) => new Request('https://cura.test/api/picture-search' + query, { headers });
  await withFetch(noNetwork, async () => {
    assert.deepEqual(await (await worker.fetch(ask(''), off)).json(), { available: false });
    assert.equal((await worker.fetch(ask('?q=lip+oil'), off)).status, 503);
    const env = { ...off, BRAVE_SEARCH_API_KEY: 'test-only' };
    assert.equal((await worker.fetch(ask('?q=porn'), env)).status, 400);
    assert.equal((await worker.fetch(ask('?q=a'), env)).status, 400);
    assert.equal((await worker.fetch(ask('?q=lip+oil', { 'sec-fetch-site': 'cross-site' }), env)).status, 403);
  });
  let sent;
  const results = [
    { title: 'Nude lip oil', url: 'https://shop.example.com/p', source: 'shop.example.com', thumbnail: { src: 'https://imgs.example.com/t.jpg' }, properties: { url: 'https://shop.example.com/a.jpg' } },
    { title: 'bad page', url: 'https://pornhub.com/p', thumbnail: { src: 'https://imgs.example.com/t2.jpg' }, properties: { url: 'https://shop.example.com/b.jpg' } },
    { title: 'bad address', url: 'https://shop.example.com/c', thumbnail: { src: 'https://imgs.example.com/t3.jpg' }, properties: { url: 'http://127.0.0.1/c.jpg' } },
  ];
  const fake = async (url, init) => { sent = { url: String(url), key: init.headers['X-Subscription-Token'] }; return Response.json({ results }); };
  const answer = await (await withFetch(fake, () => worker.fetch(ask('?q=nude+lip+oil'), { ...off, BRAVE_SEARCH_API_KEY: 'test-only' }))).json();
  assert.equal(answer.results.length, 1);
  assert.match(sent.url, /safesearch=strict/);
  assert.equal(sent.key, 'test-only');
  assert.ok(!JSON.stringify(answer).includes('test-only'));
});

test('a share link can expire, and click trackers are not shared', async () => {
  const stored = new Map();
  const bucket = { put: async (key, value, options) => { stored.set(key, { value, options }); }, delete: async key => { stored.delete(key); },
    get: async key => stored.has(key) ? { text: async () => stored.get(key).value, customMetadata: stored.get(key).options.customMetadata } : null, head: async key => stored.has(key) ? { customMetadata: stored.get(key).options.customMetadata } : null };
  const worker = await freshWorker();
  const env = { ...off, BUCKET: bucket };
  const body = { version: 1, expiresInDays: 7, boards: [], items: [{ id: 'a', rect: {}, link: 'https://shop.example.com/p?color=2&utm_source=chat&fbclid=x&ref=seller' }] };
  const made = await (await worker.fetch(new Request('https://cura.test/api/shares', { method: 'POST', body: JSON.stringify(body) }), env)).json();
  const read = () => worker.fetch(new Request('https://cura.test/api/shares/' + made.id), env);
  assert.equal((await (await read()).json()).items[0].link, 'https://shop.example.com/p?color=2&ref=seller');
  const record = stored.get('shares/' + made.id);
  assert.ok(Number(record.options.customMetadata.expiresAt) > Date.now());
  record.options.customMetadata.expiresAt = String(Date.now() - 1);
  assert.equal((await read()).status, 404);
  assert.equal(stored.size, 0);
});

test('click trackers are not sent to the store', async () => {
  const worker = await freshWorker();
  const asked = [];
  await withFetch(async url => { asked.push(String(url)); return page(product); }, () => worker.fetch(extract({ url: 'https://shop.example.com/p?utm_source=chat&id=7&gclid=abc' }), off));
  assert.equal(asked[0], 'https://shop.example.com/p?id=7');
});

test('changing address inside one IPv6 block does not dodge the limit', async () => {
  const worker = await freshWorker();
  await withFetch(async () => new Response('', { status: 403 }), async () => {
    const from = ip => worker.fetch(extract({ url: 'https://shop.example.com/p' }, { 'cf-connecting-ip': ip }), off);
    for (let i = 1; i <= 20; i++) assert.equal((await from('2001:db8:1:2::' + i.toString(16))).status, 200);
    assert.equal((await from('2001:0db8:0001:0002:ffff:ffff:ffff:ffff')).status, 429);
    assert.equal((await from('2001:db8:1:3::1')).status, 200);
  });
});

test('prices written in other styles are read correctly and get a second opinion', async () => {
  const env = { ...off, FIRECRAWL_API_KEY: 'test-only' };
  for (const [written, read] of [['24,50', '24.50'], ['1.299,00', '1299.00'], ['1,299.00', '1299.00'], ['1,299', '1299']]) {
    const worker = await freshWorker();
    let paid = 0;
    const fake = async input => {
      if (String(input).includes('api.firecrawl.dev')) { paid++; return new Response('', { status: 500 }); }
      return page({ ...product, offers: { price: written, priceCurrency: 'CAD' } });
    };
    const result = await (await withFetch(fake, () => worker.fetch(extract({ url: 'https://shop.example.com/p' }), env))).json();
    assert.equal(result.price, read, written);
    assert.equal(paid, 1, written);
  }
});

test('the health check answers without any details', async () => {
  const worker = await freshWorker();
  const response = await worker.fetch(new Request('https://cura.test/api/health'), off);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
});

test('a shared board can be reported, once per board, and nothing else can', async () => {
  const worker = await freshWorker();
  const stored = new Map();
  const BUCKET = {
    put: async (key, value, options) => { stored.set(key, { value, options }); },
    head: async key => stored.has(key) ? { customMetadata: stored.get(key).options?.customMetadata } : null,
    get: async () => null, delete: async key => { stored.delete(key); },
  };
  const env = { ...off, BUCKET };
  const report = (id, headers = {}) => worker.fetch(new Request(`https://cura.test/api/shares/${id}/report`, { method: 'POST', headers }), env);
  assert.equal((await report('11111111-1111-1111-1111-111111111111')).status, 404);
  assert.equal(stored.size, 0);
  const made = await (await worker.fetch(new Request('https://cura.test/api/shares', { method: 'POST', body: JSON.stringify({ version: 1, items: [], boards: [], sections: [], page: { width: 100, height: 100 } }) }), env)).json();
  assert.equal((await report(made.id, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await report(made.id)).status, 200);
  assert.equal((await report(made.id)).status, 200);
  assert.deepEqual([...stored.keys()].sort(), [`reports/${made.id}`, `shares/${made.id}`]);
  assert.deepEqual(Object.keys(JSON.parse(stored.get(`reports/${made.id}`).value)), ['reportedAt']);
});
