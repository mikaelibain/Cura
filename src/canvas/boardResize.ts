import type { Board, Item, Outfit } from '../App';
import { contains, isCorner, resizeFrame, union, rotatedBounds, type Rect, type ResizeHandle, type Point } from './geometry.ts';

/** The measured title and budget have their own protected lane above products. */
export type BoardHeaderLayout = { inset: number; width: number; height: number };

export function boardHeaderLayout(outfit: Outfit, frame: Rect, measuredHeight?: number): BoardHeaderLayout | undefined {
  if (outfit.presentation?.layeredTemplate || outfit.presentation?.visualTemplate || outfit.presentation?.hasAuthoredTitle) return;
  // An empty board has nothing to line up with, so its title always gets full size and room.
  const filled = Boolean(outfit.itemIds.length || outfit.elements?.length);
  const saved = filled ? outfit.headerLayout : undefined;
  const height = Math.max(1, measuredHeight || saved?.height || 110);
  return {
    inset: Math.min(frame.height * .8, Math.max(1, saved?.inset ?? Math.max(92, height + 32))),
    width: boardHeaderWidth(frame.width,filled),
    height,
  };
}

/** Titles wrap to the board and ease down with it: full size from 420 wide, never below about four fifths
 * until the board is too narrow for a few words. */
const titleEase = (frameWidth: number) => Math.min(1, Math.max(.82, frameWidth / 420));
export const boardHeaderWidth = (frameWidth: number, filled: boolean) => Math.max(filled ? 260 : 180, (frameWidth - 36) / titleEase(frameWidth));
const isFilled = (snapshot: BoardResizeSnapshot) => Boolean(snapshot.members.length || snapshot.elements.length);

/** Room for the title and total at full size after a board changes size. */
function resizedHeader(snapshot: BoardResizeSnapshot, next: ResizeTarget): BoardHeaderLayout | undefined {
  const {header} = snapshot;
  if (!header) return;
  const filled = isFilled(snapshot), width = boardHeaderWidth(next.width,filled), height = next.headerHeight ?? header.height;
  if (next.edgeOnly) return {...header,width,height};
  // Products keep most of a small board; an empty one can give the title what it needs.
  const share = filled ? .36 : .8;
  return {inset:Math.max(1,Math.min(next.height*share,Math.max(92,height+32))),width,height};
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

/** headerHeight is the title's measured height once wrapped to the new width. */
export type ResizeTarget = Rect & { edgeOnly?: boolean; headerHeight?: number };

export function resizeBoardFrame(snapshot: BoardResizeSnapshot, handle: ResizeHandle, delta: Point, page: Rect): ResizeTarget {
  const {frame, members, elements, header} = snapshot;
  const edgeOnly = !isCorner(handle);
  const bounds = edgeOnly ? union([
    ...members.map(m => m.rect),
    ...elements.map(e => rotatedBounds({...e,x:frame.x+e.x,y:frame.y+e.y},e.rotation??0)),
  ]) : null;
  // Stop each edge at the artwork, reserving the title lane above it.
  const inset = header?.inset ?? 0;
  const limit = bounds ? {...bounds,y:bounds.y-inset,height:bounds.height+inset} : null;
  const target = resizeFrame(frame,handle,delta,page,limit,Math.min(frame.width,120),
    Math.min(frame.height,edgeOnly ? Math.max(96,inset*1.25) : 96));
  return edgeOnly ? {...target,edgeOnly} : target;
}

export function projectBoardResize(snapshot: BoardResizeSnapshot, next: ResizeTarget) {
  if (next.edgeOnly) {
    const elements = snapshot.elements.map(e => ({...e,
      x:e.x+(snapshot.frame.x-next.x), y:e.y+(snapshot.frame.y-next.y)}));
    return {members:snapshot.members.map(m=>({...m,cardSize:{width:m.rect.width/m.scale,height:m.rect.height/m.scale,imageHeight:m.artHeight/m.scale}})),elements,
      uniform:1,headerLayout:resizedHeader(snapshot,next),content:contentFrame(next,snapshot.header)};
  }
  const headerLayout=resizedHeader(snapshot,next);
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
export function applyBoardResize(current: Board, snapshot: BoardResizeSnapshot, next: ResizeTarget): Board {
  const outfit=current.outfits.find(o=>o.id===snapshot.id);
  if(current.locked||!outfit||outfit.locked||next.width<=0||next.height<=0) return current;
  const oldIds=new Set(snapshot.members.map(m=>m.id));
  if(outfit.itemIds.length!==oldIds.size||outfit.itemIds.some(id=>!oldIds.has(id)))return current;
  if(next.x===snapshot.frame.x&&next.y===snapshot.frame.y&&next.width===snapshot.frame.width&&next.height===snapshot.frame.height)return current;
  const result=projectBoardResize(snapshot,next);
  if(!next.edgeOnly&&!result.members.every(m=>contains(result.content,m.rect)))return current;
  const changed=new Map(result.members.map(m=>[m.id,m]));
  const elementMap=new Map(result.elements.map(e=>[e.id,e]));
  return {...current,items:next.edgeOnly?current.items:current.items.map((item):Item=>{
    const member=changed.get(item.id);return member?{...item,x:member.rect.x,y:member.rect.y,scale:member.scale,cardSize:member.cardSize,autoPlaced:false}:item;
  }),outfits:current.outfits.map(o=>o.id===outfit.id?{...o,customLeft:next.x,customTop:next.y,customWidth:next.width,customHeight:next.height,...(result.headerLayout?{headerLayout:result.headerLayout}:{}),fitGroupedContents:false,clipContents:false,elements:o.elements?.map(e=>{const projected=elementMap.get(e.id);return projected?{...e,x:projected.x,y:projected.y,width:projected.width,height:projected.height,fontSize:projected.fontSize,letterSpacing:projected.letterSpacing,textScale:projected.textScale}:e;})}:o)};
}
