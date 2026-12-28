import type { Board, Outfit } from '../App';
import { clampDelta, union, type Point, type Rect } from './geometry.ts';

type Member = { id: string; rect: Rect };
export type BoardMoveSnapshot = {
  id: string;
  enclosing: Rect;
  customLeft: number | undefined;
  customTop: number | undefined;
  members: Member[];
};

/** One immutable world-space baseline. Decorations already use board-local
 * coordinates, so translating their parent never edits their own geometry. */
export function captureBoardMove(outfit: Outfit, frame: Rect, members: Member[]): BoardMoveSnapshot {
  return {id:outfit.id, enclosing:union([frame,...members.map(m=>m.rect)])!,
    customLeft:outfit.customLeft, customTop:outfit.customTop, members:structuredClone(members)};
}

/** Permit only a rigid parent translation. Neither arbitrary child edits nor
 * translation of an explicitly locked canvas/board are allowed. */
export function applyBoardMove(current: Board, snapshot: BoardMoveSnapshot, proposed: Point, page: Rect): Board {
  const outfit=current.outfits.find(o=>o.id===snapshot.id);
  if(current.locked||!outfit||outfit.locked||!Number.isFinite(proposed.x)||!Number.isFinite(proposed.y))return current;
  const originals=new Map(snapshot.members.map(m=>[m.id,m.rect]));
  if(outfit.itemIds.length!==originals.size||outfit.itemIds.some(id=>!originals.has(id)))return current;
  if(current.items.filter(i=>originals.has(i.id)).length!==originals.size)return current;
  const delta=clampDelta(snapshot.enclosing,proposed,page);
  // Keep legacy automatically calculated frames automatic, including cancellation.
  const customLeft=snapshot.customLeft===undefined?undefined:snapshot.customLeft+delta.x;
  const customTop=snapshot.customTop===undefined?undefined:snapshot.customTop+delta.y;
  const items=current.items.map(item=>{
    const original=originals.get(item.id);
    if(!original)return item;
    const x=original.x+delta.x,y=original.y+delta.y;
    return x===item.x&&y===item.y?item:{...item,x,y};
  });
  const moved=customLeft!==outfit.customLeft||customTop!==outfit.customTop;
  if(!moved&&items.every((item,index)=>item===current.items[index]))return current;
  return {...current,items,outfits:moved?current.outfits.map(o=>o.id===outfit.id?{...o,customLeft,customTop}:o):current.outfits};
}
