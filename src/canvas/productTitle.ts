/** Display-only cap. Full product names stay in the model, product details,
 * accessible labels and share data. The CSS separately caps visual line count. */
export const PRODUCT_TITLE_LIMIT = 80;

export const displayProductTitle = (title: string): string => {
  const text = title.trim().replace(/\s+/gu, ' ');
  const characters = Array.from(text);
  if (characters.length <= PRODUCT_TITLE_LIMIT) return text;
  const prefix = characters.slice(0, PRODUCT_TITLE_LIMIT - 1).join('').trimEnd();
  return prefix + '…';
};
