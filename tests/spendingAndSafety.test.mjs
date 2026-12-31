// Paid lookup allowances, the dangerous-link check, report alerts and the daily clean-up on the hosted server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const shareSource = (await readFile(new URL('../src/publicShare.mjs', import.meta.url), 'utf8')).replace(/^export /gm, '');
const source = (await readFile(new URL('../worker/index.js', import.meta.url), 'utf8'))
  .replace('__CURA_STATIC_ASSETS__', '{}').replace('__CURA_SHARE_SERVICE__', () => `const {handlePublicShare,removeShare}=(()=>{${shareSource}\nreturn {handlePublicShare,removeShare};})();`);
let copy = 0;
const freshWorker = async () => (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64') + '#spend' + copy++)).default;
const bucket = () => {
  const files = new Map();
  return { files, head: async k => files.get(k) ?? null, get: async k => files.has(k) ? { text: async () => files.get(k).body, customMetadata: files.get(k).customMetadata } : null,
    put: async (k, body, o = {}) => { files.set(k, { body, customMetadata: o.customMetadata }); }, delete: async k => { for (const x of [k].flat()) files.delete(x); },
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
  await internet({ [SUPA]: (_url, o) => { assert.equal(o.headers.Authorization, 'Bearer ' + TOKEN); left -= 1; return Response.json(Math.max(-1, left)); } }, async calls => {
    const worker = await freshWorker(), signedIn = { authorization: 'Bearer ' + TOKEN };
    await ask(worker, e, 1, signedIn); assert.equal(count(calls, FIRE), 1);
    assert.equal((await (await ask(worker, e, 2, signedIn)).json()).importStatus, 'limit_reached');
    assert.equal(count(calls, FIRE), 1); assert.ok(![...e.BUCKET.files.keys()].some(key => key.startsWith('guest-imports/')));
  });
});

test('nothing is spent when the account cannot be checked, and a made-up sign-in counts as a visitor', async () => {
  const signedIn = { authorization: 'Bearer ' + TOKEN };
  await internet({ [SUPA]: () => new Response('', { status: 503 }) }, async calls => { await ask(await freshWorker(), env(), 1, signedIn); assert.equal(count(calls, FIRE), 0); });
  const e = env();
  await internet({ [SUPA]: () => new Response('{}', { status: 401 }) }, async calls => { await ask(await freshWorker(), e, 1, signedIn); assert.equal(count(calls, FIRE), 1); assert.equal([...e.BUCKET.files.keys()].filter(key => key.startsWith('guest-imports/')).length, 1); });
});

test('dangerous links are refused on import and on sharing, with the key kept out of the address', async () => {
  const google = url => Response.json(url.includes('evil') ? { threat: { threatTypes: ['SOCIAL_ENGINEERING'] } } : {});
  const e = env({ GOOGLE_WEB_RISK_API_KEY: 'secret-key' }), worker = await freshWorker();
  const share = links => worker.fetch(new Request('https://cura.test/api/shares', { method: 'POST', body: JSON.stringify({ version: 1, boards: [], items: links.map((link, i) => ({ id: 'i' + i, link })) }) }), e);
  await internet({ 'webrisk.googleapis.com': google }, async calls => {
    const answer = await worker.fetch(new Request('https://cura.test/api/extract-product', { method: 'POST', body: JSON.stringify({ url: 'https://evil.example/login' }) }), e);
    assert.equal(answer.status, 403); assert.equal(count(calls, 'evil.example'), 0);
    assert.equal((await share([...Array(9)].map((_, i) => 'https://good.example/' + i).concat('https://evil.example/x'))).status, 422);
    assert.equal(e.BUCKET.files.size, 0);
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
