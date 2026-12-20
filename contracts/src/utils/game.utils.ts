import { GRID_SIZE } from '../constants/game.constants';
import { LineId } from '../schemas';

export function getLineCells(lineId: LineId): Array<{ row: number; col: number }> {
  if (lineId.startsWith('row-')) {
    const row = Number(lineId.split('-')[1]);
    return Array.from({ length: GRID_SIZE }, (_, col) => ({ row, col }));
  }
  if (lineId.startsWith('col-')) {
    const col = Number(lineId.split('-')[1]);
    return Array.from({ length: GRID_SIZE }, (_, row) => ({ row, col }));
  }
  if (lineId === 'diag-main') {
    return Array.from({ length: GRID_SIZE }, (_, i) => ({ row: i, col: i }));
  }
  return Array.from({ length: GRID_SIZE }, (_, i) => ({
    row: i,
    col: GRID_SIZE - 1 - i,
  }));
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
