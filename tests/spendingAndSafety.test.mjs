// Paid lookup allowances, the dangerous-link check, report alerts and the daily clean-up on the hosted server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const shareSource = (await readFile(new URL('../src/publicShare.mjs', import.meta.url), 'utf8')).replace(/^export /gm, '');
const labelSource = (await readFile(new URL('../src/productLabels.mjs', import.meta.url), 'utf8')).replace(/^export /gm, '');
const source = (await readFile(new URL('../worker/index.js', import.meta.url), 'utf8'))
  .replace('/*__CURA_PRODUCT_LABELS__*/', () => `const {asWord,isPrivate,kindOf,typeOf,labelsOf,isType,isPair}=(()=>{${labelSource}\nreturn {asWord,isPrivate,kindOf,typeOf,labelsOf,isType,isPair};})();`).replace('__CURA_STATIC_ASSETS__', '{}').replace('__CURA_SHARE_SERVICE__', () => `const {handlePublicShare,removeShare}=(()=>{${shareSource}\nreturn {handlePublicShare,removeShare};})();`);
let copy = 0;
const freshWorker = async () => (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64') + '#spend' + copy++)).default;
const bucket = () => {
  const files = new Map();
  return { files, head: async k => files.get(k) ?? null, get: async k => files.has(k) ? { text: async () => files.get(k).body, customMetadata: files.get(k).customMetadata } : null,
    put: async (k, body, o = {}) => { if (o.onlyIf && files.has(k)) return null; files.set(k, { body, customMetadata: o.customMetadata }); return {}; }, delete: async k => { for (const x of [k].flat()) files.delete(x); },
    list: async ({ prefix }) => ({ truncated: false, objects: [...files].filter(([k]) => k.startsWith(prefix)).map(([key, v]) => ({ key, customMetadata: v.customMetadata })) }) };
};
// Stands in for the internet: blocked stores, Firecrawl, Supabase, Google and Resend.
const internet = async (answers, run) => {
  const real = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, options = {}) => { const host = new URL(url).hostname; calls.push({ host, url: String(url), options }); return answers[host]?.(String(url), options) ?? new Response('', { status: 403 }); };
  try { await run(calls); } finally { globalThis.fetch = real; }
};
const count = (calls, host) => calls.filter(call => call.host === host).length;
const TOKEN = 'aaa.bbb.ccc', env = extra => ({ LINK_FILTER: 'off', FIRECRAWL_API_KEY: 'fc-test', BUCKET: bucket(), ...extra });
const ask = (worker, e, n, headers = {}) => worker.fetch(new Request('https://cura.test/api/extract-product', { method: 'POST', headers: { 'cf-connecting-ip': '203.0.113.5', ...headers }, body: JSON.stringify({ url: 'https://shop.example.com/p' + n }) }), e);
const SUPA = 'zxflvnrubwsgkpdvbivk.supabase.co', FIRE = 'api.firecrawl.dev';

test('a visitor gets 15 paid lookups a day, and the address is never stored', async () => {
  const e = env();
  await internet({}, async calls => {
    let last;
    for (let n = 0; n < 17; n += 1) last = await ask(await freshWorker(), e, n);
    assert.equal(count(calls, FIRE), 15);
    assert.equal(last.status, 200);
    assert.equal((await last.json()).importStatus, 'limit_reached');
    assert.equal(count(calls, 'shop.example.com'), 17, 'the free read still runs');
    assert.doesNotMatch([...e.BUCKET.files.keys()].join(), /203\.0\.113/);
  });
});

test('an account is counted by the database, not by address', async () => {
  let left = 1; const e = env();
  await internet({ [SUPA]: (url, o) => { assert.equal(o.headers.Authorization, 'Bearer ' + TOKEN); if (!url.endsWith('/take_import')) return Response.json({}); left -= 1; return Response.json(Math.max(-1, left)); } }, async calls => {
    const worker = await freshWorker(), signedIn = { authorization: 'Bearer ' + TOKEN };
    await ask(worker, e, 1, signedIn); assert.equal(count(calls, FIRE), 1);
    assert.equal((await (await ask(worker, e, 2, signedIn)).json()).importStatus, 'limit_reached');
    assert.equal(count(calls, FIRE), 1); assert.ok(![...e.BUCKET.files.keys()].some(key => key.includes('/guest-paid/')));
  });
});

