import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const css=['editor.css','share.css'].map(file=>readFileSync(new URL('../src/canvas/'+file,import.meta.url),'utf8')).join('\n');
test('jump bar, previous/next destination actions and their reserved space are removed',()=>{
  assert.doesNotMatch(app,/responsive-canvas-navigator|responsive-canvas-destination|Jump to board or product|Previous board or product|Next board or product|navigatorHeight/);
  assert.doesNotMatch(css,/responsive-canvas-navigator/);
  assert.match(app,/aria-label="Fit canvas"/);
  assert.match(app,/responsiveCamera\(/);
});
