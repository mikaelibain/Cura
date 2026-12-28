import type { Board, BoardElement } from '../App';

/** Only explicit lock-state changes, purchase tracking and deletion bypass edit protection. */
export function respectCanvasLocks(before: Board, proposed: Board): Board {
  if (before===proposed) return before;
  if(!before.locked&&!before.items.some(i=>i.locked)&&!before.outfits.some(o=>o.locked||o.elements?.some(e=>e.locked))) return proposed;
  const previousItems=new Map(before.items.map(i=>[i.id,i]));
  const previousBoards=new Map(before.outfits.map(o=>[o.id,o]));
  const protectedMembers=new Map<string,string>();
  for(const o of before.outfits) if(o.locked||before.locked) for(const id of o.itemIds) protectedMembers.set(id,o.id);
  const frozenBoards=new Set<string>();
  for(const o of proposed.outfits){
    const old=previousBoards.get(o.id);
    if(old&&(old.itemIds.some(id=>previousItems.get(id)?.locked)||old.elements?.some(e=>e.locked))&&(old.customLeft!==o.customLeft||old.customTop!==o.customTop)){
      frozenBoards.add(o.id);
      for(const id of old.itemIds) protectedMembers.set(id,o.id);
    }
  }
  const items=proposed.items.flatMap(i=>{
    const old=previousItems.get(i.id);
    if(!old) return before.locked?[]:[i];
    if(!before.locked&&!old.locked&&!protectedMembers.has(i.id)) return [i];
    if(old===i) return [old];
    return [old.locked===i.locked&&old.bought===i.bought&&old.purchasePrice===i.purchasePrice?old:{...old,locked:i.locked,bought:i.bought,purchasePrice:i.purchasePrice}];
  });
  const remaining=new Set(items.map(i=>i.id));
  const proposedBoardIds=new Set(proposed.outfits.map(o=>o.id));
  const outfits=proposed.outfits.flatMap(o=>{
    const old=previousBoards.get(o.id);
    if(!old&&before.locked) return [];
    if(old&&(old.locked||before.locked||frozenBoards.has(o.id))){
      const itemIds=old.itemIds.filter(id=>remaining.has(id));
      return [old.locked===o.locked&&itemIds.length===old.itemIds.length?old:{...old,locked:o.locked,itemIds}];
    }
    const itemIds=o.itemIds.filter(id=>remaining.has(id)&&(!protectedMembers.has(id)||!proposedBoardIds.has(protectedMembers.get(id)!)||protectedMembers.get(id)===o.id));
    const oldElements=new Map<string,BoardElement>((old?.elements??[]).map(e=>[e.id,e]));
    const elements=o.elements?.map(e=>{const p=oldElements.get(e.id);return p?.locked?(p.locked===e.locked?p:{...p,locked:e.locked}):e;});
    return [itemIds.length===o.itemIds.length&&itemIds.every((id,index)=>id===o.itemIds[index])&&(!elements||elements.every((e,index)=>e===o.elements?.[index]))?o:{...o,itemIds,elements}];
  });
  const sections=before.locked?before.sections?.filter(s=>proposed.sections?.some(n=>n.id===s.id)):proposed.sections;
  const result={...proposed,items,outfits,sections,canvasSize:before.locked?before.canvasSize:proposed.canvasSize};
  const same=(a:readonly unknown[]|undefined,b:readonly unknown[]|undefined)=>a===b||Boolean(a&&b&&a.length===b.length&&a.every((e,i)=>e===b[i]));
  if(same(items,before.items)&&same(outfits,before.outfits)&&same(sections,before.sections)&&Object.keys(result).filter(k=>!['items','outfits','sections'].includes(k)).every(k=>Object.is(result[k as keyof Board],before[k as keyof Board]))) return before;
  return result;
}
