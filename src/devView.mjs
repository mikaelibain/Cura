// Development preview only; never an authentication/authorization boundary.
export function visitorBoardSnapshot(board) {
  const pick = (value, fields) => Object.fromEntries(fields.filter((field) => value[field] !== undefined).map((field) => [field, structuredClone(value[field])]));
  return {
    items: board.items.map((item) => ({ ...pick(item, ['id', 'title', 'brand', 'retailer', 'sourceUrl', 'imageUrl', 'price', 'currency', 'x', 'y', 'scale', 'templateCardSize', 'templateMarker', 'presentation', 'createdAt']), color: '', size: '', colorOptions: [], sizeOptions: [], availability: '', notes: '', unsure: false, bought: false, locked: true })),
    outfits: board.outfits.map((outfit) => ({ ...pick(outfit, ['id', 'name', 'itemIds', 'customLeft', 'customTop', 'customWidth', 'customHeight', 'presentation', 'styleOverrides', 'preserveWhenEmpty']), budget: null,
      elements: (outfit.elements ?? []).map((element) => pick(element, ['id', 'type', 'x', 'y', 'width', 'height', 'rotation', 'zIndex', 'content', 'imageUrl', 'color', 'shape', 'textPreset', 'textSize', 'textAlign', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight', 'textFrame', 'textScale', 'locked'])) })),
    sections: (board.sections ?? []).map((section) => pick(section, ['id', 'title', 'subtitle', 'x', 'y', 'width', 'height', 'style', 'boardIds', 'itemIds', 'padding'])),
  };
}
