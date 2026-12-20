import crypto from 'node:crypto';
import {
  ALL_LINE_IDS,
  Board,
  BotDifficulty,
  GRID_SIZE,
  getLineCells,
} from '@bingo/contracts';

const LINE_PROGRESS_WEIGHTS: Record<number, number> = {
  0: 2,
  1: 10,
  2: 35,
  3: 140,
  4: 1000,
};

function getUncrossedCells(
  board: Board,
  calledNumbers: ReadonlySet<number>
): Array<{ row: number; col: number; value: number }> {
  const cells: Array<{ row: number; col: number; value: number }> = [];
  for (let row = 0; row < GRID_SIZE; row++) {
    for (let col = 0; col < GRID_SIZE; col++) {
      const value = board[row][col];
      if (!calledNumbers.has(value)) {
        cells.push({ row, col, value });
      }
    }
  }
  return cells;
}

function pickRandom<T>(items: readonly T[]): T {
  return items[crypto.randomInt(0, items.length)];
}

/**
 * Chooses the bot's next number based on difficulty:
 * - easy:   uniform random uncrossed number
 * - medium: favors completing/advancing the closest line (with occasional random pick)
 * - hard:   scores every uncrossed cell by intersecting rows, columns, and diagonals,
 *           heavily weighting 3- and 4-crossed lines to chase double/triple strikes
 */
export function chooseBotMove(
  board: Board,
  calledNumbers: ReadonlySet<number>,
  difficulty: BotDifficulty
): number | null {
  const uncrossed = getUncrossedCells(board, calledNumbers);
  if (uncrossed.length === 0) {
    return null;
  }

  if (difficulty === 'easy') {
    return pickRandom(uncrossed).value;
  }

  // Precompute line crossed counts and memberships
  const lineInfos = ALL_LINE_IDS.map((lineId) => {
    const cells = getLineCells(lineId);
    const crossedCount = cells.filter(({ row, col }) =>
      calledNumbers.has(board[row][col])
    ).length;
    const uncrossedValues = cells
      .map(({ row, col }) => board[row][col])
      .filter((n) => !calledNumbers.has(n));
    return { cells, crossedCount, uncrossedValues };
  });

  if (difficulty === 'medium') {
    // 25% chance to play casually so medium stays fair and beatable
    if (crypto.randomInt(0, 4) === 0) {
      return pickRandom(uncrossed).value;
    }

    const activeLines = lineInfos.filter((l) => l.uncrossedValues.length > 0);
    const bestProgress = Math.max(...activeLines.map((l) => l.crossedCount));
    const candidates = activeLines
      .filter((l) => l.crossedCount === bestProgress)
      .flatMap((l) => l.uncrossedValues);

    return candidates.length > 0 ? pickRandom(candidates) : pickRandom(uncrossed).value;
  }

  // Hard (Smart) Bot: sum weighted scores across all intersecting lines
  let bestScore = -1;
  let bestValues: number[] = [];

  for (const cell of uncrossed) {
    let score = 0;
    let intersectingLines = 0;

    for (const line of lineInfos) {
      const belongs = line.cells.some(
        (c) => c.row === cell.row && c.col === cell.col
      );
      if (!belongs) continue;

      intersectingLines++;
      if (line.crossedCount < GRID_SIZE) {
        score += LINE_PROGRESS_WEIGHTS[line.crossedCount] ?? 2;
      }
    }

    // Bonus for strategic multi-line intersections (center = 4, diagonals = 3)
    if (intersectingLines >= 3) {
      score += intersectingLines * 6;
    }

    if (score > bestScore) {
      bestScore = score;
      bestValues = [cell.value];
    } else if (score === bestScore) {
      bestValues.push(cell.value);
    }
  }

  return bestValues.length > 0 ? pickRandom(bestValues) : pickRandom(uncrossed).value;
}
