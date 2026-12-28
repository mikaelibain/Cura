import type { Board, Item, Outfit } from '../App';
import { contains, resizeFrame, union, rotatedBounds, type Rect, type ResizeHandle, type Point } from './geometry.ts';

/** The measured title and budget have their own protected lane above products. */
export type BoardHeaderLayout = { inset: number; width: number; height: number };

export function boardHeaderLayout(outfit: Outfit, frame: Rect, measuredHeight?: number): BoardHeaderLayout | undefined {
  if (outfit.presentation?.layeredTemplate || outfit.presentation?.visualTemplate || outfit.presentation?.hasAuthoredTitle) return;
  const saved = outfit.headerLayout;
  const height = Math.max(1, measuredHeight || saved?.height || 110);
  return {
    inset: Math.min(frame.height * .8, Math.max(1, saved?.inset ?? Math.max(92, height + 32))),
    width: Math.max(1, saved?.width ?? Math.max(100, frame.width - 36)),
    height,
  };
}

export function fitBoardHeader(frame: Rect, header: BoardHeaderLayout) {
  const top = Math.min(16, header.inset * .12);
  const left = Math.min(18, frame.width * .06);
  const gap = Math.min(12, header.inset * .12);
  const scale = Math.min(1, Math.max(Number.EPSILON, (frame.width - 2 * left) / header.width), Math.max(Number.EPSILON, (header.inset - top - gap) / header.height));
  return {top,left,width:header.width,scale};
}

function contentFrame(frame: Rect, header?: BoardHeaderLayout): Rect {
  const inset = header?.inset ?? 0;
  return {...frame,y:frame.y+inset,height:frame.height-inset};
}

export type BoardResizeSnapshot = {
  id: string;
  frame: Rect;
  source: Rect;
  header?: BoardHeaderLayout;
  members: { id: string; rect: Rect; artHeight: number; scale: number }[];
  elements: NonNullable<Outfit['elements']>;
};

/** One immutable gesture baseline. Legacy cropped boards are repaired only when
 * intentionally resized; existing card geometry is otherwise never rewritten. */
export function captureBoardResize(outfit: Outfit, frame: Rect, members: BoardResizeSnapshot['members'], header?: BoardHeaderLayout): BoardResizeSnapshot {
  const elements = structuredClone(outfit.elements ?? []);
  const elementBounds = elements.map(e => rotatedBounds({x:frame.x+e.x,y:frame.y+e.y,width:e.width,height:e.height},e.rotation??0));
  return {id:outfit.id,frame:{...frame},members:structuredClone(members),elements,header,source:union([contentFrame(frame,header),...members.map(m=>m.rect),...elementBounds])!};
}

export function resizeBoardFrame(snapshot: BoardResizeSnapshot, handle: ResizeHandle, delta: Point, page: Rect): Rect {
  // Existing miniature boards can still be expanded. Never create a new subpixel frame.
  return resizeFrame(snapshot.frame,handle,delta,page,null,Math.min(snapshot.frame.width,120),Math.min(snapshot.frame.height,96));
}

export function projectBoardResize(snapshot: BoardResizeSnapshot, next: Rect) {
  const headerLayout=snapshot.header?{...snapshot.header,inset:Math.min(next.height*.8,snapshot.header.inset*next.height/snapshot.frame.height)}:undefined;
  const content=contentFrame(next,headerLayout);
  const source=snapshot.source, sx=content.width/Math.max(.01,source.width), sy=content.height/Math.max(.01,source.height);
  const uniform=Math.min(sx,sy);
  const members=snapshot.members.map(m=>{
    const scale=Math.max(Number.EPSILON,Math.min(8,m.scale*uniform));
    const rect={x:content.x+(m.rect.x-source.x)*sx,y:content.y+(m.rect.y-source.y)*sy,width:m.rect.width*sx,height:m.rect.height*sy};
    return {id:m.id,rect,scale,cardSize:{width:rect.width/scale,height:rect.height/scale,imageHeight:Math.min(rect.height,m.artHeight*sy)/scale}};
  });
  const elements=snapshot.elements.map(e=>{
    // Scale rotated decorative artwork uniformly about its projected centre so
    // its angle and image geometry cannot acquire shear or overflow the frame.
    const x=(snapshot.frame.x+e.x+e.width/2-source.x)*sx-e.width*uniform/2;
    const y=content.y-next.y+(snapshot.frame.y+e.y+e.height/2-source.y)*sy-e.height*uniform/2;
    return {...e,x,y,width:e.width*uniform,height:e.height*uniform,
      fontSize:e.fontSize===undefined?undefined:e.fontSize*uniform,
      letterSpacing:e.letterSpacing===undefined?undefined:e.letterSpacing*uniform,
      textScale:e.fontSize===undefined?(e.textScale??1)*uniform:e.textScale};
  });
  return {members,elements,uniform,headerLayout,content};
}

/** Explicit parent transformation: individual item/element locks are retained,
 * while a locked parent or canvas cannot be transformed. No general lock bypass. */
export function applyBoardResize(current: Board, snapshot: BoardResizeSnapshot, next: Rect): Board {
  const outfit=current.outfits.find(o=>o.id===snapshot.id);
  if(current.locked||!outfit||outfit.locked||next.width<=0||next.height<=0) return current;
  const oldIds=new Set(snapshot.members.map(m=>m.id));
  if(outfit.itemIds.length!==oldIds.size||outfit.itemIds.some(id=>!oldIds.has(id)))return current;
  if(next.x===snapshot.frame.x&&next.y===snapshot.frame.y&&next.width===snapshot.frame.width&&next.height===snapshot.frame.height)return current;
  const result=projectBoardResize(snapshot,next);
  if(!result.members.every(m=>contains(result.content,m.rect)))return current;
  const changed=new Map(result.members.map(m=>[m.id,m]));
  const elementMap=new Map(result.elements.map(e=>[e.id,e]));
  return {...current,items:current.items.map((item):Item=>{
    const member=changed.get(item.id);return member?{...item,x:member.rect.x,y:member.rect.y,scale:member.scale,cardSize:member.cardSize,autoPlaced:false}:item;
  }),outfits:current.outfits.map(o=>o.id===outfit.id?{...o,customLeft:next.x,customTop:next.y,customWidth:next.width,customHeight:next.height,...(result.headerLayout?{headerLayout:result.headerLayout}:{}),fitGroupedContents:false,clipContents:false,elements:o.elements?.map(e=>{const projected=elementMap.get(e.id);return projected?{...e,x:projected.x,y:projected.y,width:projected.width,height:projected.height,fontSize:projected.fontSize,letterSpacing:projected.letterSpacing,textScale:projected.textScale}:e;})}:o)};
}
