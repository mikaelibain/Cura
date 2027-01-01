export type Point = { x: number; y: number };
export type Rect = Point & { width: number; height: number };
export type Corner = 'nw' | 'ne' | 'sw' | 'se';
export type ResizeHandle = Corner | 'n' | 's' | 'e' | 'w';
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export function clampPosition(p: Point, size: {width:number;height:number}, bounds: Rect): Point {
  return {x:clamp(p.x,bounds.x,Math.max(bounds.x,bounds.x+bounds.width-size.width)),y:clamp(p.y,bounds.y,Math.max(bounds.y,bounds.y+bounds.height-size.height))};
}
export function union(rects: readonly Rect[]): Rect | null {
  if (!rects.length) return null;
  const x=Math.min(...rects.map(r=>r.x)), y=Math.min(...rects.map(r=>r.y));
  return {x,y,width:Math.max(...rects.map(r=>r.x+r.width))-x,height:Math.max(...rects.map(r=>r.y+r.height))-y};
}
export function contains(outer:Rect, inner:Rect) {
  return inner.x>=outer.x-.001 && inner.y>=outer.y-.001 && inner.x+inner.width<=outer.x+outer.width+.001 && inner.y+inner.height<=outer.y+outer.height+.001;
}
export function clampDelta(rect:Rect, delta:Point, page:Rect):Point {
  // Grandfather an existing violation; movement must not make it worse.
  return {x:clamp(delta.x,Math.min(0,page.x-rect.x),Math.max(0,page.x+page.width-rect.x-rect.width)), y:clamp(delta.y,Math.min(0,page.y-rect.y),Math.max(0,page.y+page.height-rect.y-rect.height))};
}
export function resizeUniform(rect:Rect, corner:Corner, delta:Point, scale:number, page:Rect, min=Number.EPSILON,max=8) {
  const west=corner.endsWith('w'), north=corner.startsWith('n');
  const ax=west?rect.x+rect.width:rect.x, ay=north?rect.y+rect.height:rect.y;
  const dx=(west?-1:1)*rect.width, dy=(north?-1:1)*rect.height;
  const raw=1+(dx*delta.x+dy*delta.y)/(dx*dx+dy*dy);
  const capX=(west?ax-page.x:page.x+page.width-ax)/rect.width;
  const capY=(north?ay-page.y:page.y+page.height-ay)/rect.height;
  const upper=Math.min(max/scale,Math.max(1,capX),Math.max(1,capY));
  const factor=clamp(raw,Math.min(upper,Math.max(min/scale,0.01/rect.width,0.01/rect.height)),upper);
  const width=rect.width*factor,height=rect.height*factor;
  return {x:west?ax-width:ax,y:north?ay-height:ay,width,height,scale:scale*factor};
}
export function resizeFrame(rect:Rect,corner:ResizeHandle,delta:Point,page:Rect,content:Rect|null,minWidth=0.01,minHeight=0.01):Rect {
  let l=rect.x,t=rect.y,r=l+rect.width,b=t+rect.height;
  if(corner.endsWith('w')) {const min=Math.min(l,page.x);l=clamp(l+delta.x,min,Math.max(min,Math.min(r-minWidth,content?.x??Infinity)));}
  else if(corner.endsWith('e')) {const max=Math.max(r,page.x+page.width);r=clamp(r+delta.x,Math.min(max,Math.max(l+minWidth,content?content.x+content.width:-Infinity)),max);}
  if(corner.startsWith('n')) {const min=Math.min(t,page.y);t=clamp(t+delta.y,min,Math.max(min,Math.min(b-minHeight,content?.y??Infinity)));}
  else if(corner.startsWith('s')) {const max=Math.max(b,page.y+page.height);b=clamp(b+delta.y,Math.min(max,Math.max(t+minHeight,content?content.y+content.height:-Infinity)),max);}
  return {x:l,y:t,width:r-l,height:b-t};
}
export function findPlacement(anchor:Point,size:{width:number;height:number},page:Rect,occupied:readonly Rect[]):Point|null {
  if(size.width>page.width || size.height>page.height) return null;
  const at=clampPosition(anchor,size,page);
  const free=(p:Point)=>occupied.every(r=>p.x+size.width+8<=r.x||p.x>=r.x+r.width+8||p.y+size.height+8<=r.y||p.y>=r.y+r.height+8);
  if(free(at))return at;
  // Deterministic nearby search, then complete coarse grid.
  const candidates:Point[]=[];
  for(let y=page.y;y<=page.y+page.height-size.height+.001;y+=size.height+12)
    for(let x=page.x;x<=page.x+page.width-size.width+.001;x+=size.width+12) candidates.push({x,y});
  candidates.sort((a,b)=>Math.hypot(a.x-at.x,a.y-at.y)-Math.hypot(b.x-at.x,b.y-at.y));
  return candidates.find(free)??null;
}

