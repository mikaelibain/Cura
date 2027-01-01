import { useEffect, useRef } from 'react';
import type { Board } from '../App';
import { describe, whatDiffers } from './versionWords';

// Shown on the canvas when it was also changed somewhere else. Tapping a version puts it on screen;
// nothing is decided until Done, and the one that is not kept stays in Earlier versions.
export type Choice = {
  /** Which one is on screen: what was open here, or what came from the other device. */
  showing: 'here' | 'other';
  /** The one that is not on screen. */
  hidden: Board;
  /** Both were changed, so nothing is saved online until someone picks. Holds the newer revision. */
  waiting?: number;
};

// Switching redraws the canvas, and this bar with it. A keyboard stays on the button it pressed.
let switched = false;

export function VersionChoice({ choice, shown, busy, canKeepBoth, onShow, onDone, onBoth }: {
  choice: Choice; shown: Board | null; busy: boolean; canKeepBoth: boolean;
  onShow: () => void; onDone: () => void; onBoth: () => void;
}) {
  const waiting = choice.waiting !== undefined, bar = useRef<HTMLElement>(null);
  useEffect(() => { if (busy || !switched) return; switched = false; bar.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true }); }, [busy, choice.showing]);
  const option = (which: 'here' | 'other', label: string) => <button type="button" aria-pressed={choice.showing === which} disabled={busy} onClick={() => { if (choice.showing === which) return; switched = true; onShow(); }}>
    <span>{label}</span><small>{describe(choice.showing === which ? shown : choice.hidden)}</small></button>;
  return <section ref={bar} className={`account-note version-choice`} aria-labelledby="version-choice-title">
    <p role="status"><strong id="version-choice-title">{waiting ? 'Changed in two places' : 'Changed on another device'}</strong>
      <small>{shown && <span>{whatDiffers(shown, choice.hidden)} </span>}Tap one to see it. Done keeps what you see.{waiting && ' Your changes are not online yet.'}</small></p>
    <div className="version-options" role="group" aria-label="Versions of this canvas">
      {option('here', waiting ? 'Your changes here' : 'What you had here')}
      {option('other', 'The other changes')}
    </div>
    <div className="version-actions">
      {canKeepBoth && <button type="button" className="version-both" disabled={busy} onClick={onBoth}>Keep both</button>}
      <button type="button" disabled={busy} onClick={onDone}>Done</button>
    </div>
  </section>;
}
