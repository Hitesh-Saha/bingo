import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatDuration, formatPlayerTag } from '@bingo/contracts';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { GameBackdrop } from '@/components/ui/GameBackdrop';
import { RankBadge } from '@/components/ui/RankBadge';
import { TierTimelineModal } from '@/components/ui/TierTimelineModal';
import {
  RankedLeaderboardEntry,
  RankedLeaderboardSort,
  fetchRankedLeaderboard,
} from '@/services/socialApi';
import { useGameStore } from '@/store/useGameStore';
import { COLORS, SHADOWS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';

const SORT_TABS: Array<{ id: RankedLeaderboardSort; label: string }> = [
  { id: 'elo', label: 'Rating' },
  { id: 'wins', label: 'Wins' },
  { id: 'streak', label: 'Streak' },
  { id: 'fastest', label: 'Fastest' },
];

const RANK_COLORS: Record<number, string> = {
  1: '#FFD43B',
  2: '#CED4DA',
  3: '#E09F5A',
};

export default function LeaderboardScreen() {
  const router = useRouter();
  const myPlayerId = useGameStore((s) => s.playerId);
  const myEloRating = useGameStore((s) => s.eloRating);
  const myPeakEloRating = useGameStore((s) => s.peakEloRating);
  const onlinePlayerIds = useGameStore((s) => s.onlinePlayerIds);
  const onlineSet = new Set(onlinePlayerIds);

  const [sortBy, setSortBy] = useState<RankedLeaderboardSort>('elo');
  const [entries, setEntries] = useState<RankedLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timelineOpen, setTimelineOpen] = useState(false);

  const loadLeaderboard = useCallback(
    async (sort: RankedLeaderboardSort, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const list = await fetchRankedLeaderboard(sort, 25);
        setEntries(list);
      } catch {
        setError('Could not connect to the server.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadLeaderboard(sortBy);
  }, [sortBy, loadLeaderboard]);

  const renderMetric = (item: RankedLeaderboardEntry) => {
    if (sortBy === 'elo') {
      return (
        <View style={styles.metricBox}>
          <Text style={[styles.metricValue, { color: COLORS.gold }]}>
            {item.eloRating}
          </Text>
          <Text style={styles.metricLabel}>ELO</Text>
        </View>
      );
    }
    if (sortBy === 'streak') {
      return (
        <View style={styles.metricBox}>
          <Text style={[styles.metricValue, { color: COLORS.coral }]}>
            {item.bestStreak}
          </Text>
          <Text style={styles.metricLabel}>BEST</Text>
        </View>
      );
    }
    if (sortBy === 'fastest') {
      return (
        <View style={styles.metricBox}>
          <Text style={[styles.metricValue, { color: COLORS.gold }]}>
            {item.fastestWinSeconds !== null
              ? formatDuration(item.fastestWinSeconds)
              : '--:--'}
          </Text>
          <Text style={styles.metricLabel}>TIME</Text>
        </View>
      );
    }
    return (
      <View style={styles.metricBox}>
        <Text style={[styles.metricValue, { color: COLORS.emeraldBright }]}>
          {item.wins}
        </Text>
        <Text style={styles.metricLabel}>WINS</Text>
      </View>
    );
  };

  return (
    <GameBackdrop>
      <SafeAreaView style={styles.safe}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Pressable
              onPress={() => {
                tapHaptic();
                router.back();
              }}
              style={styles.backBtn}
              hitSlop={8}
            >
              <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
            </Pressable>
            <Text style={styles.title}>LEADERBOARD</Text>
            <Pressable
              onPress={() => {
                tapHaptic();
                setTimelineOpen(true);
              }}
              style={styles.backBtn}
              hitSlop={8}
              accessibilityLabel="View rank tier timeline"
            >
              <Ionicons name="stats-chart" size={19} color={COLORS.gold} />
            </Pressable>
          </View>

          <View style={styles.tabs}>
            {SORT_TABS.map((tab) => {
              const active = sortBy === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => {
                    tapHaptic();
                    setSortBy(tab.id);
                  }}
                  style={[styles.tab, active && styles.tabActive]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={COLORS.gold} />
            </View>
          ) : error ? (
            <View style={styles.center}>
              <Ionicons name="cloud-offline" size={38} color={COLORS.coral} />
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={() => setError(null)} hitSlop={8}>
                <Text style={{ color: COLORS.gold, fontWeight: '800' }}>Dismiss</Text>
              </Pressable>
            </View>
          ) : (
            <FlatList
              data={entries}
              keyExtractor={(item) => item.playerId}
              contentContainerStyle={styles.listContent}
              ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => void loadLeaderboard(sortBy, true)}
                  tintColor={COLORS.gold}
                />
              }
              renderItem={({ item, index }) => {
                const rank = index + 1;
                const isMe = item.playerId === myPlayerId;
                const rankColor = RANK_COLORS[rank];
                const isOnline = Boolean(item.isOnline || onlineSet.has(item.playerId));
                return (
                  <Pressable
                    onPress={() => {
                      tapHaptic();
                      router.push(`/player/${item.playerId}`);
                    }}
                    style={({ pressed }) => [
                      styles.rowCard,
                      SHADOWS.panel,
                      rank <= 3 && { borderColor: rankColor },
                      isMe && styles.rowMe,
                      pressed && { opacity: 0.88 },
                    ]}
                  >
                    <View
                      style={[
                        styles.rankBadge,
                        rankColor ? { backgroundColor: rankColor } : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.rankText,
                          rankColor ? { color: '#1C1440' } : null,
                        ]}
                      >
                        {rank}
                      </Text>
                    </View>

                    <AvatarBadge
                      name={item.displayName}
                      color={item.avatarColor}
                      size={42}
                      isWinner={rank === 1}
                      connected={isOnline}
                      showStatus
                    />

                    <View style={styles.infoCol}>
                      <View style={styles.nameRow}>
                        <Text style={styles.name} numberOfLines={1}>
                          {item.displayName}
                        </Text>
                        {isMe && <Text style={styles.youTag}>YOU</Text>}
                        {item.playerTag ? (
                          <Text style={styles.tagText}>
                            {formatPlayerTag(item.playerTag)}
                          </Text>
                        ) : null}
                      </View>
                      <View style={styles.tierRow}>
                        <RankBadge eloRating={item.eloRating} compact showElo={sortBy !== 'elo'} />
                        <Text style={styles.subText}>
                          {item.wins}W–{item.losses}L • {item.winRate}%
                        </Text>
                      </View>
                    </View>

                    {renderMetric(item)}
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Ionicons name="podium-outline" size={44} color={COLORS.textMuted} />
                  <Text style={styles.emptyTitle}>No rankings yet!</Text>
                  <Text style={styles.emptySub}>
                    Finish PvP or Quick Play matches to earn ELO and climb the ranks.
                  </Text>
                </View>
              }
            />
          )}
        </View>
        <TierTimelineModal
          visible={timelineOpen}
          onClose={() => setTimelineOpen(false)}
          eloRating={myEloRating}
          peakEloRating={myPeakEloRating}
        />
      </SafeAreaView>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 12,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.5,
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
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: COLORS.gold,
  },
  tabText: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '900',
  },
  tabTextActive: {
    color: '#1C1440',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  errorText: {
    color: COLORS.coral,
    fontSize: 13.5,
    fontWeight: '700',
  },
  listContent: {
    paddingBottom: 24,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.panel,
    borderRadius: 18,
    padding: 12,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
  },
  rowMe: {
    backgroundColor: COLORS.panelLight,
    borderColor: COLORS.emeraldBright,
  },
  rankBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.panelInset,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    color: COLORS.textSecondary,
    fontSize: 12.5,
    fontWeight: '900',
  },
  infoCol: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '900',
    flexShrink: 1,
  },
  youTag: {
    color: COLORS.emeraldBright,
    fontSize: 9,
    fontWeight: '900',
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
  },
  tagText: {
    color: COLORS.gold,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  subText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  metricBox: {
    alignItems: 'flex-end',
    minWidth: 48,
  },
  metricValue: {
    fontSize: 17,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    color: COLORS.textMuted,
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    gap: 8,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '900',
  },
  emptySub: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: 260,
  },
});
