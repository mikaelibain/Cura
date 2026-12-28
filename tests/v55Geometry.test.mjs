import test from 'node:test';
import assert from 'node:assert/strict';
import {resizeUniform,resizeFrame,clampDelta,findPlacement,contains} from '../src/canvas/geometry.ts';
import {pasteCopies} from '../src/canvas/clipboard.ts';
const page={x:0,y:0,width:1800,height:1400};
test('all four resize anchors retain opposite corner and uniform card aspect',()=>{
 const r={x:100,y:150,width:218,height:360};
 for(const c of ['nw','ne','sw','se']){
  const w=c.endsWith('w'),n=c.startsWith('n');
  const p=resizeUniform(r,c,{x:w?-80:80,y:n?-90:90},1,page);
  assert.ok(contains(page,p));assert.ok(Math.abs(p.width/p.height-r.width/r.height)<1e-9);
  assert.ok(Math.abs((w?p.x+p.width:p.x)-(w?r.x+r.width:r.x))<1e-7);
  assert.ok(Math.abs((n?p.y+p.height:p.y)-(n?r.y+r.height:r.y))<1e-7);
 }
});
test('frame resize leaves fixed child geometry contained and clamps page',()=>{
 const r={x:100,y:100,width:500,height:500},child={x:200,y:220,width:218,height:300};
 const p=resizeFrame(r,'nw',{x:1000,y:1000},page,child);
 assert.ok(contains(p,child));assert.ok(contains(page,p));assert.equal(p.x+p.width,600);assert.equal(p.y+p.height,600);
});
test('group move applies a single bounded delta and respects grandfathered violation',()=>{
 assert.deepEqual(clampDelta({x:100,y:100,width:250,height:400},{x:-999,y:9999},page),{x:-100,y:900});
 assert.equal(clampDelta({x:-10,y:0,width:100,height:100},{x:-50,y:0},page).x,0);
});
test('placement preserves unobstructed intended location and avoids collisions',()=>{
 const size={width:218,height:390};const anchor={x:42,y:60};
 assert.deepEqual(findPlacement(anchor,size,page,[]),anchor);
 const next=findPlacement(anchor,size,page,[{...anchor,...size}]);assert.ok(next);assert.notDeepEqual(next,anchor);assert.ok(contains(page,{...next,...size}));
 assert.equal(findPlacement(anchor,{width:3000,height:390},page,[]),null);
});
test('copy preserves relative arrangement and unlocks new IDs; cut retains original IDs',()=>{
 const items=[{id:'a',x:10,y:10,locked:true,createdAt:'x'},{id:'b',x:90,y:20,locked:false,createdAt:'x'}];
 const rects=items.map(i=>({...i,width:50,height:60}));
 const copies=pasteCopies(items,rects,{x:300,y:400},page,false,()=>crypto.randomUUID());
 assert.equal(copies[1].x-copies[0].x,80);assert.equal(copies[0].locked,false);assert.notEqual(copies[0].id,'a');
 const cut=pasteCopies(items,rects,{x:200,y:300},page,true);assert.equal(cut[0].id,'a');assert.equal(cut[0].locked,true);
});
import {initialHistory,changeHistory} from '../src/boardHistory.ts';
import {moveItemsBetweenBoards} from '../src/boardUx.ts';
test('background metadata merges through undo and redo without creating history entry',()=>{
 let state=initialHistory({items:[{id:'x',x:0,title:'placeholder'}],outfits:[]});
 state=changeHistory(state,{type:'edit',group:1,update:b=>({...b,items:b.items.map(i=>({...i,x:25}))})});
 state=changeHistory(state,{type:'system',update:b=>({...b,items:b.items.map(i=>({...i,title:'resolved'}))})});
 assert.equal(state.past.length,1);
 const undone=changeHistory(state,{type:'undo'});assert.equal(undone.board.items[0].x,0);assert.equal(undone.board.items[0].title,'resolved');
 assert.equal(changeHistory(undone,{type:'redo'}).board.items[0].x,25);
});
test('explicitly created frame survives membership transfer; transient frame is removed',()=>{
 const boards=[{id:'explicit',itemIds:['x'],preserveWhenEmpty:true},{id:'transient',itemIds:['y']},{id:'destination',itemIds:[]}];
 const moved=moveItemsBetweenBoards(boards,'destination',['x','y']);
 assert.deepEqual(moved.map(b=>b.id),['explicit','destination']);assert.deepEqual(moved[0].itemIds,[]);assert.deepEqual(moved[1].itemIds,['x','y']);
});
