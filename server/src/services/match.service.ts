import {
  AchievementId,
  BoardThemeId,
  DEFAULT_BOARD_THEME_ID,
  DEFAULT_ELO_RATING,
  FriendRequestRecord,
  FriendshipRelation,
  LeaderboardEntry,
  MatchRecord,
  PlayerCard,
  PlayerFullProfile,
  PlayerStats,
  PlayerThemeProfile,
  computeUnlockedThemesFromAchievements,
  generateDeterministicPlayerTag,
  getRankTier,
  isThemeUnlockedForPlayer,
  mergeUnlockedThemes,
  normalizePlayerTag,
} from '@bingo/contracts';
import { SERVER_CONSTANTS } from '../config/env';
import {
  LeaderboardOptions,
  ListMatchesOptions,
  MatchRepository,
  PlayerRatingState,
  RankedLeaderboardEntry,
  RankedLeaderboardOptions,
  SocialPlayerSummary,
  StorageMode,
} from '../repositories/match.repository';
import { sendExpoPushNotification } from './push.service';
import { logger } from '../utils/logger';
import { computePlayerStats } from '../utils/stats';

export class MatchService {
  constructor(private readonly repository: MatchRepository) {}

  get storageMode(): StorageMode {
    return this.repository.mode;
  }

  async recordMatch(match: MatchRecord): Promise<void> {
    try {
      const beforeBoard = await this.repository
        .getRankedLeaderboard({ sortBy: 'elo', limit: 25, includeBots: false })
        .catch(() => []);

      await this.repository.saveMatch(match);

      // Notify any player who got overtaken on the ranked leaderboard
      if (match.gameMode !== 'bot') {
        const afterBoard = await this.repository
          .getRankedLeaderboard({ sortBy: 'elo', limit: 25, includeBots: false })
          .catch(() => []);
        void this.notifyOvertakenPlayers(match.winnerId, match.winnerName, beforeBoard, afterBoard);
      }
    } catch (err) {
      logger.error('match-service', `Failed to persist match ${match.id}`, err);
    }
  }

  private async notifyOvertakenPlayers(
    winnerId: string,
    winnerName: string,
    before: RankedLeaderboardEntry[],
    after: RankedLeaderboardEntry[]
  ): Promise<void> {
    const beforeRank = new Map(before.map((e, i) => [e.playerId, i + 1]));
    const afterRank = new Map(after.map((e, i) => [e.playerId, i + 1]));
    const winnerBefore = beforeRank.get(winnerId) ?? Number.MAX_SAFE_INTEGER;
    const winnerAfter = afterRank.get(winnerId);
    if (!winnerAfter || winnerAfter >= winnerBefore) return;

    for (const entry of after) {
      if (entry.playerId === winnerId || entry.isBot || entry.isGuest) continue;
      const prevRank = beforeRank.get(entry.playerId);
      const currRank = afterRank.get(entry.playerId);
      if (prevRank && currRank && prevRank < winnerBefore && currRank > winnerAfter) {
        const token = await this.repository.getPushToken(entry.playerId).catch(() => null);
        if (token) {
          void sendExpoPushNotification({
            to: token,
            title: 'Leaderboard Alert!',
            body: `${winnerName} just passed you for #${winnerAfter} on the BINGO Leaderboard!`,
            data: { type: 'leaderboard_overtake', rank: winnerAfter },
          });
        }
      }
    }
  }

  async getHistory(options: ListMatchesOptions): Promise<MatchRecord[]> {
    return this.repository.listMatches(options);
  }

  async getMatchById(id: string): Promise<MatchRecord | null> {
    return this.repository.getMatchById(id);
  }

  async getPlayerStats(playerId: string): Promise<PlayerStats> {
    const rows = await this.repository.listMatches({
      playerId,
      limit: SERVER_CONSTANTS.STATS_QUERY_LIMIT,
    });
    return computePlayerStats(playerId, rows);
  }

