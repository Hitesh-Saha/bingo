import { AvatarIconId } from '@bingo/contracts';
import { DEFAULT_ELO_RATING } from '../utils/elo';

export interface QueuedPlayer {
  socketId: string;
  playerId: string;
  playerName: string;
  avatarColor?: string;
  avatarIcon?: AvatarIconId;
  eloRating: number;
  enqueuedAt: number;
}

const BASE_ELO_RANGE = 150;
const EXPAND_STEP_ELO = 75;
const EXPAND_INTERVAL_MS = 5000;
const UNLIMITED_WAIT_MS = 30000;

export function allowedEloGap(waitedMs: number): number {
  if (waitedMs >= UNLIMITED_WAIT_MS) return Number.POSITIVE_INFINITY;
  const steps = Math.floor(Math.max(0, waitedMs) / EXPAND_INTERVAL_MS);
  return BASE_ELO_RANGE + steps * EXPAND_STEP_ELO;
}

export class MatchmakingService {
  private readonly queue: QueuedPlayer[] = [];

  get waitingCount(): number {
    return this.queue.length;
  }

  /**
   * Attempts to pair the player with the closest ELO-compatible opponent.
   * The allowed rating gap expands every 5 seconds waited so nobody waits indefinitely.
   */
  enqueue(
    player: Omit<QueuedPlayer, 'enqueuedAt' | 'eloRating'> & { eloRating?: number },
    now = Date.now()
  ): QueuedPlayer | null {
    // Remove any stale entry for the same playerId or socketId
    this.removeByPlayerId(player.playerId);
    this.removeBySocketId(player.socketId);

    const myElo = player.eloRating ?? DEFAULT_ELO_RATING;

    let bestIdx = -1;
    let bestDiff = Number.POSITIVE_INFINITY;

    for (let i = 0; i < this.queue.length; i++) {
      const candidate = this.queue[i];
      if (candidate.playerId === player.playerId) continue;

      const diff = Math.abs(candidate.eloRating - myElo);
      const maxGap = allowedEloGap(now - candidate.enqueuedAt);
      if (diff <= maxGap && diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }

    if (bestIdx !== -1) {
      const [opponent] = this.queue.splice(bestIdx, 1);
      return opponent;
    }

    this.queue.push({ ...player, eloRating: myElo, enqueuedAt: now });
    return null;
  }

  removeByPlayerId(playerId: string): boolean {
    const idx = this.queue.findIndex((p) => p.playerId === playerId);
    if (idx === -1) return false;
    this.queue.splice(idx, 1);
    return true;
  }

  removeBySocketId(socketId: string): boolean {
    const idx = this.queue.findIndex((p) => p.socketId === socketId);
    if (idx === -1) return false;
    this.queue.splice(idx, 1);
    return true;
  }
}
