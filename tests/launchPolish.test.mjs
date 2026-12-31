// What a posted link shows, feedback, finding a product, and the information pages.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sanitizeShareSnapshot, shareCard } from '../src/publicShare.mjs';
import { searchProducts } from '../src/findProducts.ts';

const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
const shareSource = (await read('src/publicShare.mjs')).replace(/^export /gm, '');
const page = await read('index.html');
const source = (await read('worker/index.js')).replace('__CURA_STATIC_ASSETS__', () => JSON.stringify({ '/index.html': { body: page, contentType: 'text/html' } }))
  .replace('__CURA_SHARE_SERVICE__', () => `const {handlePublicShare,removeShare}=(()=>{${shareSource}\nreturn {handlePublicShare,removeShare};})();`);
let copy = 0;
const freshWorker = async () => (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64') + '#polish' + copy++)).default;
const bucket = () => {
  const files = new Map(), read = [];
  return { files, read, head: async k => files.get(k) ?? null, get: async k => { read.push(k); return files.has(k) ? { text: async () => files.get(k).body, customMetadata: files.get(k).customMetadata } : null; },
    put: async (k, body, o = {}) => { if (o.onlyIf && files.has(k)) return null; files.set(k, { body, customMetadata: o.customMetadata }); return {}; }, delete: async k => { [k].flat().forEach(key => files.delete(key)); },
    list: async ({ prefix, limit = 1000 }) => ({ truncated: false, objects: [...files].filter(([k]) => k.startsWith(prefix)).slice(0, limit).map(([key, v]) => ({ key, customMetadata: v.customMetadata })) }) };
};
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), asked = [];
globalThis.fetch = async (url, options = {}) => {
  const { hostname, pathname } = new URL(url); asked.push(String(url));
  if (hostname === 'img.example.com') return new Response(png, { headers: { 'content-type': 'image/png' } });
  if (pathname.endsWith('/is_admin')) return Response.json(options.headers?.Authorization === 'Bearer ana.a.a');
  if (pathname.endsWith('/auth/v1/user')) return Response.json({ id: '11111111-1111-4111-8111-111111111111' });
  return new Response('', { status: 403 });
};
const env = () => ({ LINK_FILTER: 'off', BUCKET: bucket() });
const ask = async (e, path, init = {}, worker) => (worker ?? await freshWorker()).fetch(new Request('https://cura.test' + path, init), e, {});
const post = (body, headers = {}) => ({ method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } });
const canvas = (extra = {}) => ({ version: 1, title: 'Hair', owner: 'Ana', boards: [], items: [{ id: 'i', name: 'Serum', link: 'https://shop.example.com/p', imageUrl: 'https://img.example.com/a.png' }], ...extra });