  async getLeaderboard(options: LeaderboardOptions): Promise<LeaderboardEntry[]> {
    return this.repository.getLeaderboard(options);
  }

  async getRankedLeaderboard(
    options: RankedLeaderboardOptions
  ): Promise<RankedLeaderboardEntry[]> {
    return this.repository.getRankedLeaderboard(options);
  }

  async getPlayerRating(playerId: string): Promise<PlayerRatingState> {
    return this.repository.getPlayerRating(playerId);
  }

  async getPlayerFullProfile(playerId: string): Promise<PlayerFullProfile> {
    const [themeProfile, rating, stats, playerTag] = await Promise.all([
      this.getPlayerThemeProfile(playerId),
      this.repository.getPlayerRating(playerId),
      this.getPlayerStats(playerId),
      this.repository.getOrAssignPlayerTag(playerId),
    ]);

    return {
      playerId,
      playerTag,
      stats,
      eloRating: rating.eloRating,
      peakEloRating: rating.peakEloRating,
      rankTier: rating.rankTier,
      selectedBoardTheme: themeProfile.selectedBoardTheme,
      unlockedBoardThemes: themeProfile.unlockedBoardThemes,
    };
  }

  async getPlayerCard(
    targetPlayerId: string,
    viewerId: string | undefined,
    onlineIds: ReadonlySet<string>
  ): Promise<PlayerCard | null> {
    const record = await this.repository.getPlayerRecord(targetPlayerId);
    const stats = await this.getPlayerStats(targetPlayerId);
    if (!record && stats.gamesPlayed === 0) {
      return null;
    }

    const playerTag =
      record?.playerTag ?? (await this.repository.getOrAssignPlayerTag(targetPlayerId));
    const rating = record
      ? { eloRating: record.eloRating, peakEloRating: record.peakEloRating }
      : await this.repository.getPlayerRating(targetPlayerId);
    const themeProfile = await this.getPlayerThemeProfile(targetPlayerId);

    let friendshipStatus: FriendshipRelation = 'none';
    let pendingRequestId: string | null = null;

    if (viewerId) {
      if (viewerId === targetPlayerId) {
        friendshipStatus = 'self';
      } else {
        const [friendIds, requests] = await Promise.all([
          this.repository.getFriendIds(viewerId),
          this.repository.listFriendRequests(viewerId),
        ]);
        if (friendIds.includes(targetPlayerId)) {
          friendshipStatus = 'friend';
        } else {
          const outgoing = requests.find(
            (r) => r.senderId === viewerId && r.receiverId === targetPlayerId
          );
          const incoming = requests.find(
            (r) => r.senderId === targetPlayerId && r.receiverId === viewerId
          );
          if (outgoing) {
            friendshipStatus = 'outgoing_pending';
            pendingRequestId = outgoing.id;
          } else if (incoming) {
            friendshipStatus = 'incoming_pending';
            pendingRequestId = incoming.id;
          }
        }
      }
    }

    return {
      playerId: targetPlayerId,
      playerTag,
      displayName: record?.displayName ?? `Player${targetPlayerId.slice(-4).toUpperCase()}`,
      avatarColor: record?.avatarColor ?? '#3B82F6',
      isGuest: record?.isGuest ?? targetPlayerId.startsWith('guest_'),
      isBot: record?.isBot ?? targetPlayerId.startsWith('bot_'),
      isOnline: onlineIds.has(targetPlayerId),
      stats,
      eloRating: rating.eloRating,
      peakEloRating: rating.peakEloRating,
      rankTier: getRankTier(rating.eloRating),
      selectedBoardTheme: themeProfile.selectedBoardTheme,
      unlockedBoardThemes: themeProfile.unlockedBoardThemes,
      friendshipStatus,
      pendingRequestId,
    };
  }

  async searchPlayerByTag(
    rawTag: string,
    viewerId: string | undefined,
    onlineIds: ReadonlySet<string>
  ): Promise<PlayerCard | null> {
    const normalized = normalizePlayerTag(rawTag);
    if (!normalized) return null;
    const found = await this.repository.findPlayerByTag(normalized);
    if (!found) return null;
    return this.getPlayerCard(found.playerId, viewerId, onlineIds);
  }

