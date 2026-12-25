import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { chooseBotMove } from '../services/bot-ai.service';

const ORDERED_BOARD = [
  [1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10],
  [11, 12, 13, 14, 15],
  [16, 17, 18, 19, 20],
  [21, 22, 23, 24, 25],
];

describe('bot-ai.service', () => {
  it('easy bot always picks a valid uncrossed number', () => {
    const called = new Set([1, 2, 3, 4, 5, 6, 7]);
    const pick = chooseBotMove(ORDERED_BOARD, called, 'easy');
    assert.ok(pick !== null && pick >= 8 && pick <= 25);
  });

  it('hard bot immediately finishes a line with 4 already crossed', () => {
    // Row 0 has 1, 2, 3, 4 crossed -> 5 completes row-0
    const called = new Set([1, 2, 3, 4]);
    const pick = chooseBotMove(ORDERED_BOARD, called, 'hard');
    assert.equal(pick, 5);
  });

  it('hard bot prefers the center 4-line intersection on an empty board', () => {
    const pick = chooseBotMove(ORDERED_BOARD, new Set(), 'hard');
    // Cell (2,2) = 13 lies on row-2, col-2, diag-main, and diag-anti (highest score)
    assert.equal(pick, 13);
  });

  it('medium bot completes a line with 4 already crossed and avoids called numbers', () => {
    const called = new Set([1, 2, 3, 4]);
    const pick = chooseBotMove(ORDERED_BOARD, called, 'medium');
    assert.equal(pick, 5);

    // Ensure it never picks an already called number over multiple trials
    const partial = new Set([1, 7, 13, 19]);
    for (let i = 0; i < 10; i++) {
      const p = chooseBotMove(ORDERED_BOARD, partial, 'medium');
      assert.ok(p !== null && !partial.has(p));
    }
  });

  it('returns null when no uncrossed numbers remain', () => {
    const full = new Set(ORDERED_BOARD.flat());
    assert.equal(chooseBotMove(ORDERED_BOARD, full, 'hard'), null);
    assert.equal(chooseBotMove(ORDERED_BOARD, full, 'medium'), null);
    assert.equal(chooseBotMove(ORDERED_BOARD, full, 'easy'), null);
  });
});
