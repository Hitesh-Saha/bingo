import { AvatarIconId } from '@bingo/contracts';

export interface QueuedPlayer {
  socketId: string;
  playerId: string;
  playerName: string;
  avatarColor?: string;
  avatarIcon?: AvatarIconId;
  enqueuedAt: number;
}

export class MatchmakingService {
  private readonly queue: QueuedPlayer[] = [];

  get waitingCount(): number {
    return this.queue.length;
  }

  /**
   * Attempts to match the player immediately with the earliest waiting opponent.
   * Returns the paired opponent if matched, or null if the player was added to the queue.
   */
  enqueue(player: Omit<QueuedPlayer, 'enqueuedAt'>): QueuedPlayer | null {
    // Remove any stale entry for the same playerId or socketId
    this.removeByPlayerId(player.playerId);
    this.removeBySocketId(player.socketId);

    const opponentIdx = this.queue.findIndex((p) => p.playerId !== player.playerId);
    if (opponentIdx !== -1) {
      const [opponent] = this.queue.splice(opponentIdx, 1);
      return opponent;
    }

    this.queue.push({ ...player, enqueuedAt: Date.now() });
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
