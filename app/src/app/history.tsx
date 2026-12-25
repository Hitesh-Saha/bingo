import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { MatchRecord, PlayerStats, formatDuration } from '@bingo/contracts';
import { AchievementsGrid } from '@/components/history/AchievementsGrid';
import { GameBackdrop } from '@/components/ui/GameBackdrop';
import { HistoryCard } from '@/components/history/HistoryCard';
import { apiClient } from '@/services/api';
import { useGameStore } from '@/store/useGameStore';
import { COLORS, SHADOWS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';

type FilterMode = 'all' | 'mine' | 'badges';

export default function HistoryScreen() {
  const router = useRouter();
  const playerId = useGameStore((s) => s.playerId);
  const isGuest = useGameStore((s) => s.isGuest);

  const [filter, setFilter] = useState<FilterMode>('all');
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [storageMode, setStorageMode] = useState<'supabase' | 'memory' | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isGuest && filter !== 'all') {
      setFilter('all');
    }
    if (isGuest) {
      setStats(null);
    }
  }, [isGuest, filter]);

  const loadData = useCallback(
    async (mode: FilterMode, isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      const effectiveMode: FilterMode = isGuest ? 'all' : mode;

      try {
        const [historyRes, statsRes] = await Promise.all([
          apiClient.getHistory({
            query: {
              limit: 50,
              ...(effectiveMode === 'mine' && playerId ? { playerId } : {}),
            },
          }),
          !isGuest && playerId
            ? apiClient.getPlayerStats({ params: { playerId } })
            : Promise.resolve(null),
        ]);

        if (historyRes.status === 200) {
          setMatches(historyRes.body.matches);
          setStorageMode(historyRes.body.storage);
        } else {
          setError('Failed to fetch match history.');
        }

        if (statsRes && statsRes.status === 200) {
          setStats(statsRes.body.stats);
        }
      } catch {
        setError('Could not connect to the server to load match history.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [playerId, isGuest]
  );

  useEffect(() => {
    loadData(filter);
  }, [filter, loadData]);

  return (
    <GameBackdrop>
      <SafeAreaView style={styles.safe}>
        <View style={styles.container}>
          {/* Header */}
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
            <View style={styles.titleWrap}>
              <Text style={styles.title}>MATCH HISTORY</Text>
              {storageMode && (
                <Text style={styles.storageLabel}>
                  {storageMode === 'supabase' ? 'Supabase PostgreSQL' : 'Local Memory Store'}
                </Text>
              )}
            </View>
            <View style={{ width: 40 }} />
          </View>

          {/* Player Stats Banner (logged-in users only) */}
          {!isGuest && stats && (
            <View style={[styles.statsCard, SHADOWS.panel]}>
              <View style={styles.statCol}>
                <Text style={styles.statValue}>{stats.gamesPlayed}</Text>
                <Text style={styles.statLabel}>PLAYED</Text>
              </View>
              <View style={styles.statSep} />
              <View style={styles.statCol}>
                <Text style={[styles.statValue, { color: COLORS.emeraldBright }]}>
                  {stats.wins}
                </Text>
                <Text style={styles.statLabel}>WINS</Text>
              </View>
              <View style={styles.statSep} />
              <View style={styles.statCol}>
                <Text style={[styles.statValue, { color: COLORS.gold }]}>
                  {stats.winRate}%
                </Text>
                <Text style={styles.statLabel}>WIN RATE</Text>
              </View>
              <View style={styles.statSep} />
              <View style={styles.statCol}>
                <Text style={[styles.statValue, { color: COLORS.coral }]}>
                  {stats.bestStreak}
                </Text>
                <Text style={styles.statLabel}>STREAK</Text>
              </View>
              <View style={styles.statSep} />
              <View style={styles.statCol}>
                <Text style={[styles.statValue, { color: COLORS.purple }]}>
                  {stats.fastestWinSeconds !== null
                    ? formatDuration(stats.fastestWinSeconds)
                    : '--:--'}
                </Text>
                <Text style={styles.statLabel}>BEST</Text>
              </View>
            </View>
          )}

          {/* Filter Tabs (My Games & Badges hidden for guest users) */}
          {!isGuest && (
            <View style={styles.tabs}>
              {([
                { id: 'all', label: 'All Games' },
                { id: 'mine', label: 'My Games' },
                { id: 'badges', label: 'Badges' },
              ] as const).map((tab) => {
                const active = filter === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => {
                      tapHaptic();
                      setFilter(tab.id);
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
          )}

          {/* Match List / Achievements */}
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
          ) : !isGuest && filter === 'badges' ? (
            <ScrollView showsVerticalScrollIndicator={false}>
              <AchievementsGrid unlockedIds={stats?.achievements ?? []} />
            </ScrollView>
          ) : (
            <FlatList
              data={matches}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <HistoryCard
                  match={item}
                  myPlayerId={playerId}
                  onPressReplay={() => router.push(`/replay/${item.id}`)}
                />
              )}
              contentContainerStyle={styles.listContent}
              ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => loadData(filter, true)}
                  tintColor={COLORS.gold}
                />
              }
              ListEmptyComponent={
                <View style={styles.emptyBox}>
                  <Ionicons name="trophy-outline" size={44} color={COLORS.textMuted} />
                  <Text style={styles.emptyTitle}>No matches yet!</Text>
                  <Text style={styles.emptySub}>
                    Finish a game with a friend to record your first victory.
                  </Text>
                </View>
              }
            />
          )}
        </View>
      </SafeAreaView>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    maxWidth: 500,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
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
  titleWrap: {
    alignItems: 'center',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  storageLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.panel,
    borderRadius: 18,
    paddingVertical: 13,
    paddingHorizontal: 10,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statSep: {
    width: 1,
    height: 28,
    backgroundColor: COLORS.panelBorder,
  },
  statValue: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.panelInset,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  tab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: COLORS.panelLight,
  },
  tabText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: '800',
  },
  tabTextActive: {
    color: COLORS.gold,
  },
  listContent: {
    paddingBottom: 24,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  errorText: {
    color: '#FFC9C9',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    gap: 8,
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
    maxWidth: 260,
  },
});