test('nothing is spent when the account cannot be checked, and a made-up sign-in counts as a visitor', async () => {
  const signedIn = { authorization: 'Bearer ' + TOKEN };
  await internet({ [SUPA]: () => new Response('', { status: 503 }) }, async calls => { await ask(await freshWorker(), env(), 1, signedIn); assert.equal(count(calls, FIRE), 0); });
  const e = env();
  await internet({ [SUPA]: () => new Response('{}', { status: 401 }) }, async calls => { await ask(await freshWorker(), e, 1, signedIn); assert.equal(count(calls, FIRE), 1); assert.equal([...e.BUCKET.files.keys()].filter(key => key.includes('/guest-paid/')).length, 1); });
});

test('dangerous links are refused on import and on sharing, with the key kept out of the address', async () => {
  const google = url => Response.json(url.includes('evil') ? { threat: { threatTypes: ['SOCIAL_ENGINEERING'] } } : {});
  const e = env({ GOOGLE_WEB_RISK_API_KEY: 'secret-key' }), worker = await freshWorker();
  const share = links => worker.fetch(new Request('https://cura.test/api/shares', { method: 'POST', body: JSON.stringify({ version: 1, boards: [], items: links.map((link, i) => ({ id: 'i' + i, link })) }) }), e);
  await internet({ 'webrisk.googleapis.com': google }, async calls => {
    const answer = await worker.fetch(new Request('https://cura.test/api/extract-product', { method: 'POST', body: JSON.stringify({ url: 'https://evil.example/login' }) }), e);
    assert.equal(answer.status, 403); assert.equal(count(calls, 'evil.example'), 0);
    assert.equal((await share([...Array(9)].map((_, i) => 'https://good.example/' + i).concat('https://evil.example/x'))).status, 422);
    assert.ok(![...e.BUCKET.files.keys()].some(key => key.startsWith('shares/')));
    assert.equal((await share(['https://good.example/1'])).status, 201);
    assert.ok(calls.every(call => !call.url.includes('secret-key')));
  });
  await internet({ 'webrisk.googleapis.com': () => { throw new Error('down'); } }, async () => assert.equal((await share(['https://later.example/1'])).status, 201));
});

test('one email per reported board, and at most 10 a day', async () => {
  const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
  const e = env({ RESEND_API_KEY: 're_x', ALERT_EMAIL: 'owner@example.com' }), report = async n => (await freshWorker()).fetch(new Request(`https://cura.test/api/shares/${id(n)}/report`, { method: 'POST' }), e);
  for (let n = 0; n < 13; n += 1) e.BUCKET.files.set('shares/' + id(n), { body: '{}' });
  await internet({ 'api.resend.com': () => Response.json({ id: 'x' }) }, async calls => {
    await report(0); await report(0); assert.equal(count(calls, 'api.resend.com'), 1);
    const mail = JSON.parse(calls[0].options.body); assert.deepEqual(mail.to, ['owner@example.com']); assert.match(mail.text, new RegExp('share=' + id(0)));
    for (let n = 1; n < 13; n += 1) assert.equal((await report(n)).status, 200);
    assert.equal(count(calls, 'api.resend.com'), 10);
  });
  await internet({}, async calls => { e.RESEND_API_KEY = ''; e.BUCKET.files.delete('reports/' + id(1)); await report(1); assert.equal(calls.length, 0); });
});

test('the daily clean-up removes only what is out of date', async () => {
  const e = env(), day = new Date().toISOString().slice(0, 10), put = (k, expiresAt) => e.BUCKET.files.set(k, { body: '1', customMetadata: expiresAt ? { expiresAt: String(expiresAt) } : {} });
  put('shares/forever'); put('shares/old', Date.now() - 1000); put('shares/later', Date.now() + 1e6);
  put('guest-imports/2020-01-01/a'); put(`guest-imports/${day}/b`); put('alerts/2020-01-01'); put('alerts/' + day); put('reports/keep');
  await (await freshWorker()).scheduled({}, e);
  assert.deepEqual([...e.BUCKET.files.keys()].sort(), ['alerts/' + day, `guest-imports/${day}/b`, 'reports/keep', 'shares/forever', 'shares/later'].sort());
});

test('the whole site stops paying at the daily ceiling', async () => {
  const e = env({ PAID_LOOKUPS_PER_DAY: '3' });
  await internet({ [SUPA]: () => Response.json(20) }, async calls => {
    for (let n = 0; n < 6; n += 1) await ask(await freshWorker(), e, n, { authorization: 'Bearer ' + TOKEN });
    assert.equal(count(calls, FIRE), 3); assert.equal(count(calls, 'shop.example.com'), 6, 'free reading goes on');
  });
});

const RISK = 'webrisk.googleapis.com', BRAVE = 'api.search.brave.com';
const boardOf = links => JSON.stringify({ version: 1, title: 'T', boards: [], items: links.map((link, i) => ({ id: 'i' + i, link })) });
const shareAs = (worker, e, links, headers = {}) => worker.fetch(new Request('https://cura.test/api/shares', { method: 'POST', headers: { 'cf-connecting-ip': '203.0.113.5', ...headers }, body: boardOf(links) }), e);

