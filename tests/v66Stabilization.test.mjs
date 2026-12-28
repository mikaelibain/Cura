import test from 'node:test';
import assert from 'node:assert/strict';
import {captureBoardResize,resizeBoardFrame,projectBoardResize,applyBoardResize} from '../src/canvas/boardResize.ts';
import {contains} from '../src/canvas/geometry.ts';
import {sanitizeShareSnapshot,handlePublicShare} from '../src/publicShare.mjs';
import {captureResponsiveLayout,responsiveCamera} from '../src/canvas/responsiveLayout.ts';
const frame={x:100,y:100,width:600,height:500},page={x:0,y:0,width:1800,height:1400};
const outfit={id:'board',itemIds:['locked','free'],elements:[{id:'text',type:'text',x:30,y:20,width:100,height:30,rotation:15,locked:true,fontSize:20}]};
const members=[{id:'locked',rect:{x:150,y:180,width:180,height:210},scale:1,artHeight:170},{id:'free',rect:{x:380,y:210,width:140,height:220},scale:.8,artHeight:150}];
const snapshot=captureBoardResize(outfit,frame,members);
const model={items:[{id:'locked',locked:true},{id:'free',locked:false},{id:'unrelated',x:1100,y:90}],outfits:[outfit]};
test('all eight parent axes preserve opposite anchors, containment, relative coordinates and locked members',()=>{
 for(const h of ['n','s','e','w','nw','ne','sw','se']){
  const delta={x:h.includes('w')?200:-200,y:h.includes('n')?160:-160};
  const next=resizeBoardFrame(snapshot,h,delta,page);
  const result=projectBoardResize(snapshot,next);
  assert.ok(result.members.every(m=>contains(next,m.rect)));
  if(h.includes('w'))assert.equal(next.x+next.width,frame.x+frame.width);
  if(h.includes('n'))assert.equal(next.y+next.height,frame.y+frame.height);
  if(h.includes('e'))assert.equal(next.x,frame.x);
  if(h.includes('s'))assert.equal(next.y,frame.y);
  for(const [i,m] of result.members.entries()){
   assert.ok(Math.abs((m.rect.x-next.x)/next.width-(members[i].rect.x-frame.x)/frame.width)<1e-9);
   assert.ok(Math.abs(m.rect.width/next.width-members[i].rect.width/frame.width)<1e-9);
  }
  const updated=applyBoardResize(model,snapshot,next);
  assert.notEqual(updated,model);assert.equal(updated.items[0].locked,true);assert.equal(updated.items[2],model.items[2]);
  assert.equal(updated.outfits[0].elements[0].locked,true);assert.equal(updated.outfits[0].clipContents,false);
  assert.deepEqual(projectBoardResize(snapshot,next),result);
 }
});
test('locked parent/canvas blocks transaction; minimum frame is respected',()=>{
 const next=resizeBoardFrame(snapshot,'se',{x:-1000,y:-1000},page);
 assert.equal(next.width,120);assert.equal(next.height,96);
 for(const locked of [{...model,locked:true},{...model,outfits:[{...outfit,locked:true}]}])assert.equal(applyBoardResize(locked,snapshot,next),locked);
});
test('mobile browser chrome changes preserve zoom and world center',()=>{
 const layout=captureResponsiveLayout(page,[{id:'b',kind:'board',label:'B',rect:frame}]);
 const v={x:-150,y:-160,zoom:1.4};
 const r=responsiveCamera(layout,{x:0,y:0,width:390,height:650},{x:0,y:0,width:390,height:590},v,null,true);
 assert.equal(r.view.zoom,v.zoom);
});
const raw={version:1,owner:'Fixture',title:'Test',page,allowCopy:false,privateToken:'secret',notes:'private',boards:[{id:'b',name:'Board',rect:frame,notes:'private',elements:[]}],items:[{id:'i',rect:members[0].rect,artHeight:170,link:'https://example.com/product',privatePrice:123,title:'hidden name',notes:'private',bought:false}]};
test('public snapshot strips arbitrary owner fields and hidden metadata',()=>{
 const data=sanitizeShareSnapshot(raw);assert.equal(data.total,undefined);assert.equal(data.items[0].name,undefined);assert.equal(data.items[0].price,undefined);assert.equal(data.items[0].bought,undefined);assert.equal(data.items[0].notes,undefined);assert.equal(data.privateToken,undefined);assert.equal(data.items[0].link,'https://example.com/product');
});
test('public storage is immutable and revocable only with the matching secret',async()=>{
 const records=new Map(),bucket={put:async(k,body,options)=>records.set(k,{body,customMetadata:options.customMetadata}),get:async k=>records.has(k)?{text:async()=>records.get(k).body}:null,head:async k=>records.get(k),delete:async k=>records.delete(k)};
 const origin='https://cura.test',url=origin+'/api/shares';
 const create=await handlePublicShare(new Request(url,{method:'POST',body:JSON.stringify(raw)}),bucket);assert.equal(create.status,201);
 const {id,secret}=await create.json(),path=url+'/'+id,read=await handlePublicShare(new Request(path),bucket);
 assert.equal(read.status,200);assert.deepEqual(await read.json(),sanitizeShareSnapshot(raw));assert.equal(read.headers.get('cache-control'),'no-store');
 assert.equal((await handlePublicShare(new Request(path,{method:'PUT',body:'{}'}),bucket)).status,405);
 assert.equal((await handlePublicShare(new Request(path,{method:'DELETE',headers:{Authorization:'Bearer incorrect'}}),bucket)).status,404);
 assert.equal((await handlePublicShare(new Request(path,{method:'DELETE',headers:{Authorization:'Bearer '+secret}}),bucket)).status,200);
 assert.equal((await handlePublicShare(new Request(path),bucket)).status,404);
});
