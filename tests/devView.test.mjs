import assert from 'node:assert/strict';
import test from 'node:test';
import { visitorBoardSnapshot } from '../src/devView.mjs';
import { makeEditableCopy } from '../src/sharing.ts';

test('visitor snapshot exposes presentation while excluding private purchases and account fields', () => {
 const original = { ownerId:'private-owner', email:'private@example.test', items:[{id:'p',title:'Brush',sourceUrl:'',imageUrl:'/brush.png',price:20,currency:'CAD',x:5,y:6,createdAt:'now',notes:'PRIVATE',purchasePrice:9,bought:true,receipts:['PRIVATE'],templateMarker:{content:'(01)',x:1,y:2}}],outfits:[{id:'b',name:'Pink Girl',itemIds:['p'],budget:99,budgetCurrency:'CAD',customWidth:735,customHeight:920,elements:[{id:'t',type:'text',content:'Pink Girl',x:3,y:4,width:100,height:20}],presentation:{layeredTemplate:true}}] };
 const publicCopy = visitorBoardSnapshot(original);
 assert.equal(publicCopy.ownerId,undefined);assert.equal(publicCopy.email,undefined);
 assert.equal(publicCopy.items[0].purchasePrice,undefined);assert.equal(publicCopy.items[0].receipts,undefined);
 assert.equal(publicCopy.items[0].notes,'');assert.equal(publicCopy.items[0].bought,false);assert.equal(publicCopy.outfits[0].budget,null);
 assert.equal(publicCopy.items[0].price,20);assert.equal(publicCopy.items[0].templateMarker.content,'(01)');
 const temporary=makeEditableCopy(publicCopy,'visitor','dev-preview');
 temporary.items[0].title='My copy';temporary.outfits[0].elements[0].content='Changed';
 assert.equal(original.items[0].title,'Brush');assert.equal(publicCopy.items[0].title,'Brush');assert.equal(original.outfits[0].elements[0].content,'Pink Girl');
 assert.notEqual(temporary.items[0].id,original.items[0].id);
});
