import test from 'node:test';
import assert from 'node:assert/strict';
import { settleResize,unitsAt } from '../src/canvas/workspace.ts';
import { respectCanvasLocks } from '../src/canvas/lockProtection.ts';

const rect=(x,y,width,height)=>({x,y,width,height});
const units=[{id:'a',rect:rect(600,400,720,640)},{id:'b',rect:rect(3600,1500,700,800)},{id:'c',loose:true,rect:rect(3200,900,300,280)}];
const screenRect=(frame,id)=>{const r=unitsAt(units,frame.offsets).find(u=>u.id===id).rect,v=frame.view;return rect(v.x+r.x*v.zoom,v.y+r.y*v.zoom,r.width*v.zoom,r.height*v.zoom);};
const inside=(r,area)=>r.x>=area.x-1&&r.y>=area.y-1&&r.x+r.width<=area.x+area.width+1&&r.y+r.height<=area.y+area.height+1;
test('the selected board stays wholly on screen at every window size, and going back is exact',()=>{
 const old=JSON.stringify(units),first=rect(24,95,1872,850),rest={view:{x:-450,y:-200,zoom:1},area:first,offsets:{}};
 for(const [w,h] of [[1920,1080],[1280,800],[768,1024],[390,844],[320,568],[2560,1440]]) {
  const area=rect(12,120,w-24,Math.max(32,h-200)),out=settleResize({units},rest,area,'a');
  assert.ok(inside(screenRect(out,'a'),area),`${w}x${h}`);
 }
 assert.deepEqual(settleResize({units},rest,first,'a').view,rest.view);
 assert.equal(JSON.stringify(units),old);
});
const item=(id,locked=false)=>({id,locked,title:id,x:10,y:20,scale:1,price:15});
const fixture={items:[item('a',true),item('b'),item('c')],outfits:[{id:'o',name:'Locked board',itemIds:['b'],locked:true,customWidth:300,elements:[]},{id:'p',name:'Other board',itemIds:['c'],locked:false}],canvasSize:{width:900,height:900}};
test('lock protection covers metadata, parent membership, dimensions, and explicit unlock/delete/purchase',()=>{
 const next=structuredClone(fixture);
 next.items[0]={...next.items[0],title:'accidental',x:400,scale:2,bought:true};
 next.items[1].price=99;
 next.outfits[0]={...next.outfits[0],name:'accidental',customWidth:900,itemIds:['a','b']};
 next.outfits[1].itemIds=['b','c'];
 const result=respectCanvasLocks(fixture,next);
 assert.equal(result.items[0].title,'a');assert.equal(result.items[0].x,10);assert.equal(result.items[0].scale,1);assert.equal(result.items[0].bought,true);
 assert.equal(result.items[1].price,15);assert.equal(result.outfits[0].name,'Locked board');assert.equal(result.outfits[0].customWidth,300);
 assert.deepEqual(result.outfits[0].itemIds,['b']);assert.deepEqual(result.outfits[1].itemIds,['c']);
 const unlocked=respectCanvasLocks(fixture,{...fixture,items:fixture.items.map(i=>i.id==='a'?{...i,locked:false}:i),outfits:fixture.outfits.map(o=>o.id==='o'?{...o,locked:false}:o)});
 assert.equal(unlocked.items[0].locked,false);assert.equal(unlocked.outfits[0].locked,false);
 const deleted=respectCanvasLocks(fixture,{...fixture,items:fixture.items.filter(i=>i.id==='c'),outfits:fixture.outfits.filter(o=>o.id==='p')});
 assert.deepEqual(deleted.items.map(i=>i.id),['c']);assert.deepEqual(deleted.outfits.map(o=>o.id),['p']);
});
test('workspace lock accepts unlock and explicit deletion but not additions or page resizing',()=>{
 const old={...fixture,locked:true};
 const next={...old,locked:false,canvasSize:{width:5000,height:5000},items:[...old.items.slice(1),item('new')],outfits:[...old.outfits,{id:'new',itemIds:['new']}]};
 const result=respectCanvasLocks(old,next);
 assert.equal(result.locked,false);assert.deepEqual(result.canvasSize,old.canvasSize);assert.deepEqual(result.items.map(i=>i.id),['b','c']);assert.deepEqual(result.outfits.map(o=>o.id),['o','p']);
});
