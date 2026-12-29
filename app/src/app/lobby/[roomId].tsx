import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import {
  CellCoord,
  DEFAULT_TURN_DURATION_SECONDS,
  QuickChatId,
  TURN_DURATION_OPTIONS,
  TurnDurationSeconds,
} from '@bingo/contracts';
import { DraftBoardModal } from '@/components/lobby/DraftBoardModal';
import { QrInviteModal } from '@/components/lobby/QrInviteModal';
import { BoardThemeChipButton, BoardThemeModal } from '@/components/settings/BoardThemeModal';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { GameBackdrop } from '@/components/ui/GameBackdrop';
import { MuteButton } from '@/components/ui/MuteButton';
import { LobbyQuickChat } from '@/components/ui/QuickChatBar';
import { socketApi } from '@/services/socket';
import { useGameStore } from '@/store/useGameStore';
import { COLORS, SHADOWS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';

export default function LobbyScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ roomId: string }>();
  const roomId = (params.roomId ?? '').toUpperCase();

  const hydrated = useGameStore((s) => s.hydrated);
  const playerId = useGameStore((s) => s.playerId);
  const playerName = useGameStore((s) => s.playerName);
  const avatarColor = useGameStore((s) => s.avatarColor);
  const avatarIcon = useGameStore((s) => s.avatarIcon);
  const room = useGameStore((s) => s.room);
  const draftBoard = useGameStore((s) => s.draftBoard);
  const chatMessages = useGameStore((s) => s.chatMessages);
  const setRoom = useGameStore((s) => s.setRoom);
  const setDraftBoard = useGameStore((s) => s.setDraftBoard);
  const setActiveGame = useGameStore((s) => s.setActiveGame);
  const setFinishedGame = useGameStore((s) => s.setFinishedGame);
  const resetSession = useGameStore((s) => s.resetSession);
  const showToast = useGameStore((s) => s.showToast);

  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [arrangeOpen, setArrangeOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [autoJoinTried, setAutoJoinTried] = useState(false);

  // Support deep links (bingo://lobby/ABC123) by auto-joining if not already in the room
  useEffect(() => {
    if (!hydrated || autoJoinTried || !roomId || !playerId) return;
    if (room?.roomId === roomId) return;
    if (!/^[A-Z2-9]{6}$/.test(roomId)) return;

    setAutoJoinTried(true);
    const displayName = playerName.trim() || `Player${playerId.slice(-4).toUpperCase()}`;
    void socketApi
      .joinRoom({ roomId, playerId, playerName: displayName, avatarColor, avatarIcon })
      .then((res) => {
        if (!res.ok) {
          showToast({ variant: 'error', message: res.error.message });
          return;
        }
        setRoom(res.room);
        setDraftBoard(res.draftBoard);
        if (res.activeGame) {
          setActiveGame(res.activeGame, false);
          router.replace(`/game/${res.room.roomId}`);
        } else if (res.finishedGame) {
          setFinishedGame(res.finishedGame);
          router.replace(`/result/${res.room.roomId}`);
        }
      })
      .catch((err) => {
        showToast({
          variant: 'error',
          message: err instanceof Error ? err.message : 'Unable to join room.',
        });
      });
  }, [
    hydrated,
    autoJoinTried,
    roomId,
    playerId,
    playerName,
    avatarColor,
    avatarIcon,
    room?.roomId,
    router,
    setRoom,
    setDraftBoard,
    setActiveGame,
    setFinishedGame,
  ]);

  const players = room?.players ?? [];
  const host = players.find((p) => p.isHost) ?? players[0];
  const guest = players.find((p) => !p.isHost);
  const me = players.find((p) => p.id === playerId);
  const isHost = room?.hostId === playerId;
  const ready = players.length === 2;
  const turnDuration = room?.turnDurationSeconds ?? DEFAULT_TURN_DURATION_SECONDS;

  const handleCopy = async () => {
    tapHaptic();
    await Clipboard.setStringAsync(roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    tapHaptic();
    try {
      await Share.share({
        message: `Join my BINGO Duel! Room code: ${roomId}\nTap to join: bingo://lobby/${roomId}`,
      });
    } catch {
      // dismissed
    }
  };

  const handleTurnDurationChange = async (seconds: TurnDurationSeconds) => {
    if (!isHost || !roomId || !playerId) return;
    tapHaptic();
    await socketApi.setTurnTimer({ roomId, playerId, turnDurationSeconds: seconds });
  };

  const handleReshuffle = async () => {
    if (!roomId || !playerId) return;
    const res = await socketApi.reshuffleBoard({ roomId, playerId });
    if (res.ok) setDraftBoard(res.draftBoard);
  };

  const handleSwapCells = async (from: CellCoord, to: CellCoord) => {
    if (!roomId || !playerId) return;
    const res = await socketApi.swapCells({ roomId, playerId, from, to });
    if (res.ok) setDraftBoard(res.draftBoard);
  };

  const handleToggleReady = async (nextReady: boolean) => {
    if (!roomId || !playerId) return;
    await socketApi.setReady({ roomId, playerId, ready: nextReady });
  };

  const handleStart = async () => {
    if (!roomId || !playerId) return;
    setStarting(true);
    try {
      const res = await socketApi.startGame({ roomId, playerId });
      if (!res.ok) {
        errorHaptic();
        showToast({ variant: 'error', message: res.error.message });
      }
    } catch (err) {
      errorHaptic();
      showToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Failed to start game.',
      });
    } finally {
      setStarting(false);
    }
  };

  const handleSendChat = async (chatId: QuickChatId) => {
    if (!roomId || !playerId) return;
    try {
      await socketApi.sendQuickChat({ roomId, playerId, chatId });
    } catch {
      // ignore rate limit or transient errors
    }
  };

  const handleLeave = async () => {
    tapHaptic();
    try {
      if (roomId && playerId) {
        await socketApi.leaveRoom({ roomId, playerId });
      }
    } catch {
      // ignore
    }
    resetSession();
    router.replace('/');
  };

  return (
    <GameBackdrop>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.container}>
          {/* Top Bar */}
          <View style={styles.topBar}>
            <Pressable onPress={() => void handleLeave()} style={styles.backBtn} hitSlop={8}>
              <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
            </Pressable>
            <Text style={styles.headerTitle}>GAME LOBBY</Text>
            <MuteButton />
          </View>

          {/* Shareable Room Ticket + QR */}
          <View style={[styles.ticketCard, SHADOWS.panel]}>
            <Text style={styles.ticketLabel}>SHARE ROOM CODE OR QR</Text>
            <Text style={styles.roomCode}>{roomId}</Text>
            <View style={styles.ticketButtons}>
              <ArcadeButton
                label={copied ? 'Copied!' : 'Copy'}
                variant={copied ? 'emerald' : 'blue'}
                size="sm"
                icon={<Ionicons name={copied ? 'checkmark-circle' : 'copy'} size={15} color="#FFFFFF" />}
                onPress={() => void handleCopy()}
                style={{ flex: 1 }}
              />
              <ArcadeButton
                label="QR"
                variant="purple"
                size="sm"
                icon={<Ionicons name="qr-code" size={15} color="#FFFFFF" />}
                onPress={() => setQrOpen(true)}
                style={{ flex: 0.8 }}
              />
              <ArcadeButton
                label="Share"
                variant="amber"
                size="sm"
                icon={<Ionicons name="share-social" size={15} color="#FFFFFF" />}
                onPress={() => void handleShare()}
                style={{ flex: 1 }}
              />
            </View>
          </View>

          {/* VS Player Slots */}
          <View style={[styles.arenaCard, SHADOWS.panel]}>
            <View style={styles.slot}>
              {host ? (
                <>
                  <AvatarBadge
                    name={host.name}
                    color={host.avatarColor}
                    icon={host.avatarIcon}
                    size={62}
                    isHost
                    connected={host.connected}
                    showStatus
                  />
                  <Text style={styles.slotName} numberOfLines={1}>
                    {host.name}
                  </Text>
                  <View style={[styles.rolePill, host.boardReady && styles.readyPill]}>
                    <Text style={[styles.roleText, host.boardReady && { color: COLORS.emeraldBright }]}>
                      {host.boardReady ? 'BOARD LOCKED ✓' : host.id === playerId ? 'HOST • YOU' : 'HOST'}
                    </Text>
                  </View>
                </>
              ) : null}
            </View>

            <View style={styles.vsCircle}>
              <Text style={styles.vsText}>VS</Text>
            </View>

            <View style={styles.slot}>
              {guest ? (
                <>
                  <AvatarBadge
                    name={guest.name}
                    color={guest.avatarColor}
                    icon={guest.avatarIcon}
                    size={62}
                    connected={guest.connected}
                    showStatus
                  />
                  <Text style={styles.slotName} numberOfLines={1}>
                    {guest.name}
                  </Text>
                  <View style={[styles.rolePill, styles.readyPill]}>
                    <Text style={[styles.roleText, { color: COLORS.emeraldBright }]}>
                      {guest.boardReady ? 'BOARD LOCKED ✓' : guest.id === playerId ? 'READY • YOU' : 'JOINED'}
                    </Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.emptyAvatar}>
                    <Ionicons name="person-add" size={24} color={COLORS.textMuted} />
                  </View>
                  <Text style={styles.waitingName}>Waiting...</Text>
                  <Text style={styles.waitingSub}>Share code or QR</Text>
                </>
              )}
            </View>
          </View>

          {/* Match Settings: Timer + Custom Board */}
          <View style={[styles.settingsCard, SHADOWS.panel]}>
            <View style={styles.settingRow}>
              <View style={styles.settingLabelWrap}>
                <Ionicons name="timer" size={17} color={COLORS.gold} />
                <Text style={styles.settingLabel}>TIMER</Text>
              </View>
              <View style={styles.timerOptions}>
                {TURN_DURATION_OPTIONS.map((sec) => {
                  const active = turnDuration === sec;
                  return (
                    <Pressable
                      key={sec}
                      disabled={!isHost}
                      onPress={() => void handleTurnDurationChange(sec)}
                      style={[
                        styles.timerPill,
                        active && styles.timerPillActive,
                        !isHost && { opacity: active ? 1 : 0.45 },
                      ]}
                    >
                      <Text style={[styles.timerPillText, active && styles.timerPillTextActive]}>
                        {sec}s
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <BoardThemeChipButton onPress={() => setThemeOpen(true)} />

            <ArcadeButton
              label={me?.boardReady ? 'Board Locked • Edit' : 'Arrange / Reshuffle Board'}
              variant={me?.boardReady ? 'blue' : 'purple'}
              size="md"
              disabled={!draftBoard}
              icon={<Ionicons name="grid" size={18} color="#FFFFFF" />}
              onPress={() => setArrangeOpen(true)}
            />
          </View>

          {/* Pre-Game Quick Banter Chat */}
          <LobbyQuickChat
            messages={chatMessages}
            myPlayerId={playerId}
            onSendChat={(id) => void handleSendChat(id)}
          />

          {/* Start Action */}
          <View style={styles.footer}>
            {isHost ? (
              <ArcadeButton
                label={ready ? 'Start Match!' : 'Waiting for Opponent...'}
                variant={ready ? 'emerald' : 'slate'}
                disabled={!ready}
                loading={starting}
                icon={<Ionicons name="play" size={22} color="#FFFFFF" />}
                onPress={() => void handleStart()}
              />
            ) : (
              <View style={styles.waitHostBanner}>
                <Ionicons name="hourglass" size={20} color={COLORS.gold} />
                <Text style={styles.waitHostText}>
                  Waiting for {host?.name ?? 'host'} to start the match...
                </Text>
              </View>
            )}
          </View>
        </ScrollView>

        <QrInviteModal visible={qrOpen} roomId={roomId} onClose={() => setQrOpen(false)} />

        <DraftBoardModal
          visible={arrangeOpen}
          board={draftBoard}
          isReady={Boolean(me?.boardReady)}
          onClose={() => setArrangeOpen(false)}
          onReshuffle={handleReshuffle}
          onSwapCells={handleSwapCells}
          onToggleReady={handleToggleReady}
        />

        <BoardThemeModal visible={themeOpen} onClose={() => setThemeOpen(false)} />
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
    justifyContent: 'space-between',
    gap: 14,
  },
  topBar: {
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
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  ticketCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 24,
    padding: 18,
    borderWidth: 2,
    borderColor: COLORS.gold,
    alignItems: 'center',
    gap: 10,
  },
  ticketLabel: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  roomCode: {
    color: COLORS.textPrimary,
    fontSize: 38,
    fontWeight: '900',
    letterSpacing: 7,
  },
  ticketButtons: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
    marginTop: 2,
  },
  arenaCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 24,
    paddingVertical: 18,
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  slot: {
    flex: 1,
    alignItems: 'center',
    gap: 7,
  },
  slotName: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '900',
  },
  rolePill: {
    backgroundColor: COLORS.goldSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  readyPill: {
    backgroundColor: 'rgba(18, 184, 134, 0.16)',
  },
  roleText: {
    color: COLORS.gold,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  vsCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.coral,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vsText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  emptyAvatar: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: COLORS.panelBorder,
    backgroundColor: COLORS.panelInset,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waitingName: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: '800',
  },
  waitingSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  settingsCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    gap: 12,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  settingLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  settingLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  timerOptions: {
    flexDirection: 'row',
    gap: 6,
  },
  timerPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.panelInset,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
  },
  timerPillActive: {
    backgroundColor: COLORS.gold,
    borderColor: '#FFFFFF',
  },
  timerPillText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '900',
  },
  timerPillTextActive: {
    color: '#1C1440',
  },
  errText: {
    color: '#FF8787',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  footer: {
    marginBottom: 4,
  },
  waitHostBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.panel,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
  },
  waitHostText: {
    color: COLORS.gold,
    fontSize: 14,
    fontWeight: '800',
  },
});
