import test from 'node:test';
import assert from 'node:assert/strict';
import {captureBoardMove,applyBoardMove} from '../src/canvas/boardMove.ts';
import {respectCanvasLocks} from '../src/canvas/lockProtection.ts';
const rect=(x,y,width,height)=>({x,y,width,height});
const locked={id:'locked',x:130,y:180,locked:true,scale:1.4,title:'Locked product'};
const free={id:'free',x:300,y:190,locked:false,scale:.8};
const other={id:'other',x:700,y:600,locked:true};
const outfit={id:'board',itemIds:['locked','free'],customLeft:100,customTop:100,customWidth:450,customHeight:400,
  elements:[{id:'decor',locked:true,x:20,y:15,width:80,height:25}]};
const model={items:[locked,free,other],outfits:[outfit,{id:'otherBoard',itemIds:['other'],locked:true}]};
const page=rect(0,0,1000,800);
const snapshot=captureBoardMove(outfit,rect(100,100,450,400),[locked,free].map(i=>({id:i.id,rect:rect(i.x,i.y,100,150)})));
const move=(m,x,y,s=snapshot)=>applyBoardMove(m,s,{x,y},page);
test('locked and unlocked products translate together; locks, sizes, decor and unrelated boards stay intact',()=>{
 const result=move(model,125,80);
 assert.deepEqual(result.items[0],{...locked,x:255,y:260});
 assert.deepEqual(result.items[1],{...free,x:425,y:270});
 assert.equal(result.items[2],other);
 assert.deepEqual(result.outfits[0],{...outfit,customLeft:225,customTop:180});
 assert.equal(result.outfits[0].elements,outfit.elements);
 assert.equal(result.outfits[1],model.outfits[1]);
});
test('whole-board repeat drag updates use original baseline, clamp within page, and cancel exactly',()=>{
 const first=move(model,80,100);
 const second=move(first,90,120);
 assert.equal(second.items[0].x,220);assert.equal(second.items[0].y,300);
 assert.equal(move(second,90,120),second);
 const bounded=move(second,10000,-10000);
 assert.equal(bounded.outfits[0].customLeft,550);assert.equal(bounded.outfits[0].customTop,0);
 assert.deepEqual(move(bounded,0,0),model);
});
test('explicit canvas or board locks and stale board membership reject the entire transaction',()=>{
 for(const state of [{...model,locked:true},{...model,outfits:[{...outfit,locked:true},model.outfits[1]]},{...model,outfits:[{...outfit,itemIds:['free']},model.outfits[1]]}]){
  assert.equal(move(state,50,50),state);
 }
});
test('independent locked product moves are still rejected by ordinary mutation protection',()=>{
 const moved=move(model,12,13);
 const proposed={...moved,items:moved.items.map(i=>i.id==='locked'?{...i,x:i.x+99}:i)};
 assert.equal(respectCanvasLocks(moved,proposed),moved);
});
test('automatically laid out boards retain automatic frame geometry when translated',()=>{
 const auto={...outfit,customLeft:undefined,customTop:undefined};
 const modelAuto={...model,outfits:[auto,model.outfits[1]]};
 const snap=captureBoardMove(auto,rect(100,100,450,400),snapshot.members);
 const result=move(modelAuto,32,16,snap);
 assert.equal(result.outfits[0],auto);assert.equal(result.items[0].x,162);
});
