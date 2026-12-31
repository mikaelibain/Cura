export type Findable = { id: string; title: string; brand: string; board: string; image?: string };

// "creme" finds "Crème". Every word typed has to be somewhere in the name, the brand or the board.
const simple = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
export function searchProducts<T extends Findable>(products: T[], typed: string): T[] {
  const words = simple(typed).split(/\s+/).filter(Boolean);
  if (!words.length) return products;
  return products.filter(product => { const text = simple(`${product.title} ${product.brand} ${product.board}`); return words.every(word => text.includes(word)); });
}
