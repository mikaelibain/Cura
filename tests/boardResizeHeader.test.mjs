import test from 'node:test';
import assert from 'node:assert/strict';
import {captureBoardResize, resizeBoardFrame, projectBoardResize, applyBoardResize, boardHeaderLayout, fitBoardHeader} from '../src/canvas/boardResize.ts';
import {contains} from '../src/canvas/geometry.ts';

const frame={x:100,y:100,width:600,height:500};
const page={x:0,y:0,width:1800,height:1400};
const outfit={id:'board',name:'Long descriptive board title',budget:150,itemIds:['locked','unlocked']};
const members=[
 {id:'locked',rect:{x:130,y:250,width:180,height:210},scale:1,artHeight:170},
 {id:'unlocked',rect:{x:360,y:270,width:140,height:220},scale:.8,artHeight:150},
];
const model={items:members.map(m=>({id:m.id,locked:m.id==='locked'})),outfits:[outfit]};
const header=boardHeaderLayout(outfit,frame,116);
const snapshot=captureBoardResize(outfit,frame,members,header);
test('corner resize protects measured title and budget, and scales locked and unlocked cards proportionally',()=>{
 for(const h of ['nw','ne','sw','se']){
  for(const factor of [-1,1]){
   const next=resizeBoardFrame(snapshot,h,{x:factor*(h.includes('w')?480:-480),y:factor*(h.includes('n')?404:-404)},page);
   const r=projectBoardResize(snapshot,next);
   const fit=fitBoardHeader(next,r.headerLayout);
   assert.ok(fit.top+fit.scale*r.headerLayout.height<r.headerLayout.inset);
   assert.ok(fit.left+fit.scale*fit.width<=next.width);
   for(const [i,m] of r.members.entries()){
    assert.ok(contains(r.content,m.rect));
    assert.ok(Math.abs((m.rect.y-r.content.y)/r.content.height-(members[i].rect.y-snapshot.source.y)/snapshot.source.height)<1e-9);
    assert.ok(Math.abs(m.rect.height/r.content.height-members[i].rect.height/snapshot.source.height)<1e-9);
    assert.ok(Math.abs(m.rect.width/next.width-members[i].rect.width/frame.width)<1e-9);
   }
   const updated=applyBoardResize(model,snapshot,next);
   assert.notEqual(updated,model);assert.equal(updated.items[0].locked,true);
   assert.equal(updated.items[1].locked,false);assert.deepEqual(updated.outfits[0].headerLayout,r.headerLayout);
  }
 }
});
test('a legacy card overlapping the heading is repaired by resize',()=>{
 const legacy=captureBoardResize(outfit,frame,[{...members[0],rect:{...members[0].rect,y:130}},members[1]],header);
 const r=projectBoardResize(legacy,{...frame,width:120,height:96});
 assert.ok(r.members.every(m=>contains(r.content,m.rect)));
});
test('longer titles and newly visible budgets are fitted within the saved header lane',()=>{
 const next={...frame,width:140,height:100};
 const lane=boardHeaderLayout({...outfit,headerLayout:{inset:30,width:564,height:116}},next,240);
 const fit=fitBoardHeader(next,lane);
 assert.ok(fit.top+fit.scale*240<lane.inset);
});
test('authored template artwork does not acquire a default heading lane',()=>{
 assert.equal(boardHeaderLayout({...outfit,presentation:{hasAuthoredTitle:true}},frame,116),undefined);
 assert.equal(boardHeaderLayout({...outfit,presentation:{layeredTemplate:true}},frame,116),undefined);
});

for(const handle of ['n','s','e','w']) test(handle+' edge changes only the board around fixed products',()=>{
 const decorated={...outfit,elements:[{id:'label',x:130,y:205,width:90,height:30,rotation:20}]};
 const snap=captureBoardResize(decorated,frame,members,header);
 for(const amount of [-420,65]){
  const next=resizeBoardFrame(snap,handle,{x:amount,y:amount},page);
  const preview=projectBoardResize(snap,next);
  const updated=applyBoardResize({...model,outfits:[decorated]},snap,next);
  assert.equal(updated.items,model.items);
  assert.equal(updated.outfits[0].customWidth,next.width);
  assert.equal(updated.outfits[0].customHeight,next.height);
  assert.equal(next.x+preview.elements[0].x,230);
  assert.equal(next.y+preview.elements[0].y,305);
  assert.equal(preview.elements[0].width,90);
  assert.deepEqual(preview.members.map(m=>m.rect),members.map(m=>m.rect));
  assert.ok(members.every(m=>contains(preview.content,m.rect)));
 }
});

test('titles ease down gently with a smaller board and stay readable',()=>{
 const empty={id:'empty',name:'Board 1',budget:null,itemIds:[]}, wide={x:100,y:100,width:780,height:620};
 const lane=boardHeaderLayout(empty,wide,62), snap=captureBoardResize(empty,wide,[],lane);
 const size=width=>{const next={...wide,width,headerHeight:62};return fitBoardHeader(next,projectBoardResize(snap,next).headerLayout).scale;};
 assert.equal(size(780),1);assert.equal(size(1200),1);
 assert.ok(size(360)<1&&size(360)>size(298));
 assert.ok(size(298)>.8&&size(298)<.9);
 // Boards shrunk by the old rule, which squeezed the title to a third, recover without being touched.
 const old={...empty,headerLayout:{inset:80,width:744,height:62}}, small={x:100,y:100,width:298,height:464};
 assert.ok(fitBoardHeader(small,boardHeaderLayout(old,small,62)).scale>.8);
 const half={...frame,width:300,height:400,headerHeight:100}, products=projectBoardResize(snapshot,half);
 assert.ok(fitBoardHeader(half,products.headerLayout).scale>.8);
 assert.ok(products.members.every(m=>contains(products.content,m.rect)));
});
test('making a board small and then big again gives the title its original room',()=>{
 const small={...frame,width:260,height:260,headerHeight:150}, once=projectBoardResize(snapshot,small);
 const back=projectBoardResize(captureBoardResize(outfit,small,once.members,once.headerLayout),{...frame,headerHeight:116});
 assert.equal(back.headerLayout.inset,header.inset);assert.equal(back.headerLayout.width,header.width);
});
