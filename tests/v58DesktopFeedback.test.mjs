import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { opensOnPrimaryTouch } from '../src/canvasActivation.ts';
import { fitContentFrame, contains } from '../src/canvas/geometry.ts';
import { snapshotRates, priceRate, summarizeProductCosts } from '../src/priceSnapshot.ts';
const app=await readFile(new URL('../src/App.tsx',import.meta.url),'utf8');
const worker=await readFile(new URL('../worker/index.js',import.meta.url),'utf8');
test('primary item taps select; long press and right click open contextual controls',()=>{
  for(const type of ['mouse','pen','']) for(const button of [0,1,2]) assert.equal(opensOnPrimaryTouch(type,button),false);
  assert.equal(opensOnPrimaryTouch('touch',0),true);assert.equal(opensOnPrimaryTouch('touch',2),false);
  assert.doesNotMatch(app,/opensOnPrimaryTouch\(lastItemPointerTypeRef\.current, 0\)\) showItemMenu/);
  assert.match(app,/showItemMenu\(productTarget, event.clientX, event.clientY\)/);
  assert.match(app,/onContextMenuCapture=\{openQuickAdd\}/);
  const marquee=app.slice(app.indexOf('if (selection && gesture.dragging)'),app.indexOf('const cancelBoardPointer'));
  assert.doesNotMatch(marquee,/setSelectionMenu\(\{/);
});
test('Add price dismisses menus and focuses the actual value field',()=>{
  const f=app.slice(app.indexOf('const openProductPriceEditor'),app.indexOf('const closeInspectorSurface'));
  for(const token of ['setItemMenu(null)','setBoardMenu(null)','setSelectionMenu(null)','setQuickAdd(null)','setItemDetailsOpenId(itemId)','input?.focus']) assert.ok(f.includes(token));
});
test('mixed native prices and estimates keep their total with a missing item',()=>{
  const fxSnapshot=snapshotRates({USD:1,CAD:1.4,EUR:.9},'2026-12-19');
  const total=summarizeProductCosts([{price:10,currency:'USD',fxSnapshot},{price:14,currency:'CAD',fxSnapshot},{price:5,currency:'USD',priceEstimated:true},{price:null,currency:'USD'}],'USD');
  assert.equal(total.amount,25);assert.equal(total.missing,1);assert.equal(total.estimated,true);
  assert.equal(total.convertedCount,3);assert.equal(total.conversionMissing,false);
});
test('saved import rates do not change after rates refresh',()=>{
  const item={price:140,currency:'CAD',fxSnapshot:snapshotRates({USD:1,CAD:1.4},'2026-12-19')};
  assert.ok(Math.abs(priceRate(item,'USD',{USD:1,CAD:2})-1/1.4)<1e-9);
  assert.ok(Math.abs(summarizeProductCosts([item],'USD',{USD:1,CAD:2}).amount-100)<1e-9);
  assert.equal(item.price,140);assert.equal(item.currency,'CAD');
});
test('unavailable conversion preserves original subtotals rather than a fake rate',()=>{
  const total=summarizeProductCosts([{price:20,currency:'USD'},{price:60,currency:'CAD'},{price:15,currency:'CAD'},{price:0,currency:'EUR'}],'USD',{});
  assert.equal(total.amount,20);assert.deepEqual(total.nativeSubtotals,{CAD:75,EUR:0});assert.equal(total.missing,0);assert.equal(total.conversionMissing,true);
  assert.equal(snapshotRates({USD:0,CAD:1.4}),undefined);
  assert.ok(Number.isNaN(priceRate({currency:'CAD'},'USD',{})));
});
test('group frame contains full card rectangles at all page edges and never exceeds finite page',()=>{
  const page={x:0,y:0,width:1800,height:1400}; const pad={top:145,left:28,right:28,bottom:36};
  for(const members of [[{x:0,y:0,width:200,height:300}],[{x:1580,y:1000,width:220,height:400}],[{x:80,y:150,width:250,height:380},{x:1450,y:900,width:300,height:430}]]){
    const frame=fitContentFrame(members,page,pad);assert.ok(frame);assert.ok(contains(page,frame));assert.ok(members.every(r=>contains(frame,r)));
  }
  const old={x:100,y:100,width:400,height:400};const added={x:600,y:650,width:230,height:390};const frame=fitContentFrame([added],page,pad,old);assert.ok(contains(frame,old));assert.ok(contains(frame,added));
  assert.equal(fitContentFrame([{x:1790,y:100,width:50,height:50}],page,pad),null);
});
test('hosted Worker has the exchange-rate GET route and validates positive USD-base rates',()=>{
  assert.match(worker,/url\.pathname === '\/api\/exchange-rates' && request\.method === 'GET'/);
  assert.match(worker,/data\?\.rates\?\.USD !== 1/);
  assert.match(worker,/exchangeRateCacheExpiresAt = Date\.now\(\) \+ 12 \* 60 \* 60 \* 1000/);
});

test('Worker serves validated live-rate fixture and returns 503 honestly on cold failure',async()=>{
 const original=globalThis.fetch;
 try {
   const shareSource=(await readFile(new URL('../src/publicShare.mjs',import.meta.url),'utf8')).replace(/^export /gm,'');
   const moduleCode=worker.replace('__CURA_STATIC_ASSETS__','{}').replace('__CURA_SHARE_SERVICE__',()=>`const {handlePublicShare,removeShare}=(()=>{${shareSource}\nreturn {handlePublicShare,removeShare};})();`);
   const dataUri='data:text/javascript;base64,'+Buffer.from(moduleCode).toString('base64');
   const {default:service}=await import(dataUri+'#v58-success');
   globalThis.fetch=async(url)=>{assert.equal(url,'https://open.er-api.com/v6/latest/USD');return Response.json({result:'success',rates:{USD:1,CAD:1.4,FAKE:-5,EUR:.9},time_last_update_utc:'2026-12-19'});};
   const response=await service.fetch(new Request('https://test.example/api/exchange-rates'),{});
   assert.equal(response.status,200);const payload=await response.json();assert.deepEqual(payload.rates,{USD:1,CAD:1.4,EUR:.9});assert.equal(payload.updatedAt,'2026-12-19');
   globalThis.fetch=async()=>{throw new Error('offline');};
   assert.equal((await service.fetch(new Request('https://test.example/api/exchange-rates'),{})).status,200);
   const {default:cold}=await import(dataUri+'#v58-fail');
   assert.equal((await cold.fetch(new Request('https://test.example/api/exchange-rates'),{})).status,503);
 } finally {globalThis.fetch=original;}
});