test('strangers together can use only two thirds of a day, so members always have some left', async () => {
  const e = env({ PAID_LOOKUPS_PER_DAY: '9' });
  await internet({ [SUPA]: url => Response.json(url.includes('take_import') ? 20 : { id: '11111111-1111-4111-8111-111111111111' }) }, async calls => {
    for (let n = 0; n < 20; n += 1) await ask(await freshWorker(), e, n, { 'cf-connecting-ip': '203.0.113.' + n });
    assert.equal(count(calls, FIRE), 6);
    await ask(await freshWorker(), e, 50, { authorization: 'Bearer ' + TOKEN }); assert.equal(count(calls, FIRE), 7, 'a member still can');
  });
});

test('when storage cannot be read or written, nothing is spent', async () => {
  for (const broken of ['list', 'put']) {
    const e = env(); e.BUCKET[broken] = async () => { throw new Error('busy'); };
    await internet({}, async calls => { await ask(await freshWorker(), e, 1); assert.equal(count(calls, FIRE), 0, broken); });
  }
});

test('paid lookups can be kept for people with an account', async () => {
  await internet({ [SUPA]: () => Response.json(20) }, async calls => {
    const e = env({ GUEST_PAID_OFF: 'on' });
    await ask(await freshWorker(), e, 1); assert.equal(count(calls, FIRE), 0);
    await ask(await freshWorker(), e, 2, { authorization: 'Bearer ' + TOKEN }); assert.equal(count(calls, FIRE), 1);
  });
});

test('picture searches stop for one visitor at 60 a day and for everyone at the ceiling', async () => {
  const search = async (e, ip) => (await freshWorker()).fetch(new Request('https://cura.test/api/picture-search?q=hair', { headers: { 'cf-connecting-ip': ip } }), e);
  await internet({ [BRAVE]: () => Response.json({ results: [] }) }, async calls => {
    const e = env({ BRAVE_SEARCH_API_KEY: 'k', SEARCHES_PER_DAY: '99' });
    for (let n = 0; n < 65; n += 1) await search(e, '203.0.113.7');
    assert.equal(count(calls, BRAVE), 60);
    for (let n = 0; n < 20; n += 1) await search(e, '203.0.114.' + n);
    assert.equal(count(calls, BRAVE), 66); assert.equal((await search(e, '203.0.115.1')).status, 429);
  });
});

test('link checks are remembered, capped, and running out never counts as safe', async () => {
  const links = (n, from = 0) => Array.from({ length: n }, (_, i) => 'https://shop.example.com/' + (i + from));
  await internet({ [RISK]: () => Response.json({}) }, async calls => {
    const e = env({ GOOGLE_WEB_RISK_API_KEY: 'k' });
    assert.equal((await shareAs(await freshWorker(), e, links(30))).status, 201); assert.equal(count(calls, RISK), 30);
    assert.equal((await shareAs(await freshWorker(), e, links(30))).status, 201); assert.equal(count(calls, RISK), 30, 'not asked twice');
    assert.doesNotMatch([...e.BUCKET.files.keys()].join(), /shop\.example/, 'links are remembered only in scrambled form');
    // More new links than one request may check: it says so and carries on where it stopped.
    const first = await shareAs(await freshWorker(), e, links(70, 100)); assert.equal(first.status, 503); assert.equal((await first.json()).again, true);
    assert.equal((await shareAs(await freshWorker(), e, links(70, 100))).status, 201); assert.equal(count(calls, RISK), 100);
  });
  await internet({ [RISK]: () => Response.json({}) }, async calls => {
    const e = env({ GOOGLE_WEB_RISK_API_KEY: 'k', LINK_CHECKS_PER_DAY: '60' });
    for (let n = 0; n < 8; n += 1) await shareAs(await freshWorker(), e, links(10, n * 10), { 'cf-connecting-ip': '203.0.113.' + n });
    assert.equal(count(calls, RISK), 40);
    const refused = await shareAs(await freshWorker(), e, links(10, 900), { 'cf-connecting-ip': '203.0.113.99' });
    assert.equal(refused.status, 503); assert.match((await refused.json()).error, /can’t be shared until tomorrow/);
  });
  // The free plan's cap on outgoing calls.
  let left = 12;
  await internet({ [RISK]: () => { if (left-- <= 0) throw new Error('Too many subrequests.'); return Response.json({}); } }, async () => {
    const answer = await shareAs(await freshWorker(), env({ GOOGLE_WEB_RISK_API_KEY: 'k' }), links(30)); assert.equal(answer.status, 503); assert.equal((await answer.json()).again, true);
  });
});

