import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ALL_LINE_IDS,
  Board,
  LineId,
  MatchRecord,
  formatDuration,
  getLineCells,
} from '@bingo/contracts';
import { BingoBall } from '@/components/game/BingoBall';
import { BingoGrid } from '@/components/game/BingoGrid';
import { BingoHeader } from '@/components/game/BingoHeader';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { GameBackdrop } from '@/components/ui/GameBackdrop';
import { apiClient } from '@/services/api';
import { COLORS, SHADOWS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';
import { playSound } from '@/utils/sounds';

function computeLinesAtStep(board: Board, calledSet: ReadonlySet<number>): LineId[] {
  const completed: LineId[] = [];
  for (const lineId of ALL_LINE_IDS) {
    if (getLineCells(lineId).every(({ row, col }) => calledSet.has(board[row][col]))) {
      completed.push(lineId);
    }
  }
  return completed;
}

export default function ReplayScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ matchId: string }>();
  const matchId = params.matchId ?? '';

  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!matchId) return;
    let active = true;
    setLoading(true);
    setError(null);

    void apiClient
      .getMatchById({ params: { id: matchId } })
      .then((res) => {
        if (!active) return;
        if (res.status === 200) {
          setMatch(res.body.match);
          setStep(0);
        } else {
          setError('Replay not found for this match.');
        }
      })
      .catch(() => {
        if (active) setError('Could not load match replay.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [matchId]);

  const totalMoves = match?.calledNumbers.length ?? 0;

  useEffect(() => {
    if (!playing || totalMoves === 0) return;
    if (step >= totalMoves) {
      setPlaying(false);
      return;
    }

    const timer = setTimeout(() => {
      setStep((prev) => {
        const next = Math.min(totalMoves, prev + 1);
        playSound(next === totalMoves ? 'line' : 'ball');
        return next;
      });
    }, 950);

    return () => clearTimeout(timer);
  }, [playing, step, totalMoves]);

  const calledSlice = useMemo(
    () => (match ? match.calledNumbers.slice(0, step) : []),
    [match, step]
  );

  const calledSet = useMemo(() => new Set(calledSlice), [calledSlice]);
  const lastNumber = step > 0 ? calledSlice[step - 1] ?? null : null;

  const p1Lines = useMemo(
    () => (match?.player1Board ? computeLinesAtStep(match.player1Board, calledSet) : []),
    [match?.player1Board, calledSet]
  );

  const p2Lines = useMemo(
    () => (match?.player2Board ? computeLinesAtStep(match.player2Board, calledSet) : []),
    [match?.player2Board, calledSet]
  );

  const p1BingoCount = Math.min(5, p1Lines.length);
  const p2BingoCount = Math.min(5, p2Lines.length);
  const atEnd = totalMoves > 0 && step >= totalMoves;

  const jumpTo = (target: number) => {
    tapHaptic();
    setPlaying(false);
    setStep(Math.max(0, Math.min(totalMoves, target)));
  };

  const togglePlay = () => {
    tapHaptic();
    if (step >= totalMoves) {
      setStep(0);
      setPlaying(true);
    } else {
      setPlaying((p) => !p);
    }
  };

  const hasBoards = Boolean(match?.player1Board && match?.player2Board);

  return (
    <GameBackdrop>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <Pressable
              onPress={() => {
                tapHaptic();
                setPlaying(false);
                router.back();
              }}
              style={styles.backBtn}
              hitSlop={8}
            >
              <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
            </Pressable>
            <View style={styles.titleWrap}>
              <Text style={styles.title}>MATCH REPLAY</Text>
              {match && (
                <Text style={styles.subtitle}>
                  {match.gameMode === 'bot'
                    ? `VS BOT${match.botDifficulty ? ` • ${match.botDifficulty.toUpperCase()}` : ''}`
                    : match.gameMode === 'quickplay'
                    ? 'QUICK PLAY'
                    : `ROOM ${match.roomCode}`}{' '}
                  • {formatDuration(match.durationSeconds)}
                </Text>
              )}
            </View>
            <View style={{ width: 40 }} />
          </View>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={COLORS.gold} />
            </View>
          ) : error || !match ? (
            <View style={styles.center}>
              <Ionicons name="alert-circle" size={40} color={COLORS.coral} />
              <Text style={styles.errorText}>{error ?? 'Match unavailable.'}</Text>
              <ArcadeButton label="Go Back" variant="slate" size="md" onPress={() => router.back()} />
            </View>
          ) : !hasBoards ? (
            <View style={styles.center}>
              <Ionicons name="film-outline" size={44} color={COLORS.textMuted} />
              <Text style={styles.errorText}>
                Replay data is not available for this older match.
              </Text>
              <ArcadeButton label="Go Back" variant="slate" size="md" onPress={() => router.back()} />
            </View>
          ) : (
            <>
              {/* Current Step Ball Card */}
              <View style={[styles.stepCard, SHADOWS.panel]}>
                <View style={styles.stepInfo}>
                  <Text style={styles.stepLabel}>
                    {step === 0
                      ? 'MATCH START'
                      : atEnd
                      ? match.resultType === 'forfeit'
                        ? 'ENDED BY FORFEIT'
                        : 'FINAL MOVE'
                      : `MOVE ${step} OF ${totalMoves}`}
                  </Text>
                  <Text style={styles.stepDesc}>
                    {step === 0
                      ? 'Press Play or Next to step through every call'
                      : atEnd
                      ? `${match.winnerName} won this match!`
                      : `Number #${lastNumber} crossed on both boards`}
                  </Text>
                </View>
                <BingoBall number={lastNumber} size={56} />
              </View>

              {/* Both Players' Boards Side-by-Side */}
              <View style={styles.boardsRow}>
                {[
                  {
                    id: match.player1Id,
                    name: match.player1Name,
                    color: match.player1AvatarColor,
                    board: match.player1Board!,
                    lines: p1Lines,
                    bingoCount: p1BingoCount,
                    isWinner: atEnd && match.winnerId === match.player1Id,
                  },
                  {
                    id: match.player2Id,
                    name: match.player2Name,
                    color: match.player2AvatarColor,
                    board: match.player2Board!,
                    lines: p2Lines,
                    bingoCount: p2BingoCount,
                    isWinner: atEnd && match.winnerId === match.player2Id,
                  },
                ].map((player) => (
                  <View
                    key={player.id}
                    style={[
                      styles.boardCard,
                      player.isWinner && styles.boardCardWinner,
                    ]}
                  >
                    <View style={styles.ownerRow}>
                      <AvatarBadge
                        name={player.name}
                        color={player.color}
                        size={28}
                        isWinner={player.isWinner}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.ownerName} numberOfLines={1}>
                          {player.name}
                        </Text>
                        <Text style={styles.ownerScore}>
                          {player.bingoCount}/5 BINGO
                        </Text>
                      </View>
                    </View>

                    <BingoHeader
                      bingoCount={player.bingoCount}
                      showPrivacyNote={false}
                      compact
                    />

                    <BingoGrid
                      board={player.board}
                      calledNumbers={calledSlice}
                      completedLines={player.lines}
                      lastNumber={lastNumber}
                      interactive={false}
                      compact
                    />
                  </View>
                ))}
              </View>

              {/* Playback Controls */}
              <View style={[styles.controlsCard, SHADOWS.panel]}>
                <View style={styles.controlsRow}>
                  <Pressable
                    onPress={() => jumpTo(0)}
                    disabled={step === 0}
                    style={[styles.ctrlBtn, step === 0 && styles.ctrlDisabled]}
                  >
                    <Ionicons name="play-skip-back" size={18} color={COLORS.textPrimary} />
                  </Pressable>
                  <Pressable
                    onPress={() => jumpTo(step - 1)}
                    disabled={step === 0}
                    style={[styles.ctrlBtn, step === 0 && styles.ctrlDisabled]}
                  >
                    <Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />
                  </Pressable>

                  <ArcadeButton
                    label={playing ? 'Pause' : atEnd ? 'Replay' : 'Play'}
                    variant={playing ? 'amber' : 'emerald'}
                    size="sm"
                    icon={
                      <Ionicons
                        name={playing ? 'pause' : atEnd ? 'refresh' : 'play'}
                        size={17}
                        color="#FFFFFF"
                      />
                    }
                    onPress={togglePlay}
                    style={{ flex: 1 }}
                  />

                  <Pressable
                    onPress={() => jumpTo(step + 1)}
                    disabled={step >= totalMoves}
                    style={[styles.ctrlBtn, step >= totalMoves && styles.ctrlDisabled]}
                  >
                    <Ionicons name="chevron-forward" size={20} color={COLORS.textPrimary} />
                  </Pressable>
                  <Pressable
                    onPress={() => jumpTo(totalMoves)}
                    disabled={step >= totalMoves}
                    style={[styles.ctrlBtn, step >= totalMoves && styles.ctrlDisabled]}
                  >
                    <Ionicons name="play-skip-forward" size={18} color={COLORS.textPrimary} />
                  </Pressable>
                </View>

                {/* Timeline Scrubber Pills */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.timeline}
                >
                  {match.calledNumbers.map((num, idx) => {
                    const moveNum = idx + 1;
                    const isCurrent = moveNum === step;
                    const isPast = moveNum < step;
                    return (
                      <Pressable
                        key={`mv-${idx}-${num}`}
                        onPress={() => jumpTo(moveNum)}
                        style={[
                          styles.moveChip,
                          isPast && styles.moveChipPast,
                          isCurrent && styles.moveChipCurrent,
                        ]}
                      >
                        <Text
                          style={[
                            styles.moveChipText,
                            isCurrent && { color: '#FFFFFF' },
                          ]}
                        >
                          {num}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    maxWidth: 520,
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
    letterSpacing: 1.4,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '700',
    marginTop: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 14,
  },
  errorText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.panel,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 12,
  },
  stepInfo: {
    flex: 1,
    gap: 3,
  },
  stepLabel: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  stepDesc: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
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
  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ownerName: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  ownerScore: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: '800',
  },
  controlsCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    gap: 12,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ctrlBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.panelInset,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlDisabled: {
    opacity: 0.35,
  },
  timeline: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  moveChip: {
    minWidth: 32,
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 6,
    backgroundColor: COLORS.panelInset,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moveChipPast: {
    backgroundColor: 'rgba(16, 185, 129, 0.28)',
    borderColor: COLORS.emerald,
  },
  moveChipCurrent: {
    backgroundColor: COLORS.coral,
    borderColor: '#FFFFFF',
  },
  moveChipText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '900',
  },
});
