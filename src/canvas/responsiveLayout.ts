import type { ViewportTransform } from '../viewportTransform.ts';
import type { Rect } from './geometry.ts';

/** Anything narrower than a small laptop. */
export const compactCanvas = (width: number, height: number) => width <= 1024 || height <= 480;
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