/** The visual bounding box for rotated decorations about their center. */
export function rotatedBounds(rect:Rect,degrees:number):Rect{
 const rad=degrees*Math.PI/180,c=Math.abs(Math.cos(rad)),s=Math.abs(Math.sin(rad));
 const width=rect.width*c+rect.height*s,height=rect.width*s+rect.height*c;
 return {x:rect.x+(rect.width-width)/2,y:rect.y+(rect.height-height)/2,width,height};
}

/** Finite, padded frame that includes every card; clip padding, never card bounds. */
export function fitContentFrame(rects: readonly Rect[], page: Rect, padding: {top:number;right:number;bottom:number;left:number}, existing?:Rect): Rect|null {
  if (!rects.length || rects.some(rect => !contains(page, rect))) return null;
  const content = union(rects)!;
  const padded:Rect = {
    x: Math.max(page.x, content.x-padding.left), y:Math.max(page.y,content.y-padding.top),
    width:0,height:0,
  };
  padded.width = Math.min(page.x+page.width,content.x+content.width+padding.right)-padded.x;
  padded.height = Math.min(page.y+page.height,content.y+content.height+padding.bottom)-padded.y;
  const next = existing ? union([existing,padded])! : padded;
  return contains(page,next) && rects.every(rect=>contains(next,rect)) ? next : null;
}

/** Place a product in the smallest viable frame, without relocating existing members. */
export function placeBoardCard(frame:Rect, card:Rect, page:Rect, occupied:readonly Rect[], options:{header:number;locked?:boolean;fixedFrame?:boolean;gap?:number;keepNarrow?:boolean}):{frame:Rect;card:Rect}|null {
  const gap=options.gap??12, pad=12;
  const left=frame.x+pad, top=frame.y+options.header;
  const right=frame.x+frame.width, bottom=frame.y+frame.height;
  const free=(p:Rect)=>occupied.every(r=>p.x+p.width+gap<=r.x||p.x>=r.x+r.width+gap||p.y+p.height+gap<=r.y||p.y>=r.y+r.height+gap);
  const fit=(p:Rect)=>{
    if(p.x<left||p.y<top||!free(p)||!contains(page,p))return null;
    const next={...frame,width:Math.max(frame.width,p.x+p.width+pad-frame.x),height:Math.max(frame.height,p.y+p.height+pad-frame.y)};
    if(!contains(page,next)||options.fixedFrame&&!contains(frame,next))return null;
    return {frame:next,card:p};
  };
  if(options.locked) {
    // Never reposition a locked product. Allow only a modest local extension.
    if(contains(frame,card)) return {frame,card};
    const next=fit(card);
    return next&&next.frame.width-frame.width<=Math.max(48,frame.width*.2)&&next.frame.height-frame.height<=Math.max(48,frame.height*.2)?next:null;
  }
  if(contains(frame,card)&&card.x>=left&&card.y>=top&&free(card))return {frame,card};
  const anchor={x:Math.max(left,Math.min(card.x,right-pad-card.width)),y:Math.max(top,Math.min(card.y,bottom-pad-card.height))};
  const xs=new Set([left,anchor.x,...occupied.map(r=>r.x+r.width+gap)]);
  const ys=new Set([top,anchor.y,...occupied.map(r=>r.y+r.height+gap)]);
  const candidates=[...xs].flatMap(x=>[...ys].map(y=>fit({...card,x,y}))).filter((p):p is NonNullable<typeof p>=>p!==null);
  // On a phone a wider board makes everything smaller, so there it grows downwards.
  candidates.sort((a,b)=>(options.keepNarrow?a.frame.width-b.frame.width:0)||(a.frame.width*a.frame.height-b.frame.width*b.frame.height)||Math.hypot(a.card.x-card.x,a.card.y-card.y)-Math.hypot(b.card.x-card.x,b.card.y-card.y));
  return candidates[0]??null;
}

