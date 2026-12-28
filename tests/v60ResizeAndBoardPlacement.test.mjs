import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {placeBoardCard,resizeFrame,resizeProductEdge,resizeHandles,contains} from '../src/canvas/geometry.ts';
const page={x:0,y:0,width:2000,height:1600},frame={x:100,y:100,width:500,height:500};
const options={header:100};
test('returning a distant product reuses board space without changing the frame',()=>{
 const card={x:1500,y:1100,width:150,height:170};
 const p=placeBoardCard(frame,card,page,[],options);
 assert.deepEqual(p.frame,frame);assert.ok(contains(frame,p.card));assert.ok(p.card.y>=200);
});
test('re-adding into a crowded board finds free space with smallest single-axis growth',()=>{
 const existing={x:112,y:200,width:476,height:388};
 const p=placeBoardCard(frame,{x:1500,y:1100,width:150,height:180},page,[existing],options);
 assert.equal(p.frame.x,frame.x);assert.equal(p.frame.y,frame.y);
 assert.equal(p.frame.height,frame.height);assert.equal(p.frame.width,662);
 assert.ok(contains(p.frame,p.card));assert.ok(p.card.x>=existing.x+existing.width+12);
});
test('existing valid placement and locked position are preserved',()=>{
 const card={x:140,y:240,width:140,height:160};
 assert.deepEqual(placeBoardCard(frame,card,page,[],options),{frame,card});
 assert.deepEqual(placeBoardCard(frame,card,page,[],{...options,locked:true}),{frame,card});
 assert.equal(placeBoardCard(frame,{...card,x:1600},page,[],{...options,locked:true}),null);
});
test('fixed board and finite page refuse overflow rather than clip or move locked items',()=>{
 assert.equal(placeBoardCard(frame,{x:1500,y:1000,width:150,height:200},page,[{x:100,y:200,width:500,height:400}],{...options,fixedFrame:true}),null);
 assert.equal(placeBoardCard(frame,{x:100,y:200,width:2100,height:100},page,[],options),null);
});
test('four independent frame edges preserve the orthogonal dimension and opposite anchor',()=>{
 for(const edge of ['n','s','e','w']){
  const r=resizeFrame(frame,edge,{x:30,y:40},page,null);
  if(edge==='e'||edge==='w'){assert.equal(r.y,frame.y);assert.equal(r.height,frame.height);assert.equal(r.width,edge==='e'?530:470);if(edge==='w')assert.equal(r.x+r.width,600);}
  else {assert.equal(r.x,frame.x);assert.equal(r.width,frame.width);assert.equal(r.height,edge==='s'?540:460);if(edge==='n')assert.equal(r.y+r.height,600);}
 }
});
test('frame side shrink respects product bounds and canvas',()=>{
 const child={x:220,y:250,width:250,height:300};
 assert.ok(contains(resizeFrame(frame,'e',{x:-999,y:1000},page,child),child));
 assert.ok(contains(page,resizeFrame(frame,'s',{x:0,y:9999},page,child)));
});
test('product side resizing changes only width or artwork height at arbitrary scaling',()=>{
 const card={x:100,y:100,width:200,height:320};
 const h=resizeProductEdge(card,'e',{x:80,y:99},2,240,page);
 assert.deepEqual(h,{x:100,y:100,cardSize:{width:140,imageHeight:120,height:160}});
 const v=resizeProductEdge(card,'n',{x:99,y:40},2,240,page);
 assert.deepEqual(v,{x:100,y:140,cardSize:{width:100,imageHeight:105,height:140}});
});
test('small selected objects keep width and height handles plus active pointer target',()=>{
 assert.deepEqual(resizeHandles(60,90),['e','s','se']);
 assert.ok(resizeHandles(60,90,'w').includes('w'));
 assert.equal(resizeHandles(200,200).length,8);
});
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
test('ordinary selection and resize do not activate the board inspector',()=>{
 const title=app.slice(app.indexOf('const activateOutfitTitle'),app.indexOf('const selectSection'));
 assert.doesNotMatch(title,/startOutfitRename|setBoardMenu|setActiveOutfitId/);
 const resize=app.slice(app.indexOf('const startOutfitResize'),app.indexOf('const moveOutfit'));
 assert.doesNotMatch(resize,/setActiveOutfitId\(outfit.id\)/);
 assert.match(app,/setBoardMenu\(\{ id: outfitFrame.dataset.outfitId/);
});
test('product selection is unobstructed, with contextual unlock, transfer and bulk actions',()=>{
 assert.doesNotMatch(app,/className="(?:selection-actions unified-selection-bar|legacy-selection-actions)"/);
 const menu=app.slice(app.indexOf('return <div className="item-menu" role="group" aria-label="Product actions"'),app.indexOf('{boardMenu && (() =>'));
 assert.ok(menu.indexOf('>Unlock</button>')>=0 && menu.indexOf('>Unlock</button>')<menu.indexOf('>Edit</button>'));
 assert.ok(menu.indexOf('Move to board')>=0 && menu.indexOf('Move to board')<menu.indexOf('<summary>More actions</summary>'));
 assert.match(menu,/Make board/);assert.match(menu,/Remove from board/);
 assert.match(app,/showItemMenu\(event.currentTarget,r.left\+12,r.top\+12\)/);
 const group=app.slice(app.indexOf('{selectionMenu && <div className="selection-menu"'),app.indexOf('{selectionMenu && <div className="selection-menu"')+4000);
 assert.match(group,/Move selected products to a board/);
 assert.match(group,/removeItemsFromBoards\(selectedIds\)/);
 assert.match(group,/Make board/);
});
test('share strip exposes readonly link and explicit copy, with local-only limitation',()=>{
 assert.match(app,/className="share-link-toast" role="group"/);
 assert.match(app,/Local preview link \(this browser only\)/);
 assert.match(app,/id="share-preview-url"[^>]*readOnly/);
 assert.match(app,/>Copy link<\/button>/);
});
