import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../worker/index.js', import.meta.url), 'utf8');
const shareSource = (await readFile(new URL('../src/publicShare.mjs', import.meta.url), 'utf8')).replace(/^export /gm, '');
const moduleCode = source.replace('__CURA_STATIC_ASSETS__', '{}').replace('__CURA_SHARE_SERVICE__', () => `const {handlePublicShare,removeShare}=(()=>{${shareSource}\nreturn {handlePublicShare,removeShare};})();`);
const { default: worker } = await import(`data:text/javascript;base64,${Buffer.from(moduleCode).toString('base64')}`);
const { sanitizeShareSnapshot } = await import('../src/publicShare.mjs');

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0]);
const withFetch = async (fake, run) => {
  const real = globalThis.fetch;
  globalThis.fetch = fake;
  try { return await run(); } finally { globalThis.fetch = real; }
};
const proxy = (url) => worker.fetch(new Request(`https://cura.test/api/image-proxy?url=${encodeURIComponent(url)}`), { LINK_FILTER: 'off' });

test('image loader serves real pictures and refuses SVG, whatever it is labelled', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
  for (const type of ['image/svg+xml', 'image/png']) {
    const response = await withFetch(async () => new Response(svg, { headers: { 'content-type': type } }), () => proxy('https://shop.example.com/a'));
    assert.equal(response.status, 422);
  }
  const good = await withFetch(async () => new Response(PNG, { headers: { 'content-type': 'image/png' } }), () => proxy('https://shop.example.com/a.png'));
  assert.equal(good.status, 200);
  assert.match(good.headers.get('content-security-policy'), /default-src 'none'/);
});

test('link check allows fc and fd shop names and still refuses local addresses', async () => {
  const fake = async () => new Response(PNG, { headers: { 'content-type': 'image/png' } });
  for (const url of ['https://fcbarcelona.com/a.png', 'https://fdcosmetics.com/a.png']) assert.equal((await withFetch(fake, () => proxy(url))).status, 200);
  for (const url of ['http://localhost./x', 'http://127.0.0.1/x', 'http://[::1]/x', 'http://[fd00::1]/x', 'http://169.254.169.254/x']) assert.equal((await withFetch(fake, () => proxy(url))).status, 400);
});

test('a page without a photo gets no guessed one', async () => {
  const calls = [];
  const fake = async (url) => { calls.push(String(url)); return new Response('<title>Lip Oil</title>', { headers: { 'content-type': 'text/html' } }); };
  const request = new Request('https://cura.test/api/extract-product', { method: 'POST', body: JSON.stringify({ url: 'https://shop.example.com/p/lip-oil' }) });
  const product = await (await withFetch(fake, () => worker.fetch(request, { LINK_FILTER: 'off' }))).json();
  assert.equal(product.imageUrl, '');
  assert.equal(calls.length, 1);
});

test('shared boards drop embedded images and the app offers no file upload', async () => {
  const shared = sanitizeShareSnapshot({ version: 1, boards: [], items: [{ id: 'i', rect: {}, imageUrl: 'data:image/png;base64,aGVsbG8=' }] });
  assert.equal(shared.items[0].imageUrl, undefined);
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /<input type="file"/);
});

test('configured Firecrawl supplies exact listing details including price currency pair', async () => {
  const calls = [];
  const fake = async (url, options) => {
    calls.push(String(url));
    if (String(url).includes('api.firecrawl.dev')) {
      assert.equal(options.headers.Authorization, 'Bearer fixture-secret');
      assert.equal(JSON.parse(options.body).url, 'https://www.example.com/p/12345');
      return Response.json({ success: true, data: { json: { title: 'Example jacket', brand: 'Example', imageUrl: 'https://cdn.example.com/jacket.jpg', price: '198.40', currency: 'GBP' } } });
    }
    return new Response('<title>Access Denied</title>', {headers:{'content-type':'text/html'}});
  };
  const request = new Request('https://cura.test/api/extract-product',{method:'POST',body:JSON.stringify({url:'https://www.example.com/p/12345'})});
  const product = await (await withFetch(fake,()=>worker.fetch(request,{LINK_FILTER:'off',FIRECRAWL_API_KEY:'fixture-secret'}))).json();
  assert.equal(product.title,'Example jacket');
  assert.equal(product.imageUrl,'https://cdn.example.com/jacket.jpg');
  assert.equal(product.price,'198.40');
  assert.equal(product.currency,'GBP');
  assert.equal(product.resolutionStatus,'RESOLVED');
  assert.equal(product.importStatus,'complete');
  assert.equal(calls.length,2);
});

test('missing Firecrawl configuration and bot-blocked HTML do not invent listing information', async () => {
  const fake = async () => new Response('<title>Access Denied</title>',{headers:{'content-type':'text/html'}});
  const request = new Request('https://cura.test/api/extract-product',{method:'POST',body:JSON.stringify({url:'https://www2.example.com/p/P1000215188'})});
  const product = await (await withFetch(fake,()=>worker.fetch(request,{ LINK_FILTER: 'off' }))).json();
  assert.equal(product.title,'');
  assert.equal(product.imageUrl,'');
  assert.equal(product.price,'');
  assert.equal(product.retailer,'example');
  assert.equal(product.importStatus,'not_configured');
  assert.equal(product.resolutionStatus,'UNRESOLVED');
});

test('direct metadata fallback keeps price and currency paired and excludes rejected photos', async () => {
  const fake = async (url) => String(url).includes('api.firecrawl.dev')
    ? Response.json({data:{json:{title:'Real title',price:'99',currency:'',imageUrl:'https://example.com/broken.png'}}})
    : new Response('<script type="application/ld+json">{"@type":"Product","name":"Real title","image":"https://example.com/good.jpg","offers":{"price":"18.99","priceCurrency":"CAD"}}</script>',{headers:{'content-type':'text/html'}});
  const request = new Request('https://cura.test/api/extract-product',{method:'POST',body:JSON.stringify({url:'https://www.example.com/p/1',rejectedImages:['https://example.com/broken.png']})});
  const product = await (await withFetch(fake,()=>worker.fetch(request,{FIRECRAWL_API_KEY:'test-key'}))).json();
  assert.equal(product.price,'18.99');
  assert.equal(product.currency,'CAD');
  assert.equal(product.imageUrl,'https://example.com/good.jpg');
});
