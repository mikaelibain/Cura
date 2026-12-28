import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const url=process.env.CURA_BASE_URL||'http://127.0.0.1:4173/';
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox']});
const key='cura-link-only-board-v3';
let fails=0, passes=0;
const check=async(name,f)=>{try{await f();console.log('PASS',name);passes++}catch(e){console.log('FAIL',name,String(e.message).slice(0,400));fails++}};
for (const size of [{width:320,height:568},{width:390,height:844},{width:713,height:650},{width:1280,height:720}]) {
 const n=size.width+'x'+size.height;
 const ctx=await browser.newContext({viewport:size,hasTouch:size.width<600,isMobile:size.width<600});
 await ctx.addInitScript(({key})=>{localStorage.setItem(key,JSON.stringify({items:[],outfits:[],canvasSize:{width:1800,height:1400}}))},{key});
 const p=await ctx.newPage();p.setDefaultTimeout(2500);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/api/extract-product',r=>r.fulfill({json:{title:'Fixture product',brand:'Fixture',currency:'USD',price:'12.50',resolutionStatus:'PARTIAL'}}));
 await p.route('**/api/exchange-rates',r=>r.fulfill({json:{base:'USD',rates:{USD:1,CAD:1.35}}}));
 await p.goto(url);await p.locator('.board').waitFor();
 const board=await p.locator('.board').boundingBox();
 await check(n+' toolbar inside viewport', async()=>{const r=await p.locator('.canvas-toolbar').boundingBox();assert.ok(r && r.x>=-1&&r.y>=-1&&r.x+r.width<=size.width+1&&r.y+r.height<=size.height+1,JSON.stringify(r));});
 await check(n+' no body overflow',async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true));
 await check(n+' contextual paste uses secondary click on desktop and touch tap on mobile',async()=>{
   const x=board.x+Math.min(45,board.width/2), y=board.y+Math.min(80,board.height/2);
   if(size.width<600) await p.touchscreen.tap(x,y); else { await p.mouse.click(x,y); assert.equal(await p.locator('.quick-add:visible').count(),0); await p.mouse.click(x,y,{button:'right'}); }
   await p.locator('.quick-add').waitFor({state:'visible'});
   const r=await p.locator('.quick-add').boundingBox();assert.ok(r.x>=-1&&r.y>=-1&&r.x+r.width<=size.width+1&&r.y+r.height<=size.height+1,JSON.stringify(r));
 });
 await check(n+' link import and exact metadata',async()=>{
   const f=p.locator('.quick-add input');await f.fill('https://example.com/product?affiliate=original');
   await p.locator('.quick-add').getByRole('button',{name:'Add item',exact:true}).click();
   await p.locator('.sticker').first().waitFor();await p.waitForTimeout(600);
   const data=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
   assert.equal(data.items.length,1);assert.equal(data.items[0].sourceUrl,'https://example.com/product?affiliate=original');
   assert.equal(data.items[0].locked,false);assert.equal(data.items[0].title,'Fixture product');
 });
 await check(n+' lock and copy contextual menu',async()=>{
   const item=p.locator('.sticker').first();
   if(size.width<600) await item.tap(); else { await item.click(); assert.equal(await p.locator('.item-menu:visible').count(),0); await item.click({button:'right'}); } await p.locator('.item-menu').waitFor();
   await p.locator('.item-menu').getByRole('button',{name:'Lock',exact:true}).click();await p.waitForTimeout(400);
   const before=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
   assert.equal(before.items[0].locked,true);assert.equal(await item.locator('.locked-tag:visible').count(),0);
   if(size.width<600) await item.tap(); else { await item.click(); assert.equal(await p.locator('.item-menu:visible').count(),0); await item.click({button:'right'}); } await p.locator('.item-menu').waitFor();await p.locator('.item-menu .compact-item-actions > summary').click();await p.locator('.item-menu').getByRole('button',{name:'Copy',exact:true}).click();
   // Open a separate destination near the bottom-left of the visible canvas.
   if(size.width<600) await p.touchscreen.tap(board.x+20,board.y+Math.max(140,board.height-160)); else await p.mouse.click(board.x+20,board.y+Math.max(140,board.height-160),{button:'right'});
   await p.locator('.quick-add').waitFor();
   await p.getByRole('button',{name:'Paste copied products'}).click();await p.waitForTimeout(500);
   const after=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
   assert.equal(after.items.length,2);assert.equal(after.items.find(i=>i.id===before.items[0].id).locked,true);assert.equal(after.items[1].locked,false);
 });
 await check(n+' no runtime exception',async()=>assert.deepEqual(errors,[]));
 await ctx.close();
}
await browser.close();console.log(JSON.stringify({passes,fails}));process.exitCode=fails?1:0;
