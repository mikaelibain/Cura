import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {boardAtPoint,findOpenPlacement,outsideBoardPositions,overlaps,contains,placeBoardCard} from '../src/canvas/geometry.ts';
import {duplicateBoardLayout} from '../src/canvas/boardDuplicate.ts';
const page={x:0,y:0,width:1800,height:1400};
const a={x:100,y:100,width:450,height:500},b={x:650,y:100,width:450,height:500};
const boards=[{id:'a',rect:a},{id:'b',rect:b}];
test('release on a different board selects that board; a free-canvas release selects none',()=>{
 assert.equal(boardAtPoint(boards,{x:700,y:250}).id,'b');
 assert.equal(boardAtPoint(boards,{x:550.1,y:300}),undefined);
 assert.equal(boardAtPoint(boards,{x:130,y:250}).id,'a');
});
test('topmost locked board is not skipped or dropped through',()=>{
 const locked={id:'locked',locked:true,rect:{...a}};
 assert.equal(boardAtPoint([...boards,locked],{x:200,y:220}).id,'locked');
});
test('rectangle size passed with x/y cannot override the placement search position',()=>{
 const point=findOpenPlacement(a,a,page,[a],16);
 assert.ok(point);
 assert.ok(!overlaps({...a,...point},a,16));
});
test('drops just beyond board edge place the entire item outside all boards',()=>{
 const item={id:'x',rect:{x:510,y:250,width:180,height:200}};
 const result=outsideBoardPositions([item],page,[a,b]);
 assert.ok(result);
 const next={...item.rect,...result.get('x')}; assert.ok(contains(page,next));assert.ok(!overlaps(a,next,12));assert.ok(!overlaps(b,next,12));
});
test('manual removal moves a group together and fully outside its board',()=>{
 const group=[{id:'x',rect:{x:180,y:250,width:100,height:100}},{id:'y',rect:{x:300,y:290,width:100,height:100}}];
 const result=outsideBoardPositions(group,page,[a,b]);
 assert.ok(result);
 const x=result.get('x'),y=result.get('y');assert.equal(y.x-x.x,120);assert.equal(y.y-x.y,40);
 for(const c of group){const r={...c.rect,...result.get(c.id)};assert.ok(contains(page,r));assert.ok(!overlaps(a,r));assert.ok(!overlaps(b,r));}
});
test('valid free-canvas release stays exactly where released; no free space fails without moving',()=>{
 const card={id:'x',rect:{x:1200,y:500,width:100,height:150}};
 assert.deepEqual(outsideBoardPositions([card],page,[a,b]).get('x'),{x:1200,y:500});
 assert.equal(outsideBoardPositions([card],page,[page]),null);
});
test('new membership placement honors the actual drop point rather than the old coordinates',()=>{
 const dropped={x:735,y:230,width:150,height:150};
 const p=placeBoardCard(b,dropped,page,[],{header:100});assert.deepEqual(p.card,dropped);assert.deepEqual(p.frame,b);
});
test('duplicate board retains items, budget, presentation and geometry with independent IDs',()=>{
 const source={id:'a',name:'Outfits',itemIds:['x','y'],budget:400,presentation:{style:'paper'},elements:[{id:'e',x:15,y:20}],locked:true};
 const items=[{id:'x',x:180,y:250,createdAt:'old',locked:true,price:25,notes:'keep'},{id:'y',x:310,y:280,createdAt:'old',price:45}];
 let n=0;const result=duplicateBoardLayout(source,items,a,[a,b],page,{width:6000,height:4800},()=>String(++n));
 assert.ok(result);assert.equal(result.outfit.name,'Outfits (Copy)');assert.equal(result.outfit.budget,400);assert.deepEqual(result.outfit.presentation,source.presentation);
 assert.notEqual(result.outfit.id,source.id);assert.notEqual(result.outfit.elements[0].id,'e');assert.equal(result.items[0].price,25);assert.equal(result.items[0].notes,'keep');assert.equal(result.items[0].locked,true);assert.equal(result.outfit.locked,true);
 assert.equal(result.items[0].x-result.outfit.customLeft,80);assert.equal(result.items[0].y-result.outfit.customTop,150);
 assert.deepEqual(result.outfit.itemIds,result.items.map(i=>i.id));assert.deepEqual(source.itemIds,['x','y']);assert.equal(items[0].locked,true);
 assert.ok(!overlaps({...a,x:result.outfit.customLeft,y:result.outfit.customTop},a,24));
});
test('copy of an empty board creates a frame and grows the page only when required',()=>{
 const source={id:'original',name:'Full',itemIds:[]};
 const original={x:0,y:0,width:600,height:500};
 const r=duplicateBoardLayout(source,[],original,[original],original,{width:2000,height:2000});
 assert.ok(r);assert.ok(r.expanded);assert.equal(r.items.length,0);assert.equal(r.outfit.customWidth,600);assert.equal(r.outfit.customHeight,500);
 assert.equal(duplicateBoardLayout(source,[],original,[original],original,{width:600,height:500}),null);
});
test('legacy very wide template preview can duplicate below rather than expand width beyond limit',()=>{
 const original={x:10539,y:780,width:780,height:620},legacy={x:0,y:0,width:21844,height:1400};
 const r=duplicateBoardLayout({id:'x',name:'Board',itemIds:[]},[],original,[{x:0,y:0,width:21844,height:1400}],legacy,{width:6000,height:4800});
 assert.ok(r);assert.equal(r.canvasSize.width,21844);assert.ok(r.outfit.customTop>=1424);
});
test('share strip measured lane physically reserves space and is not full width',()=>{
 const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8'),css=readFileSync(new URL('../src/canvas/editor.css',import.meta.url),'utf8');
 assert.match(app,/strip\.getBoundingClientRect\(\)\.bottom-shell\.getBoundingClientRect\(\)\.top\+12/);
 assert.match(css,/width:min\(34rem,calc\(100%/);assert.match(css,/data-share-open="true"\] > \.board \{ margin-block-start:var\(--share-canvas-top/);
 assert.match(app,/aria-label="Place product on"/);assert.match(app,/>Duplicate board<\/button>/);
});
