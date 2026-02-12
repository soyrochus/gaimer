// Tic-Tac-Toe Game Engine — SPEC001 compliant

import { randomUUID } from "node:crypto";

export type CellValue = "X" | "O" | null;
export type NextPlayer = "X" | "O";
export type Status = "IN_PROGRESS" | "X_WON" | "O_WON" | "DRAW";

export interface GameError {
  code: string;
  message: string;
  details?: unknown;
}

export interface LastMove {
  player: "X" | "O";
  index: number;
}

export interface GameState {
  gameId: string;
  board: CellValue[];
  next: NextPlayer;
  status: Status;
  winningLine: number[] | null;
  moveCount: number;
  lastMove: LastMove | null;
  message: string;
  errors: GameError[];
}

export const WIN_LINES: number[][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // cols
  [0, 4, 8], [2, 4, 6],            // diagonals
];

// In-memory store keyed by gameId
const games = new Map<string, GameState>();

function cloneState(s: GameState): GameState {
  return { ...s, board: [...s.board], winningLine: s.winningLine ? [...s.winningLine] : null, errors: [...s.errors] };
}

function findWinningLine(board: CellValue[], player: "X" | "O"): number[] | null {
  for (const line of WIN_LINES) {
    if (line.every(i => board[i] === player)) return line;
  }
  return null;
}

function checkTerminal(state: GameState): Status {
  const xWin = findWinningLine(state.board, "X");
  if (xWin) {
    state.status = "X_WON";
    state.winningLine = xWin;
    return "X_WON";
  }
  const oWin = findWinningLine(state.board, "O");
  if (oWin) {
    state.status = "O_WON";
    state.winningLine = oWin;
    return "O_WON";
  }
  if (state.board.every(c => c !== null)) {
    state.status = "DRAW";
    return "DRAW";
  }
  return state.status;
}

function legalMoves(board: CellValue[]): number[] {
  return board.reduce<number[]>((acc, cell, i) => { if (cell === null) acc.push(i); return acc; }, []);
}

/** Create a new game and store it. */
export function newGame(): GameState {
  const state: GameState = {
    gameId: randomUUID(),
    board: Array(9).fill(null) as CellValue[],
    next: "X",
    status: "IN_PROGRESS",
    winningLine: null,
    moveCount: 0,
    lastMove: null,
    message: "Your turn (X).",
    errors: [],
  };
  games.set(state.gameId, state);
  return cloneState(state);
}

/** Look up game state by id. Returns null if not found. */
export function getGame(gameId: string): GameState | null {
  const s = games.get(gameId);
  return s ? cloneState(s) : null;
}

/** Validates & applies a human (X) move. Returns updated state. Errors are in state.errors. */
export function applyHumanMove(gameId: string, index: number): GameState {
  const state = games.get(gameId);
  if (!state) {
    return { gameId, board: Array(9).fill(null), next: "X", status: "IN_PROGRESS", winningLine: null, moveCount: 0, lastMove: null, message: "", errors: [{ code: "GAME_NOT_FOUND", message: `Game ${gameId} not found.` }] };
  }
  if (state.status !== "IN_PROGRESS") {
    return cloneState({ ...state, errors: [{ code: "GAME_ALREADY_OVER", message: "Game is already over." }] });
  }
  if (state.next !== "X") {
    return cloneState({ ...state, errors: [{ code: "NOT_YOUR_TURN", message: "It is not your turn." }] });
  }
  if (index < 0 || index > 8 || state.board[index] !== null) {
    return cloneState({ ...state, errors: [{ code: "INVALID_MOVE", message: `Invalid move: index ${index}.` }] });
  }

  state.board[index] = "X";
  state.moveCount++;
  state.lastMove = { player: "X", index };
  state.errors = [];

  const afterX = checkTerminal(state);

  if (afterX === "X_WON") {
    state.message = "You win (X).";
  } else if (afterX === "DRAW") {
    state.message = "Draw.";
  } else {
    state.next = "O";
    state.message = "AI is thinking...";
  }

  return cloneState(state);
}

/** Validates & applies AI (O) move. Returns updated state. Errors are in state.errors. */
export function applyAiMove(gameId: string, index: number): GameState {
  const state = games.get(gameId);
  if (!state) {
    return { gameId, board: Array(9).fill(null), next: "X", status: "IN_PROGRESS", winningLine: null, moveCount: 0, lastMove: null, message: "", errors: [{ code: "GAME_NOT_FOUND", message: `Game ${gameId} not found.` }] };
  }
  if (state.status !== "IN_PROGRESS" || state.next !== "O") {
    return cloneState({ ...state, errors: [{ code: "INTERNAL_ERROR", message: "Cannot apply AI move in current state." }] });
  }
  if (index < 0 || index > 8 || state.board[index] !== null) {
    return cloneState({ ...state, errors: [{ code: "AI_MOVE_FAILED", message: `AI tried invalid move: index ${index}.` }] });
  }

  state.board[index] = "O";
  state.moveCount++;
  state.lastMove = { player: "O", index };
  state.errors = [];

  const afterO = checkTerminal(state);

  if (afterO === "O_WON") {
    state.message = "AI wins (O).";
  } else if (afterO === "DRAW") {
    state.message = "Draw.";
  } else {
    state.next = "X";
    state.message = `AI played ${index}. Your turn (X).`;
  }

  return cloneState(state);
}

/** Get legal moves for a given game. */
export function getLegalMoves(gameId: string): number[] {
  const state = games.get(gameId);
  if (!state) return [];
  return legalMoves(state.board);
}

/** Get the raw board for a given game (for sampling prompt). */
export function getBoard(gameId: string): CellValue[] | null {
  const state = games.get(gameId);
  return state ? [...state.board] : null;
}
