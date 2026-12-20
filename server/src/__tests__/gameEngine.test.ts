import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectCompletedLines,
  generateRandomBoard,
  generateRoomCode,
  getBingoCount,
  pickRandomUncrossedNumber,
  resolveWinner,
  swapBoardCells,
} from '../services/game-engine.service';

describe('gameEngine', () => {
  it('generates a valid 6-character unambiguous room code', () => {
    const code = generateRoomCode();
    assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
  });

  it('generates a 5x5 board with unique numbers 1..25', () => {
    const board = generateRandomBoard();
    assert.equal(board.length, 5);
    const flat = board.flat();
    assert.equal(flat.length, 25);
    const unique = new Set(flat);
    assert.equal(unique.size, 25);
    for (let n = 1; n <= 25; n++) {
      assert.ok(unique.has(n), `Missing number ${n}`);
    }
  });

  it('detects all 5 rows, 5 columns, and 2 diagonals', () => {
    const board = [
      [1, 2, 3, 4, 5],
      [6, 7, 8, 9, 10],
      [11, 12, 13, 14, 15],
      [16, 17, 18, 19, 20],
      [21, 22, 23, 24, 25],
    ];

    assert.deepEqual(detectCompletedLines(board, new Set([1, 2, 3, 4, 5])), ['row-0']);
    assert.deepEqual(detectCompletedLines(board, new Set([2, 7, 12, 17, 22])), ['col-1']);
    assert.deepEqual(detectCompletedLines(board, new Set([1, 7, 13, 19, 25])), ['diag-main']);
    assert.deepEqual(detectCompletedLines(board, new Set([5, 9, 13, 17, 21])), ['diag-anti']);

    const allCalled = new Set(board.flat());
    const allLines = detectCompletedLines(board, allCalled);
    assert.equal(allLines.length, 12);
    assert.equal(getBingoCount(allLines), 5);
  });

  it('detects multiple lines completed by a single intersecting number', () => {
    const board = [
      [1, 2, 3, 4, 5],
      [6, 7, 8, 9, 10],
      [11, 12, 13, 14, 15],
      [16, 17, 18, 19, 20],
      [21, 22, 23, 24, 25],
    ];
    // Everything except 13 in row-2, col-2, diag-main, diag-anti
    const called = new Set([11, 12, 14, 15, 3, 8, 18, 23, 1, 7, 19, 25, 5, 9, 17, 21]);
    assert.equal(detectCompletedLines(board, called).length, 0);

    called.add(13);
    const lines = detectCompletedLines(board, called);
    assert.equal(lines.length, 4);
    assert.equal(getBingoCount(lines), 4);
  });

  it('awards win to the caller when both players finish simultaneously', () => {
    const fiveLines = ['row-0', 'row-1', 'row-2', 'row-3', 'row-4'] as const;
    const fourLines = ['row-0', 'row-1', 'row-2', 'row-3'] as const;

    // Neither won
    assert.equal(
      resolveWinner({
        callerId: 'p1',
        player1Id: 'p1',
        player1Lines: fourLines,
        player2Id: 'p2',
        player2Lines: fourLines,
      }),
      null
    );

    // Only p2 won even though p1 called the number
    assert.deepEqual(
      resolveWinner({
        callerId: 'p1',
        player1Id: 'p1',
        player1Lines: fourLines,
        player2Id: 'p2',
        player2Lines: fiveLines,
      }),
      { winnerId: 'p2', simultaneousBingo: false }
    );

    // Both reached 5 on the same call -> caller wins!
    assert.deepEqual(
      resolveWinner({
        callerId: 'p2',
        player1Id: 'p1',
        player1Lines: fiveLines,
        player2Id: 'p2',
        player2Lines: fiveLines,
      }),
      { winnerId: 'p2', simultaneousBingo: true }
    );
  });

  it('swaps two board cells immutably while preserving 1..25 uniqueness', () => {
    const board = generateRandomBoard();
    const swapped = swapBoardCells(board, { row: 0, col: 0 }, { row: 4, col: 4 });
    assert.equal(swapped[0][0], board[4][4]);
    assert.equal(swapped[4][4], board[0][0]);
    assert.notEqual(swapped, board);
    assert.equal(new Set(swapped.flat()).size, 25);
  });

  it('picks a random uncrossed number and returns null when board is exhausted', () => {
    const almostFull = new Set(Array.from({ length: 24 }, (_, i) => i + 1));
    assert.equal(pickRandomUncrossedNumber(almostFull), 25);

    const full = new Set(Array.from({ length: 25 }, (_, i) => i + 1));
    assert.equal(pickRandomUncrossedNumber(full), null);
  });
});
