import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {displayProductTitle,PRODUCT_TITLE_LIMIT} from '../src/canvas/productTitle.ts';
import {resolveItemPresentation} from '../src/presentation.ts';

test('short and exactly 80-character titles retain their original content',()=>{
 assert.equal(displayProductTitle('Form Micro Crop | Soft Matcha'),'Form Micro Crop | Soft Matcha');
 assert.equal(displayProductTitle('x'.repeat(PRODUCT_TITLE_LIMIT)),'x'.repeat(PRODUCT_TITLE_LIMIT));
});
test('a long title is capped only for display and uses one ellipsis',()=>{
 const long='😀'.repeat(120);
 assert.equal(displayProductTitle(long),'😀'.repeat(79)+'…');
 assert.equal(Array.from(displayProductTitle(long)).length,PRODUCT_TITLE_LIMIT);
 assert.equal(Array.from(long).length,120);
});
test('legacy overlay and routine phase preferences cannot reactivate removed controls',()=>{
 const board={defaultItemPresentation:{labelPlacement:'overlay',routinePhase:'AM'}};
 const resolved=resolveItemPresentation(board,{labelPlacement:'overlay',routinePhase:'PM'});
 assert.equal(resolved.labelPlacement,'below');
 assert.equal(resolved.routinePhase,'none');
});
test('owner and share labels use the same title cap and three-line wrap',()=>{
 const app=readFileSync('src/App.tsx','utf8');
 const share=readFileSync('src/ShareView.tsx','utf8');
 const css=readFileSync('src/canvas/share.css','utf8');
 assert.ok(app.includes('displayProductTitle(cardProductTitle(item))'));
 assert.ok(share.includes('displayProductTitle(item.name)'));
 assert.match(css,/\.shared-card-label strong\s*\{[\s\S]*?-webkit-line-clamp:3;line-clamp:3;[\s\S]*?white-space:normal/);
 assert.doesNotMatch(app,/<label>(Routine phase|Label placement)<select/);
});
