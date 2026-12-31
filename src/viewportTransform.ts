export type ViewportTransform = { x: number; y: number; zoom: number };
export type ViewportPoint = { x: number; y: number };
export type ViewportBounds = { left: number; top: number; width: number; height: number };

export const MIN_CANVAS_ZOOM = 0.02;
export const MAX_CANVAS_ZOOM = 2;

export type SemanticZoom = 'far' | 'mid' | 'near';

export const semanticZoomState = (zoom: number): SemanticZoom => (
  zoom < 0.4 ? 'far' : zoom <= 0.75 ? 'mid' : 'near'
);

export const zoomViewportAt = (
  viewport: ViewportTransform,
  anchor: ViewportPoint,
  zoom: number,
): ViewportTransform => {
  const nextZoom = Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, zoom));
  const ratio = nextZoom / viewport.zoom;
  return {
    x: anchor.x - (anchor.x - viewport.x) * ratio,
    y: anchor.y - (anchor.y - viewport.y) * ratio,
    zoom: nextZoom,
  };
};

/** Compute every pinch update from its initial snapshot to avoid cumulative drift. */
export const pinchViewport = (
  initial: ViewportTransform,
  initialMidpoint: ViewportPoint,
  currentMidpoint: ViewportPoint,
  initialDistance: number,
  currentDistance: number,
): ViewportTransform => {
  if (initialDistance <= 0 || currentDistance <= 0) return initial;
  const zoom = Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, initial.zoom * currentDistance / initialDistance));
  const worldX = (initialMidpoint.x - initial.x) / initial.zoom;
  const worldY = (initialMidpoint.y - initial.y) / initial.zoom;
  return {
    x: currentMidpoint.x - worldX * zoom,
    y: currentMidpoint.y - worldY * zoom,
    zoom,
  };
};

export const pinchGeometry = (first: ViewportPoint, second: ViewportPoint) => ({
  midpoint: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
  distance: Math.hypot(second.x - first.x, second.y - first.y),
});

/** Keep the native scrollbar wide enough for a newly focused distant template. */
export const horizontalScrollWidth = (viewport: ViewportTransform, viewportWidth: number) =>
  Math.max(5200 * viewport.zoom, Math.max(0, -viewport.x) + viewportWidth + 240);

/** Pick the object under the viewport center, or the closest object edge. */
export const nearestViewportBounds = (bounds: ViewportBounds[], point: ViewportPoint): ViewportBounds | null => {
  let nearest: ViewportBounds | null = null;
  let distance = Number.POSITIVE_INFINITY;
  for (const candidate of bounds) {
    const dx = Math.max(candidate.left - point.x, 0, point.x - (candidate.left + candidate.width));
    const dy = Math.max(candidate.top - point.y, 0, point.y - (candidate.top + candidate.height));
    const next = Math.hypot(dx, dy);
    if (next < distance) { nearest = candidate; distance = next; }
  }
  return nearest;
};

type CameraRect = {x:number;y:number;width:number;height:number};
/** Fit a world rectangle inside the usable screen rectangle, preserving its aspect. */
export function fitCameraToRect(rect:CameraRect, area:CameraRect, maxZoom=1.2):ViewportTransform {
  const zoom=Math.max(MIN_CANVAS_ZOOM,Math.min(maxZoom,MAX_CANVAS_ZOOM,Math.max(1,area.width-16)/Math.max(1,rect.width),Math.max(1,area.height-16)/Math.max(1,rect.height)));
  return {x:area.x+(area.width-rect.width*zoom)/2-rect.x*zoom,y:area.y+(area.height-rect.height*zoom)/2-rect.y*zoom,zoom};
}
/** A finite page can pan to each usable edge; if it fits, keep it inside that area. */
export function clampCameraToPage(view:ViewportTransform,area:CameraRect,page:{x?:number;y?:number;width:number;height:number}):ViewportTransform {
  const axis=(offset:number,start:number,visible:number,from:number,length:number)=>{
    const near=start-from*view.zoom,far=start+visible-(from+length)*view.zoom;
    return Math.min(Math.max(near,far),Math.max(Math.min(near,far),offset));
  };
  return {...view,x:axis(view.x,area.x,area.width,page.x??0,page.width),y:axis(view.y,area.y,area.height,page.y??0,page.height)};
}
/** Move the camera just enough to show `rect`. Zooms out only when it cannot fit, and never zooms in. */
export function revealCameraRect(rect:CameraRect, area:CameraRect, view:ViewportTransform):ViewportTransform {
  const zoom=Math.max(MIN_CANVAS_ZOOM,Math.min(view.zoom,area.width/Math.max(1,rect.width),area.height/Math.max(1,rect.height)));
  if(zoom<view.zoom) return fitCameraToRect(rect,area,zoom);
  const shift=(start:number,size:number,from:number,visible:number)=>start<from?from-start:start+size>from+visible?from+visible-start-size:0;
  const dx=shift(view.x+rect.x*view.zoom,rect.width*view.zoom,area.x,area.width);
  const dy=shift(view.y+rect.y*view.zoom,rect.height*view.zoom,area.y,area.height);
  return dx||dy?{x:view.x+dx,y:view.y+dy,zoom:view.zoom}:view;
}
