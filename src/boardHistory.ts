import type { SetStateAction } from 'react';
import type { Board } from './App';
import { NOT_ARRANGED, isArranged, keepBoard, showBoard, type Arranged, type UnitsOf } from './canvas/workspace.ts';

export type BoardHistory = {
  board: Board;
  past: Board[];
  future: Board[];
  group: number | null;
  /** Goes up with every real change. Small adjustments Cura makes by itself leave it alone. */
  work: number;
  /** How the saved board is being shown while there is not enough room for it. */
  arranged?: Arranged;
};

/** How a board was being shown when moving something by hand replaced it, so that undoing brings back the same picture. */
const shownAs = new WeakMap<Board, Arranged>();
const carryOver = (from: Board, to: Board): Board => { const arranged = shownAs.get(from); if (arranged && to !== from) shownAs.set(to, arranged); return to; };

// `edit` and `system` updates are written against what is on screen, and are saved in the board's own places.
export type HistoryAction =
  | { type: 'edit'; update: SetStateAction<Board>; group: number; unitsOf?: UnitsOf; finish?: (board: Board, before: Board) => Board }
  | { type: 'arrange'; arranged: Arranged }
  | { type: 'call-off'; group: number }
  /** `heard`: these boards came from another tab, so this tab did nothing. */
  | { type: 'reset'; board: Board; heard?: boolean }
  /** `auto`: Cura tidying up by itself, which never counts as someone's work. */
  | { type: 'system'; update: (board: Board) => Board; auto?: boolean }
  | { type: 'undo' | 'redo' };

export const initialHistory = (board: Board): BoardHistory => ({ board, past: [], future: [], group: null, work: 0 });

export function changeHistory(state: BoardHistory, action: HistoryAction): BoardHistory {
  if (action.type === 'reset') return { ...initialHistory(action.board), work: action.heard ? state.work : state.work + 1 };
  if (action.type === 'arrange') return isArranged(state.arranged) || isArranged(action.arranged) ? {...state,arranged:action.arranged} : state;
  if (action.type === 'call-off') {
    const board = state.past.at(-1), arranged = board && shownAs.get(board);
    return isArranged(arranged) && !isArranged(state.arranged) && state.group === action.group ? { ...state, board: board!, arranged, past: state.past.slice(0, -1), group: null, work: state.work + 1 } : state;
  }
  if (action.type === 'system') {
    const update = isArranged(state.arranged) ? (saved: Board) => {
      const shown = showBoard(saved, state.arranged);
      return keepBoard(saved, shown, action.update(shown), state.arranged, {adopt:false}).board;
    } : action.update;
    const everywhere = (board: Board) => carryOver(board, update(board));
    const board = everywhere(state.board);
    return {...state,board,past:state.past.map(everywhere),future:state.future.map(everywhere),work:state.work+(action.auto||board===state.board?0:1)};
  }
  if (action.type === 'edit') {
    const shown = showBoard(state.board, state.arranged);
    const next = typeof action.update === 'function' ? action.update(shown) : action.update;
    if (next === shown) return state;
    const kept = keepBoard(state.board, shown, next, state.arranged, {unitsOf:action.unitsOf});
    const board = action.finish ? action.finish(kept.board, state.board) : kept.board, start = action.group === state.group ? state.past.at(-1) : state.board;
    if (action.group !== state.group) shownAs.delete(state.board);
    if (isArranged(state.arranged) && !isArranged(kept.arranged)) shownAs.set(start ?? state.board, state.arranged!);
    if (start && !isArranged(kept.arranged) && isArranged(shownAs.get(start))) shownAs.set(board, NOT_ARRANGED);
    return {
      board, arranged: kept.arranged, future: [], group: action.group, work: state.work + 1,
      past: action.group === state.group ? state.past : [...state.past.slice(-49), state.board],
    };
  }
  if (action.type === 'undo') {
    const board = state.past.at(-1);
    if (!board) return state;
    return { ...state, board, arranged: shownAs.get(board) ?? state.arranged, past: state.past.slice(0, -1), future: [...state.future, state.board], group: null, work: state.work + 1 };
  }
  const board = state.future.at(-1);
  if (!board) return state;
  return { ...state, board, arranged: shownAs.get(board) ?? state.arranged, past: [...state.past, state.board], future: state.future.slice(0, -1), group: null, work: state.work + 1 };
}
