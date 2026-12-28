import { findOpenPlacement, union, type Rect } from './geometry.ts';
type Item = {id:string;x:number;y:number;createdAt:string;locked?:boolean;isLoading?:boolean};
type Outfit = {id:string;name:string;itemIds:string[];elements?:{id:string}[];customLeft?:number;customTop?:number;customWidth?:number;customHeight?:number;preserveWhenEmpty?:boolean;locked?:boolean};
export function findBoardSpace(anchor:{x:number;y:number},size:{width:number;height:number},occupied:readonly Rect[],page:Rect,maxSize:{width:number;height:number}) {
  let nextPage={...page};
  let pos=findOpenPlacement(anchor,size,nextPage,occupied,24);
  if(!pos){
    const extent=union(occupied)??page;
    const right=Math.max(page.width,extent.x+extent.width-page.x+24+size.width);
    const down=Math.max(page.height,extent.y+extent.height-page.y+24+size.height);
    const candidates=[{...page,width:right},{...page,height:down}].filter(p=>p.width<=Math.max(page.width,maxSize.width)&&p.height<=Math.max(page.height,maxSize.height)).sort((a,b)=>a.width*a.height-b.width*b.height);
    for(const candidate of candidates){pos=findOpenPlacement(anchor,size,candidate,occupied,24);if(pos){nextPage=candidate;break;}}
  }
  return pos?{pos,canvasSize:{width:nextPage.width,height:nextPage.height},expanded:nextPage.width!==page.width||nextPage.height!==page.height}:null;
}
/** Creator-side duplication: preserve private metadata, design and budget; never re-import. */
export function duplicateBoardLayout<I extends Item,O extends Outfit>(source:O,items:readonly I[],frame:Rect,occupied:readonly Rect[],page:Rect,maxSize:{width:number;height:number},createId=()=>crypto.randomUUID()) {
  const members=source.itemIds.flatMap(id=>items.find(i=>i.id===id)??[]);
  const space=findBoardSpace({x:frame.x+frame.width+24,y:frame.y},frame,occupied,page,maxSize);
  if(!space)return null;
  const {pos,canvasSize,expanded}=space;
  const dx=pos.x-frame.x,dy=pos.y-frame.y;
  const copies=members.map(item=>({...structuredClone(item),id:createId(),x:item.x+dx,y:item.y+dy,isLoading:false}));
  const outfit={...structuredClone(source),id:createId(),name:source.name+' (Copy)',itemIds:copies.map(i=>i.id),elements:source.elements?.map(e=>({...structuredClone(e),id:createId()})),customLeft:pos.x,customTop:pos.y,customWidth:frame.width,customHeight:frame.height,preserveWhenEmpty:true} as O;
  return {outfit,items:copies,canvasSize,expanded};
}
