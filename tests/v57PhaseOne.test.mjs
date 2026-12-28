import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fitCameraToRect,clampCameraToPage} from '../src/viewportTransform.ts';
import {contains,resizeFrame,rotatedBounds} from '../src/canvas/geometry.ts';
import {sectionSnapshot,moveSectionFromSnapshot} from '../src/sections.ts';
const page={x:0,y:0,width:1800,height:1400};
test('portrait fit and camera clamp preserve visible frame without crossing header/footer',()=>{
 const area={x:24,y:194,width:342,height:480};
 const object={x:80,y:230,width:620,height:300};
 const camera=clampCameraToPage(fitCameraToRect(object,area),area,page);
 const project={x:camera.x+object.x*camera.zoom,y:camera.y+object.y*camera.zoom,width:camera.zoom*object.width,height:camera.zoom*object.height};
 assert.ok(contains(area,project));
 const far=clampCameraToPage({x:-9999,y:-9999,zoom:1},area,page);
 assert.equal(far.x+page.width,area.x+area.width);assert.equal(far.y+page.height,area.y+area.height);
 const near=clampCameraToPage({x:9999,y:9999,zoom:1},area,page);
 assert.equal(near.x,area.x);assert.equal(near.y,area.y);
});
test('section shrink at every corner contains child and retains opposite corner',()=>{
 const frame={x:30,y:165,width:755,height:425},child={x:80,y:230,width:620,height:300};
 for(const corner of ['nw','ne','sw','se']){
  const west=corner.endsWith('w'),north=corner.startsWith('n');
  const next=resizeFrame(frame,corner,{x:west?1000:-1000,y:north?1000:-1000},page,child,240,160);
  assert.ok(contains(next,child));assert.ok(contains(page,next));
  assert.equal(west?next.x+next.width:next.x,west?frame.x+frame.width:frame.x);
  assert.equal(north?next.y+next.height:next.y,north?frame.y+frame.height:frame.y);
 }
});
test('legacy out-of-page content cannot force a resize past the finite page',()=>{
 const r={x:1200,y:1000,width:500,height:300};
 const result=resizeFrame(r,'se',{x:900,y:900},page,{x:1300,y:1100,width:1000,height:1000});
 assert.ok(contains(page,result));
 assert.equal(result.x+result.width,1800);assert.equal(result.y+result.height,1400);
});
test('section moving is snapshot-based and preserves lock and missing frame origins',()=>{
 const board={items:[{id:'item',x:90,y:110,locked:true}],outfits:[{id:'board',itemIds:['item']}],sections:[{id:'group',x:30,y:30,width:400,height:400,itemIds:[],boardIds:['board']}]};
 const snapshot=sectionSnapshot(board,board.sections[0]);
 const first=moveSectionFromSnapshot(board,'group',50,20,snapshot);
 const next=moveSectionFromSnapshot(first,'group',60,30,snapshot);
 assert.deepEqual([next.items[0].x,next.items[0].y,next.items[0].locked],[150,140,true]);
 assert.equal(next.outfits[0].customLeft,undefined);
 const restored=moveSectionFromSnapshot(next,'group',0,0,snapshot);
 assert.equal(JSON.stringify(restored),JSON.stringify(board));
});
test('rotated decoration bounds include the visual corners',()=>{
 const r={x:10,y:20,width:100,height:40};
 const b=rotatedBounds(r,90);assert.ok(Math.abs(b.width-40)<1e-8);assert.ok(Math.abs(b.height-100)<1e-8);
 assert.equal(b.x,40);assert.equal(b.y,-10);
});