test('one visitor can make 40 links a day; a dangerous link never uses one up', async () => {
  await internet({}, async () => {
    const e = env(); let made = 0;
    for (let n = 0; n < 45; n += 1) if ((await shareAs(await freshWorker(), e, ['https://shop.example.com/' + n])).status === 201) made += 1;
    assert.equal(made, 40);
  });
});

test('bought, removed and pairs from the page: only Cura\'s own words get through', async () => {
  const send = async body => { const sent = [], waits = []; await internet({ [SUPA]: (url, o) => { if (url.endsWith('/add_group_totals')) sent.push(...JSON.parse(o.body).entries); return Response.json(null); } }, async () => {
    await (await freshWorker()).fetch(new Request('https://cura.test/api/count', { method: 'POST', headers: { 'cf-connecting-ip': '203.0.113.9' }, body: JSON.stringify(body) }), env({ COUNTS_KEY: 'count-key' }), { waitUntil: p => waits.push(p) }); await Promise.all(waits); }); return sent; };
  assert.deepEqual(await send({ name: 'bought', detail: 'curl-cream|aveda' }), [['bought_type', 'curl-cream'], ['bought_brand', 'aveda']]);
  assert.deepEqual(await send({ name: 'removed', detail: 'my private note|Jane Smith 12 Elm St' }), []);
  assert.deepEqual(await send({ name: 'pair', detail: 'curl-cream.styling-gel|jane.smith|serum.serum|curl-cream.styling-gel' }), [['pair', 'curl-cream.styling-gel']]);
  assert.deepEqual(await send({ name: 'hair_type', detail: 'coily' }), []);
});

test('group totals: brands, kinds, prices and countries, each alone and never who', async () => {
  const sent = []; let ready = true;
  let page = '<meta property="og:title" content="Repair Hair Mask"><meta property="og:image" content="https://shop.example.com/a.jpg"><script type="application/ld+json">{"@type":"Product","name":"Repair Hair Mask","brand":"L’Oréal & Co","offers":{"price":"42.00","priceCurrency":"CAD"}}</script>';
  const run = async (host, headers = {}, body = {}) => { const e = env({ COUNTS_KEY: 'count-key' }), waits = [];
    await internet({ [host]: () => new Response(page, { headers: { 'content-type': 'text/html' } }), [SUPA]: (url, o) => { if (/add_(?:trends|group_totals)$/.test(url)) sent.push({ to: url.split('/').pop(), ...JSON.parse(o.body) }); return url.endsWith('/add_group_totals') && !ready ? Response.json({}, { status: 404 }) : Response.json(null); } }, async () => {
      await (await freshWorker()).fetch(new Request('https://cura.test/api/extract-product', { method: 'POST', headers: { 'content-length': '60', 'cf-ipcountry': 'CA', 'cf-connecting-ip': '203.0.113.9', ...headers }, body: JSON.stringify({ url: `https://${host}/p`, ...body }) }), e, { waitUntil: p => waits.push(p) }); await Promise.all(waits); }); return sent.splice(0); };
  const [one] = await run('shop.example.com');
  assert.deepEqual(one.entries, [['saves', 'all'], ['brand', 'loreal-and-co'], ['store', 'shop.example.com'], ['kind', 'haircare'], ['price', 'cad-25-to-50'], ['save_country', 'ca'], ['type', 'hair-mask'], ['hair_type', 'damaged'], ['format', 'mask']]);
  assert.doesNotMatch(JSON.stringify(one), /203\.0|\/p"/);
  assert.equal((await run('shop.example.com', { 'x-cura-quiet': '1' })).length, 0, 'people who said no are left out');
  assert.deepEqual((await run('shop.example.com', {}, { checking: true }))[0].entries, [['checked_brand', 'loreal-and-co'], ['checked_type', 'hair-mask']], 'a price check is not a save');
  ready = false; const late = await run('shop.example.com'); ready = true;
  assert.deepEqual(late.map(({ to }) => to), ['add_group_totals', 'add_trends']); assert.deepEqual(late[1].entries.map(([name]) => name), ['brand', 'store', 'kind', 'price', 'save_country'], 'before database part 8 the first totals carry on');
  const usual = page; page = page.replaceAll('Repair Hair Mask', 'Maternity Dress'); assert.equal((await run('shop.example.com')).length, 0, 'a private product is not counted at all'); page = usual;
  assert.ok(!(await run('www.etsy.com'))[0].entries.some(([name]) => name === 'brand'), 'private sellers’ names are left out');
});
