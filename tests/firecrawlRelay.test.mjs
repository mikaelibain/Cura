import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const code = (await readFile(new URL('../worker/index.js', import.meta.url), 'utf8'))
  .replace('__CURA_STATIC_ASSETS__', '{}')
  .replace('__CURA_SHARE_SERVICE__', 'const handlePublicShare = () => new Response(null,{status:404});');
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const token = 'a'.repeat(64); // test fixture, never a real credential
const apiKey = 'test-only-key';
const relayUrl = 'https://provider.example/api/internal/product-import';
const productUrl = 'https://shop.lululemon.com/en-ca/p/define-jacket-nulu/hnsjuvo8dn?fp=1&color=79944';
const provider = { LINK_FILTER: 'off', FIRECRAWL_RELAY_MODE: 'provider', FIRECRAWL_RELAY_TOKEN: token, FIRECRAWL_API_KEY: apiKey };
const client = { LINK_FILTER: 'off', FIRECRAWL_RELAY_MODE: 'client', FIRECRAWL_RELAY_TOKEN: token, FIRECRAWL_RELAY_URL: relayUrl };
const request = (url, body, auth, method = 'POST') => new Request(url, {
  method, headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) },
  ...(method === 'POST' ? { body: JSON.stringify(body) } : {}),
});
const noRetailer = () => new Response('Blocked', { status: 403 });
const mockFetch = (t, fn) => { const saved = globalThis.fetch; globalThis.fetch = fn; t.after(() => { globalThis.fetch = saved; }); };

test('public extraction cannot invoke the paid provider, even when the provider has its existing key', async t => {
  const calls = [];
  mockFetch(t, async input => { calls.push(String(input)); return noRetailer(); });
  const response = await worker.fetch(request('https://provider.example/api/extract-product', { url: productUrl }, 'Bearer ' + token), provider);
  const result = await response.json();
  assert.equal(result.importStatus, 'not_configured');
  assert.deepEqual(calls, [productUrl]);
});

test('internal route rejects missing or incorrect credentials and GET, without any outgoing call', async t => {
  mockFetch(t, () => assert.fail('Unauthorized request must never make an outgoing request'));
  for (const req of [
    request(relayUrl, { url: productUrl }),
    request(relayUrl, { url: productUrl }, 'Bearer ' + 'b'.repeat(64)),
    request(relayUrl, {}, 'Bearer ' + token, 'GET'),
    request(relayUrl, { url: productUrl }, 'Bearer ' + token),
  ].slice(0,3)) {
    assert.equal((await worker.fetch(req, provider)).status, 404);
  }
  assert.equal((await worker.fetch(request(relayUrl,{url:productUrl},'Bearer '+token),client)).status,404);
});

test('authorized provider rejects oversized and private or service URLs before spending credits', async t => {
  mockFetch(t, () => assert.fail('Unsafe or oversized request must not hit Firecrawl'));
  for (const url of [
    'http://127.0.0.1/item', 'http://169.254.169.254/metadata', 'https://u:p@shop.example/item',
    'https://service.internal/private', 'https://private.chatgpt.site/api/extract-product',
    'https://example.com:444/product', 'https://example.com/' + 'p'.repeat(5000)
  ]) {
    assert.equal((await worker.fetch(request(relayUrl,{url},'Bearer '+token), provider)).status,400);
  }
});

test('authenticated provider preserves exact Canadian variant, keeps credentials separate, and retrieves rendered metadata', async t => {
  let calls = 0;
  mockFetch(t, async (input, options) => {
    calls++;
    assert.equal(String(input), 'https://api.firecrawl.dev/v2/scrape');
    assert.equal(options.headers.Authorization, 'Bearer ' + apiKey);
    assert.equal(options.redirect, 'manual');
    assert.ok(!JSON.stringify(options).includes(token));
    const body = JSON.parse(options.body);
    assert.equal(body.url, productUrl);
    assert.deepEqual(body.location, { country: 'CA', languages: ['en-CA','en'] });
    assert.ok(body.formats.includes('html'));
    assert.equal(body.checkPromptInjection,true);
    return Response.json({ success: true, data: {
      json: { title: 'Define Jacket Nulu fixture', brand: 'Lululemon', imageUrl: '', price: '', currency: '' },
      html: '<meta property="og:image" content="https://images.example/fixture.jpg"><script type="application/ld+json">{"@type":"Product","name":"Define Jacket Nulu fixture","offers":{"price":"128.00","priceCurrency":"CAD"}}</script>',
    } });
  });
  const response = await worker.fetch(request(relayUrl, { url: productUrl }, 'Bearer ' + token), provider);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.status, 'ok');
  assert.equal(result.price, '128.00');
  assert.equal(result.currency, 'CAD');
  assert.equal(result.imageUrl, 'https://images.example/fixture.jpg');
  assert.equal(result.fieldSources.imageUrl, 'firecrawl_metadata');
  assert.equal(calls, 1);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.ok(!JSON.stringify(result).includes(apiKey) && !JSON.stringify(result).includes(token));
});

