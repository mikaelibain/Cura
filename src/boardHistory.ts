import type { SetStateAction } from 'react';
import type { Board } from './App';

export type BoardHistory = {
  board: Board;
  past: Board[];
  future: Board[];
  group: number | null;
};

export type HistoryAction =
  | { type: 'edit'; update: SetStateAction<Board>; group: number }
  | { type: 'reset'; board: Board }
  | { type: 'system'; update: (board: Board) => Board }
  | { type: 'undo' | 'redo' };

export const initialHistory = (board: Board): BoardHistory => ({ board, past: [], future: [], group: null });

export function changeHistory(state: BoardHistory, action: HistoryAction): BoardHistory {
  if (action.type === 'reset') return initialHistory(action.board);
  if (action.type === 'system') return {...state,board:action.update(state.board),past:state.past.map(action.update),future:state.future.map(action.update)};
  if (action.type === 'edit') {
    const next = typeof action.update === 'function' ? action.update(state.board) : action.update;
    if (next === state.board) return state;
    return {
      board: next, future: [], group: action.group,
      past: action.group === state.group ? state.past : [...state.past.slice(-49), state.board],
    };
  }
  if (action.type === 'undo') {
    const board = state.past.at(-1);
    if (!board) return state;
    return { board, past: state.past.slice(0, -1), future: [...state.future, state.board], group: null };
  }
  const board = state.future.at(-1);
  if (!board) return state;
  return { board, past: [...state.past, state.board], future: state.future.slice(0, -1), group: null };
}
