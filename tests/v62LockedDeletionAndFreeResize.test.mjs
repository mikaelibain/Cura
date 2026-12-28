import test from 'node:test';
import assert from 'node:assert/strict';
import {resizeFrame,resizeProductEdge,resizeUniform,contains} from '../src/canvas/geometry.ts';
import {deleteBoardsAndContents} from '../src/boardSelection.ts';
import {readFileSync} from 'node:fs';
const page={x:0,y:0,width:1800,height:1400},r={x:100,y:200,width:500,height:300};
test('board frame can shrink below old child and 120x100 minimums and expand back',()=>{
 const tiny=resizeFrame(r,'se',{x:-499.5,y:-299.5},page,null);
 assert.equal(tiny.width,.5);assert.equal(tiny.height,.5);assert.deepEqual(resizeFrame(tiny,'se',{x:499.5,y:299.5},page,null),r);
 const limit=resizeFrame(r,'nw',{x:9999,y:9999},page,null);
 assert.ok(limit.width>0&&limit.width<.02&&limit.height>0&&limit.height<.02);
 assert.ok(contains(page,limit));assert.equal(limit.x+limit.width,r.x+r.width);
});
test('side resize independently controls total item height including metadata',()=>{
 const next=resizeProductEdge(r,'s',{x:0,y:-299.5},1,220,page);
 assert.equal(next.cardSize.height,.5);assert.equal(next.cardSize.width,500);
 assert.ok(next.cardSize.imageHeight<.5);
 const width=resizeProductEdge(r,'e',{x:-499.5,y:0},1,220,page);
 assert.equal(width.cardSize.width,.5);assert.equal(width.cardSize.height,300);
});
test('uniform product resize is far below previous ten percent scale floor',()=>{
 const tiny=resizeUniform(r,'se',{x:-499.95,y:-299.97},1,page);
 assert.ok(tiny.scale<.001);assert.ok(tiny.width>0&&tiny.height>0);
});
test('locked board and locked products are deleted without affecting unrelated empty board',()=>{
 const next=deleteBoardsAndContents({locked:true,items:[{id:'a',locked:true},{id:'b',locked:true}],outfits:[{id:'one',locked:true,itemIds:['a']},{id:'empty',itemIds:[]},{id:'two',itemIds:['b']}],sections:[{boardIds:['one','two'],itemIds:['a','b']}]},['one']);
 assert.deepEqual(next.items.map(i=>i.id),['b']);assert.deepEqual(next.outfits.map(o=>o.id),['empty','two']);
 assert.deepEqual(next.sections[0],{boardIds:['two'],itemIds:['b']});
});
test('delete preference applies to single and bulk explicit board deletion and is persisted',()=>{
 const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
 const single=app.slice(app.indexOf('const deleteBoardAndContents'),app.indexOf('const selectBoard'));
 assert.doesNotMatch(single,/\.locked/);
 assert.match(single,/skipBoardDeleteConfirmation/);
 const multi=app.slice(app.indexOf('const requestDeleteSelectedBoardsAndContents'),app.indexOf('const requestDeleteCanvasSelection'));
 assert.match(multi,/skipBoardDeleteConfirmation/);
 assert.match(app,/Don't show this again/);assert.match(app,/Deleting this board will permanently delete all items inside it/);
 assert.match(app,/localStorage\.setItem\(userSettingsKey, JSON\.stringify\(userSettings\)\)/);
});
