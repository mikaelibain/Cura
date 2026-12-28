import { clampDelta, union, type Rect, type Point } from './geometry.ts';
export function pasteCopies<T extends {id:string;x:number;y:number;locked?:boolean;isLoading?:boolean;createdAt:string}>(items:T[], rects:Rect[], anchor:Point,page:Rect,cut=false,makeId=()=>crypto.randomUUID()):T[]|null {
  const bounds=union(rects);
  if(!bounds||bounds.width>page.width||bounds.height>page.height) return null;
  const delta=clampDelta(bounds,{x:anchor.x-bounds.x,y:anchor.y-bounds.y},page);
  return items.map(item=>({...item,id:cut?item.id:makeId(),x:item.x+delta.x,y:item.y+delta.y,...(cut?{}:{locked:false,isLoading:false,createdAt:new Date().toISOString()})}));
}
