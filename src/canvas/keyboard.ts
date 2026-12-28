/** A canvas accelerator must never consume keystrokes intended for text or form editing. */
type FocusTarget = { closest?: (selector: string) => unknown; isContentEditable?: boolean };
const editableSelector = 'input, textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"])';
export function isEditableShortcutTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false;
  const node = target as FocusTarget;
  return node.isContentEditable === true || (typeof node.closest === 'function' && Boolean(node.closest(editableSelector)));
}
export function blockCanvasShortcut(target: unknown, focused: unknown, inlineEditing: boolean, composing = false): boolean {
  return inlineEditing || composing || isEditableShortcutTarget(target) || isEditableShortcutTarget(focused);
}

export type TitleEdit = { id: string; original: string; draft: string };
/** Finishing an edit is one-shot: a subsequent blur cannot accidentally commit a cancelled rename. */
export function finishTitleEdit(edit: TitleEdit | null, id: string, commit: boolean): string | undefined {
  if (!edit || edit.id !== id || !commit) return undefined;
  const title = edit.draft.trim();
  return title && title !== edit.original ? title : undefined;
}
