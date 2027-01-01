// One allowlist used by both the owner client and the public snapshot API.
// Never serialize the editor's raw Board, rate snapshots, notes, history, or owner IDs.
const finite=(v,min,max,fallback=0)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
const str=(v,n=240)=>typeof v==='string'?v.slice(0,n):'';
const color=v=>typeof v==='string'&&/^#[\da-f]{3,8}$/i.test(v)?v:undefined;
const rect=v=>({x:finite(v?.x,-12000,12000),y:finite(v?.y,-12000,12000),width:finite(v?.width,.01,12000,1),height:finite(v?.height,.01,12000,1)});
// Advertising click trackers are removed from shared links. Anything that picks a product or credits a seller stays.
const tracker=/^(?:utm_\w+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|igshid|ttclid|twclid|mc_cid|mc_eid|_ga|_gl)$/i;
const untracked=u=>{const found=[...u.searchParams.keys()].filter(k=>tracker.test(k));found.forEach(k=>u.searchParams.delete(k));return u;};
// Adult sites are never published on a shared board.
const adultHost=/(?:\.(?:xxx|porn|adult|sex)$)|porn|hentai|(?:^|\.)(?:xvideos|xnxx|xhamster|redtube|chaturbate|onlyfans|fansly|stripchat|spankbang|brazzers|livejasmin|cam4|bongacams|rule34|motherless)\.[a-z.]+$/i;
const link=v=>{try{const u=new URL(v);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&!adultHost.test(u.hostname.replace(/\.+$/,''))?untracked(u).href.slice(0,4096):undefined;}catch{return undefined;}};
const image=v=>typeof v==='string'&&/^\/(?:template-assets|template-previews)\/[\w/.-]+$/.test(v)?v:link(v);
const optional=(key,value)=>value===undefined||value===''?{}:{[key]:value};
const list=(value,max)=>Array.isArray(value)?value.slice(0,max):[];
export function sanitizeShareSnapshot(raw){
  if(!raw||raw.version!==1||!Array.isArray(raw.items)||!Array.isArray(raw.boards))throw new Error('Invalid shared canvas');
  if(raw.items.length>1000||raw.boards.length>200)throw new Error('Too many objects to share at once');
  const boards=list(raw.boards,200).map(b=>({id:str(b?.id,100),name:str(b?.name)||'Board',rect:rect(b?.rect),...optional('color',color(b?.color)),...optional('border',color(b?.border)),...optional('backgroundImage',image(b?.backgroundImage)),...optional('total',str(b?.total,120)),elements:list(b?.elements,400).map(e=>({id:str(e?.id,100),type:['text','image','shape','decoration'].includes(e?.type)?e.type:'shape',rect:rect(e?.rect),rotation:finite(e?.rotation,-360,360),z:finite(e?.z,0,100,1),...optional('content',str(e?.content,500)),...optional('imageUrl',image(e?.imageUrl)),...optional('color',color(e?.color)),...optional('fill',color(e?.fill)),fontSize:finite(e?.fontSize,1,300,20),fontWeight:finite(e?.fontWeight,100,900,400),align:['left','center','right'].includes(e?.align)?e.align:'left',shape:['rectangle','circle','line','sparkle','stroke'].includes(e?.shape)?e.shape:'rectangle'}))}));
  const items=list(raw.items,1000).map(i=>({id:str(i?.id,100),...optional('parentId',str(i?.parentId,100)),rect:rect(i?.rect),artHeight:finite(i?.artHeight,0,12000,1),...optional('imageUrl',image(i?.imageUrl)),...optional('link',link(i?.link)),...optional('name',str(i?.name)),...optional('brand',str(i?.brand,120)),...optional('priceLabel',str(i?.priceLabel,100)),...(typeof i?.price==='number'&&Number.isFinite(i.price)&&i.price>=0&&/^[A-Z]{3}$/.test(i.currency)?{price:i.price,currency:i.currency}:{}),...(i?.bought===true?{bought:true}:{}),...(i?.placeholder===true?{placeholder:true}:{}),...optional('shape',str(i?.shape,20)),...optional('textColor',color(i?.textColor)),fit:i?.fit==='cover'?'cover':'contain'}));
  const sections=list(raw.sections,100).map(s=>({id:str(s?.id,100),title:str(s?.title),rect:rect(s?.rect),...optional('color',color(s?.color))}));
  return {version:1,title:str(raw.title)||'My Cura collection',owner:str(raw.owner,80)||'Someone',page:{width:finite(raw.page?.width,1,12000,1800),height:finite(raw.page?.height,1,12000,1400)},boards,items,sections,...optional('total',str(raw.total,120)),allowCopy:raw.allowCopy===true};
}

