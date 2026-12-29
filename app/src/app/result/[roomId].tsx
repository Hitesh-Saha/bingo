import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatDuration } from '@bingo/contracts';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { GameBackdrop } from '@/components/ui/GameBackdrop';
import { BingoGrid } from '@/components/game/BingoGrid';
import { BingoHeader } from '@/components/game/BingoHeader';
import { ConfettiBurst } from '@/components/game/ConfettiBurst';
import { ShareMatchCard } from '@/components/result/ShareMatchCard';
import { socketApi } from '@/services/socket';
import { useGameStore } from '@/store/useGameStore';
import { COLORS, SHADOWS } from '@/theme/colors';
import { errorHaptic } from '@/utils/haptics';

export default function ResultScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ roomId: string }>();
  const roomId = (params.roomId ?? '').toUpperCase();

  const playerId = useGameStore((s) => s.playerId);
  const room = useGameStore((s) => s.room);
  const finishedGame = useGameStore((s) => s.finishedGame);
  const unlockedAchievements = useGameStore((s) => s.unlockedAchievements);
  const resetSession = useGameStore((s) => s.resetSession);
  const showToast = useGameStore((s) => s.showToast);

  const [rematching, setRematching] = useState(false);

  if (!finishedGame) {
    return (
      <GameBackdrop>
        <SafeAreaView style={styles.center}>
          <Text style={styles.emptyText}>Match result unavailable.</Text>
          <ArcadeButton
            label="Back Home"
            variant="emerald"
            onPress={() => router.replace('/')}
          />
        </SafeAreaView>
      </GameBackdrop>
    );
  }

  const iWon = finishedGame.winnerId === playerId;
  const isForfeit = finishedGame.resultType === 'forfeit';
  const opponentStillHere = room ? room.players.length === 2 : !isForfeit;
  const winnerBoard =
    finishedGame.revealedBoards.find((b) => b.playerId === finishedGame.winnerId) ??
    finishedGame.revealedBoards[0];

  const handleRematch = async () => {
    setRematching(true);
    try {
      const res = await socketApi.rematch({
        roomId: finishedGame.roomId || roomId,
        playerId,
      });
      if (!res.ok) {
        errorHaptic();
        showToast({ variant: 'error', message: res.error.message });
      }
    } catch (err) {
      errorHaptic();
      showToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to start rematch.',
      });
    } finally {
      setRematching(false);
    }
  };

  const handleHome = async () => {
    try {
      await socketApi.leaveRoom({ roomId: finishedGame.roomId || roomId, playerId });
    } catch {
      // ignore
    }
    resetSession();
    router.replace('/');
  };

  return (
    <GameBackdrop>
      <SafeAreaView style={styles.safe}>
        {iWon && <ConfettiBurst triggerKey={finishedGame.matchId} count={40} />}

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Winner Hero Banner */}
          <View style={[styles.heroCard, SHADOWS.panel, iWon ? styles.heroWin : styles.heroLose]}>
            <View style={[styles.trophyRing, iWon && SHADOWS.glowGold]}>
              <Ionicons
                name={iWon ? 'trophy' : 'ribbon'}
                size={42}
                color={iWon ? COLORS.gold : COLORS.textSecondary}
              />
            </View>

            <Text style={[styles.heroTitle, iWon && { color: COLORS.gold }]}>
              {iWon ? 'VICTORY!' : 'GOOD GAME!'}
            </Text>

            <View style={styles.winnerRow}>
              <AvatarBadge
                name={winnerBoard.playerName}
                color={winnerBoard.avatarColor}
                icon={winnerBoard.avatarIcon}
                size={34}
                isWinner
              />
              <Text style={styles.winnerSub}>
                {isForfeit
                  ? iWon
                    ? 'Opponent left — you win by forfeit!'
                    : 'You forfeited the match'
                  : iWon
                  ? 'You completed B-I-N-G-O first!'
                  : `${finishedGame.winnerName} won this round`}
              </Text>
            </View>

            {isForfeit && (
              <View style={styles.clutchBadge}>
                <Ionicons name="flag" size={14} color="#FFFFFF" />
                <Text style={styles.clutchText}>WIN BY FORFEIT</Text>
              </View>
            )}

            {finishedGame.simultaneousBingo && (
              <View style={styles.clutchBadge}>
                <Ionicons name="flash" size={14} color="#FFFFFF" />
                <Text style={styles.clutchText}>
                  Both hit BINGO together — caller took the win!
                </Text>
              </View>
            )}

            {/* Match Metrics */}
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Ionicons name="time" size={16} color={COLORS.gold} />
                <Text style={styles.statVal}>{formatDuration(finishedGame.durationSeconds)}</Text>
                <Text style={styles.statLbl}>TIME</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Ionicons name="apps" size={16} color={COLORS.emeraldBright} />
                <Text style={styles.statVal}>{finishedGame.totalMoves}</Text>
                <Text style={styles.statLbl}>MOVES</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Ionicons name="key" size={16} color={COLORS.purple} />
                <Text style={styles.statVal}>{finishedGame.roomId}</Text>
                <Text style={styles.statLbl}>ROOM</Text>
              </View>
            </View>
          </View>

          {/* Revealed Final Boards Showcase */}
          <View style={styles.revealSection}>
            <View style={styles.revealHeader}>
              <Ionicons name="eye" size={16} color={COLORS.gold} />
              <Text style={styles.revealTitle}>BOARDS REVEALED</Text>
            </View>

            <View style={styles.boardsRow}>
              {finishedGame.revealedBoards.map((entry) => {
                const isWinner = entry.playerId === finishedGame.winnerId;
                const isMe = entry.playerId === playerId;
                return (
                  <View
                    key={entry.playerId}
                    style={[
                      styles.boardCard,
                      isWinner && styles.boardCardWinner,
                    ]}
                  >
                    <View style={styles.boardOwnerRow}>
                      <AvatarBadge
                        name={entry.playerName}
                        color={entry.avatarColor}
                        icon={entry.avatarIcon}
                        size={28}
                        isWinner={isWinner}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.boardOwnerName} numberOfLines={1}>
                          {isMe ? `${entry.playerName} (You)` : entry.playerName}
                        </Text>
                        <Text style={styles.boardOwnerScore}>
                          {entry.bingoCount}/5 BINGO
                        </Text>
                      </View>
                    </View>

                    <BingoHeader
                      bingoCount={entry.bingoCount}
                      showPrivacyNote={false}
                      compact
                    />

                    <BingoGrid
                      board={entry.board}
                      calledNumbers={finishedGame.calledNumbers}
                      completedLines={entry.completedLines}
                      lastNumber={finishedGame.lastNumber}
                      interactive={false}
                      compact
                    />
                  </View>
                );
              })}
            </View>
          </View>

          {/* Actions */}
          <View style={styles.actions}>
            <ArcadeButton
              label={opponentStillHere ? 'Rematch' : 'Opponent Left'}
              variant={opponentStillHere ? 'emerald' : 'slate'}
              disabled={!opponentStillHere}
              loading={rematching}
              icon={<Ionicons name="refresh" size={20} color="#FFFFFF" />}
              onPress={handleRematch}
            />
            <ShareMatchCard
              finishedGame={finishedGame}
              myPlayerId={playerId}
              unlockedBadgeIds={unlockedAchievements}
            />
            <View style={styles.secondaryRow}>
              <ArcadeButton
                label="History"
                variant="purple"
                size="md"
                icon={<Ionicons name="trophy" size={18} color="#FFFFFF" />}
                onPress={() => router.push('/history')}
                style={{ flex: 1 }}
              />
              <ArcadeButton
                label="Home"
                variant="slate"
                size="md"
                icon={<Ionicons name="home" size={18} color={COLORS.textSecondary} />}
                onPress={handleHome}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 20,
  },
  emptyText: {
    color: COLORS.textSecondary,
    fontSize: 16,
    fontWeight: '700',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
    gap: 16,
  },
  heroCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 26,
    padding: 20,
    alignItems: 'center',
    borderWidth: 2,
    gap: 10,
  },
  heroWin: {
    borderColor: COLORS.gold,
  },
  heroLose: {
    borderColor: COLORS.panelBorder,
  },
  trophyRing: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: COLORS.panelInset,
    borderWidth: 3,
    borderColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    color: COLORS.textPrimary,
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  winnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  winnerSub: {
    color: COLORS.textSecondary,
    fontSize: 15,
    fontWeight: '700',
  },
  clutchBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.coral,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  clutchText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.panelInset,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    width: '100%',
    marginTop: 4,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: COLORS.panelBorder,
  },
  statVal: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  statLbl: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  revealSection: {
    gap: 10,
  },
  revealHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  revealTitle: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  boardsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  boardCard: {
    flex: 1,
    backgroundColor: COLORS.panel,
    borderRadius: 18,
    padding: 9,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    gap: 8,
  },
  boardCardWinner: {
    borderColor: COLORS.gold,
  },
  boardOwnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  boardOwnerName: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  boardOwnerScore: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '800',
  },
  errText: {
    color: '#FF8787',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  actions: {
    gap: 10,
    marginBottom: 6,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
