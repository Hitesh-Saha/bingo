import crypto from 'node:crypto';
import {
  ALL_LINE_IDS,
  AVATAR_COLORS,
  Board,
  CellCoord,
  GRID_SIZE,
  LineId,
  MAX_NUMBER,
  MIN_NUMBER,
  ROOM_ID_LENGTH,
  getLineCells,
} from '@bingo/contracts';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * Generates an unambiguous 6-character room code (excludes 0/O and 1/I).
 */
export function generateRoomCode(length = ROOM_ID_LENGTH): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[crypto.randomInt(0, ROOM_ALPHABET.length)];
  }
  return code;
}

/**
 * Generates a shuffled 5x5 BINGO board containing numbers 1..25 exactly once.
 */
export function generateRandomBoard(): Board {
  const numbers: number[] = [];
  for (let n = MIN_NUMBER; n <= MAX_NUMBER; n++) {
    numbers.push(n);
  }
  for (let i = numbers.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = numbers[i];
    numbers[i] = numbers[j];
    numbers[j] = tmp;
  }

  const board: Board = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    board.push(numbers.slice(r * GRID_SIZE, (r + 1) * GRID_SIZE));
  }
  return board;
}

/**
 * Returns all completed line IDs (5 rows, 5 columns, 2 diagonals).
 */
export function detectCompletedLines(board: Board, calledNumbers: ReadonlySet<number>): LineId[] {
  const completed: LineId[] = [];
  for (const lineId of ALL_LINE_IDS) {
    const cells = getLineCells(lineId);
    if (cells.every(({ row, col }) => calledNumbers.has(board[row][col]))) {
      completed.push(lineId);
    }
  }
  return completed;
}

/**
 * Returns B-I-N-G-O letter count (clamped to 0..5).
 */
export function getBingoCount(completedLines: readonly LineId[]): number {
  return Math.min(5, completedLines.length);
}

/**
 * Picks the starting player via a fair random coin flip.
 */
export function pickRandomFirstPlayer(playerIds: readonly [string, string]): string {
  return playerIds[crypto.randomInt(0, 2)];
}

/**
 * Picks a valid avatar color, ensuring player 2 avoids player 1's color.
 */
export function pickAvatarColor(requested?: string, excludeColor?: string): string {
  if (requested && /^#[0-9A-Fa-f]{6}$/.test(requested) && requested !== excludeColor) {
    return requested;
  }
  const available = AVATAR_COLORS.filter((c) => c !== excludeColor);
  return available[crypto.randomInt(0, available.length)];
}

/**
 * Returns a new 5x5 board with the values at `from` and `to` swapped.
 */
export function swapBoardCells(board: Board, from: CellCoord, to: CellCoord): Board {
  const next = board.map((row) => [...row]);
  const tmp = next[from.row][from.col];
  next[from.row][from.col] = next[to.row][to.col];
  next[to.row][to.col] = tmp;
  return next;
}

/**
 * Picks a random uncrossed number from 1..25 (used for shot-clock timeout auto-pick).
 */
export function pickRandomUncrossedNumber(calledNumbers: ReadonlySet<number>): number | null {
  const remaining: number[] = [];
  for (let n = MIN_NUMBER; n <= MAX_NUMBER; n++) {
    if (!calledNumbers.has(n)) {
      remaining.push(n);
    }
  }
  if (remaining.length === 0) {
    return null;
  }
  return remaining[crypto.randomInt(0, remaining.length)];
}

/**
 * Determines winner when a move is applied.
 * If BOTH players reach 5 lines on the same number, the caller wins.
 */
export function resolveWinner(args: {
  callerId: string;
  player1Id: string;
  player1Lines: readonly LineId[];
  player2Id: string;
  player2Lines: readonly LineId[];
}): { winnerId: string; simultaneousBingo: boolean } | null {
  const p1Won = args.player1Lines.length >= 5;
  const p2Won = args.player2Lines.length >= 5;

  if (!p1Won && !p2Won) {
    return null;
  }
  if (p1Won && p2Won) {
    return { winnerId: args.callerId, simultaneousBingo: true };
  }
  return {
    winnerId: p1Won ? args.player1Id : args.player2Id,
    simultaneousBingo: false,
  };
}
