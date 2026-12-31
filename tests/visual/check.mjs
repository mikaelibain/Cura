import {chromium} from 'playwright';
import binary from '@sparticuz/chromium';
import {PNG} from 'pngjs';
import pixelmatch from 'pixelmatch';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import worker from '../../dist/server/index.js';

const update=process.argv.includes('--update');
assert.ok(!update || !process.env.CI,'CI cannot change baselines');
const folder=new URL('./',import.meta.url);
const results=new URL('../../scratch/visual/',folder);
mkdirSync(results,{recursive:true});
mkdirSync(new URL('baseline/',folder),{recursive:true});
const items=['Repair Hair Mask','Soft Pink Hair Clip','Natural Bristle Hair Brush','Travel Styling Cream'].map((title,i)=>({
  id:String(i+1),title,brand:'Fixture',sourceUrl:'https://example.com/'+i,
  imageUrl:'https://example.com/product-0'+(i+1)+'.png',
  price:[96.21,65,65,44][i],currency:'USD',color:'',size:'',colorOptions:[],sizeOptions:[],
  availability:i===2?'Plenty in stock':'',notes:'',unsure:false,locked:false,bought:i===1,
  x:120+i%2*170,y:210+Math.floor(i/2)*252,scale:1,
  cardSize:{width:154,height:238,imageHeight:160},createdAt:'2026-12-21T00:00:00Z'
}));
const fixture={items,sections:[],canvasSize:{width:1800,height:1400},outfits:[{
  id:'workout',name:'Hair Care Essentials',budget:300,itemIds:items.map(i=>i.id),
  customLeft:100,customTop:70,customWidth:364,customHeight:650,preserveWhenEmpty:true
}]};
// Every computer has different fonts installed, which moved the text. The check uses only Cura's own.
const fonts=fileURLToPath(new URL('../../public/template-assets/first-ten/fonts',folder));
const fontList=fileURLToPath(new URL('fonts.conf',results));
writeFileSync(fontList,`<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>${fonts}</dir><cachedir>${fileURLToPath(new URL('font-cache',results))}</cachedir></fontconfig>`);
const executablePath=await binary.executablePath();
const browser=await chromium.launch({executablePath,env:{...process.env,FONTCONFIG_FILE:fontList},args:['--disable-gpu','--font-render-hinting=none']});
try {
 for(const [width,height] of [[390,844],[768,1024],[1366,768],[1920,940]]){
  const mobile=width<1000;
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,locale:'en-US',timezoneId:'UTC',reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(7000);
  // The guest note shows a date, so it is closed here to keep the pictures the same every day.
  await page.addInitScript(data=>{localStorage.setItem('cura-link-only-board-v3',JSON.stringify(data));localStorage.setItem('cura-guest-note-v1','open');},fixture);
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.hostname!=='localhost')return route.abort();
    if(url.pathname==='/api/exchange-rates')return route.fulfill({json:{base:'USD',rates:{USD:1,CAD:1.4},updatedAt:'2026-12-21'}});
    if(url.pathname==='/api/image-proxy'){
      const file=new URL(url.searchParams.get('url')).pathname.slice(1);
      assert.match(file,/^product-0[1-4]\.png$/);
      return route.fulfill({contentType:'image/png',body:readFileSync(new URL('../../public/template-assets/first-ten/t1/'+file,folder))});
    }
    if(url.pathname.startsWith('/api/'))return route.fulfill({status:404});
    const res=await worker.fetch(new Request(url),{});
    return route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'text/plain',body:Buffer.from(await res.arrayBuffer())});
  });
  await page.goto('http://localhost/');
  await page.locator('.outfit-label').first().waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForFunction(()=>document.querySelectorAll('.sticker-art img').length===4 && [...document.querySelectorAll('.sticker-art img')].every(i=>i.complete&&i.naturalWidth));
  await page.waitForTimeout(400);
  assert.deepEqual(errors,[]);
  assert.equal(await page.locator('.canvas-horizontal-scroll:visible').count(),0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const name=width+'x'+height;
  const data=await page.screenshot({animations:'disabled'});
  const file=new URL('baseline/'+name+'.png',folder);
  writeFileSync(new URL(name+'.png',results),data);
  if(update)writeFileSync(file,data);
  const expected=PNG.sync.read(readFileSync(file)),actual=PNG.sync.read(data),diff=new PNG({width,height});
  const changed=pixelmatch(expected.data,actual.data,diff.data,width,height,{threshold:.12});
  console.log(name,changed,'changed pixels');
  if(process.env.GITHUB_ACTIONS&&changed)console.log(`::${changed>width*height*.0005?'error':'notice'} title=${name}::${changed} pixels changed`);
  if(changed>width*height*.0005){
    writeFileSync(new URL(name+'-diff.png',results),PNG.sync.write(diff));
    process.exitCode=1;
  }
  await page.close();
 }
} finally {await browser.close();}