export const isCorner=(handle:ResizeHandle):handle is Corner=>handle.length===2;
export const resizeHandles=(width:number,height:number,active?:ResizeHandle):ResizeHandle[]=>width>=140&&height>=140?['nw','n','ne','w','e','sw','s','se']:[...new Set<ResizeHandle>(['e','s','se',...(active?[active]:[])])];
export function resizeProductEdge(rect:Rect,handle:Exclude<ResizeHandle,Corner>,delta:Point,scale:number,artHeight:number,page:Rect,minimum=0.01) {
  const next=resizeFrame(rect,handle,delta,page,null,Math.min(minimum,rect.width),Math.min(minimum,rect.height));
  // Keep artwork and metadata proportional within the explicit card height.
  const imageHeight=(handle==='n'||handle==='s')?artHeight*next.height/Math.max(rect.height,0.01):artHeight;
  return {x:next.x,y:next.y,cardSize:{width:next.width/scale,imageHeight:imageHeight/scale,height:next.height/scale}};
}

export function overlaps(a:Rect,b:Rect,gap=0):boolean {
  return a.x<b.x+b.width+gap&&a.x+a.width+gap>b.x&&a.y<b.y+b.height+gap&&a.y+a.height+gap>b.y;
}

/** Nearest legal position at rectangle boundaries, with no overlap or page spill. */
export function findOpenPlacement(anchor:Point,size:{width:number;height:number},page:Rect,occupied:readonly Rect[],gap=16):Point|null {
  if(size.width>page.width||size.height>page.height)return null;
  const at=clampPosition(anchor,size,page);
  const free=(p:Point)=>{const candidate={x:p.x,y:p.y,width:size.width,height:size.height};return contains(page,candidate)&&occupied.every(r=>!overlaps(candidate,r,gap));};
  if(free(at))return at;
  const maxX=page.x+page.width-size.width,maxY=page.y+page.height-size.height;
  const xs=[...new Set([at.x,page.x,maxX,...occupied.flatMap(r=>[clamp(r.x-size.width-gap,page.x,maxX),clamp(r.x+r.width+gap,page.x,maxX)])])].sort((a,b)=>Math.abs(a-at.x)-Math.abs(b-at.x));
  const ys=[...new Set([at.y,page.y,maxY,...occupied.flatMap(r=>[clamp(r.y-size.height-gap,page.y,maxY),clamp(r.y+r.height+gap,page.y,maxY)])])].sort((a,b)=>Math.abs(a-at.y)-Math.abs(b-at.y));
  let best:Point|null=null,dist=Infinity;
  for(const x of xs){
    const dx=(x-at.x)**2;if(dx>=dist)break;
    for(const y of ys){
      const d=dx+(y-at.y)**2;if(d>=dist)break;
      if(free({x,y})){best={x,y};dist=d;break;}
    }
  }
  return best;
}

/** Later-drawn boards are foremost, even when locked (never drop through them). */
export function boardAtPoint<T extends {id:string;rect:Rect}>(boards:readonly T[],point:Point):T|undefined {
  return [...boards].reverse().find(b=>contains(b.rect,{...point,width:0,height:0}));
}

/** Keep the group together and place every card beyond all board boundaries. */
export function outsideBoardPositions<T extends {id:string;rect:Rect}>(cards:readonly T[],page:Rect,boards:readonly Rect[],gap=12):Map<string,Point>|null {
  const group=union(cards.map(c=>c.rect));if(!group)return null;
  const next=findOpenPlacement(group,group,page,boards,gap);if(!next)return null;
  return new Map(cards.map(c=>[c.id,{x:c.rect.x+next.x-group.x,y:c.rect.y+next.y-group.y}]));
}

/** Phones fill two across and then downwards, so a board is read by scrolling. */
export function findColumnPlacement(origin:Point,size:{width:number;height:number},page:Rect,occupied:readonly Rect[],gap=12,columns=2):Point|null {
  const start=clampPosition(origin,{width:columns*size.width+(columns-1)*gap,height:size.height},page);
  const rows=[start.y,...occupied.map(r=>r.y+r.height+gap).filter(y=>y>start.y)].sort((a,b)=>a-b);
  for(const y of rows) for(let column=0;column<columns;column++){
    const candidate={x:start.x+column*(size.width+gap),y,width:size.width,height:size.height};
    if(contains(page,candidate)&&occupied.every(r=>!overlaps(candidate,r,gap))) return {x:candidate.x,y:candidate.y};
  }
  return findOpenPlacement(origin,size,page,occupied,gap);
}
