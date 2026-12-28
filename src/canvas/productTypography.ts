/** Comfortable, width-independent type. Fixed-height miniature cards reduce
 * it only enough to leave room for wrapping, padding and the product photo. */
export const DEFAULT_PRODUCT_TITLE_SIZE = 16;
export const DEFAULT_PRODUCT_PRICE_SIZE = 14;
export const PRODUCT_LABEL_HEIGHT_RESERVE = 11.5;

export function productLabelUnit(fixedHeight?: number): number {
  const height = fixedHeight !== undefined && Number.isFinite(fixedHeight)
    ? Math.max(.01, fixedHeight) : Infinity;
  return Math.max(.001, Math.min(DEFAULT_PRODUCT_TITLE_SIZE, height / PRODUCT_LABEL_HEIGHT_RESERVE));
}
