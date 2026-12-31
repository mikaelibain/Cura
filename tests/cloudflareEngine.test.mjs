import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Cloudflare refuses fetch(..., { redirect: 'error' }) and the call never leaves, although Node allows it.
// 'manual' is as safe: a redirect is never followed, so a key is never sent anywhere else.
test('server calls only use redirect settings that Cloudflare accepts', () => {
  for (const file of ['../worker/index.js', '../src/publicShare.mjs']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /redirect:\s*['"]error['"]/, file);
  }
});

test('the admin page can scroll, although the canvas behind it never does', () => {
  const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
  assert.match(read('../src/styles.css'), /^body \{[^}]*overflow: hidden/m);
  assert.match(read('../src/account/account.css'), /body:has\(\.admin\) \{ overflow: auto; \}/);
});
