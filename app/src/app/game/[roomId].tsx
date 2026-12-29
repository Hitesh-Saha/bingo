import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { EmoteId, QuickChatId, formatDuration } from '@bingo/contracts';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { GameBackdrop } from '@/components/ui/GameBackdrop';
import { MuteButton } from '@/components/ui/MuteButton';
import { QuickChatStrip } from '@/components/ui/QuickChatBar';
import { BingoBall } from '@/components/game/BingoBall';
import { BingoGrid } from '@/components/game/BingoGrid';
import { BingoHeader } from '@/components/game/BingoHeader';
import { CoinFlipOverlay } from '@/components/game/CoinFlipOverlay';
import { ConfettiBurst } from '@/components/game/ConfettiBurst';
import { EmoteBar, FloatingEmotesOverlay } from '@/components/game/FloatingEmotes';
import { ShotClockBar } from '@/components/game/ShotClockBar';
import { useElapsedTimer } from '@/hooks/useElapsedTimer';
import { socketApi } from '@/services/socket';
import { useGameStore } from '@/store/useGameStore';
import { COLORS, SHADOWS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';

export default function GameScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ roomId: string }>();
  const roomId = (params.roomId ?? '').toUpperCase();

  const playerId = useGameStore((s) => s.playerId);
  const activeGame = useGameStore((s) => s.activeGame);
  const pendingFinish = useGameStore((s) => s.pendingFinish);
  const setFinishedGame = useGameStore((s) => s.setFinishedGame);
  const opponentDisconnected = useGameStore((s) => s.opponentDisconnected);
  const opponentForfeitDeadlineAt = useGameStore((s) => s.opponentForfeitDeadlineAt);
  const showCoinFlip = useGameStore((s) => s.showCoinFlip);
  const dismissCoinFlip = useGameStore((s) => s.dismissCoinFlip);
  const lineBanner = useGameStore((s) => s.lineBanner);
  const clearLineBanner = useGameStore((s) => s.clearLineBanner);
  const emotes = useGameStore((s) => s.emotes);
  const removeEmote = useGameStore((s) => s.removeEmote);
  const floatingChats = useGameStore((s) => s.floatingChats);
  const removeFloatingChat = useGameStore((s) => s.removeFloatingChat);
  const resetSession = useGameStore((s) => s.resetSession);
  const showToast = useGameStore((s) => s.showToast);

  const elapsedSeconds = useElapsedTimer(activeGame?.startedAt);
  const [submitting, setSubmitting] = useState(false);
  const [reactionTab, setReactionTab] = useState<'emotes' | 'chat'>('emotes');
  const [forfeitSecsLeft, setForfeitSecsLeft] = useState<number | null>(null);
  const [disconnectDismissed, setDisconnectDismissed] = useState(false);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!opponentDisconnected) {
      setDisconnectDismissed(false);
    }
    if (!opponentDisconnected || !opponentForfeitDeadlineAt) {
      setForfeitSecsLeft(null);
      return;
    }
    const deadlineMs = new Date(opponentForfeitDeadlineAt).getTime();
    const tick = () => {
      setForfeitSecsLeft(Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)));
    };
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [opponentDisconnected, opponentForfeitDeadlineAt]);

  const pulseAnim = useRef(new Animated.Value(0)).current;
  const bannerAnim = useRef(new Animated.Value(0)).current;

  const isMyTurn = !pendingFinish && activeGame?.currentTurnPlayerId === playerId;
  const iWonPending = pendingFinish ? pendingFinish.winnerId === playerId : false;

  const handleSkipToResults = () => {
    if (!pendingFinish) return;
    tapHaptic();
    const targetRoomId = pendingFinish.roomId;
    setFinishedGame(pendingFinish);
    router.replace(`/result/${targetRoomId}`);
  };
  useEffect(() => {
    if (!isMyTurn) {
      pulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isMyTurn, pulseAnim]);

  useEffect(() => {
    if (!lineBanner) return;
    bannerAnim.setValue(0);
    Animated.spring(bannerAnim, {
      toValue: 1,
      speed: 22,
      bounciness: 14,
      useNativeDriver: true,
    }).start();

    const timer = setTimeout(() => {
      Animated.timing(bannerAnim, {
        toValue: 0,
        duration: 240,
        useNativeDriver: true,
      }).start(() => clearLineBanner());
    }, 1700);
    return () => clearTimeout(timer);
  }, [lineBanner, bannerAnim, clearLineBanner]);

  const opponent = useMemo(
    () => activeGame?.players.find((p) => p.id !== playerId) ?? null,
    [activeGame?.players, playerId]
  );

  const starter = useMemo(
    () => activeGame?.players.find((p) => p.id === activeGame.firstTurnPlayerId) ?? null,
    [activeGame?.players, activeGame?.firstTurnPlayerId]
  );

  const lastCallerName = useMemo(() => {
    if (!activeGame?.lastCalledByPlayerId) return null;
    if (activeGame.lastCalledByPlayerId === playerId) return 'You';
    return opponent?.name ?? 'Opponent';
  }, [activeGame?.lastCalledByPlayerId, playerId, opponent?.name]);

  const handleSelectNumber = async (num: number) => {
    if (!activeGame || !isMyTurn || submitting) return;
    setSubmitting(true);
    try {
      const res = await socketApi.selectNumber({
        roomId: activeGame.roomId,
        playerId,
        number: num,
      });
      if (!res.ok) {
        errorHaptic();
        showToast({ variant: 'error', message: res.error.message });
      }
    } catch (err) {
      errorHaptic();
      showToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Move failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendEmote = async (emoteId: EmoteId) => {
    if (!activeGame) return;
    try {
      await socketApi.sendEmote({ roomId: activeGame.roomId, playerId, emoteId });
    } catch {
      // ignore rate limit or transient errors
    }
  };

  const handleSendChat = async (chatId: QuickChatId) => {
    if (!activeGame) return;
    try {
      await socketApi.sendQuickChat({ roomId: activeGame.roomId, playerId, chatId });
    } catch {
      // ignore rate limit or transient errors
    }
  };

  const handleForfeitAndLeave = async () => {
    setLeaving(true);
    try {
      await socketApi.leaveRoom({ roomId, playerId });
    } catch {
      // ignore
    } finally {
      setLeaving(false);
      setLeaveModalOpen(false);
      resetSession();
      router.replace('/');
    }
  };

  if (!activeGame) {
    return (
      <GameBackdrop>
        <SafeAreaView style={styles.center}>
          <Text style={styles.loadingText}>Loading match...</Text>
        </SafeAreaView>
      </GameBackdrop>
    );
  }

  const recentCalls = [...activeGame.calledNumbers].slice(-7).reverse();

  return (
    <GameBackdrop>
      <SafeAreaView style={styles.safe}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Top HUD Bar */}
          <View style={styles.topHud}>
            <Pressable
              onPress={() => {
                tapHaptic();
                setLeaveModalOpen(true);
              }}
              style={styles.iconBtn}
              hitSlop={8}
            >
              <Ionicons name="exit-outline" size={20} color={COLORS.textSecondary} />
            </Pressable>

            <View style={styles.timerPill}>
              <Ionicons name="stopwatch" size={14} color={COLORS.gold} />
              <Text style={styles.timerText}>{formatDuration(elapsedSeconds)}</Text>
            </View>

            <MuteButton />

            {opponent && (
              <View style={styles.opponentPill}>
                <AvatarBadge
                  name={opponent.name}
                  color={opponent.avatarColor}
                  icon={opponent.avatarIcon}
                  size={24}
                  connected={!opponentDisconnected}
                  showStatus
                />
                <View>
                  <Text style={styles.opponentName} numberOfLines={1}>
                    {opponent.name}
                  </Text>
                  <View style={styles.secretRow}>
                    <Ionicons
                      name={opponent.isBot ? 'hardware-chip' : 'lock-closed'}
                      size={9}
                      color={opponent.isBot ? COLORS.gold : COLORS.textMuted}
                    />
                    <Text
                      style={[
                        styles.secretText,
                        opponent.isBot && { color: COLORS.gold },
                      ]}
                    >
                      {opponent.isBot ? 'BOT • ??/5' : '??/5'}
                    </Text>
                  </View>
                </View>
              </View>
            )}
          </View>

          {opponentDisconnected && !disconnectDismissed && (
            <View style={styles.disconnectBanner}>
              <Ionicons name="cloud-offline" size={15} color="#FFFFFF" />
              <Text style={styles.disconnectText}>
                {opponent?.name ?? 'Opponent'} disconnected
                {forfeitSecsLeft !== null
                  ? ` — auto-win in ${forfeitSecsLeft}s...`
                  : ' — waiting to reconnect...'}
              </Text>
              <Pressable
                onPress={() => {
                  tapHaptic();
                  setDisconnectDismissed(true);
                }}
                hitSlop={8}
                accessibilityLabel="Dismiss disconnect banner"
              >
                <Ionicons name="close" size={16} color="#FFFFFF" />
              </Pressable>
            </View>
          )}

          {/* Turn Banner + Timer + Last Called Bingo Ball */}
          <View
            style={[
              styles.statusCard,
              SHADOWS.panel,
              isMyTurn && styles.statusCardActive,
              pendingFinish && (iWonPending ? styles.statusCardWin : styles.statusCardLose),
            ]}
          >
            <View style={styles.statusTopRow}>
              <View style={styles.turnInfo}>
                <View style={styles.turnHeaderRow}>
                  {pendingFinish ? (
                    <Ionicons
                      name={iWonPending ? 'trophy' : 'flag'}
                      size={16}
                      color={iWonPending ? COLORS.gold : COLORS.coral}
                    />
                  ) : (
                    <Animated.View
                      style={[
                        styles.turnDot,
                        {
                          backgroundColor: isMyTurn ? COLORS.emeraldBright : COLORS.amber,
                          transform: [
                            {
                              scale: pulseAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [1, 1.4],
                              }),
                            },
                          ],
                        },
                      ]}
                    />
                  )}
                  <Text
                    style={[
                      styles.turnLabel,
                      {
                        color: pendingFinish
                          ? iWonPending
                            ? COLORS.gold
                            : COLORS.coral
                          : isMyTurn
                          ? COLORS.emeraldBright
                          : COLORS.amber,
                      },
                    ]}
                  >
                    {pendingFinish
                      ? iWonPending
                        ? 'BINGO! YOU WIN!'
                        : `${pendingFinish.winnerName} WON!`
                      : isMyTurn
                      ? 'YOUR TURN!'
                      : `${opponent?.name ?? 'OPPONENT'}'S TURN`}
                  </Text>
                </View>
                <Text style={styles.turnHint}>
                  {pendingFinish
                    ? pendingFinish.simultaneousBingo
                      ? 'Double BINGO tie-break — caller took the win!'
                      : iWonPending
                      ? 'Final strike complete! Revealing boards...'
                      : `${pendingFinish.winnerName} completed B-I-N-G-O first!`
                    : isMyTurn
                    ? 'Tap any uncrossed number on your board'
                    : lastCallerName
                    ? `Last pick: #${activeGame.lastNumber} by ${lastCallerName}`
                    : 'Waiting for the opening call...'}
                </Text>
              </View>

              <View style={styles.ballWrap}>
                <BingoBall number={activeGame.lastNumber} size={54} />
                <Text style={styles.ballCaption}>
                  {pendingFinish
                    ? 'WINNING BALL'
                    : activeGame.lastNumber
                    ? 'LAST BALL'
                    : 'MOVE 0'}
                </Text>
              </View>
            </View>

            {!pendingFinish && (
              <ShotClockBar
                turnDeadlineAt={activeGame.turnDeadlineAt}
                turnDurationSeconds={activeGame.turnDurationSeconds}
                isMyTurn={isMyTurn}
              />
            )}
          </View>

          {/* Private B-I-N-G-O Header Cells */}
          <BingoHeader bingoCount={activeGame.myBingoCount} showPrivacyNote={!pendingFinish} />

          {/* Interactive 5x5 Board */}
          <BingoGrid
            board={activeGame.myBoard}
            calledNumbers={activeGame.calledNumbers}
            completedLines={activeGame.myCompletedLines}
            lastNumber={activeGame.lastNumber}
            interactive={isMyTurn && !submitting && !pendingFinish}
            onSelectNumber={(num) => void handleSelectNumber(num)}
          />

          {pendingFinish ? (
            <View
              style={[
                styles.finishBanner,
                iWonPending ? styles.finishBannerWin : styles.finishBannerLose,
              ]}
            >
              <View style={styles.finishBannerTextWrap}>
                <Text
                  style={[
                    styles.finishBannerTitle,
                    { color: iWonPending ? COLORS.gold : '#FFFFFF' },
                  ]}
                >
                  {iWonPending ? 'VICTORY! YOU WON!' : `${pendingFinish.winnerName} WINS!`}
                </Text>
                <Text style={styles.finishBannerSub}>
                  Opening final board reveal...
                </Text>
              </View>
              <Pressable
                onPress={handleSkipToResults}
                style={({ pressed }) => [
                  styles.skipResultBtn,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={styles.skipResultBtnText}>Results</Text>
                <Ionicons name="arrow-forward" size={14} color={COLORS.bgDeep} />
              </Pressable>
            </View>
          ) : (
            /* Quick Emotes & Quick Chat Bar */
          <View style={styles.reactionSection}>
            <View style={styles.reactionTabs}>
              <Pressable
                onPress={() => {
                  tapHaptic();
                  setReactionTab('emotes');
                }}
                style={[
                  styles.reactionTab,
                  reactionTab === 'emotes' && styles.reactionTabActive,
                ]}
              >
                <Ionicons
                  name="happy"
                  size={13}
                  color={reactionTab === 'emotes' ? COLORS.bgDeep : COLORS.textSecondary}
                />
                <Text
                  style={[
                    styles.reactionTabText,
                    reactionTab === 'emotes' && styles.reactionTabTextActive,
                  ]}
                >
                  EMOTES
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  tapHaptic();
                  setReactionTab('chat');
                }}
                style={[
                  styles.reactionTab,
                  reactionTab === 'chat' && styles.reactionTabActive,
                ]}
              >
                <Ionicons
                  name="chatbubbles"
                  size={13}
                  color={reactionTab === 'chat' ? COLORS.bgDeep : COLORS.textSecondary}
                />
                <Text
                  style={[
                    styles.reactionTabText,
                    reactionTab === 'chat' && styles.reactionTabTextActive,
                  ]}
                >
                  QUICK CHAT
                </Text>
              </Pressable>
            </View>

            {reactionTab === 'emotes' ? (
              <EmoteBar onSendEmote={(id) => void handleSendEmote(id)} />
            ) : (
              <QuickChatStrip onSendChat={(id) => void handleSendChat(id)} compact />
            )}
          </View>
          )}

          {/* Recent Calls Strip */}
          <View style={styles.recentWrap}>
            <Text style={styles.recentLabel}>CALLED ({activeGame.totalMoves}/25)</Text>
            <View style={styles.recentChips}>
              {recentCalls.length === 0 ? (
                <Text style={styles.recentEmpty}>No numbers called yet</Text>
              ) : (
                recentCalls.map((n, idx) => (
                  <View
                    key={`call-${n}`}
                    style={[styles.callChip, idx === 0 && styles.callChipLatest]}
                  >
                    <Text
                      style={[
                        styles.callChipText,
                        idx === 0 && styles.callChipTextLatest,
                      ]}
                    >
                      {n}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </View>
        </ScrollView>

        {/* Floating Real-Time Emotes & Quick Chat Bubbles */}
        <FloatingEmotesOverlay
          emotes={emotes}
          chats={floatingChats}
          myPlayerId={playerId}
          onDismiss={removeEmote}
          onDismissChat={removeFloatingChat}
        />

        {/* Confetti burst for completed lines or final victory */}
        {pendingFinish && iWonPending ? (
          <ConfettiBurst triggerKey={`win-${pendingFinish.matchId}`} count={44} />
        ) : (
          lineBanner && <ConfettiBurst triggerKey={lineBanner.id} count={22} />
        )}

        {/* Coin Flip Intro Overlay */}
        <CoinFlipOverlay
          visible={showCoinFlip}
          starterName={starter?.name ?? 'Player'}
          isMe={activeGame.firstTurnPlayerId === playerId}
          onFinish={dismissCoinFlip}
        />

        {/* Leave / Forfeit Warning Modal */}
        <Modal
          visible={leaveModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => {
            if (!leaving) setLeaveModalOpen(false);
          }}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.leaveCard, SHADOWS.panel]}>
              <View style={styles.warningIconRing}>
                <Ionicons name="warning" size={34} color={COLORS.coral} />
              </View>
              <Text style={styles.leaveTitle}>LEAVE MATCH?</Text>
              <Text style={styles.leaveBody}>
                If you leave now,{' '}
                <Text style={styles.leaveOpponent}>
                  {opponent?.name ?? 'your opponent'}
                </Text>{' '}
                will automatically win this game by forfeit.
              </Text>
              <View style={styles.leaveActions}>
                <ArcadeButton
                  label="Keep Playing"
                  variant="emerald"
                  size="md"
                  disabled={leaving}
                  onPress={() => setLeaveModalOpen(false)}
                />
                <ArcadeButton
                  label="Leave & Forfeit"
                  variant="coral"
                  size="md"
                  loading={leaving}
                  icon={<Ionicons name="exit-outline" size={18} color="#FFFFFF" />}
                  onPress={() => void handleForfeitAndLeave()}
                />
              </View>
            </View>
          </View>
        </Modal>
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
  },
  loadingText: {
    color: COLORS.textSecondary,
    fontSize: 16,
    fontWeight: '700',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
    gap: 10,
  },
  topHud: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  timerText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  opponentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    paddingLeft: 5,
    paddingRight: 10,
    paddingVertical: 5,
    borderRadius: 999,
    maxWidth: 132,
  },
  opponentName: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '800',
    maxWidth: 72,
  },
  secretRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  secretText: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontWeight: '800',
  },
  disconnectBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.coral,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  disconnectText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  statusCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 8,
  },
  statusCardActive: {
    borderColor: COLORS.emeraldBright,
  },
  statusCardWin: {
    borderColor: COLORS.gold,
  },
  statusCardLose: {
    borderColor: COLORS.coral,
  },
  finishBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 2,
    gap: 10,
  },
  finishBannerWin: {
    backgroundColor: 'rgba(255, 212, 59, 0.16)',
    borderColor: COLORS.gold,
  },
  finishBannerLose: {
    backgroundColor: 'rgba(255, 90, 95, 0.18)',
    borderColor: COLORS.coral,
  },
  finishBannerTextWrap: {
    flex: 1,
    gap: 2,
  },
  finishBannerTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  finishBannerSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  skipResultBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  skipResultBtnText: {
    color: COLORS.bgDeep,
    fontSize: 12,
    fontWeight: '900',
  },
  statusTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  turnInfo: {
    flex: 1,
    gap: 3,
  },
  turnHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  turnDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  turnLabel: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  turnHint: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  ballWrap: {
    alignItems: 'center',
    gap: 2,
  },
  ballCaption: {
    color: COLORS.textMuted,
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  autoPickBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    alignSelf: 'center',
  },
  autoPickText: {
    color: '#1C1440',
    fontSize: 11.5,
    fontWeight: '900',
  },
  errPill: {
    backgroundColor: 'rgba(255, 90, 95, 0.2)',
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 12,
    alignSelf: 'center',
  },
  errText: {
    color: '#FFC9C9',
    fontSize: 12,
    fontWeight: '700',
  },
  recentWrap: {
    backgroundColor: 'rgba(22, 16, 51, 0.72)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    gap: 6,
  },
  reactionSection: {
    gap: 7,
  },
  reactionTabs: {
    flexDirection: 'row',
    gap: 6,
  },
  reactionTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
  },
  reactionTabActive: {
    backgroundColor: COLORS.gold,
    borderColor: COLORS.gold,
  },
  reactionTabText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  reactionTabTextActive: {
    color: COLORS.bgDeep,
  },
  recentLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  recentChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  recentEmpty: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontStyle: 'italic',
  },
  callChip: {
    minWidth: 30,
    height: 30,
    borderRadius: 15,
    paddingHorizontal: 6,
    backgroundColor: COLORS.panelLight,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callChipLatest: {
    backgroundColor: COLORS.coral,
    borderColor: '#FFFFFF',
  },
  callChipText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '900',
  },
  callChipTextLatest: {
    color: '#FFFFFF',
  },
  lineToast: {
    position: 'absolute',
    top: 86,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  lineToastTitle: {
    color: '#1C1440',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  lineToastSub: {
    color: '#4A2B00',
    fontSize: 11,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 6, 26, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  leaveCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.panel,
    borderRadius: 26,
    padding: 24,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.coral,
    gap: 12,
  },
  warningIconRing: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: 'rgba(255, 90, 95, 0.16)',
    borderWidth: 2,
    borderColor: COLORS.coral,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveTitle: {
    color: COLORS.textPrimary,
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: 1,
  },
  leaveBody: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  leaveOpponent: {
    color: COLORS.gold,
    fontWeight: '900',
  },
  leaveActions: {
    width: '100%',
    gap: 10,
    marginTop: 6,
  },
});
