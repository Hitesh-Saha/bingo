/**
 * Tracks online player presence across active Socket.IO connections.
 */
export class PresenceService {
  private readonly playerSockets = new Map<string, Set<string>>();
  private readonly socketToPlayer = new Map<string, string>();

  register(playerId: string, socketId: string): { becameOnline: boolean } {
    const prevPlayer = this.socketToPlayer.get(socketId);
    if (prevPlayer && prevPlayer !== playerId) {
      this.unregister(socketId);
    }

    this.socketToPlayer.set(socketId, playerId);
    let sockets = this.playerSockets.get(playerId);
    const becameOnline = !sockets || sockets.size === 0;
    if (!sockets) {
      sockets = new Set();
      this.playerSockets.set(playerId, sockets);
    }
    sockets.add(socketId);
    return { becameOnline };
  }

  unregister(socketId: string): { playerId: string; wentOffline: boolean } | null {
    const playerId = this.socketToPlayer.get(socketId);
    if (!playerId) return null;

    this.socketToPlayer.delete(socketId);
    const sockets = this.playerSockets.get(playerId);
    if (!sockets) return { playerId, wentOffline: true };

    sockets.delete(socketId);
    if (sockets.size === 0) {
      this.playerSockets.delete(playerId);
      return { playerId, wentOffline: true };
    }
    return { playerId, wentOffline: false };
  }

  isOnline(playerId: string): boolean {
    const sockets = this.playerSockets.get(playerId);
    return Boolean(sockets && sockets.size > 0);
  }

  getSocketIds(playerId: string): string[] {
    const sockets = this.playerSockets.get(playerId);
    return sockets ? Array.from(sockets) : [];
  }

  getOnlinePlayerIds(): string[] {
    return Array.from(this.playerSockets.keys());
  }
}
