import test from 'node:test';
import assert from 'node:assert/strict';
import { captureResponsiveLayout,projectResponsiveLayout,responsiveCamera,chooseResponsiveTarget,compactCanvas } from '../src/canvas/responsiveLayout.ts';
import { respectCanvasLocks } from '../src/canvas/lockProtection.ts';

const rect=(x,y,width,height)=>({x,y,width,height});
const page=rect(0,0,4800,2600);
const layout=captureResponsiveLayout(page,[
 {id:'a',label:'Board A',kind:'board',rect:rect(600,400,720,640)},
 {id:'i',label:'Item',kind:'item',parentId:'a',rect:rect(720,540,180,230)},
 {id:'b',label:'Board B',kind:'board',rect:rect(3600,1500,700,800)},
 {id:'c',label:'Solo',kind:'item',rect:rect(3200,900,300,280)}
]);
test('parent-relative geometry round-trips and scales relative to resized pages',()=>{
 const projected=projectResponsiveLayout(layout);
 const item=projected.find(t=>t.id==='i').rect;
 for(const k of ['x','y','width','height']) assert.ok(Math.abs(item[k]-rect(720,540,180,230)[k])<1e-8);
 const doubled=projectResponsiveLayout(layout,rect(0,0,9600,5200)).find(t=>t.id==='i').rect;
 assert.ok(Math.abs(doubled.x-1440)<1e-8);assert.ok(Math.abs(doubled.height-460)<1e-8);
});
test('reflow preserves focused parent and leaves every destination reachable across viewport matrix',()=>{
 const old=JSON.stringify(layout);let previous=rect(24,95,1872,850),view={x:-450,y:-200,zoom:1};
 for(const [w,h] of [[1920,1080],[1280,800],[768,1024],[390,844],[844,390],[320,568],[2560,1440]]) {
  const area=rect(12,120,w-24,Math.max(32,h-200));
  const out=responsiveCamera(layout,previous,area,view,'i',compactCanvas(w,h));
  const target=projectResponsiveLayout(layout).find(t=>t.id===out.targetId).rect;
  assert.equal(out.targetId,'a');
  assert.ok(out.view.x+target.x*out.view.zoom>=area.x-1);
  assert.ok(out.view.y+target.y*out.view.zoom>=area.y-1);
  assert.ok(out.view.x+(target.x+target.width)*out.view.zoom<=area.x+area.width+1);
  assert.ok(out.view.y+(target.y+target.height)*out.view.zoom<=area.y+area.height+1);
  for(const id of ['b','c']) assert.equal(responsiveCamera(layout,area,area,out.view,id,true).targetId,id);
  previous=area;view=out.view;
 }
 assert.equal(JSON.stringify(layout),old);
 assert.equal(chooseResponsiveTarget(layout,{x:3700,y:1500}).id,'b');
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
test('explicit navigator focus survives landscape-to-small phone even if the camera was panned',()=>{
 const area=rect(24,235,272,156);
 const result=responsiveCamera(layout,rect(24,150,796,80),area,{x:10,y:10,zoom:.1},'b',true);
 const target=projectResponsiveLayout(layout).find(t=>t.id==='b').rect;
 assert.equal(result.targetId,'b');
 assert.ok(result.view.x+target.x*result.view.zoom>=area.x-1);
 assert.ok(result.view.x+(target.x+target.width)*result.view.zoom<=area.x+area.width+1);
});
