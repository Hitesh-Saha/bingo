import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ACHIEVEMENT_DEFINITIONS,
  AchievementId,
  PlayerStats,
  formatPlayerTag,
  generateDeterministicPlayerTag,
} from '@bingo/contracts';
import { AuthModal } from '@/components/auth/AuthModal';
import { AchievementsGrid } from '@/components/history/AchievementsGrid';
import { BoardThemePicker } from '@/components/settings/BoardThemePicker';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { GameBackdrop } from '@/components/ui/GameBackdrop';
import { RankBadge } from '@/components/ui/RankBadge';
import { TierTimelineModal } from '@/components/ui/TierTimelineModal';
import { supabaseAuth } from '@/config/supabase';
import { socketApi } from '@/services/socket';
import {
  FriendRequestRecord,
  PlayerCard,
  SocialPlayerSummary,
  cancelFriendRequest,
  fetchPlayerFullProfile,
  fetchSocialGraph,
  removeFriend,
  respondFriendRequest,
  searchPlayerByTag,
  sendFriendRequest,
} from '@/services/socialApi';
import { savePlayerBoardTheme } from '@/services/themesApi';
import { useGameStore } from '@/store/useGameStore';
import {
  BOARD_THEME_LIST,
  BoardThemeId,
  getEffectiveBoardTheme,
  isBoardThemeUnlocked,
} from '@/theme/boardThemes';
import { COLORS, SHADOWS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';
import { getNextRankProgress } from '@/utils/ranks';

type ProfileTab = 'boards' | 'badges' | 'social';

export default function ProfileScreen() {
  const router = useRouter();
  const authUser = useGameStore((s) => s.authUser);
  const isGuest = useGameStore((s) => s.isGuest);
  const playerId = useGameStore((s) => s.playerId);
  const playerTag = useGameStore((s) => s.playerTag);
  const playerName = useGameStore((s) => s.playerName);
  const avatarColor = useGameStore((s) => s.avatarColor);
  const avatarIcon = useGameStore((s) => s.avatarIcon);
  const boardTheme = useGameStore((s) => s.boardTheme);
  const unlockedBoardThemes = useGameStore((s) => s.unlockedBoardThemes);
  const unlockedAchievements = useGameStore((s) => s.unlockedAchievements);
  const eloRating = useGameStore((s) => s.eloRating);
  const peakEloRating = useGameStore((s) => s.peakEloRating);
  const onlinePlayerIds = useGameStore((s) => s.onlinePlayerIds);
  const socialVersion = useGameStore((s) => s.socialVersion);
  const setBoardTheme = useGameStore((s) => s.setBoardTheme);
  const applyThemeProfile = useGameStore((s) => s.applyThemeProfile);
  const setRating = useGameStore((s) => s.setRating);
  const setPlayerTag = useGameStore((s) => s.setPlayerTag);
  const setAuthUser = useGameStore((s) => s.setAuthUser);
  const setRoom = useGameStore((s) => s.setRoom);
  const setDraftBoard = useGameStore((s) => s.setDraftBoard);
  const showToast = useGameStore((s) => s.showToast);

  const [tab, setTab] = useState<ProfileTab>('boards');
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [friends, setFriends] = useState<SocialPlayerSummary[]>([]);
  const [recentOpponents, setRecentOpponents] = useState<SocialPlayerSummary[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestRecord[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestRecord[]>([]);
  const [searchTag, setSearchTag] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<PlayerCard | null>(null);
  const [searchNotFound, setSearchNotFound] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [requestBusyId, setRequestBusyId] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);

  const onlineSet = new Set(onlinePlayerIds);
  const myTag = playerTag || (playerId ? generateDeterministicPlayerTag(playerId) : '');

  const loadProfileData = useCallback(
    async (isRefresh = false) => {
      if (!playerId || isGuest) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [profile, social] = await Promise.all([
          fetchPlayerFullProfile(playerId),
          fetchSocialGraph(playerId),
        ]);
        if (profile) {
          setStats(profile.stats);
          setRating(profile.eloRating, profile.peakEloRating);
          if (profile.playerTag) setPlayerTag(profile.playerTag);
          await applyThemeProfile({
            selectedBoardTheme: profile.selectedBoardTheme,
            unlockedBoardThemes: profile.unlockedBoardThemes,
            achievements: profile.stats.achievements,
          });
        }
        setFriends(social.friends);
        setRecentOpponents(social.recentOpponents);
        setIncomingRequests(social.incomingRequests);
        setOutgoingRequests(social.outgoingRequests);
      } catch {
        // Non-fatal when offline
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [playerId, isGuest, setRating, setPlayerTag, applyThemeProfile]
  );

  useEffect(() => {
    void loadProfileData();
  }, [loadProfileData, socialVersion]);

  const effectiveTheme = getEffectiveBoardTheme(
    boardTheme,
    unlockedAchievements,
    isGuest,
    unlockedBoardThemes
  );

  const unlockedBoardCount = BOARD_THEME_LIST.filter((t) =>
    isBoardThemeUnlocked(t.id, unlockedAchievements, isGuest, unlockedBoardThemes)
  ).length;

  const rankInfo = getNextRankProgress(eloRating);
  const displayName =
    playerName.trim() || (playerId ? `Player${playerId.slice(-4).toUpperCase()}` : 'Player');

  const handleSelectTheme = async (themeId: BoardThemeId) => {
    await setBoardTheme(themeId);
    if (!isGuest && playerId) {
      try {
        const res = await savePlayerBoardTheme(playerId, themeId);
        if (res.ok) {
          await applyThemeProfile(res.profile);
        } else {
          errorHaptic();
          showToast({ variant: 'error', message: res.error });
          return;
        }
      } catch {
        // keep local theme
      }
    }
    if (authUser && supabaseAuth) {
      const { error } = await supabaseAuth.auth.updateUser({
        data: { board_theme: themeId },
      });
      if (!error) {
        setAuthUser({ ...authUser, boardTheme: themeId });
      }
    }
    showToast({
      variant: 'success',
      message: `Board set to ${BOARD_THEME_LIST.find((t) => t.id === themeId)?.name ?? themeId}!`,
      autoDismissMs: 2000,
    });
  };

  const handleChallenge = async (target: SocialPlayerSummary, kind: 'room' | 'rematch') => {
    if (!playerId) return;
    setInvitingId(target.playerId);
    tapHaptic();
    try {
      const res = await socketApi.sendInvite({
        fromPlayerId: playerId,
        fromPlayerName: displayName,
        fromAvatarColor: avatarColor,
        fromAvatarIcon: avatarIcon,
        toPlayerId: target.playerId,
        kind,
      });
      if (!res.ok) {
        errorHaptic();
        showToast({ variant: 'error', message: res.error.message });
        return;
      }
      setRoom(res.room);
      setDraftBoard(res.draftBoard);
      showToast({
        variant: 'success',
        message: `Invite sent to ${target.displayName}!`,
        autoDismissMs: 2500,
      });
      router.push(`/lobby/${res.roomId}`);
    } catch (err) {
      errorHaptic();
      showToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to send invite.',
      });
    } finally {
      setInvitingId(null);
    }
  };

  const applySocialGraph = (social: {
    friends: SocialPlayerSummary[];
    recentOpponents: SocialPlayerSummary[];
    incomingRequests: FriendRequestRecord[];
    outgoingRequests: FriendRequestRecord[];
  }) => {
    setFriends(social.friends);
    setRecentOpponents(social.recentOpponents);
    setIncomingRequests(social.incomingRequests);
    setOutgoingRequests(social.outgoingRequests);
  };

  const handleCopyMyTag = async () => {
    if (!myTag) return;
    tapHaptic();
    const formatted = formatPlayerTag(myTag);
    await Clipboard.setStringAsync(formatted);
    showToast({ variant: 'success', message: `Copied ${formatted}`, autoDismissMs: 1800 });
  };

  const handleSearchByTag = async () => {
    const cleaned = searchTag.trim();
    if (!cleaned) return;
    setSearching(true);
    setSearchNotFound(false);
    setSearchResult(null);
    tapHaptic();
    try {
      const res = await searchPlayerByTag(cleaned, playerId || undefined);
      if (!res.ok) {
        errorHaptic();
        showToast({ variant: 'error', message: res.error });
        return;
      }
      if (!res.player) {
        setSearchNotFound(true);
        return;
      }
      setSearchResult(res.player);
    } catch {
      errorHaptic();
      showToast({ variant: 'error', message: 'Could not search player right now.' });
    } finally {
      setSearching(false);
    }
  };

  const handleSendFriendRequest = async (targetPlayerId: string, targetName?: string) => {
    setRequestBusyId(targetPlayerId);
    tapHaptic();
    try {
      const res = await sendFriendRequest(playerId, { targetPlayerId });
      if (!res.ok) {
        errorHaptic();
        showToast({ variant: 'error', message: res.error });
        return;
      }
      applySocialGraph(res.social);
      if (searchResult?.playerId === targetPlayerId) {
        setSearchResult({
          ...searchResult,
          friendshipStatus: res.autoAccepted ? 'friend' : 'outgoing_pending',
          pendingRequestId: res.request.id,
        });
      }
      showToast({
        variant: 'success',
        message: res.autoAccepted
          ? `You and ${targetName ?? 'player'} are now friends!`
          : 'Friend request sent!',
        autoDismissMs: 2200,
      });
    } catch {
      errorHaptic();
      showToast({ variant: 'error', message: 'Could not send friend request.' });
    } finally {
      setRequestBusyId(null);
    }
  };

  const handleRespondRequest = async (
    requestId: string,
    action: 'accept' | 'decline'
  ) => {
    setRequestBusyId(requestId);
    tapHaptic();
    try {
      const social = await respondFriendRequest(playerId, requestId, action);
      applySocialGraph(social);
      showToast({
        variant: action === 'accept' ? 'success' : 'info',
        message: action === 'accept' ? 'Friend request accepted!' : 'Request declined.',
        autoDismissMs: 2200,
      });
    } catch {
      errorHaptic();
      showToast({ variant: 'error', message: `Could not ${action} request.` });
    } finally {
      setRequestBusyId(null);
    }
  };

  const handleCancelRequest = async (requestId: string) => {
    setRequestBusyId(requestId);
    tapHaptic();
    try {
      const social = await cancelFriendRequest(playerId, requestId);
      applySocialGraph(social);
      showToast({ variant: 'info', message: 'Request cancelled.', autoDismissMs: 1800 });
    } catch {
      errorHaptic();
      showToast({ variant: 'error', message: 'Could not cancel request.' });
    } finally {
      setRequestBusyId(null);
    }
  };

  const handleRemoveFriend = async (friendId: string) => {
    tapHaptic();
    try {
      const social = await removeFriend(playerId, friendId);
      applySocialGraph(social);
    } catch {
      errorHaptic();
      showToast({ variant: 'error', message: 'Could not remove friend.' });
    }
  };

  const openPlayerCard = (targetPlayerId: string) => {
    tapHaptic();
    router.push(`/player/${targetPlayerId}`);
  };

  const renderSocialRow = (item: SocialPlayerSummary, isFriendRow: boolean) => {
    const isOnline = Boolean(item.isOnline || onlineSet.has(item.playerId));
    const pendingOut = outgoingRequests.find((r) => r.peer.playerId === item.playerId);
    const pendingIn = incomingRequests.find((r) => r.peer.playerId === item.playerId);
    return (
      <Pressable
        key={item.playerId}
        onPress={() => openPlayerCard(item.playerId)}
        style={({ pressed }) => [styles.socialRow, pressed && { opacity: 0.86 }]}
      >
        <AvatarBadge
          name={item.displayName}
          color={item.avatarColor}
          size={42}
          connected={isOnline}
          showStatus
        />
        <View style={styles.socialInfo}>
          <View style={styles.socialNameRow}>
            <Text style={styles.socialName} numberOfLines={1}>
              {item.displayName}
            </Text>
            <Text style={[styles.presenceText, isOnline && { color: COLORS.emeraldBright }]}>
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </Text>
          </View>
          <View style={styles.socialMeta}>
            <RankBadge eloRating={item.eloRating} compact />
            {item.playerTag ? (
              <Text style={styles.miniTag}>{formatPlayerTag(item.playerTag)}</Text>
            ) : null}
            <Text style={styles.socialSub}>
              {item.wins}W / {item.gamesPlayed}G
            </Text>
          </View>
        </View>
        <View style={styles.socialActions}>
          {isFriendRow ? (
            <>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  void handleChallenge(item, 'rematch');
                }}
                disabled={invitingId === item.playerId}
                style={styles.challengeBtn}
                accessibilityLabel={`Challenge ${item.displayName}`}
              >
                {invitingId === item.playerId ? (
                  <ActivityIndicator size="small" color={COLORS.bgDeep} />
                ) : (
                  <Text style={styles.challengeBtnText}>Duel</Text>
                )}
              </Pressable>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  void handleRemoveFriend(item.playerId);
                }}
                style={styles.removeBtn}
                hitSlop={6}
                accessibilityLabel={`Remove ${item.displayName}`}
              >
                <Ionicons name="close" size={16} color={COLORS.textMuted} />
              </Pressable>
            </>
          ) : pendingIn ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                void handleRespondRequest(pendingIn.id, 'accept');
              }}
              style={styles.addBtn}
            >
              <Text style={styles.addBtnText}>Accept</Text>
            </Pressable>
          ) : pendingOut ? (
            <View style={styles.pendingPill}>
              <Text style={styles.pendingPillText}>Pending</Text>
            </View>
          ) : (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                void handleSendFriendRequest(item.playerId, item.displayName);
              }}
              disabled={requestBusyId === item.playerId}
              style={styles.addBtn}
              accessibilityLabel={`Send friend request to ${item.displayName}`}
            >
              <Ionicons name="person-add" size={14} color="#FFFFFF" />
              <Text style={styles.addBtnText}>Add</Text>
            </Pressable>
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <GameBackdrop>
      <SafeAreaView style={styles.safe}>
        <ScrollView
          contentContainerStyle={styles.container}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadProfileData(true)}
              tintColor={COLORS.gold}
            />
          }
        >
          {/* Header */}
          <View style={styles.header}>
            <Pressable
              onPress={() => {
                tapHaptic();
                router.back();
              }}
              style={styles.iconBtn}
              hitSlop={8}
            >
              <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
            </Pressable>
            <Text style={styles.headerTitle}>PROFILE</Text>
            <Pressable
              onPress={() => {
                tapHaptic();
                router.push('/settings');
              }}
              style={styles.iconBtn}
              hitSlop={8}
              accessibilityLabel="Open settings"
            >
              <Ionicons name="settings-sharp" size={19} color={COLORS.gold} />
            </Pressable>
          </View>

          {/* Player Hero Card */}
          <View style={[styles.heroCard, SHADOWS.panel]}>
            <View style={styles.heroTop}>
              <AvatarBadge
                name={displayName}
                color={avatarColor}
                icon={avatarIcon}
                size={64}
              />
              <View style={styles.heroInfo}>
                <Text style={styles.heroName} numberOfLines={1}>
                  {displayName}
                </Text>
                {myTag ? (
                  <Pressable
                    onPress={() => void handleCopyMyTag()}
                    style={styles.myTagPill}
                    accessibilityLabel="Copy your hashtag ID"
                  >
                    <Text style={styles.myTagText}>{formatPlayerTag(myTag)}</Text>
                    <Ionicons name="copy-outline" size={12} color={COLORS.gold} />
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => {
                    tapHaptic();
                    setTimelineOpen(true);
                  }}
                  style={styles.rankTapArea}
                  accessibilityRole="button"
                  accessibilityLabel="View rank tier timeline"
                >
                  <View style={styles.rankTapRow}>
                    <RankBadge eloRating={eloRating} />
                    <Text style={styles.viewTiersHint}>Tiers</Text>
                    <Ionicons name="chevron-forward" size={12} color={COLORS.textMuted} />
                  </View>
                  {!isGuest && rankInfo.next && (
                    <View style={styles.rankProgressWrap}>
                      <View style={styles.rankTrack}>
                        <View
                          style={[
                            styles.rankFill,
                            {
                              width: `${Math.round(rankInfo.progress * 100)}%`,
                              backgroundColor: rankInfo.next.color,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.rankHint}>
                        {rankInfo.pointsNeeded} ELO to {rankInfo.next.label}
                      </Text>
                    </View>
                  )}
                </Pressable>
              </View>
            </View>

            <View style={styles.heroStats}>
              <View style={styles.statBox}>
                <Text style={styles.statVal}>{stats?.wins ?? 0}</Text>
                <Text style={styles.statLbl}>WINS</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: COLORS.gold }]}>
                  {unlockedBoardCount}/{BOARD_THEME_LIST.length}
                </Text>
                <Text style={styles.statLbl}>BOARDS</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: COLORS.emeraldBright }]}>
                  {unlockedAchievements.length}/{ACHIEVEMENT_DEFINITIONS.length}
                </Text>
                <Text style={styles.statLbl}>BADGES</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: COLORS.coral }]}>
                  {stats?.bestStreak ?? 0}
                </Text>
                <Text style={styles.statLbl}>STREAK</Text>
              </View>
            </View>
          </View>

          {/* Hub Tabs */}
          <View style={styles.tabs}>
            {([
              { id: 'boards', label: 'Boards', icon: 'color-palette' },
              { id: 'badges', label: 'Badges', icon: 'ribbon' },
              { id: 'social', label: 'Social', icon: 'people' },
            ] as const).map((item) => {
              const active = tab === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    tapHaptic();
                    setTab(item.id);
                  }}
                  style={[styles.tab, active && styles.tabActive]}
                >
                  <Ionicons
                    name={item.icon}
                    size={15}
                    color={active ? COLORS.bgDeep : COLORS.textSecondary}
                  />
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {item.id === 'social' && incomingRequests.length > 0
                      ? `${item.label} (${incomingRequests.length})`
                      : item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={COLORS.gold} />
            </View>
          ) : tab === 'boards' ? (
            <BoardThemePicker
              selectedThemeId={effectiveTheme.id}
              unlockedAchievements={unlockedAchievements}
              unlockedBoardThemes={unlockedBoardThemes}
              isGuest={isGuest}
              onSelectTheme={(id) => void handleSelectTheme(id)}
              onLockedPress={(theme) => {
                showToast({
                  variant: 'info',
                  title: 'BOARD LOCKED',
                  message: isGuest
                    ? `Sign in and complete "${theme.unlockHint}" to unlock ${theme.name}.`
                    : theme.unlockHint,
                  autoDismissMs: 3500,
                });
              }}
            />
          ) : tab === 'badges' ? (
            isGuest ? (
              <View style={[styles.guestCard, SHADOWS.panel]}>
                <Ionicons name="ribbon-outline" size={38} color={COLORS.gold} />
                <Text style={styles.guestTitle}>Unlock Badges & Milestones</Text>
                <Text style={styles.guestSub}>
                  Sign in to track your achievements, climb ranked tiers, and unlock all 10 boards.
                </Text>
                <ArcadeButton
                  label="Sign In / Create Account"
                  variant="emerald"
                  onPress={() => setAuthOpen(true)}
                />
              </View>
            ) : (
              <AchievementsGrid unlockedIds={unlockedAchievements as AchievementId[]} />
            )
          ) : isGuest ? (
            <View style={[styles.guestCard, SHADOWS.panel]}>
              <Ionicons name="people-outline" size={38} color={COLORS.blue} />
              <Text style={styles.guestTitle}>Friends & Direct Challenges</Text>
              <Text style={styles.guestSub}>
                Sign in to save friends, see who is online live, and send one-tap rematch invites.
              </Text>
              <ArcadeButton
                label="Sign In / Create Account"
                variant="blue"
                onPress={() => setAuthOpen(true)}
              />
            </View>
          ) : (
            <View style={styles.socialWrap}>
              {/* Search by Hashtag ID */}
              <View style={[styles.card, SHADOWS.panel]}>
                <Text style={styles.sectionTitle}>FIND PLAYER BY #ID</Text>
                <View style={styles.searchRow}>
                  <TextInput
                    value={searchTag}
                    onChangeText={(txt) => {
                      setSearchTag(txt.toUpperCase());
                      setSearchNotFound(false);
                    }}
                    placeholder="#ABC234"
                    placeholderTextColor={COLORS.textMuted}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={12}
                    style={styles.searchInput}
                    returnKeyType="search"
                    onSubmitEditing={() => void handleSearchByTag()}
                  />
                  <Pressable
                    onPress={() => void handleSearchByTag()}
                    disabled={searching || !searchTag.trim()}
                    style={[
                      styles.searchBtn,
                      (!searchTag.trim() || searching) && { opacity: 0.55 },
                    ]}
                  >
                    {searching ? (
                      <ActivityIndicator size="small" color={COLORS.bgDeep} />
                    ) : (
                      <Ionicons name="search" size={18} color={COLORS.bgDeep} />
                    )}
                  </Pressable>
                </View>

                {searchNotFound ? (
                  <Text style={styles.emptyHint}>No player found with that hashtag ID.</Text>
                ) : searchResult ? (
                  <Pressable
                    onPress={() => openPlayerCard(searchResult.playerId)}
                    style={({ pressed }) => [
                      styles.searchResultCard,
                      pressed && { opacity: 0.88 },
                    ]}
                  >
                    <AvatarBadge
                      name={searchResult.displayName}
                      color={searchResult.avatarColor}
                      size={44}
                      connected={Boolean(
                        searchResult.isOnline || onlineSet.has(searchResult.playerId)
                      )}
                      showStatus
                    />
                    <View style={styles.socialInfo}>
                      <Text style={styles.socialName} numberOfLines={1}>
                        {searchResult.displayName}
                      </Text>
                      <View style={styles.socialMeta}>
                        <Text style={styles.miniTag}>
                          {formatPlayerTag(searchResult.playerTag)}
                        </Text>
                        <RankBadge eloRating={searchResult.eloRating} compact />
                      </View>
                      <Text style={styles.viewCardHint}>Tap to view player card</Text>
                    </View>
                    {searchResult.friendshipStatus === 'self' ? (
                      <Text style={styles.miniYouTag}>YOU</Text>
                    ) : searchResult.friendshipStatus === 'friend' ? (
                      <View style={styles.friendTagPill}>
                        <Text style={styles.friendTagText}>Friends</Text>
                      </View>
                    ) : searchResult.friendshipStatus === 'outgoing_pending' ? (
                      <View style={styles.pendingPill}>
                        <Text style={styles.pendingPillText}>Pending</Text>
                      </View>
                    ) : searchResult.friendshipStatus === 'incoming_pending' &&
                      searchResult.pendingRequestId ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          void handleRespondRequest(searchResult.pendingRequestId!, 'accept');
                        }}
                        style={styles.addBtn}
                      >
                        <Text style={styles.addBtnText}>Accept</Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          void handleSendFriendRequest(
                            searchResult.playerId,
                            searchResult.displayName
                          );
                        }}
                        disabled={requestBusyId === searchResult.playerId}
                        style={styles.addBtn}
                      >
                        <Ionicons name="person-add" size={14} color="#FFFFFF" />
                        <Text style={styles.addBtnText}>Request</Text>
                      </Pressable>
                    )}
                  </Pressable>
                ) : null}
              </View>

              {/* Incoming Friend Requests */}
              {incomingRequests.length > 0 && (
                <View style={[styles.card, SHADOWS.panel]}>
                  <Text style={[styles.sectionTitle, { color: COLORS.gold }]}>
                    FRIEND REQUESTS ({incomingRequests.length})
                  </Text>
                  <View style={styles.socialList}>
                    {incomingRequests.map((req) => (
                      <Pressable
                        key={req.id}
                        onPress={() => openPlayerCard(req.peer.playerId)}
                        style={({ pressed }) => [
                          styles.socialRow,
                          pressed && { opacity: 0.86 },
                        ]}
                      >
                        <AvatarBadge
                          name={req.peer.displayName}
                          color={req.peer.avatarColor}
                          size={42}
                        />
                        <View style={styles.socialInfo}>
                          <Text style={styles.socialName} numberOfLines={1}>
                            {req.peer.displayName}
                          </Text>
                          <View style={styles.socialMeta}>
                            {req.peer.playerTag ? (
                              <Text style={styles.miniTag}>
                                {formatPlayerTag(req.peer.playerTag)}
                              </Text>
                            ) : null}
                            <RankBadge eloRating={req.peer.eloRating} compact />
                          </View>
                        </View>
                        <View style={styles.socialActions}>
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              void handleRespondRequest(req.id, 'accept');
                            }}
                            disabled={requestBusyId === req.id}
                            style={styles.addBtn}
                          >
                            <Ionicons name="checkmark" size={15} color="#FFFFFF" />
                          </Pressable>
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              void handleRespondRequest(req.id, 'decline');
                            }}
                            disabled={requestBusyId === req.id}
                            style={styles.declineBtn}
                          >
                            <Ionicons name="close" size={15} color={COLORS.coral} />
                          </Pressable>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}

              {/* Outgoing Sent Requests */}
              {outgoingRequests.length > 0 && (
                <View style={[styles.card, SHADOWS.panel]}>
                  <Text style={styles.sectionTitle}>
                    SENT REQUESTS ({outgoingRequests.length})
                  </Text>
                  <View style={styles.socialList}>
                    {outgoingRequests.map((req) => (
                      <Pressable
                        key={req.id}
                        onPress={() => openPlayerCard(req.peer.playerId)}
                        style={({ pressed }) => [
                          styles.socialRow,
                          pressed && { opacity: 0.86 },
                        ]}
                      >
                        <AvatarBadge
                          name={req.peer.displayName}
                          color={req.peer.avatarColor}
                          size={38}
                        />
                        <View style={styles.socialInfo}>
                          <Text style={styles.socialName} numberOfLines={1}>
                            {req.peer.displayName}
                          </Text>
                          {req.peer.playerTag ? (
                            <Text style={styles.miniTag}>
                              {formatPlayerTag(req.peer.playerTag)}
                            </Text>
                          ) : null}
                        </View>
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            void handleCancelRequest(req.id);
                          }}
                          disabled={requestBusyId === req.id}
                          style={styles.cancelReqBtn}
                        >
                          <Text style={styles.cancelReqText}>Cancel</Text>
                        </Pressable>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}

              <View style={[styles.card, SHADOWS.panel]}>
                <Text style={styles.sectionTitle}>
                  FRIENDS ({friends.length})
                </Text>
                {friends.length === 0 ? (
                  <Text style={styles.emptyHint}>
                    Search by #ID or send a request to recent opponents below!
                  </Text>
                ) : (
                  <View style={styles.socialList}>
                    {friends.map((f) => renderSocialRow(f, true))}
                  </View>
                )}
              </View>

              <View style={[styles.card, SHADOWS.panel]}>
                <Text style={styles.sectionTitle}>
                  RECENT OPPONENTS ({recentOpponents.length})
                </Text>
                {recentOpponents.length === 0 ? (
                  <Text style={styles.emptyHint}>
                    Play a PvP or Quick Play match to see opponents here.
                  </Text>
                ) : (
                  <View style={styles.socialList}>
                    {recentOpponents.map((r) => renderSocialRow(r, false))}
                  </View>
                )}
              </View>
            </View>
          )}
        </ScrollView>

        <AuthModal visible={authOpen} onClose={() => setAuthOpen(false)} />
        <TierTimelineModal
          visible={timelineOpen}
          onClose={() => setTimelineOpen(false)}
          eloRating={eloRating}
          peakEloRating={peakEloRating}
        />
      </SafeAreaView>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingVertical: 12,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  heroCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 24,
    padding: 16,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 14,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroInfo: {
    flex: 1,
    gap: 6,
  },
  heroName: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '900',
  },
  rankProgressWrap: {
    gap: 3,
    marginTop: 2,
  },
  rankTapArea: {
    gap: 4,
  },
  rankTapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  viewTiersHint: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '800',
  },
  rankTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: COLORS.panelInset,
    overflow: 'hidden',
  },
  rankFill: {
    height: '100%',
    borderRadius: 999,
  },
  rankHint: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '700',
  },
  heroStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.panelInset,
    borderRadius: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statVal: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '900',
  },
  statLbl: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.panel,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    gap: 4,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 10,
  },
  tabActive: {
    backgroundColor: COLORS.gold,
  },
  tabText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '900',
  },
  tabTextActive: {
    color: COLORS.bgDeep,
  },
  center: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  guestCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 10,
  },
  guestTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '900',
  },
  guestSub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 4,
  },
  socialWrap: {
    gap: 12,
  },
  card: {
    backgroundColor: COLORS.panel,
    borderRadius: 20,
    padding: 14,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 10,
  },
  sectionTitle: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  emptyHint: {
    color: COLORS.textMuted,
    fontSize: 12.5,
    fontWeight: '600',
  },
  socialList: {
    gap: 9,
  },
  socialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.panelInset,
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  socialInfo: {
    flex: 1,
    gap: 4,
  },
  socialNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  socialName: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 1,
  },
  presenceText: {
    color: COLORS.textMuted,
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  socialMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  socialSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  socialActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  challengeBtn: {
    backgroundColor: COLORS.gold,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    minWidth: 52,
    alignItems: 'center',
  },
  challengeBtnText: {
    color: COLORS.bgDeep,
    fontSize: 11.5,
    fontWeight: '900',
  },
  removeBtn: {
    padding: 4,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.emerald,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '900',
  },
  myTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: COLORS.panelInset,
    borderWidth: 1,
    borderColor: 'rgba(255,212,59,0.45)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  myTagText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    backgroundColor: COLORS.panelInset,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
    color: COLORS.gold,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
  },
  searchBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchResultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.panelInset,
    borderRadius: 14,
    padding: 11,
    borderWidth: 1.5,
    borderColor: 'rgba(255,212,59,0.35)',
  },
  viewCardHint: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  miniTag: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '800',
  },
  miniYouTag: {
    color: COLORS.emeraldBright,
    fontSize: 10,
    fontWeight: '900',
    paddingHorizontal: 8,
  },
  friendTagPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  friendTagText: {
    color: COLORS.emeraldBright,
    fontSize: 11,
    fontWeight: '900',
  },
  pendingPill: {
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: 'rgba(255,212,59,0.4)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  pendingPillText: {
    color: COLORS.gold,
    fontSize: 10.5,
    fontWeight: '900',
  },
  declineBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,90,95,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,90,95,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelReqBtn: {
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  cancelReqText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
  },
});
