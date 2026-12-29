import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ACHIEVEMENT_DEFINITIONS,
  AchievementId,
  formatDuration,
  formatPlayerTag,
} from '@bingo/contracts';
import { AuthModal } from '@/components/auth/AuthModal';
import { AchievementsGrid } from '@/components/history/AchievementsGrid';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { GameBackdrop } from '@/components/ui/GameBackdrop';
import { RankBadge } from '@/components/ui/RankBadge';
import { TierTimelineModal } from '@/components/ui/TierTimelineModal';
import { socketApi } from '@/services/socket';
import {
  PlayerCard,
  cancelFriendRequest,
  fetchPlayerCard,
  removeFriend,
  respondFriendRequest,
  sendFriendRequest,
} from '@/services/socialApi';
import { useGameStore } from '@/store/useGameStore';
import { BOARD_THEME_LIST, isBoardThemeUnlocked } from '@/theme/boardThemes';
import { COLORS, SHADOWS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';
import { getNextRankProgress } from '@/utils/ranks';

export default function PlayerCardScreen() {
  const router = useRouter();
  const { playerId: rawTargetId } = useLocalSearchParams<{ playerId: string }>();
  const targetId = typeof rawTargetId === 'string' ? rawTargetId : '';

  const viewerId = useGameStore((s) => s.playerId);
  const viewerName = useGameStore((s) => s.playerName);
  const viewerColor = useGameStore((s) => s.avatarColor);
  const viewerIcon = useGameStore((s) => s.avatarIcon);
  const isGuest = useGameStore((s) => s.isGuest);
  const onlinePlayerIds = useGameStore((s) => s.onlinePlayerIds);
  const socialVersion = useGameStore((s) => s.socialVersion);
  const bumpSocialVersion = useGameStore((s) => s.bumpSocialVersion);
  const setRoom = useGameStore((s) => s.setRoom);
  const setDraftBoard = useGameStore((s) => s.setDraftBoard);
  const showToast = useGameStore((s) => s.showToast);

  const [card, setCard] = useState<PlayerCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);

  const loadCard = useCallback(
    async (isRefresh = false) => {
      if (!targetId) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const result = await fetchPlayerCard(targetId, viewerId || undefined);
        setCard(result);
      } catch {
        setCard(null);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [targetId, viewerId]
  );

  useEffect(() => {
    void loadCard();
  }, [loadCard, socialVersion]);

  const isOnline = card
    ? Boolean(card.isOnline || onlinePlayerIds.includes(card.playerId))
    : false;

  const handleCopyTag = async () => {
    if (!card?.playerTag) return;
    tapHaptic();
    const formatted = formatPlayerTag(card.playerTag);
    await Clipboard.setStringAsync(formatted);
    showToast({
      variant: 'success',
      message: `Copied ${formatted}`,
      autoDismissMs: 1800,
    });
  };

  const handleSendRequest = async () => {
    if (!card || !viewerId || isGuest) return;
    setBusy(true);
    tapHaptic();
    try {
      const res = await sendFriendRequest(viewerId, { targetPlayerId: card.playerId });
      if (!res.ok) {
        errorHaptic();
        showToast({ variant: 'error', message: res.error });
        return;
      }
      bumpSocialVersion();
      await loadCard(true);
      showToast({
        variant: 'success',
        message: res.autoAccepted
          ? `You and ${card.displayName} are now friends!`
          : `Friend request sent to ${card.displayName}!`,
        autoDismissMs: 2500,
      });
    } catch {
      errorHaptic();
      showToast({ variant: 'error', message: 'Failed to send friend request.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!card?.pendingRequestId || !viewerId) return;
    setBusy(true);
    tapHaptic();
    try {
      await cancelFriendRequest(viewerId, card.pendingRequestId);
      bumpSocialVersion();
      await loadCard(true);
      showToast({ variant: 'info', message: 'Friend request cancelled.', autoDismissMs: 2000 });
    } catch {
      errorHaptic();
      showToast({ variant: 'error', message: 'Failed to cancel request.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRespond = async (action: 'accept' | 'decline') => {
    if (!card?.pendingRequestId || !viewerId) return;
    setBusy(true);
    tapHaptic();
    try {
      await respondFriendRequest(viewerId, card.pendingRequestId, action);
      bumpSocialVersion();
      await loadCard(true);
      showToast({
        variant: action === 'accept' ? 'success' : 'info',
        message:
          action === 'accept'
            ? `You and ${card.displayName} are now friends!`
            : 'Friend request declined.',
        autoDismissMs: 2500,
      });
    } catch {
      errorHaptic();
      showToast({ variant: 'error', message: `Failed to ${action} request.` });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFriend = async () => {
    if (!card || !viewerId) return;
    setBusy(true);
    tapHaptic();
    try {
      await removeFriend(viewerId, card.playerId);
      bumpSocialVersion();
      await loadCard(true);
      showToast({ variant: 'info', message: `Removed ${card.displayName} from friends.` });
    } catch {
      errorHaptic();
      showToast({ variant: 'error', message: 'Failed to remove friend.' });
    } finally {
      setBusy(false);
    }
  };

  const handleChallenge = async () => {
    if (!card || !viewerId) return;
    setBusy(true);
    tapHaptic();
    try {
      const displayName =
        viewerName.trim() || `Player${viewerId.slice(-4).toUpperCase()}`;
      const res = await socketApi.sendInvite({
        fromPlayerId: viewerId,
        fromPlayerName: displayName,
        fromAvatarColor: viewerColor,
        fromAvatarIcon: viewerIcon,
        toPlayerId: card.playerId,
        kind: 'room',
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
        message: `Invite sent to ${card.displayName}!`,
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
      setBusy(false);
    }
  };

  const rankInfo = card ? getNextRankProgress(card.eloRating) : null;
  const unlockedBoards = card
    ? BOARD_THEME_LIST.filter((t) =>
        isBoardThemeUnlocked(t.id, card.stats.achievements, false, card.unlockedBoardThemes)
      )
    : [];

  return (
    <GameBackdrop>
      <SafeAreaView style={styles.safe}>
        <ScrollView
          contentContainerStyle={styles.container}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadCard(true)}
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
            <Text style={styles.headerTitle}>PLAYER CARD</Text>
            <View style={{ width: 40 }} />
          </View>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={COLORS.gold} />
            </View>
          ) : !card ? (
            <View style={[styles.emptyCard, SHADOWS.panel]}>
              <Ionicons name="person-circle-outline" size={48} color={COLORS.textMuted} />
              <Text style={styles.emptyTitle}>Player Not Found</Text>
              <Text style={styles.emptySub}>
                We couldn&apos;t load this player&apos;s card right now.
              </Text>
            </View>
          ) : (
            <>
              {/* Hero Card */}
              <View style={[styles.heroCard, SHADOWS.panel]}>
                <View style={styles.heroTop}>
                  <AvatarBadge
                    name={card.displayName}
                    color={card.avatarColor}
                    size={68}
                    connected={isOnline}
                    showStatus={!card.isBot}
                  />
                  <View style={styles.heroInfo}>
                    <Text style={styles.heroName} numberOfLines={1}>
                      {card.displayName}
                    </Text>

                    <View style={styles.tagRow}>
                      <Pressable
                        onPress={() => void handleCopyTag()}
                        style={styles.tagPill}
                        accessibilityLabel="Copy player hashtag ID"
                      >
                        <Text style={styles.tagText}>
                          {formatPlayerTag(card.playerTag)}
                        </Text>
                        <Ionicons name="copy-outline" size={12} color={COLORS.gold} />
                      </Pressable>
                      {!card.isBot && (
                        <Text
                          style={[
                            styles.presencePill,
                            isOnline && { color: COLORS.emeraldBright },
                          ]}
                        >
                          {isOnline ? '● ONLINE' : '○ OFFLINE'}
                        </Text>
                      )}
                    </View>

                    <Pressable
                      onPress={() => {
                        tapHaptic();
                        setTimelineOpen(true);
                      }}
                      style={styles.rankLine}
                      accessibilityRole="button"
                      accessibilityLabel="View rank tier timeline"
                    >
                      <RankBadge eloRating={card.eloRating} />
                      <Text style={styles.peakText}>Peak {card.peakEloRating}</Text>
                      <Ionicons name="chevron-forward" size={12} color={COLORS.textMuted} />
                    </Pressable>
                  </View>
                </View>

                {rankInfo?.next && (
                  <Pressable
                    onPress={() => {
                      tapHaptic();
                      setTimelineOpen(true);
                    }}
                    style={styles.rankProgressWrap}
                  >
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
                      {rankInfo.pointsNeeded} ELO to {rankInfo.next.label} • Tap for tiers
                    </Text>
                  </Pressable>
                )}

                {/* Social Actions */}
                {card.friendshipStatus === 'self' ? (
                  <ArcadeButton
                    label="Open My Profile Hub"
                    variant="blue"
                    size="md"
                    icon={<Ionicons name="person" size={17} color="#FFFFFF" />}
                    onPress={() => router.replace('/profile')}
                  />
                ) : card.isBot ? null : isGuest ? (
                  <ArcadeButton
                    label="Sign In to Add Friend"
                    variant="emerald"
                    size="md"
                    icon={<Ionicons name="person-add" size={17} color="#FFFFFF" />}
                    onPress={() => setAuthOpen(true)}
                  />
                ) : card.friendshipStatus === 'friend' ? (
                  <View style={styles.actionRow}>
                    <ArcadeButton
                      label="Challenge"
                      variant="amber"
                      size="md"
                      loading={busy}
                      icon={<Ionicons name="flash" size={17} color="#FFFFFF" />}
                      onPress={() => void handleChallenge()}
                      style={{ flex: 1 }}
                    />
                    <ArcadeButton
                      label="Remove"
                      variant="slate"
                      size="md"
                      disabled={busy}
                      icon={<Ionicons name="person-remove" size={16} color="#FFFFFF" />}
                      onPress={() => void handleRemoveFriend()}
                      style={{ flex: 0.7 }}
                    />
                  </View>
                ) : card.friendshipStatus === 'outgoing_pending' ? (
                  <View style={styles.actionRow}>
                    <View style={styles.pendingBanner}>
                      <Ionicons name="time" size={15} color={COLORS.gold} />
                      <Text style={styles.pendingText}>Request Sent</Text>
                    </View>
                    <ArcadeButton
                      label="Cancel"
                      variant="slate"
                      size="md"
                      loading={busy}
                      onPress={() => void handleCancelRequest()}
                    />
                  </View>
                ) : card.friendshipStatus === 'incoming_pending' ? (
                  <View style={styles.actionRow}>
                    <ArcadeButton
                      label="Accept"
                      variant="emerald"
                      size="md"
                      loading={busy}
                      icon={<Ionicons name="checkmark" size={18} color="#FFFFFF" />}
                      onPress={() => void handleRespond('accept')}
                      style={{ flex: 1 }}
                    />
                    <ArcadeButton
                      label="Decline"
                      variant="coral"
                      size="md"
                      disabled={busy}
                      icon={<Ionicons name="close" size={18} color="#FFFFFF" />}
                      onPress={() => void handleRespond('decline')}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : (
                  <ArcadeButton
                    label="Send Friend Request"
                    variant="emerald"
                    size="md"
                    loading={busy}
                    icon={<Ionicons name="person-add" size={18} color="#FFFFFF" />}
                    onPress={() => void handleSendRequest()}
                  />
                )}
              </View>

              {/* Stats Grid */}
              <View style={[styles.sectionCard, SHADOWS.panel]}>
                <Text style={styles.sectionTitle}>STATS</Text>
                <View style={styles.statsGrid}>
                  <View style={styles.statTile}>
                    <Text style={styles.statVal}>{card.stats.gamesPlayed}</Text>
                    <Text style={styles.statLbl}>PLAYED</Text>
                  </View>
                  <View style={styles.statTile}>
                    <Text style={[styles.statVal, { color: COLORS.emeraldBright }]}>
                      {card.stats.wins}
                    </Text>
                    <Text style={styles.statLbl}>WINS</Text>
                  </View>
                  <View style={styles.statTile}>
                    <Text style={[styles.statVal, { color: COLORS.coral }]}>
                      {card.stats.losses}
                    </Text>
                    <Text style={styles.statLbl}>LOSSES</Text>
                  </View>
                  <View style={styles.statTile}>
                    <Text style={[styles.statVal, { color: COLORS.gold }]}>
                      {card.stats.winRate}%
                    </Text>
                    <Text style={styles.statLbl}>WIN RATE</Text>
                  </View>
                  <View style={styles.statTile}>
                    <Text style={[styles.statVal, { color: COLORS.amber }]}>
                      {card.stats.currentStreak}
                    </Text>
                    <Text style={styles.statLbl}>CURRENT</Text>
                  </View>
                  <View style={styles.statTile}>
                    <Text style={[styles.statVal, { color: COLORS.coral }]}>
                      {card.stats.bestStreak}
                    </Text>
                    <Text style={styles.statLbl}>BEST STREAK</Text>
                  </View>
                  <View style={[styles.statTile, { minWidth: '46%' }]}>
                    <Text style={[styles.statVal, { color: COLORS.purple }]}>
                      {card.stats.fastestWinSeconds !== null
                        ? formatDuration(card.stats.fastestWinSeconds)
                        : '--:--'}
                    </Text>
                    <Text style={styles.statLbl}>FASTEST WIN</Text>
                  </View>
                  <View style={[styles.statTile, { minWidth: '46%' }]}>
                    <Text style={[styles.statVal, { color: COLORS.blue }]}>
                      {card.stats.averageDurationSeconds !== null
                        ? formatDuration(card.stats.averageDurationSeconds)
                        : '--:--'}
                    </Text>
                    <Text style={styles.statLbl}>AVG MATCH</Text>
                  </View>
                </View>
              </View>

              {/* Unlocked Boards */}
              <View style={[styles.sectionCard, SHADOWS.panel]}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionTitle}>
                    UNLOCKED BOARDS ({unlockedBoards.length}/{BOARD_THEME_LIST.length})
                  </Text>
                </View>
                <View style={styles.boardChips}>
                  {BOARD_THEME_LIST.map((theme) => {
                    const unlocked = isBoardThemeUnlocked(
                      theme.id,
                      card.stats.achievements,
                      false,
                      card.unlockedBoardThemes
                    );
                    const equipped = theme.id === card.selectedBoardTheme;
                    return (
                      <View
                        key={theme.id}
                        style={[
                          styles.boardChip,
                          !unlocked && styles.boardChipLocked,
                          equipped && styles.boardChipEquipped,
                        ]}
                      >
                        <View style={styles.swatchRow}>
                          {theme.previewSwatches.map((color, idx) => (
                            <View
                              key={`${theme.id}-${idx}`}
                              style={[
                                styles.swatchDot,
                                { backgroundColor: color },
                              ]}
                            />
                          ))}
                        </View>
                        <Text
                          style={[
                            styles.boardChipName,
                            !unlocked && { color: COLORS.textMuted },
                          ]}
                          numberOfLines={1}
                        >
                          {theme.name}
                        </Text>
                        {equipped ? (
                          <Text style={styles.equippedBadge}>EQUIPPED</Text>
                        ) : !unlocked ? (
                          <Ionicons name="lock-closed" size={11} color={COLORS.textMuted} />
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              </View>

              {/* Unlocked Badges */}
              <View style={[styles.sectionCard, SHADOWS.panel]}>
                <Text style={styles.sectionTitle}>
                  BADGES ({card.stats.achievements.length}/{ACHIEVEMENT_DEFINITIONS.length})
                </Text>
                <AchievementsGrid unlockedIds={card.stats.achievements as AchievementId[]} />
              </View>
            </>
          )}
        </ScrollView>

        <AuthModal visible={authOpen} onClose={() => setAuthOpen(false)} />
        {card && (
          <TierTimelineModal
            visible={timelineOpen}
            onClose={() => setTimelineOpen(false)}
            eloRating={card.eloRating}
            peakEloRating={card.peakEloRating}
            playerName={card.displayName}
          />
        )}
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
    maxWidth: 480,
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
  center: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  emptyCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 22,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
  },
  emptySub: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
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
    fontSize: 21,
    fontWeight: '900',
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.panelInset,
    borderWidth: 1,
    borderColor: 'rgba(255,212,59,0.45)',
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  tagText: {
    color: COLORS.gold,
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  presencePill: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  rankLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  peakText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '800',
  },
  rankProgressWrap: {
    gap: 3,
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
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pendingBanner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.panelInset,
    borderRadius: 14,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255,212,59,0.45)',
  },
  pendingText: {
    color: COLORS.gold,
    fontSize: 13.5,
    fontWeight: '900',
  },
  sectionCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 20,
    padding: 14,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statTile: {
    width: '31%',
    flexGrow: 1,
    backgroundColor: COLORS.panelInset,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    gap: 2,
  },
  statVal: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  statLbl: {
    color: COLORS.textMuted,
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  boardChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  boardChip: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.panelInset,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
  },
  boardChipLocked: {
    opacity: 0.48,
  },
  boardChipEquipped: {
    borderColor: COLORS.gold,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 2,
  },
  swatchDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 0.5,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  boardChipName: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 11.5,
    fontWeight: '800',
  },
  equippedBadge: {
    color: COLORS.gold,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
});
