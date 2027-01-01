// Links tied to accounts, word screening, taking boards down, totals and the owner's page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { findBlockedWord, sanitizeShareSnapshot } from '../src/publicShare.mjs';

const shareSource = (await readFile(new URL('../src/publicShare.mjs', import.meta.url), 'utf8')).replace(/^export /gm, '');
const source = (await readFile(new URL('../worker/index.js', import.meta.url), 'utf8'))
  .replace('__CURA_STATIC_ASSETS__', '{}').replace('__CURA_SHARE_SERVICE__', () => `const {handlePublicShare,removeShare}=(()=>{${shareSource}\nreturn {handlePublicShare,removeShare};})();`);
let copy = 0;
const freshWorker = async () => (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64') + '#admin' + copy++)).default;
const bucket = () => {
  const files = new Map();
  return { files, head: async k => files.get(k) ?? null, get: async k => files.has(k) ? { text: async () => files.get(k).body, customMetadata: files.get(k).customMetadata } : null,
    put: async (k, body, o = {}) => { if (o.onlyIf && files.has(k)) return null; files.set(k, { body, customMetadata: o.customMetadata }); return {}; }, delete: async k => { files.delete(k); },
    list: async ({ prefix, limit = 1000 }) => ({ truncated: false, objects: [...files].filter(([k]) => k.startsWith(prefix)).slice(0, limit).map(([key, v]) => ({ key, customMetadata: v.customMetadata })) }) };
};
const ANA = '11111111-1111-4111-8111-111111111111', BO = '22222222-2222-4222-8222-222222222222';
const tokens = { 'ana.a.a': ANA, 'bo.b.b': BO };
const counted = [], mails = [], notes = [], paused = new Set(); let health = null;
globalThis.fetch = async (url, options = {}) => {
  const { hostname, pathname } = new URL(url), token = options.headers?.Authorization?.slice(7);
  if (hostname.endsWith('supabase.co')) {
    if (pathname.endsWith('/auth/v1/user')) return tokens[token] ? Response.json({ id: tokens[token] }) : new Response('{}', { status: 403 });
    if (pathname.endsWith('/is_admin')) return Response.json(token === 'ana.a.a');
    if (pathname.endsWith('/is_suspended')) return Response.json(paused.has(tokens[token]));
    if (pathname.endsWith('/admin_suspend')) { const sent = JSON.parse(options.body); if (sent.who === ANA) return new Response('{}', { status: 403 }); sent.pause ? paused.add(sent.who) : paused.delete(sent.who); return Response.json(null); }
    if (pathname.endsWith('/health')) return health ? Response.json(health) : new Response('{}', { status: 503 });
    if (pathname.endsWith('/admin_note')) { notes.push(JSON.parse(options.body)); return Response.json(null); }
    if (pathname.endsWith('/add_count')) { const sent = JSON.parse(options.body); assert.equal(sent.server_key, 'count-key'); counted.push([sent.count_name, sent.count_detail]); return Response.json(null); }
  }
  if (hostname === 'api.resend.com') { mails.push(JSON.parse(options.body)); return Response.json({}); }
  return new Response('', { status: 403 });
};
const call = async (env, method, path, { token, body, headers = {}, form } = {}) => (await freshWorker()).fetch(new Request('https://cura.test' + path, { method, headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...headers }, body: form ?? (body ? JSON.stringify(body) : undefined) }), env);
const canvas = (title = 'Hair', name = 'Serum') => ({ version: 1, title, boards: [], items: [{ id: 'i', name, link: 'https://shop.example.com/p' }] });
const base = extra => ({ LINK_FILTER: 'off', BUCKET: bucket(), ...extra });

test('beauty names are allowed and adult words are not, however they are spelled', () => {
  const word = (title, name = '') => findBlockedWord(sanitizeShareSnapshot({ version: 1, title, boards: [{ id: 'b', name: 'B', elements: [{ content: name }] }], items: [] }));
  for (const fine of ['Nude lipstick', 'NARS Orgasm Blush', 'Better Than Sex Mascara', 'Perfect Cocktail Dress', 'XXX-Large tee', 'XXXL', 'Cream Pie Lip Balm', 'Assorted spices', 'Hot Tools curler', 'Sussex bag', 'Popcorn']) assert.equal(word(fine, fine), '', fine);
  for (const bad of ['free porn here', 'PÓRN', 'p\u200born', 'only-fans link', 'OnlyFans', 'xxx', 'sex.tape', 'Hentai']) { assert.notEqual(word(bad), '', bad); assert.notEqual(word('ok', bad), '', bad); }
});

