import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {productLabelUnit,DEFAULT_PRODUCT_TITLE_SIZE,DEFAULT_PRODUCT_PRICE_SIZE} from '../src/canvas/productTypography.ts';
test('normal cards use compact, constant title and price sizes',()=>{
 assert.equal(DEFAULT_PRODUCT_TITLE_SIZE,7.5);
 assert.equal(DEFAULT_PRODUCT_PRICE_SIZE,7);
 for(const height of [100,140,192,240,480]) {
  assert.equal(productLabelUnit(height),DEFAULT_PRODUCT_TITLE_SIZE);
 }
 assert.equal(productLabelUnit(),DEFAULT_PRODUCT_TITLE_SIZE);
});
test('only short cards reduce type to preserve the title and price within their height',()=>{
 for(const height of [96,26.5,15,480]){
  const unit=productLabelUnit(height);
  assert.ok(unit>0);
  assert.ok(unit*8.8<=height+1e-8);
  assert.ok(unit*(3*1.15*1.2+1.15*1.066666667+2*.8*1.2+.6)<height);
 }
});
test('both the live resize preview and committed card use height-safe, width-independent type, also used in share view',()=>{
 const owner=readFileSync('src/App.tsx','utf8');
 const viewer=readFileSync('src/ShareView.tsx','utf8');
 assert.ok(owner.includes('productLabelUnit(member.rect.height)'));
 assert.ok(owner.includes('productLabelUnit(item.cardSize?.height!==undefined?rect.height:undefined)'));
 assert.ok(viewer.includes('productLabelUnit(item.rect.height)'));
});

test('product labels use almost the full width and fixed card artwork grows into reclaimed space',()=>{
 const css=readFileSync('src/canvas/share.css','utf8');
 assert.match(css,/\.sticker:not\(\.layered-template-product\) \.sticker-art\{flex:1 1 auto/);
 assert.match(css,/\.sticker:not\(\.layered-template-product\) \.sticker-meta\{[\s\S]*?width:100%;max-width:100%/);
 assert.match(css,/\.shared-art\{flex:1 1 auto/);
});