export const MAX_SHARE_BYTES=1_000_000;
const shareHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const shareJson=(value,status=200)=>Response.json(value,{status,headers:shareHeaders});
async function digest(value){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');}
// Words that may not be on a public board. Product names are full of "nude", "sex" and "orgasm", so those are allowed.
const blockedWord=/(?<![\p{L}\p{N}])(?:porn\p{L}*|hentai|nsfw|xxx(?! ?(?:l|s|large|small)(?![\p{L}]))|onlyfans|only fans|cam ?girls?|sex ?cams?|sex ?tapes?|blow ?jobs?|hand ?jobs?|cum ?shots?|gang ?bangs?|creampies?|milfs?|dildos?|cunts?|cocksuckers?|escort services?|nigg(?:er|a)s?|fagg?ots?|kikes?|spics?|chinks?|trann(?:y|ies)|heil hitler)(?![\p{L}\p{N}])/iu;
const plainText=v=>v.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g,'').replace(/[\s._*-]+/g,' ');
export function findBlockedWord(snapshot){
  const texts=[snapshot.title,snapshot.owner,...snapshot.sections.map(s=>s.title),...snapshot.boards.flatMap(b=>[b.name,...b.elements.map(e=>e.content)]),...snapshot.items.flatMap(i=>[i.name,i.brand])];
  for(const text of texts){const found=typeof text==='string'?plainText(text).match(blockedWord):null;if(found)return found[0];}
  return '';
}
const LINKS_PER_ACCOUNT=200;
// What a chat app shows when a link is posted: the title, the name on it, how many products and one picture.
// Kept as a short note beside the board. Storage allows 2 KB of notes, so a very long picture address is left out.
export function shareCard(snapshot){
  const card={title:snapshot.title.slice(0,70),owner:snapshot.owner.slice(0,40),count:snapshot.items.length,picture:snapshot.items.map(i=>i.imageUrl).find(u=>/^https?:/i.test(u??''))};
  const text=encodeURIComponent(JSON.stringify(card));
  if(text.length<=1500)return text;
  return encodeURIComponent(JSON.stringify({...card,picture:undefined})).slice(0,4000);
}
// Removes a shared board, its note in the owner's list and any report about it.
export async function removeShare(bucket,id){
  const object=await bucket.head(`shares/${id}`);
  const owner=object?.customMetadata?.owner;
  for(const key of [`shares/${id}`,`reports/${id}`,...(owner?[`owners/${owner}/${id}`]:[])])await bucket.delete(key);
  return Boolean(object);
}
// checks.owner() gives the ID of the signed-in account asking, or an empty text.
// checks.unsafe(links) says whether any link is known to be dangerous. checks.reported(id) tells the owner about a report.
export async function handlePublicShare(request,bucket,checks={}){
  if(!bucket)return shareJson({error:'Sharing storage is unavailable'},503);
  const url=new URL(request.url),id=url.pathname.match(/^\/api\/shares\/([a-f\d-]{36})$/i)?.[1];
  if(url.pathname==='/api/shares/mine'||url.pathname==='/api/shares/claim'){
    const owner=await checks.owner?.()??'';if(!owner)return shareJson({error:'Sign in first'},401);
    const prefix=`owners/${owner}/`,mine=(await bucket.list({prefix,limit:LINKS_PER_ACCOUNT+50,include:['customMetadata']})).objects;
    if(request.method==='GET'&&url.pathname.endsWith('/mine'))return shareJson({links:mine.map(o=>({id:o.key.slice(prefix.length),title:decodeURIComponent(o.customMetadata?.title??'')||'Shared canvas'}))});
    if(request.method==='DELETE'&&url.pathname.endsWith('/mine')){for(const o of mine)await removeShare(bucket,o.key.slice(prefix.length));return shareJson({removed:mine.length});}
    // Links made in this browser before signing in join the account. The browser proves they are its own with their secrets.
    if(request.method==='POST'&&url.pathname.endsWith('/claim')){
      if(Number(request.headers.get('content-length'))>20_000)return shareJson({error:'Too many links'},413);
      const asked=list((await request.json().catch(()=>null))?.links,50);const claimed=[];
      for(const entry of asked){
        if(mine.length+claimed.length>=LINKS_PER_ACCOUNT)break;
        if(!/^[a-f\d-]{36}$/i.test(entry?.id??'')||typeof entry.secret!=='string'||entry.secret.length>100)continue;
        const object=await bucket.get(`shares/${entry.id}`);
        if(!object||object.customMetadata?.owner||await digest(entry.secret)!==object.customMetadata?.revokeHash)continue;
        const body=await object.text(),title=encodeURIComponent(str(JSON.parse(body).title,80));
        await bucket.put(`shares/${entry.id}`,body,{customMetadata:{...object.customMetadata,owner},httpMetadata:{contentType:'application/json'}});
        await bucket.put(prefix+entry.id,'',{customMetadata:{title}});claimed.push(entry.id);
      }
      return shareJson({claimed});
    }
    return shareJson({error:'Not available'},405);
  }
  if(request.method==='POST'&&url.pathname==='/api/shares'){
    if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return shareJson({error:'Invalid origin'},403);
    if(Number(request.headers.get('content-length'))>MAX_SHARE_BYTES)return shareJson({error:'This canvas is too large to share'},413);
    try{
      const reader=request.body?.getReader();if(!reader)return shareJson({error:'Missing canvas'},400);
      const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_SHARE_BYTES){await reader.cancel();return shareJson({error:'This canvas is too large to share'},413);}chunks.push(value);}
      const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
      const sent=JSON.parse(new TextDecoder().decode(bytes));
      const snapshot=sanitizeShareSnapshot(sent);
      const owner=await checks.owner?.()??'';
      const word=findBlockedWord(snapshot);
      if(word)return shareJson({error:`This canvas can’t be shared with the word “${word}” on it. Change it, or hide that name, and try again.`},422);
      if(owner&&(await bucket.list({prefix:`owners/${owner}/`,limit:LINKS_PER_ACCOUNT})).objects.length>=LINKS_PER_ACCOUNT)return shareJson({error:'You have 200 shared links. Revoke some first.'},409);
      // The links are checked last, because each check can cost money.
      const problem=await checks.unsafe?.(snapshot.items.map(i=>i.link).filter(Boolean));
      if(problem)return shareJson({error:problem,...(/still checking/.test(problem)?{again:true}:{})},/unsafe/.test(problem)?422:503);
      if(checks.may&&!await checks.may(owner))return shareJson({error:'You have shared a lot today. Try again tomorrow, or sign in.'},429);
      const days=[7,30].includes(sent.expiresInDays)?sent.expiresInDays:0;
      const shareId=crypto.randomUUID(),secret=crypto.randomUUID()+crypto.randomUUID();
      await bucket.put(`shares/${shareId}`,JSON.stringify(snapshot),{customMetadata:{revokeHash:await digest(secret),card:shareCard(snapshot),...(owner?{owner}:{}),...(days?{expiresAt:String(Date.now()+days*86_400_000)}:{})},httpMetadata:{contentType:'application/json'}});
      if(owner)await bucket.put(`owners/${owner}/${shareId}`,'',{customMetadata:{title:encodeURIComponent(snapshot.title.slice(0,80))}});
      return shareJson({id:shareId,secret},201);
    }catch{return shareJson({error:'Unable to publish this canvas'},400);}
  }
  const reported=url.pathname.match(/^\/api\/shares\/([a-f\d-]{36})\/report$/i)?.[1];
  if(reported&&request.method==='POST'){
    if(request.headers.get('origin')&&request.headers.get('origin')!==url.origin)return shareJson({error:'Invalid origin'},403);
    if(!await bucket.head(`shares/${reported}`))return shareJson({error:'Share not found'},404);
    // One note per board, so repeat reports cannot fill the storage. Nothing about the reporter is kept.
    const known=await bucket.head(`reports/${reported}`);
    await bucket.put(`reports/${reported}`,JSON.stringify({reportedAt:new Date().toISOString()}),{httpMetadata:{contentType:'application/json'}});
    if(!known)await checks.reported?.(reported);
    return shareJson({reported:true});
  }
  if(!id)return shareJson({error:'Share not found'},404);
  if(request.method==='GET'){
    const object=await bucket.get(`shares/${id}`);if(!object)return shareJson({error:'This link is unavailable or has been revoked'},404);
    const expiresAt=Number(object.customMetadata?.expiresAt);
    // An expired link is removed the first time anyone asks for it.
    if(expiresAt&&Date.now()>expiresAt){await removeShare(bucket,id);return shareJson({error:'This link has expired'},404);}
    return new Response(await object.text(),{headers:{...shareHeaders,'Content-Type':'application/json; charset=utf-8'}});
  }
  if(request.method==='DELETE'){
    const secret=request.headers.get('authorization')?.replace(/^Bearer /i,'')??'';
    const object=await bucket.head(`shares/${id}`);
    // Either the secret kept by the browser that made it, or the account it belongs to.
    const allowed=object&&(secret&&secret.length<=100&&await digest(secret)===object.customMetadata?.revokeHash||object.customMetadata?.owner&&object.customMetadata.owner===(await checks.owner?.()));
    if(!allowed)return shareJson({error:'Share not found'},404);
    await removeShare(bucket,id);return shareJson({revoked:true});
  }
  return shareJson({error:'Shared canvases are read-only'},405);
}