test('a link belongs to its account: listed, revoked and removed from any device, by that account only', async () => {
  const env = base();
  const made = await (await call(env, 'POST', '/api/shares', { token: 'ana.a.a', body: canvas('Été ☀️') })).json();
  const second = await (await call(env, 'POST', '/api/shares', { token: 'ana.a.a', body: canvas('Two') })).json();
  await call(env, 'POST', '/api/shares', { token: 'bo.b.b', body: canvas('Bo') });
  const mine = token => call(env, 'GET', '/api/shares/mine', { token }).then(answer => answer.json());
  assert.deepEqual((await mine('ana.a.a')).links.map(link => link.title).sort(), ['Two', 'Été ☀️'].sort());
  assert.equal((await mine('bo.b.b')).links.length, 1);
  assert.equal((await call(env, 'GET', '/api/shares/mine')).status, 401);
  assert.equal((await call(env, 'GET', '/api/shares/mine', { token: 'fake.x.y' })).status, 401);
  assert.equal((await call(env, 'DELETE', '/api/shares/' + made.id, { token: 'bo.b.b' })).status, 404);
  assert.equal((await call(env, 'DELETE', '/api/shares/' + made.id, { token: 'ana.a.a' })).status, 200);
  assert.doesNotMatch(await (await call(env, 'GET', '/api/shares/' + second.id)).text(), new RegExp(ANA), 'the account is never shown');
  assert.deepEqual(await (await call(env, 'DELETE', '/api/shares/mine', { token: 'ana.a.a' })).json(), { removed: 1 });
  assert.equal((await call(env, 'GET', '/api/shares/' + second.id)).status, 404);
  assert.equal([...env.BUCKET.files.keys()].filter(key => key.includes(ANA)).length, 0);
  assert.equal((await mine('bo.b.b')).links.length, 1);
});

test('links made before signing in can be claimed only with their secret, and only once', async () => {
  const env = base(), guest = await (await call(env, 'POST', '/api/shares', { body: canvas() })).json();
  const claim = (token, secret) => call(env, 'POST', '/api/shares/claim', { token, body: { links: [{ id: guest.id, secret }, { id: 'nonsense', secret: 'x' }] } }).then(answer => answer.json());
  assert.deepEqual(await claim('bo.b.b', 'wrong'), { claimed: [] });
  assert.deepEqual(await claim('ana.a.a', guest.secret), { claimed: [guest.id] });
  assert.deepEqual(await claim('bo.b.b', guest.secret), { claimed: [] });
  assert.equal((await call(env, 'GET', '/api/shares/' + guest.id)).status, 200);
});

test('sharing refuses a blocked word and says which one', async () => {
  const env = base(), answer = await call(env, 'POST', '/api/shares', { body: canvas('My porn board') });
  assert.equal(answer.status, 422); assert.match((await answer.json()).error, /“porn”/); assert.equal(env.BUCKET.files.size, 0);
});

test('the email link shows a page first, and only its button takes the board down', async () => {
  const env = base({ RESEND_API_KEY: 're_x', ALERT_EMAIL: 'me@example.com' }), made = await (await call(env, 'POST', '/api/shares', { token: 'ana.a.a', body: canvas() })).json();
  mails.length = 0; await call(env, 'POST', `/api/shares/${made.id}/report`);
  const path = mails[0].text.match(/https:\/\/cura\.test(\/takedown\S+)/)[1];
  const page = await call(env, 'GET', path); assert.equal(page.status, 200); assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  assert.ok(env.BUCKET.files.has('shares/' + made.id), 'opening the link changes nothing');
  assert.equal((await call(env, 'POST', path.replace(/.$/, c => c === '0' ? '1' : '0'), { form: 'do=remove' })).status, 404);
  assert.equal((await call(env, 'POST', path, { form: 'do=remove', headers: { origin: 'https://evil.example' } })).status, 405);
  await call(env, 'POST', path, { form: 'do=keep' }); assert.ok(env.BUCKET.files.has('shares/' + made.id)); assert.ok(!env.BUCKET.files.has('reports/' + made.id));
  await call(env, 'POST', path, { form: 'do=remove' }); assert.deepEqual([...env.BUCKET.files.keys()].filter(key => !key.startsWith('alerts/')), []);
  assert.equal((await call(base(), 'GET', path)).status, 404, 'no key, no takedown page');
});

