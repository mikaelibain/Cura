/** Compact, consistent canvas type, independent of card width. Titles use the
 * available horizontal space and wrap naturally. Only extremely short fixed
 * cards reduce the type, so a three-line title and price can still fit. */
export const DEFAULT_PRODUCT_TITLE_SIZE = 7.5;
export const DEFAULT_PRODUCT_PRICE_SIZE = 7;

export function productLabelUnit(fixedHeight?: number): number {
  const height = fixedHeight !== undefined && Number.isFinite(fixedHeight)
    ? Math.max(.01, fixedHeight) : Infinity;
  return Math.max(.001, Math.min(DEFAULT_PRODUCT_TITLE_SIZE, height / 8.8));
}
