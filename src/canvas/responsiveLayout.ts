import { clampCameraToPage, fitCameraToRect } from '../viewportTransform.ts';
import type { ViewportTransform } from '../viewportTransform.ts';
import type { Rect } from './geometry.ts';

export type LayoutTarget = { id: string; label: string; kind: 'board' | 'item' | 'section'; rect: Rect; parentId?: string };
export type NormalizedTarget = Omit<LayoutTarget, 'rect'> & { relative: Rect };
export type ResponsiveLayout = { page: Rect; targets: NormalizedTarget[] };

export function normalizeRect(rect: Rect, parent: Rect): Rect {
  return {x:(rect.x-parent.x)/Math.max(1,parent.width),y:(rect.y-parent.y)/Math.max(1,parent.height),width:rect.width/Math.max(1,parent.width),height:rect.height/Math.max(1,parent.height)};
}
export function projectRect(relative: Rect, parent: Rect): Rect {
  return {x:parent.x+relative.x*Math.max(1,parent.width),y:parent.y+relative.y*Math.max(1,parent.height),width:relative.width*Math.max(1,parent.width),height:relative.height*Math.max(1,parent.height)};
}
export function captureResponsiveLayout(page: Rect, targets: LayoutTarget[]): ResponsiveLayout {
  const parents=new Map(targets.filter(t=>!t.parentId).map(t=>[t.id,t.rect]));
  return {page,targets:targets.map(({rect,...t})=>({...t,relative:normalizeRect(rect,parents.get(t.parentId??'')??page)}))};
}
export function projectResponsiveLayout(layout: ResponsiveLayout, page=layout.page): LayoutTarget[] {
  const parents=new Map(layout.targets.filter(t=>!t.parentId).map(t=>[t.id,projectRect(t.relative,page)]));
  return layout.targets.map(({relative,...t})=>({...t,rect:projectRect(relative,parents.get(t.parentId??'')??page)}));
}
export const compactCanvas = (width: number, height: number) => width <= 1024 || height <= 480;
export function chooseResponsiveTarget(layout: ResponsiveLayout, center: {x:number;y:number}, selectedId?: string|null): LayoutTarget|null {
  const targets=projectResponsiveLayout(layout);
  const selected=targets.find(t=>t.id===selectedId);
  if(selected) return targets.find(t=>t.id===selected.parentId)??selected;
  const roots=targets.filter(t=>!t.parentId);
  let best:LayoutTarget|null=null,dist=Infinity;
  for(const t of roots) {
    const r=t.rect, dx=Math.max(r.x-center.x,0,center.x-r.x-r.width),dy=Math.max(r.y-center.y,0,center.y-r.y-r.height);
    const d=Math.hypot(dx,dy);
    if(d<dist){best=t;dist=d;}
  }
  return best;
}
/** Reflow changes only the view; the normalized model and saved geometry never drift. */
/** Card names are 16px at 100%, so a phone never needs to zoom past it. */
export const COMPACT_FIT_ZOOM=1;
/** A phone-width screen: wide enough for two cards, not for a whole row. */
export const phoneWidth = (width: number, height: number) => width <= 600 || height <= 480;
/** Fit two cards across and start at the top, moving just enough to keep `focus` in view. */
export function columnsCamera(cards: readonly Rect[], area: Rect, columnsWidth: number, focus?: Rect): ViewportTransform|null {
  if(!cards.length||area.width<=0||area.height<=0) return null;
  const margin=8,zoom=Math.min(COMPACT_FIT_ZOOM,(area.width-margin*2)/Math.max(1,columnsWidth));
  const top=Math.min(...cards.map(c=>c.y));
  // Start from the left-most card of the first screenful, so arrangements made elsewhere never open on blank space.
  const left=Math.min(...cards.filter(c=>c.y<top+area.height/zoom).map(c=>c.x));
  let x=area.x+(area.width-columnsWidth*zoom)/2-left*zoom,y=area.y+margin-top*zoom;
  if(focus){
    const shift=(start:number,size:number,from:number,visible:number)=>start<from?from-start:start+size>from+visible?from+visible-start-size:0;
    x+=shift(x+focus.x*zoom,focus.width*zoom,area.x,area.width);
    y+=shift(y+focus.y*zoom,focus.height*zoom,area.y,area.height-margin);
  }
  return {x,y,zoom};
}
export function responsiveCamera(layout: ResponsiveLayout, previous: Rect, area: Rect, view: ViewportTransform, selectedId?:string|null, compact=false): {view:ViewportTransform; targetId:string|null} {
  const center={x:(previous.x+previous.width/2-view.x)/view.zoom,y:(previous.y+previous.height/2-view.y)/view.zoom};
  const target=chooseResponsiveTarget(layout,center,selectedId);
  const centered={...view,x:area.x+area.width/2-center.x*view.zoom,y:area.y+area.height/2-center.y*view.zoom};
  // Safari browser chrome changes height without a real layout/orientation change.
  // Preserve the manual camera instead of fitting a board on every toolbar movement.
  if(Math.abs(previous.width-area.width)<2&&Math.abs(previous.height-area.height)<140)
    return {view:clampCameraToPage(centered,area,layout.page),targetId:target?.id??null};
  if(!target) return {view:clampCameraToPage(centered,area,layout.page),targetId:null};
  const r=target.rect,z=view.zoom;
  const visible=centered.x+r.x*z>=area.x&&centered.y+r.y*z>=area.y&&centered.x+(r.x+r.width)*z<=area.x+area.width&&centered.y+(r.y+r.height)*z<=area.y+area.height;
  let next=compact||!visible?fitCameraToRect(r,area,compact?COMPACT_FIT_ZOOM:1.2):centered;
  // Tablet widths can show adjacent boards together when readability is retained.
  // Avoid spanning distant boards; the navigator remains available for every root.
  if(compact&&area.width>=630&&area.height>=340&&target.kind==='board'){
    const solo=fitCameraToRect(r,area,1.2);
    let group=r;
    const candidates=projectResponsiveLayout(layout).filter(t=>t.kind==='board'&&t.id!==target.id&&!t.parentId)
      .sort((a,b)=>Math.hypot(a.rect.x-r.x,a.rect.y-r.y)-Math.hypot(b.rect.x-r.x,b.rect.y-r.y));
    let count=1;
    for(const t of candidates){
      if(count>=(area.width>area.height?3:2))break;
      const x=Math.min(group.x,t.rect.x),y=Math.min(group.y,t.rect.y);
      const union={x,y,width:Math.max(group.x+group.width,t.rect.x+t.rect.width)-x,height:Math.max(group.y+group.height,t.rect.y+t.rect.height)-y};
      const fitted=fitCameraToRect(union,area,1.2);
      if(fitted.zoom>=Math.max(.5,solo.zoom*.76)){group=union;next=fitted;count++;}
    }
  }
  return {view:clampCameraToPage(next,area,layout.page),targetId:target.id};
}