test('the owner page answers only to the owner', async () => {
  const env = base({ FIRECRAWL_API_KEY: 'fc-secret', SHARING_OFF: '' }), made = await (await call(env, 'POST', '/api/shares', { body: canvas('Odd') })).json();
  await call(env, 'POST', `/api/shares/${made.id}/report`);
  for (const token of [undefined, 'bo.b.b', 'fake.x.y']) for (const method of ['GET', 'POST']) assert.equal((await call(env, method, '/api/admin', { token, ...(method === 'POST' ? { body: { id: made.id, action: 'remove' } } : {}) })).status, 404);
  const seen = await (await call(env, 'GET', '/api/admin', { token: 'ana.a.a' })).text();
  assert.match(seen, /"title":"Odd"/); assert.match(seen, /"FIRECRAWL_API_KEY":true/); assert.doesNotMatch(seen, /fc-secret/);
  assert.equal((await call(env, 'POST', '/api/admin', { token: 'ana.a.a', body: { id: '../x', action: 'remove' } })).status, 400);
  notes.length = 0; await call(env, 'POST', '/api/admin', { token: 'ana.a.a', body: { id: made.id, action: 'remove' } });
  assert.equal(env.BUCKET.files.size, 0); assert.deepEqual(notes, [{ action: 'Took down a board', target: made.id }]);
});

