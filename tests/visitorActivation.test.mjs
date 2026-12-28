import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldOpenProductLink } from '../src/canvasActivation.ts';
test('view mode opens linked products on a single click or keyboard activation', () => {
 assert.equal(shouldOpenProductLink(false,'click',true),true);
 assert.equal(shouldOpenProductLink(false,'double-click',true),false);
 assert.equal(shouldOpenProductLink(false,'enter',true),true);
 assert.equal(shouldOpenProductLink(false,'double-click',false),false);
});
test('edit mode never navigates away when selecting or editing a product', () => {
 for(const activation of ['click','double-click','enter']) assert.equal(shouldOpenProductLink(true,activation,true),false);
});
