import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { starterTemplates } from '../../src/templates.ts';

const outputDir = resolve(process.env.CURA_UX_OUTPUT ?? 'artifacts/ux-e2e');
await mkdir(outputDir, { recursive: true });

const intersection = (a, b) => {
  const width = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const height = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return width * height;
};

const box = child => ({
  left: child.x,
  top: child.y,
  right: child.x + (child.width ?? 0),
  bottom: child.y + (child.height ?? child.imageHeight ?? 0),
  width: child.width ?? 0,
  height: child.height ?? child.imageHeight ?? 0,
});

const rows = [];
for (const template of starterTemplates) {
  for (const board of template.boards) {
    const issues = [];
    const children = board.children.map(child => ({ child, box: box(child) }));
    for (const { child, box: bounds } of children) {
      // Rotation is about the frame centre, matching the editor's CSS transform.
      const radians = (child.rotation ?? 0) * Math.PI / 180;
      const rotatedWidth = Math.abs(Math.cos(radians)) * bounds.width + Math.abs(Math.sin(radians)) * bounds.height;
      const rotatedHeight = Math.abs(Math.sin(radians)) * bounds.width + Math.abs(Math.cos(radians)) * bounds.height;
      const dx = (rotatedWidth - bounds.width) / 2;
      const dy = (rotatedHeight - bounds.height) / 2;
      if (bounds.left - dx < -2 || bounds.top - dy < -2 || bounds.right + dx > board.width + 2 || bounds.bottom + dy > board.height + 2) {
        issues.push({ severity: 'high', type: 'outside-board', child: child.id, detail: bounds });
      }
      if (child.kind === 'text') {
        const expectedLine = (child.fontSize ?? 16) * (child.lineHeight ?? 1.2);
        if (bounds.height < expectedLine * 0.9) issues.push({ severity: 'medium', type: 'text-frame-too-short', child: child.id, detail: { height: bounds.height, expectedLine } });
        if ((child.fontSize ?? 16) < 12) issues.push({ severity: 'medium', type: 'small-authored-text', child: child.id, detail: { fontSize: child.fontSize } });
        if ((child.textFrame === 'pill' || child.textFrame === 'rectangle' || child.textFrame === 'bubble') && (!bounds.width || !bounds.height)) {
          issues.push({ severity: 'high', type: 'invalid-text-frame', child: child.id });
        }
      }
    }
    for (let i = 0; i < children.length; i += 1) {
      for (let j = i + 1; j < children.length; j += 1) {
        const first = children[i];
        const second = children[j];
        const overlap = intersection(first.box, second.box);
        if (!overlap) continue;
        const smaller = Math.min(first.box.width * first.box.height, second.box.width * second.box.height) || 1;
        const ratio = overlap / smaller;
        const textPair = first.child.kind === 'text' && second.child.kind === 'text';
        const textObject = first.child.kind === 'text' || second.child.kind === 'text';
        if (textPair && ratio > 0.08) issues.push({ severity: 'high', type: 'text-text-overlap', children: [first.child.id, second.child.id], ratio });
        else if (textObject && ratio > 0.3) issues.push({ severity: 'medium', type: 'text-object-overlap-review', children: [first.child.id, second.child.id], ratio });
      }
    }
    rows.push({
      templateId: template.id,
      templateName: template.name,
      tag: template.tags?.[0] ?? '',
      boardId: board.id,
      dimensions: { width: board.width, height: board.height },
      children: board.children.length,
      text: board.children.filter(child => child.kind === 'text').length,
      products: board.children.filter(child => child.kind === 'placeholder').length,
      issues,
    });
  }
}

const summary = {
  templates: starterTemplates.length,
  boards: rows.length,
  children: rows.reduce((sum, row) => sum + row.children, 0),
  high: rows.reduce((sum, row) => sum + row.issues.filter(issue => issue.severity === 'high').length, 0),
  medium: rows.reduce((sum, row) => sum + row.issues.filter(issue => issue.severity === 'medium').length, 0),
  affectedTemplates: new Set(rows.filter(row => row.issues.length).map(row => row.templateId)).size,
};

const report = { generatedAt: new Date().toISOString(), summary, rows };
await writeFile(resolve(outputDir, 'template-layout-audit.json'), JSON.stringify(report, null, 2));
await writeFile(resolve(outputDir, 'template-layout-audit.md'), [
  '# Cura template layout audit',
  '',
  `Templates: ${summary.templates}; boards: ${summary.boards}; children: ${summary.children}; high flags: ${summary.high}; medium review flags: ${summary.medium}.`,
  '',
  '| Template | Tag | Dimensions | Children | High | Medium |',
  '|---|---|---:|---:|---:|---:|',
  ...rows.map(row => `| ${row.templateName} | ${row.tag} | ${Math.round(row.dimensions.width)}x${Math.round(row.dimensions.height)} | ${row.children} | ${row.issues.filter(issue => issue.severity === 'high').length} | ${row.issues.filter(issue => issue.severity === 'medium').length} |`),
].join('\n'));

console.log(JSON.stringify(summary));
if (summary.high) process.exitCode = 1;