test('private preview calls authenticated relay, forwards only product URL and consumes verified fields', async t => {
  const calls = [];
  mockFetch(t, async (input, options) => {
    calls.push(String(input));
    if (String(input) === productUrl) {
      assert.equal(options.headers.Authorization, undefined);
      return noRetailer();
    }
    assert.equal(String(input), relayUrl);
    assert.equal(options.redirect,'manual');
    assert.equal(options.headers.Authorization,'Bearer '+token);
    assert.deepEqual(JSON.parse(options.body),{url:productUrl});
    return Response.json({status:'ok',title:'Define Jacket Nulu fixture',brand:'Lululemon',price:'128.00',currency:'CAD',imageUrl:'https://images.example/fixture.jpg',imageUrls:['https://images.example/alternate.jpg'],fieldSources:{price:'firecrawl_json',currency:'firecrawl_json',imageUrl:'firecrawl_json'}});
  });
  const response = await worker.fetch(request('https://client.example/api/extract-product',{url:productUrl,existing:{title:'private notes'},preferredCurrency:'USD'}),client);
  const result = await response.json();
  assert.equal(result.importStatus,'complete');
  assert.equal(result.resolutionStatus,'RESOLVED');
  assert.equal(result.price,'128.00');
  assert.equal(result.currency,'CAD');
  assert.equal(result.imageUrls.length,2);
  assert.deepEqual(calls.sort(),[productUrl,relayUrl].sort());
  assert.ok(!JSON.stringify(result).includes(token));
});

test('client fails closed if relay is missing, redirects, or replies with untrusted values', async t => {
  let relayCalls=0;
  mockFetch(t, async (input, options) => {
    if (String(input) === productUrl) return noRetailer();
    relayCalls++;
    assert.equal(options.redirect, 'manual');
    return Response.json({status:'ok', title:'Access denied', imageUrl:'http://127.0.0.1/item', price:'10', currency:'not a currency'});
  });
  const payload = {url:productUrl};
  const result1 = await (await worker.fetch(request('https://client.example/api/extract-product',payload),{...client,FIRECRAWL_RELAY_URL:'http://provider.example/api/internal/product-import',FIRECRAWL_API_KEY:apiKey})).json();
  assert.equal(result1.importStatus,'not_configured');
  assert.equal(relayCalls,0);
  const result2 = await (await worker.fetch(request('https://client.example/api/extract-product',payload),client)).json();
  assert.equal(result2.price,'');
  assert.equal(result2.imageUrl,'');
  assert.equal(result2.title,'');
  assert.equal(relayCalls,1);
});

test('rejects numeric Lululemon colour swatches and wrong variants; favours exact gallery images', async t => {
  const swatch='https://images.lululemon.com/is/image/lululemon/79944?wid=108';
  const wrongColour='https://images.lululemon.com/is/image/lululemon/LWTEST_000001_1?wid=800';
  const photo='https://images.lululemon.com/is/image/lululemon/LWTEST_079944_1?wid=800';
  mockFetch(t, async () => Response.json({success:true,data:{
    json:{title:'Define Jacket Nulu',brand:'Lululemon',imageUrl:swatch,imageUrls:[wrongColour],price:'138',currency:'CAD'},
    html:'<img alt="Define Jacket Nulu, colour swatch" src="'+swatch+'"><img alt="Define Jacket Nulu, front view" src="'+photo+'"><img alt="Unrelated product" src="https://images.example/unrelated.jpg">'
  }}));
  const r = await (await worker.fetch(request(relayUrl,{url:productUrl},'Bearer '+token),provider)).json();
  assert.equal(r.imageUrl,photo);
  assert.deepEqual(r.imageUrls,[photo]);
});
