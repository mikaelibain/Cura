import type { Item } from './App';

export const isTemplatePlaceholder = (item: Pick<Item, 'placeholder'>) => Boolean(item.placeholder);
export const productItems = (items: Item[]) => items.filter((item) => !isTemplatePlaceholder(item));
export const replaceTemplatePlaceholder = (item: Item, fields: Partial<Item>): Item => {
  const { placeholder: _placeholder, ...normalItem } = item;
  return { ...normalItem, availability: '', availabilityVerified: false, bought: false,
    ...fields, price: Object.hasOwn(fields, 'price') ? fields.price ?? null : normalItem.price,
    currency: Object.hasOwn(fields, 'currency') ? fields.currency ?? '' : normalItem.currency,
    x: item.x, y: item.y, templateCardSize: item.templateCardSize };
};
