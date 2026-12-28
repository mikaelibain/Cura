export type TextFrame = 'pill' | 'rectangle' | 'bubble';

// Measure in authored font units, then scale geometry with its board.
// Explicit paragraphs and very long words both contribute to the frame height.
export function fitFramedText(text: string, measure: (text: string) => number, fontSize: number, scale: number, boardWidth: number, frame: TextFrame = 'pill', lineHeight = 1.1) {
  const padding = fontSize * .95;
  const maxWidth = Math.max(fontSize * 3, (boardWidth - 48) / scale);
  const paragraphs = text.split('\n');
  const naturalWidth = Math.max(0, ...paragraphs.map(measure));
  const minimumWidth = fontSize * (frame === 'pill' ? 8.57 : 3.5);
  const width = Math.min(maxWidth, Math.max(minimumWidth, naturalWidth + padding * 2));
  const lineWidth = Math.max(fontSize, width - padding * 2);
  let lines = 0;
  for (const paragraph of paragraphs) {
    let line = '';
    lines++;
    for (const token of paragraph.match(/\S+\s*|\s+/g) ?? []) {
      if (line && measure(line + token.trimEnd()) > lineWidth) { lines++; line = ''; }
      for (const char of token) {
        if (line && measure(line + char) > lineWidth) { lines++; line = ''; }
        line += char;
      }
    }
  }
  return { width: width * scale, height: Math.max(fontSize * 1.95, lines * fontSize * lineHeight + fontSize * .75) * scale };
}

// Preserve the public helper used by existing pill templates.
export function fitPillText(text: string, measure: (text: string) => number, fontSize: number, scale: number, boardWidth: number) {
  return fitFramedText(text, measure, fontSize, scale, boardWidth, 'pill');
}
