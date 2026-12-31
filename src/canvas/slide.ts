import type { Point } from './geometry.ts';
import type { Frame, Unit } from './workspace.ts';

/**
 * Slide everything that was just put somewhere else from where it was on screen.
 * It is already in its new place underneath, so this can be interrupted at any moment.
 */
export function slideUnits(units: readonly Unit[], from: Frame, to: Frame, nodes: () => Iterable<readonly [HTMLElement, string]>) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const travel = new Map<string, Point>(), none = { x: 0, y: 0 };
  for (const { id, rect } of units) {
    const a = from.offsets[id] ?? none, b = to.offsets[id] ?? none;
    const x = from.view.x + (rect.x + a.x) * from.view.zoom - to.view.x - (rect.x + b.x) * to.view.zoom;
    const y = from.view.y + (rect.y + a.y) * from.view.zoom - to.view.y - (rect.y + b.y) * to.view.zoom;
    // Anything shorter is the canvas following the edge of the window, which should feel immediate.
    if (Math.hypot(x, y) >= 24) travel.set(id, { x: x / to.view.zoom, y: y / to.view.zoom });
  }
  if (!travel.size) return;
  for (const [node, id] of nodes()) {
    const by = travel.get(id);
    if (!by) continue;
    for (const motion of node.getAnimations()) if (motion.id === 'cura-slide') motion.cancel();
    node.animate([{ translate: `${by.x}px ${by.y}px` }, { translate: '0px 0px' }], { id: 'cura-slide', duration: 280, easing: 'cubic-bezier(.2,.75,.25,1)' });
  }
}