  async sendFriendRequest(
    senderId: string,
    input: { targetPlayerId?: string; targetTag?: string },
    onlineIds: ReadonlySet<string>
  ): Promise<
    | {
        ok: true;
        request: FriendRequestRecord;
        autoAccepted: boolean;
        social: Awaited<ReturnType<MatchService['getSocialGraph']>>;
        targetPlayerId: string;
        senderName: string;
        senderTag: string;
        senderColor: string;
      }
    | {
        ok: false;
        status: 400 | 404 | 409;
        code: string;
        error: string;
      }
  > {
    let targetId = input.targetPlayerId;
    if (!targetId && input.targetTag) {
      const found = await this.repository.findPlayerByTag(input.targetTag);
      if (!found) {
        return {
          ok: false,
          status: 404,
          code: 'PLAYER_NOT_FOUND',
          error: 'No player found with that hashtag ID.',
        };
      }
      targetId = found.playerId;
    }

    if (!targetId) {
      return {
        ok: false,
        status: 400,
        code: 'MISSING_TARGET',
        error: 'Provide a player ID or hashtag ID.',
      };
    }

    if (targetId === senderId) {
      return {
        ok: false,
        status: 400,
        code: 'SELF_REQUEST',
        error: 'You cannot send a friend request to yourself.',
      };
    }

    const existingFriends = await this.repository.getFriendIds(senderId);
    if (existingFriends.includes(targetId)) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_FRIENDS',
        error: 'You are already friends with this player.',
      };
    }

    const outcome = await this.repository.createOrUpdateFriendRequest(senderId, targetId);
    if (outcome.alreadyPending) {
      return {
        ok: false,
        status: 409,
        code: 'REQUEST_PENDING',
        error: 'Friend request already sent.',
      };
    }

    const [social, summaries] = await Promise.all([
      this.getSocialGraph(senderId, onlineIds),
      this.repository.getPlayerSocialSummaries([senderId, targetId]),
    ]);

    const senderInfo = summaries.get(senderId);
    const targetInfo = summaries.get(targetId);
    const peerElo = targetInfo?.eloRating ?? DEFAULT_ELO_RATING;

    const hydrated: FriendRequestRecord = {
      ...outcome.request,
      peer: {
        playerId: targetId,
        playerTag: targetInfo?.playerTag ?? generateDeterministicPlayerTag(targetId),
        displayName: targetInfo?.displayName ?? `Player${targetId.slice(-4).toUpperCase()}`,
        avatarColor: targetInfo?.avatarColor ?? '#3B82F6',
        eloRating: peerElo,
        rankTier: getRankTier(peerElo),
        wins: targetInfo?.wins ?? 0,
        gamesPlayed: targetInfo?.gamesPlayed ?? 0,
        isFriend: outcome.autoAccepted,
        isOnline: onlineIds.has(targetId),
      },
    };

    const senderName = senderInfo?.displayName ?? `Player${senderId.slice(-4).toUpperCase()}`;
    const senderTag = senderInfo?.playerTag ?? generateDeterministicPlayerTag(senderId);
    const senderColor = senderInfo?.avatarColor ?? '#3B82F6';

    // Send Expo push notification to receiver if they have a token
    const token = await this.repository.getPushToken(targetId).catch(() => null);
    if (token) {
      void sendExpoPushNotification({
        to: token,
        title: outcome.autoAccepted ? 'New BINGO Friend!' : 'New Friend Request!',
        body: outcome.autoAccepted
          ? `${senderName} (#${senderTag}) accepted your friend request!`
          : `${senderName} (#${senderTag}) sent you a friend request.`,
        data: {
          type: 'friend_request',
          fromPlayerId: senderId,
          requestId: outcome.request.id,
        },
      });
    }

    return {
      ok: true,
      request: hydrated,
      autoAccepted: outcome.autoAccepted,
      social,
      targetPlayerId: targetId,
      senderName,
      senderTag,
      senderColor,
    };
  }

  async respondFriendRequest(
    playerId: string,
    requestId: string,
    action: 'accept' | 'decline',
    onlineIds: ReadonlySet<string>
  ): Promise<
    | {
        ok: true;
        social: Awaited<ReturnType<MatchService['getSocialGraph']>>;
        senderId: string;
        responderName: string;
      }
    | { ok: false; code: 'NOT_FOUND'; error: string }
  > {
    const updated = await this.repository.respondFriendRequest(playerId, requestId, action);
    if (!updated) {
      return {
        ok: false,
        code: 'NOT_FOUND',
        error: 'Friend request not found or already handled.',
      };
    }

    const [social, summaries] = await Promise.all([
      this.getSocialGraph(playerId, onlineIds),
      this.repository.getPlayerSocialSummaries([playerId]),
    ]);
    const responderName =
      summaries.get(playerId)?.displayName ?? `Player${playerId.slice(-4).toUpperCase()}`;

    if (action === 'accept') {
      const token = await this.repository.getPushToken(updated.senderId).catch(() => null);
      if (token) {
        void sendExpoPushNotification({
          to: token,
          title: 'Friend Request Accepted!',
          body: `${responderName} accepted your friend request!`,
          data: { type: 'friend_accepted', friendId: playerId },
        });
      }
    }

    return { ok: true, social, senderId: updated.senderId, responderName };
  }

  async cancelFriendRequest(
    playerId: string,
    requestId: string,
    onlineIds: ReadonlySet<string>
  ): Promise<
    | {
        ok: true;
        social: Awaited<ReturnType<MatchService['getSocialGraph']>>;
        receiverId: string;
      }
    | { ok: false; code: 'NOT_FOUND'; error: string }
  > {
    const deleted = await this.repository.cancelFriendRequest(playerId, requestId);
    if (!deleted) {
      return {
        ok: false,
        code: 'NOT_FOUND',
        error: 'Friend request not found or already handled.',
      };
    }
    const social = await this.getSocialGraph(playerId, onlineIds);
    return { ok: true, social, receiverId: deleted.receiverId };
  }

  async getPlayerThemeProfile(playerId: string): Promise<PlayerThemeProfile> {
    const [stored, stats] = await Promise.all([
      this.repository.getPlayerThemes(playerId),
      this.getPlayerStats(playerId),
    ]);

    const mergedUnlocked = mergeUnlockedThemes(
      stored.unlockedBoardThemes,
      computeUnlockedThemesFromAchievements(stats.achievements)
    );

    const safeSelected = isThemeUnlockedForPlayer(stored.selectedBoardTheme, mergedUnlocked)
      ? stored.selectedBoardTheme
      : DEFAULT_BOARD_THEME_ID;

    if (mergedUnlocked.length > stored.unlockedBoardThemes.length) {
      await this.repository.savePlayerThemes(playerId, {
        selectedBoardTheme: safeSelected,
        unlockedBoardThemes: mergedUnlocked,
      });
    }

    return {
      playerId,
      selectedBoardTheme: safeSelected,
      unlockedBoardThemes: mergedUnlocked,
      achievements: stats.achievements,
    };
  }

  async selectPlayerBoardTheme(
    playerId: string,
    themeId: BoardThemeId
  ): Promise<
    | { ok: true; profile: PlayerThemeProfile }
    | { ok: false; code: 'THEME_LOCKED'; error: string }
  > {
    const current = await this.getPlayerThemeProfile(playerId);
    if (!isThemeUnlockedForPlayer(themeId, current.unlockedBoardThemes)) {
      return {
        ok: false,
        code: 'THEME_LOCKED',
        error: 'Unlock the required milestone badge before selecting this board theme.',
      };
    }

    const saved = await this.repository.savePlayerThemes(playerId, {
      selectedBoardTheme: themeId,
      unlockedBoardThemes: current.unlockedBoardThemes,
    });

    return {
      ok: true,
      profile: {
        playerId,
        selectedBoardTheme: saved.selectedBoardTheme,
        unlockedBoardThemes: saved.unlockedBoardThemes,
        achievements: current.achievements,
      },
    };
  }

  async getPushToken(playerId: string): Promise<string | null> {
    return this.repository.getPushToken(playerId);
  }

  async savePushToken(
    playerId: string,
    pushToken: string | null,
    displayName?: string
  ): Promise<void> {
    await this.repository.savePushToken(playerId, pushToken, displayName);
  }

  async addFriend(playerId: string, friendId: string): Promise<void> {
    await this.repository.addFriend(playerId, friendId);
  }

  async removeFriend(playerId: string, friendId: string): Promise<void> {
    await this.repository.removeFriend(playerId, friendId);
  }

  async getSocialGraph(
    playerId: string,
    onlineIds: ReadonlySet<string>
  ): Promise<{
    friends: SocialPlayerSummary[];
    recentOpponents: SocialPlayerSummary[];
    incomingRequests: FriendRequestRecord[];
    outgoingRequests: FriendRequestRecord[];
  }> {
    const [friendIds, recentMatches, pendingRequests] = await Promise.all([
      this.repository.getFriendIds(playerId),
      this.repository.listMatches({ playerId, limit: 30 }),
      this.repository.listFriendRequests(playerId),
    ]);

    const friendSet = new Set(friendIds);
    const lastPlayedMap = new Map<string, string>();
    const recentIds: string[] = [];

    for (const m of recentMatches) {
      const oppId = m.player1Id === playerId ? m.player2Id : m.player1Id;
      const oppIsBot = m.player1Id === playerId ? m.player2IsBot : m.player1IsBot;
      if (oppId === playerId || oppIsBot) continue;
      if (!lastPlayedMap.has(oppId)) {
        lastPlayedMap.set(oppId, m.endedAt);
        recentIds.push(oppId);
      }
    }

    const requestPeerIds = pendingRequests.map((r) =>
      r.senderId === playerId ? r.receiverId : r.senderId
    );
    const allIds = Array.from(new Set([...friendIds, ...recentIds, ...requestPeerIds]));
    const summaries = await this.repository.getPlayerSocialSummaries(allIds);

    const buildSummary = (id: string): SocialPlayerSummary => {
      const info = summaries.get(id);
      const eloRating = info?.eloRating ?? DEFAULT_ELO_RATING;
      return {
        playerId: id,
        playerTag: info?.playerTag ?? generateDeterministicPlayerTag(id),
        displayName: info?.displayName ?? `Player${id.slice(-4).toUpperCase()}`,
        avatarColor: info?.avatarColor ?? '#3B82F6',
        eloRating,
        rankTier: getRankTier(eloRating),
        wins: info?.wins ?? 0,
        gamesPlayed: info?.gamesPlayed ?? 0,
        isFriend: friendSet.has(id),
        isOnline: onlineIds.has(id),
        lastPlayedAt: lastPlayedMap.get(id) ?? null,
      };
    };

    const friends = friendIds
      .map(buildSummary)
      .sort((a, b) => Number(b.isOnline) - Number(a.isOnline) || b.eloRating - a.eloRating);

    const recentOpponents = recentIds
      .filter((id) => !friendSet.has(id))
      .map(buildSummary);

    const incomingRequests: FriendRequestRecord[] = pendingRequests
      .filter((r) => r.receiverId === playerId)
      .map((r) => ({
        ...r,
        peer: buildSummary(r.senderId),
      }));

    const outgoingRequests: FriendRequestRecord[] = pendingRequests
      .filter((r) => r.senderId === playerId)
      .map((r) => ({
        ...r,
        peer: buildSummary(r.receiverId),
      }));

    return { friends, recentOpponents, incomingRequests, outgoingRequests };
  }

  async close(): Promise<void> {
    await this.repository.close?.();
  }
}