test('a posted link shows the board, and nothing typed into a title can become code', async () => {
  const e = env();
  const { id } = await (await ask(e, '/api/shares', post(canvas({ title: '"><script>alert(1)</script> $& $1', owner: "Zoé & 'Co'" })))).json();
  e.BUCKET.read.length = 0;
  const html = await (await ask(e, '/?share=' + id)).text();
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /og:title" content="&#34;&#62;&#60;script&#62;alert\(1\)&#60;\/script&#62; \$&#38; \$1"/);
  assert.match(html, /Shared by Zoé &#38; &#39;Co&#39;\. 1 product on Cura\./);
  assert.match(html, new RegExp(`og:image" content="https://cura.test/share-picture/${id}"`));
  assert.equal(e.BUCKET.read.length, 0, 'opening the page does not read the whole board');
  const picture = await ask(e, '/share-picture/' + id);
  assert.equal(picture.status, 200); assert.equal(picture.headers.get('content-type'), 'image/png'); assert.equal(picture.headers.get('cross-origin-resource-policy'), 'cross-origin');
});

test('ended, expired, unknown and switched-off links show only Cura itself', async () => {
  const e = env();
  const made = await (await ask(e, '/api/shares', post(canvas({ title: 'Secret plan' })))).json();
  const generic = async (path, setting = e) => { const html = await (await ask(setting, path)).text(); assert.doesNotMatch(html, /Secret plan|Shared by/); assert.match(html, /og:title" content="Cura — shopping canvas"/); assert.match(html, /https:\/\/cura\.test\/social-card\.png/); };
  await generic('/?share=' + made.id, { ...e, SHARING_OFF: 'on' });
  const kept = e.BUCKET.files.get('shares/' + made.id);
  kept.customMetadata.expiresAt = String(Date.now() - 1);
  await generic('/?share=' + made.id); assert.equal((await ask(e, '/share-picture/' + made.id)).status, 404);
  await generic('/'); await generic('/?share=../../x'); await generic('/?share=' + crypto.randomUUID());
  delete kept.customMetadata.expiresAt;
  assert.match(await (await ask(e, '/?share=' + made.id)).text(), /Secret plan/);
  delete kept.customMetadata.card;
  assert.match(await (await ask(e, '/?share=' + made.id)).text(), /Secret plan/, 'links made before this still get a preview');
  await ask(e, '/api/shares/' + made.id, { method: 'DELETE', headers: { authorization: 'Bearer ' + made.secret } });
  await generic('/?share=' + made.id); assert.equal((await ask(e, '/share-picture/' + made.id)).status, 404);
});

test('the note kept beside a board always fits, whatever the language or picture address', () => {
  const card = extra => shareCard(sanitizeShareSnapshot(canvas(extra)));
  const long = card({ title: '美'.repeat(240), owner: '髪'.repeat(80), items: [{ id: 'i', imageUrl: 'https://img.example.com/' + 'a'.repeat(3000) }] });
  assert.ok(long.length < 1800, String(long.length)); assert.equal(JSON.parse(decodeURIComponent(long)).picture, undefined);
  assert.equal(JSON.parse(decodeURIComponent(card({}))).picture, 'https://img.example.com/a.png');
  const emoji = card({ title: '💄'.repeat(120), owner: 'x' + '💄'.repeat(39) }); assert.ok(emoji.length < 1800); JSON.parse(decodeURIComponent(emoji));
});

test('feedback reaches the owner only, is limited, and is removed when done', async () => {
  const e = env(), worker = await freshWorker(), from = ip => ({ 'cf-connecting-ip': ip });
  const send = (body, headers) => ask(e, '/api/feedback', post(body, headers), worker);
  assert.equal((await send({ text: 'The Save button <b>broke</b>', email: 'a@b.co' }, from('1.1.1.1'))).status, 201);
  assert.equal((await send({ text: '   ' }, from('1.1.1.2'))).status, 400);
  assert.equal((await send({ text: 'hi', email: 'nope' }, from('1.1.1.3'))).status, 400);
  assert.equal((await send({ text: 'x'.repeat(20_000) }, from('1.1.1.4'))).status, 400);
  assert.equal((await send({ text: 'hi' }, { ...from('1.1.1.5'), 'sec-fetch-site': 'cross-site' })).status, 403);
  await send({ text: 'x'.repeat(3000) }, from('1.1.1.6'));
  for (let i = 0; i < 3; i += 1) assert.equal((await send({ text: 'again' }, from('9.9.9.9'))).status, 201);
  assert.equal((await send({ text: 'again' }, from('9.9.9.9'))).status, 429);
  assert.equal((await ask(e, '/api/admin')).status, 404, 'nobody else can read it');
  const owner = { authorization: 'Bearer ana.a.a' };
  const { feedback } = await (await ask(e, '/api/admin', { headers: owner })).json();
  assert.equal(feedback.length, 5); assert.ok(feedback.every(note => note.text.length <= 1500)); assert.ok(feedback.some(note => note.text === 'The Save button <b>broke</b>' && note.email === 'a@b.co'));
  assert.doesNotMatch(JSON.stringify([...e.BUCKET.files]), /9\.9\.9\.9/, 'the address of the sender is not kept');
  e.BUCKET.files.set('shares/keep-me', { body: '{}' });
  for (const id of ['../shares/keep-me', 'keep-me', '', null]) assert.equal((await ask(e, '/api/admin', post({ id, action: 'feedback-done' }, owner))).status, 400);
  assert.equal((await ask(e, '/api/admin', post({ id: feedback[0].id, action: 'feedback-done' }, owner))).status, 200);
  assert.equal((await (await ask(e, '/api/admin', { headers: owner })).json()).feedback.length, 4); assert.ok(e.BUCKET.files.has('shares/keep-me'));
  const day = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < 200; i += 1) e.BUCKET.files.set(`feedback/${day}/${i}`, { body: '{}' });
  assert.equal((await send({ text: 'one more' }, from('1.1.1.8'))).status, 429, 'a flood cannot fill the storage');
});

test('old feedback is removed by the daily clean-up', async () => {
  const e = env(), day = ago => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
  e.BUCKET.files.set(`feedback/${day(120)}/old`, { body: '{}' }); e.BUCKET.files.set(`feedback/${day(3)}/new`, { body: '{}' });
  await (await freshWorker()).scheduled({}, e);
  assert.deepEqual([...e.BUCKET.files.keys()], [`feedback/${day(3)}/new`]);
});

test('finding a product looks at its name, brand and board, and ignores accents', () => {
  const list = [{ id: '1', title: 'Crème Riche', brand: 'Aveda', board: 'Hair' }, { id: '2', title: 'Lip oil', brand: 'Dior', board: 'Makeup bag' }, { id: '3', title: 'Oil cleanser', brand: 'DHC', board: '' }];
  const found = words => searchProducts(list, words).map(product => product.id).join('');
  assert.equal(found('creme'), '1'); assert.equal(found('OIL'), '23'); assert.equal(found('oil bag'), '2'); assert.equal(found('  '), '123'); assert.equal(found('zzz'), '');
});

test('the first screen, menus and information pages are in place', async () => {
  const app = await read('src/App.tsx');
  assert.match(app, /Everything you want to buy, in one place\./); assert.doesNotMatch(app, /Coming soon/);
  for (const name of ['help', 'privacy', 'terms', 'copyright']) { const html = await read(`public/${name}.html`); assert.match(html, /href="\/pages\.css"/); assert.match(html, /A contact address will be added here before launch\./); assert.equal(html.match(/aria-current="page"/g).length, 1); }
  assert.match(await read('public/privacy.html'), /When you send feedback/);
});

test('a Shopify store’s “no image” stand-in is never used, and its real photos are found for free', async () => {
  const real = globalThis.fetch, calls = [];
  const html = extra => `<html><head><link href="//brand.example.com/cdn/shop/t/1/a.css"><meta property="og:title" content="Boy Brow">${extra}<script type="application/ld+json">{"@type":"Product","name":"Boy Brow","image":"https://brand.example.com/cdn/shopifycloud/storefront/assets/no-image-2048-a2addb12_348x.gif","offers":{"price":"22.00","priceCurrency":"USD"}}</script></head></html>`;
  let shop = { featured_image: '//brand.example.com/cdn/shop/files/brow.png?v=1', images: ['//brand.example.com/cdn/shop/files/brow.png?v=1', '//brand.example.com/cdn/shop/files/no-image-50.gif'] };
  globalThis.fetch = async (url, options = {}) => { const u = new URL(url); calls.push(u.href);
    if (u.hostname === 'api.firecrawl.dev') return Response.json({ success: false }, { status: 500 });
    if (u.pathname.endsWith('.js')) return shop ? Response.json(shop) : new Response('', { status: 404 });
    if (u.hostname === 'brand.example.com') return new Response(html(''), { headers: { 'content-type': 'text/html' } });
    return new Response('', { status: 403 }); };
  try {
    const run = async path => (await ask({ ...env(), FIRECRAWL_API_KEY: 'f' }, '/api/extract-product', post({ url: 'https://brand.example.com' + path }))).json();
    const found = await run('/collections/brows/products/boy-brow');
    assert.equal(found.imageUrl, 'https://brand.example.com/cdn/shop/files/brow.png?v=1'); assert.deepEqual(found.imageUrls, [found.imageUrl]); assert.equal(found.price, '22.00');
    assert.ok(calls.includes('https://brand.example.com/products/boy-brow.js')); assert.ok(!calls.some(call => call.includes('firecrawl')), 'nothing was paid for');
    shop = null; calls.length = 0;
    const bare = await run('/products/boy-brow');
    assert.equal(bare.imageUrl, '', 'no picture is better than a “no image” sign'); assert.ok(calls.some(call => call.includes('firecrawl')), 'then the paid reader is asked');
  } finally { globalThis.fetch = real; }
});

test('what real beauty stores taught us: signs in names, run-together titles, shades that are sold out', async () => {
  const real = globalThis.fetch, asked = [];
  let page = '';
  globalThis.fetch = async (url, options = {}) => { const u = new URL(url); asked.push({ url: u.href, headers: options.headers });
    if (u.hostname === 'store.example.com') return u.pathname === '/a.jpg' ? new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]), { headers: { 'content-type': 'image/jpeg' } }) : new Response(page, { headers: { 'content-type': 'text/html' } });
    return new Response('', { status: 403 }); };
  const run = async (body, path = '/p') => { page = `<html><head>${body}</html>`; return (await ask(env(), '/api/extract-product', post({ url: 'https://store.example.com' + path }))).json(); };
  const data = product => `<script type="application/ld+json">${JSON.stringify({ '@type': 'Product', image: 'https://store.example.com/a.jpg', ...product })}</script>`;
  const offer = (availability, id, price = '25.00') => ({ price, priceCurrency: 'USD', availability: 'https://schema.org/' + availability, url: 'https://store.example.com/p?variant=' + id });
  try {
    assert.equal((await run(data({ name: 'botanical repair&trade; cr&egrave;me', offers: offer('InStock', 1) }))).title, 'botanical repair™ crème');
    assert.equal((await run(data({ name: 'MATTE REVOLUTIONPILLOW TALK', offers: offer('InStock', 1) }) + '</head><h1><span>MATTE REVOLUTION</span><span>PILLOW TALK</span></h1>')).title, 'MATTE REVOLUTION PILLOW TALK');
    assert.equal((await run(data({ name: 'Lip Oil', offers: offer('InStock', 1) }) + '</head><h1>Something else entirely</h1>')).title, 'Lip Oil');
    const shades = { name: 'Blush', offers: [offer('OutOfStock', 1), offer('InStock', 2, '18.00')] };
    assert.match((await run(data(shades))).availability, /InStock/, 'one sold-out shade does not sell out the product');
    const one = await run(data(shades), '/p?variant=1'); assert.match(one.availability, /OutOfStock/); assert.equal(one.price, '25.00');
    const two = await run(data(shades), '/p?variant=2'); assert.match(two.availability, /InStock/); assert.equal(two.price, '18.00', 'a link to one shade has that shade’s price');
    assert.match((await run(data({ name: 'Blush', offers: [offer('OutOfStock', 1), offer('OutOfStock', 2)] }))).availability, /OutOfStock/);
    const group = await run(`<script type="application/ld+json">${JSON.stringify({ '@type': 'ProductGroup', name: 'Blush', hasVariant: [{ name: 'Blush - Joy', offers: offer('InStock', 1) }] })}</script>`);
    assert.equal(group.price, '25.00'); assert.equal(group.title, 'Blush');
    asked.length = 0;
    assert.equal((await ask(env(), '/api/image-proxy?url=' + encodeURIComponent('https://store.example.com/a.jpg'))).status, 200);
    assert.match(asked.at(-1).headers.Accept, /image\/webp/); assert.match(asked.at(-1).headers['User-Agent'], /CuraImageProxy/, 'Cura always says who it is');
  } finally { globalThis.fetch = real; }
});