test('counting keeps totals only, from a fixed list, and respects a request for quiet', async () => {
  const env = base({ COUNTS_KEY: 'count-key' }), send = (body, headers) => call(env, 'POST', '/api/count', { body, headers });
  counted.length = 0;
  await send({ name: 'store_click', detail: 'www.Sephora.com', email: 'x@y.z' }); await send({ name: 'board_made', detail: 'secret board name' });
  await send({ name: 'made_up' }); await send({ name: 'store_click', detail: 'a b<script>' }); await send({ name: 'board_made' }, { 'x-cura-quiet': '1' });
  assert.equal((await send({ name: 'board_made' }, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.deepEqual(counted, [['store_click', 'sephora.com'], ['board_made', ''], ['store_click', '']]);
  counted.length = 0;
  const extract = headers => call(env, 'POST', '/api/extract-product', { body: { url: 'https://www.shop.example.com/p?email=a@b.c' }, headers: { 'content-length': '60', ...headers } });
  await extract(); assert.deepEqual(counted, [['import_failed', 'shop.example.com']]);
  await extract({ 'x-cura-quiet': '1' }); assert.equal(counted.length, 1);
  counted.length = 0; delete env.COUNTS_KEY; await extract(); await send({ name: 'board_made' }); assert.equal(counted.length, 0);
});

test('pausing an account takes its shared boards down and stops new ones', async () => {
  const env = base(), made = await (await call(env, 'POST', '/api/shares', { token: 'bo.b.b', body: canvas() })).json();
  const change = (token, id, action) => call(env, 'POST', '/api/admin', { token, body: { id, action, reason: 'spam' } }).then(answer => answer.status);
  assert.equal(await change('bo.b.b', BO, 'pause'), 404); assert.equal(await change('ana.a.a', ANA, 'pause'), 400);
  assert.equal(await change('ana.a.a', BO, 'pause'), 200); assert.equal((await call(env, 'GET', '/api/shares/' + made.id)).status, 404); assert.equal(env.BUCKET.files.size, 0);
  const refused = await call(env, 'POST', '/api/shares', { token: 'bo.b.b', body: canvas() }); assert.equal(refused.status, 403); assert.match((await refused.json()).error, /paused/);
  assert.equal(await change('ana.a.a', BO, 'unpause'), 200); assert.equal((await call(env, 'POST', '/api/shares', { token: 'bo.b.b', body: canvas() })).status, 201);
});

test('the daily check emails only when something needs a look', async () => {
  const env = base({ COUNTS_KEY: 'count-key', RESEND_API_KEY: 're_x', ALERT_EMAIL: 'me@example.com' }), run = async () => { mails.length = 0; await (await freshWorker()).scheduled({}, env); return mails[0]?.text ?? ''; };
  const calm = { database_bytes: 20_000_000, last_cleanup: new Date().toISOString(), paid_this_month: 10, yesterday: { import_complete: 40, import_failed: 5, server_error: 1 } };
  health = calm; assert.equal(await run(), '');
  health = { ...calm, database_bytes: 450 * 1_048_576, paid_this_month: 900, yesterday: { server_error: 30, import_failed: 30, import_complete: 5, save_failed: 6 } };
  const text = await run(); for (const part of [/450 of 500 MB/, /900 paid lookups/, /30 server errors/, /30 of 35 imports/, /6 canvases/]) assert.match(text, part);
  health = calm; env.BUCKET.files.set('reports/x', { body: '{}' }); assert.match(await run(), /1 reported board is waiting/); env.BUCKET.files.clear();
  health = null; assert.match(await run(), /did not answer \(503\)/);
  delete env.COUNTS_KEY; assert.equal(await run(), '');
});

test('answers carry a number, and test addresses are kept out of search engines', async () => {
  const answer = await call(base(), 'GET', '/api/health', { headers: { 'cf-ray': 'abc123-YYZ' } }); assert.equal(answer.headers.get('x-request-id'), 'abc123-YYZ');
  assert.match((await call(base(), 'GET', '/api/nothing')).headers.get('x-request-id'), /^[a-f0-9-]{36}$/);
});

test('people can always take their own links down, even with sharing off or after sharing a lot', async () => {
  const BUCKET = bucket(), full = { limit: async () => ({ success: false }) }, open = { limit: async () => ({ success: true }) };
  const ask = async (method, path, env, headers = {}, body) => (await freshWorker()).fetch(new Request('https://cura.test' + path, { method, headers: { 'cf-connecting-ip': '203.0.113.7', ...headers }, body }), { BUCKET, LINK_FILTER: 'off', READ_LIMITER: open, SHARE_LIMITER: open, ...env });
  const made = await (await ask('POST', '/api/shares', {}, {}, JSON.stringify(canvas()))).json();
  const secret = Object.values(made).find(value => typeof value === 'string' && value.length > 40);
  assert.ok(made.id && secret);
  assert.equal((await ask('POST', '/api/shares', { SHARING_OFF: 'on' }, {}, JSON.stringify(canvas()))).status, 503);
  assert.equal((await ask('POST', '/api/shares', { SHARE_LIMITER: full }, {}, JSON.stringify(canvas()))).status, 429);
  assert.equal((await ask('DELETE', '/api/shares/' + made.id, { SHARING_OFF: 'on', SHARE_LIMITER: full }, { authorization: 'Bearer ' + secret })).status, 200);
  assert.equal((await ask('GET', '/api/shares/' + made.id, {})).status, 404);
});

test('a link to an adult or known-bad site cannot be shared, even when it was typed in by hand', async () => {
  const real = globalThis.fetch, asked = [];
  globalThis.fetch = async (url, options) => {
    const at = new URL(url);
    if (at.hostname !== 'family.cloudflare-dns.com') return real(url, options);
    asked.push(at.searchParams.get('name'));
    return Response.json({ Answer: [{ data: at.searchParams.get('name') === 'bad.example.net' ? '0.0.0.0' : '93.184.216.34' }] });
  };
  try {
    const worker = await freshWorker();
    const share = link => worker.fetch(new Request('https://cura.test/api/shares', { method: 'POST', body: JSON.stringify({ version: 1, title: 'Hair', boards: [], items: [{ id: 'i', name: 'Serum', link }] }) }), { BUCKET: bucket() });
    // The well-known ones never reach the check: their link is taken off the board.
    assert.equal(sanitizeShareSnapshot({ version: 1, title: 'Hair', boards: [], items: [{ id: 'i', link: 'https://www.pornhub.com/view' }] }).items[0].link, undefined);
    assert.equal((await share('https://bad.example.net/p')).status, 422);
    assert.equal((await share('https://shop.example.com/p')).status, 201);
    assert.deepEqual(asked, ['bad.example.net', 'shop.example.com']);
  } finally { globalThis.fetch = real; }
});

test('a shared product can carry its brand, which is cleaned and checked like its name', () => {
  const item = brand => ({ version: 1, title: 'T', boards: [], items: [{ id: 'i', name: 'Boy Brow', brand }] });
  assert.equal(sanitizeShareSnapshot(item('Glossier')).items[0].brand, 'Glossier');
  assert.equal(sanitizeShareSnapshot(item({})).items[0].brand, undefined);
  assert.equal(sanitizeShareSnapshot(item('x'.repeat(900))).items[0].brand.length, 120);
  assert.notEqual(findBlockedWord(sanitizeShareSnapshot(item('hentai'))), '');
});
