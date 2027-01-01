import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const app=await readFile(new URL('../src/App.tsx',import.meta.url),'utf8');
const styles=await readFile(new URL('../src/styles.css',import.meta.url),'utf8');
const nav=app.slice(app.indexOf('<nav id="cura-workspace-actions"'),app.indexOf('<div className="board-total"',app.indexOf('<nav id="cura-workspace-actions"')));
test('creator navigation exposes four direct actions regardless of window width',()=>{
 assert.equal((nav.match(/<button type="button"/g)||[]).length,4);
 for (const label of ['New board','Share','My Purchases','Saved Collections']) assert.ok(nav.includes(label));
 assert.doesNotMatch(app,/mobileNavOpen|mobile-nav-toggle|is-mobile-open/);
 assert.match(nav,/onClick=\{\(\) => createNewBoard\(\)\}/);
 assert.match(nav,/publishCollection\(\)/);assert.match(nav,/setIsClosetOpen\(\(current\) => !current\)/);assert.match(nav,/setIsSavedCollectionsOpen\(\(current\) => !current\)/);
});
test('compact header uses four direct columns, two on ultra-narrow screens, and touch-sized targets',()=>{
 const compact=styles.slice(styles.indexOf('/* Keep all four actions immediately reachable'),styles.indexOf('  .canvas-toolbar {',styles.indexOf('/* Keep all four actions immediately reachable')));
 assert.match(compact,/\.topbar \.topbar-actions \{[^}]*display: grid !important;[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
 assert.match(compact,/\.topbar \.nav-tab \{[^}]*min-height: var\(--touch-target\)/);
 assert.match(compact,/\.topbar \.nav-compact-label \{ display: inline; \}/);
 assert.match(styles,/@media \(max-width: 22rem\) \{\s*\.topbar \.topbar-actions \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});
test('short windows cannot hide creator actions and visitor mode still hides editing controls',()=>{
 assert.doesNotMatch(styles,/\.app-shell\[data-short-height="true"\] \.(?:topbar-medium-action|topbar-wide-action|new-board-button)/);
 assert.doesNotMatch(styles,/\.topbar \.topbar-actions \{ display: none/);
 assert.match(styles,/\.dev-visitor-view \.topbar-inner > :not\(\.wordmark, \.board-total\) \{ display: none !important; \}/); assert.match(styles,/\.dev-visitor-view:not\(\.is-own\) \.board-total/, 'only people looking at their own boards see a total');
});
test('compact visual abbreviations retain full accessible names and live counts',()=>{
 assert.match(nav,/aria-label=\{`My Purchases \(\$\{boughtItems\.length\}\)`\}/);
 assert.match(nav,/aria-label=\{`Saved Collections \(\$\{savedCollections\.length \+ savedLinks\.length\}\)`\}/);
 assert.match(nav,/<span className="nav-compact-label">Purchases<\/span>/);
 assert.match(nav,/<span className="nav-compact-label">Saved<\/span>/);
});
