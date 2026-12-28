export type CanvasActivation = 'click' | 'double-activate' | 'enter';
export type CanvasActivationIntent = 'select' | 'edit';

/** Keep selection and editing as separate, explicit canvas actions. */
export const canvasActivationIntent = (
  activation: CanvasActivation,
  selected: boolean,
): CanvasActivationIntent => activation === 'click' || !selected ? 'select' : 'edit';

export const shouldOpenProductLink = (editing: boolean, activation: 'click' | 'double-click' | 'enter', hasLink: boolean): boolean =>
  !editing && hasLink && activation !== 'double-click';

/** Mouse/trackpad/pen primary click selects; only touch primary taps open actions. */
export const opensOnPrimaryTouch = (pointerType: string, button: number): boolean => pointerType === 'touch' && button === 0;
