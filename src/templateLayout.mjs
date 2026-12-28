
// Upgrade saved layered boards without resetting users' text, images or geometry.
/** @param {import('./App').Board} board */
export function normalizeLayeredTemplates(board) {
  const markers = new Map();
  const outfits = board.outfits.map((outfit) => {
    if (!outfit.presentation?.layeredTemplate) return outfit;
    const numbered = (outfit.elements ?? []).filter((element) => /^\((?:0?[1-9]|[1-9]\d)\)$/.test(element.content ?? ''));
    for (const element of numbered) {
      const index = Number(element.content?.replace(/[()]/g, '')) - 1;
      const item = board.items.find((candidate) => candidate.id === outfit.itemIds[index]);
      if (!item) continue;
      const scale = item.scale ?? 1;
      markers.set(item.id, { content: element.content ?? '',
        x: ((outfit.customLeft ?? 0) + element.x - item.x) / scale,
        y: ((outfit.customTop ?? 0) + element.y - item.y) / scale,
        width: element.width / scale, height: element.height / scale,
        fontSize: (element.fontSize ?? 17) / scale });
    }
    return { ...outfit, presentation: { ...outfit.presentation, hasAuthoredTitle: outfit.presentation.hasAuthoredTitle
      ?? (outfit.elements ?? []).some((element) => element.content?.trim().toLowerCase() === outfit.name.trim().toLowerCase()) },
      elements: (outfit.elements ?? []).filter((element) => !numbered.includes(element)) };
  });
  return { ...board, outfits, items: board.items.map((item) => markers.has(item.id)
    ? { ...item, templateMarker: item.templateMarker ?? markers.get(item.id) } : item) };
}
