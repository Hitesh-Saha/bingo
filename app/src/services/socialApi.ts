import {
  FriendRequestRecord,
  FriendshipRelation,
  PlayerCard,
  PlayerFullProfile,
  RankedLeaderboardEntry,
  RankedLeaderboardSort,
  SocialGraph,
  SocialPlayerSummary,
} from '@bingo/contracts';
import { apiClient } from '@/services/api';

export type {
  FriendRequestRecord,
  FriendshipRelation,
  PlayerCard,
  PlayerFullProfile,
  RankedLeaderboardEntry,
  RankedLeaderboardSort,
  SocialGraph,
  SocialPlayerSummary,
};

function extractSocialGraph(body: {
  friends: SocialPlayerSummary[];
  recentOpponents: SocialPlayerSummary[];
  incomingRequests?: FriendRequestRecord[];
  outgoingRequests?: FriendRequestRecord[];
}): SocialGraph {
  return {
    friends: body.friends,
    recentOpponents: body.recentOpponents,
    incomingRequests: body.incomingRequests ?? [],
    outgoingRequests: body.outgoingRequests ?? [],
  };
}

export async function fetchRankedLeaderboard(
  sortBy: RankedLeaderboardSort = 'elo',
  limit = 25
): Promise<RankedLeaderboardEntry[]> {
  const res = await apiClient.getRankedLeaderboard({
    query: { sortBy, limit, includeBots: 'false' },
  });
  if (res.status !== 200) {
    throw new Error('Failed to fetch ranked leaderboard.');
  }
  return res.body.entries;
}

export async function fetchPlayerFullProfile(
  playerId: string
): Promise<PlayerFullProfile | null> {
  if (!playerId) return null;
  const res = await apiClient.getPlayerProfile({ params: { playerId } });
  if (res.status !== 200) return null;
  return res.body;
}

export async function fetchPlayerCard(
  playerId: string,
  viewerId?: string
): Promise<PlayerCard | null> {
  if (!playerId) return null;
  const res = await apiClient.getPlayerCard({
    params: { playerId },
    query: viewerId ? { viewerId } : {},
  });
  if (res.status !== 200) return null;
  return res.body.card;
}

export async function searchPlayerByTag(
  tag: string,
  viewerId?: string
): Promise<
  | { ok: true; player: PlayerCard | null }
  | { ok: false; error: string }
> {
  const res = await apiClient.searchPlayerByTag({
    query: { tag, ...(viewerId ? { viewerId } : {}) },
  });
  if (res.status === 200) {
    return { ok: true, player: res.body.player };
  }
  const msg =
    typeof res.body === 'object' && res.body && 'error' in res.body
      ? String(res.body.error)
      : 'Search failed.';
  return { ok: false, error: msg };
}

export async function fetchSocialGraph(playerId: string): Promise<SocialGraph> {
  const res = await apiClient.getPlayerSocial({ params: { playerId } });
  if (res.status !== 200) {
    throw new Error('Failed to load social list.');
  }
  return extractSocialGraph(res.body);
}

export async function sendFriendRequest(
  playerId: string,
  input: { targetPlayerId?: string; targetTag?: string }
): Promise<
  | { ok: true; social: SocialGraph; autoAccepted: boolean; request: FriendRequestRecord }
  | { ok: false; error: string }
> {
  const res = await apiClient.sendFriendRequest({
    params: { playerId },
    body: input,
  });
  if (res.status === 200) {
    return {
      ok: true,
      social: extractSocialGraph(res.body),
      autoAccepted: res.body.autoAccepted,
      request: res.body.request,
    };
  }
  const msg =
    typeof res.body === 'object' && res.body && 'error' in res.body
      ? String(res.body.error)
      : 'Could not send friend request.';
  return { ok: false, error: msg };
}

export async function respondFriendRequest(
  playerId: string,
  requestId: string,
  action: 'accept' | 'decline'
): Promise<SocialGraph> {
  const res = await apiClient.respondFriendRequest({
    params: { playerId, requestId },
    body: { action },
  });
  if (res.status !== 200) {
    throw new Error(`Failed to ${action} friend request.`);
  }
  return extractSocialGraph(res.body);
}

export async function cancelFriendRequest(
  playerId: string,
  requestId: string
): Promise<SocialGraph> {
  const res = await apiClient.cancelFriendRequest({
    params: { playerId, requestId },
  });
  if (res.status !== 200) {
    throw new Error('Failed to cancel friend request.');
  }
  return extractSocialGraph(res.body);
}

export async function addFriend(
  playerId: string,
  friendId: string
): Promise<SocialGraph> {
  const res = await apiClient.addFriend({
    params: { playerId },
    body: { friendId },
  });
  if (res.status !== 200) {
    throw new Error('Failed to add friend.');
  }
  return extractSocialGraph(res.body);
}

export async function removeFriend(
  playerId: string,
  friendId: string
): Promise<SocialGraph> {
  const res = await apiClient.removeFriend({
    params: { playerId, friendId },
  });
  if (res.status !== 200) {
    throw new Error('Failed to remove friend.');
  }
  return extractSocialGraph(res.body);
}

export async function registerPushTokenWithServer(
  playerId: string,
  pushToken: string | null,
  displayName?: string
): Promise<void> {
  await apiClient.savePushToken({
    params: { playerId },
    body: { pushToken, displayName },
  });
}
