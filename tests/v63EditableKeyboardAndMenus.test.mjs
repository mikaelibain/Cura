import test from 'node:test';
import assert from 'node:assert/strict';
import { blockCanvasShortcut, finishTitleEdit, isEditableShortcutTarget } from '../src/canvas/keyboard.ts';
import { readFileSync } from 'node:fs';
const element = (kind) => ({closest: selector=>selector.includes(kind)?{}:null});
test('all editable targets and inherited editable content block canvas accelerators',()=>{
 for(const kind of ['input','textarea','select','[role="textbox"]','[contenteditable]']) {
   assert.equal(blockCanvasShortcut(element(kind),null,false),true,kind);
 }
 assert.equal(isEditableShortcutTarget({isContentEditable:true}),true);
 assert.equal(blockCanvasShortcut({},element('textarea'),false),true);
 assert.equal(blockCanvasShortcut({}, {}, true),true,'active inline edit without focus');
 assert.equal(blockCanvasShortcut({}, {}, false,true),true,'IME composition');
 assert.equal(blockCanvasShortcut(element('button'),{},false),false);
 assert.equal(blockCanvasShortcut(null,null,false),false);
});
test('rename commit trims title, cancel/unchanged/empty edits preserve original',()=>{
 const edit={id:'board1',original:'Original',draft:' Updated '};
 assert.equal(finishTitleEdit(edit,'board1',true),'Updated');
 assert.equal(finishTitleEdit(edit,'board1',false),undefined);
 assert.equal(finishTitleEdit(null,'board1',true),undefined,'late blur after finish');
 assert.equal(finishTitleEdit(edit,'board2',true),undefined);
 assert.equal(finishTitleEdit({...edit,draft:'  '},'board1',true),undefined);
 assert.equal(finishTitleEdit({...edit,draft:' Original '},'board1',true),undefined);
});
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
test('canvas bubbling keyboard handler shields native input and text editors before deleting',()=>{
 const code=app.slice(app.indexOf('aria-label="Shopping canvas"'),app.indexOf('className={`canvas-background-hint'));
 assert.ok(code.indexOf('shouldIgnoreCanvasKey(event)')>=0);
 assert.ok(code.indexOf('shouldIgnoreCanvasKey(event)')<code.indexOf("event.key === 'Backspace'"));
 const input=app.slice(app.indexOf('<input ref={outfitTitleInputRef}'),app.indexOf('title="Double-click to rename"'));
 assert.match(input,/event.stopPropagation\(\)/);
 assert.match(input,/finishOutfitRename\(outfit.id, false, true\)/);
 assert.match(input,/onBlur=\{\(\) => finishOutfitRename\(outfit.id, true\)\}/);
 assert.match(app,/outfitTitleInputRef.current\?\.select\(\)/);
 assert.match(input,/onDoubleClick=\{\(event\).*startOutfitRename\(outfit\)/);
});
test('product menu promotes purchase status, board prices only appear under Edit disclosure',()=>{
 const item=app.slice(app.indexOf('aria-label="Product actions"'),app.indexOf('{boardMenu &&'));
 assert.ok(item.indexOf('Mark as bought')<item.indexOf('context-primary'));
 assert.match(item,/Mark as unbought/);
 const board=app.slice(app.indexOf('aria-label="Board actions" style='),app.indexOf('{selectionMenu &&'));
 const edit=board.match(/<details className="menu-advanced board-edit-menu">([\s\S]*?)<\/details>/)?.[1];
 assert.match(edit,/<summary>Edit<\/summary>/);
 assert.match(edit,/Hide all prices.*Show all prices/);
 assert.equal(board.match(/Hide all prices/g)?.length,1);
});
