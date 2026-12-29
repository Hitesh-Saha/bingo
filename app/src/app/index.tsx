import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  BINGO_LETTERS,
  BotDifficulty,
  TurnDurationSeconds,
} from '@bingo/contracts';
import { AuthModal } from '@/components/auth/AuthModal';
import { BotSetupModal } from '@/components/home/BotSetupModal';
import { QuickPlayModal } from '@/components/home/QuickPlayModal';
import { QrScannerModal } from '@/components/lobby/QrScannerModal';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { GameBackdrop } from '@/components/ui/GameBackdrop';
import { RankBadge } from '@/components/ui/RankBadge';
import { socketApi } from '@/services/socket';
import { useGameStore } from '@/store/useGameStore';
import { BINGO_TILE_PALETTE, COLORS, SHADOWS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';

const TILE_TILTS = ['-8deg', '5deg', '-3deg', '6deg', '-6deg'];

export default function HomeScreen() {
  const router = useRouter();
  const hydrated = useGameStore((s) => s.hydrated);
  const authChoiceMade = useGameStore((s) => s.authChoiceMade);
  const playerId = useGameStore((s) => s.playerId);
  const authUser = useGameStore((s) => s.authUser);
  const isGuest = useGameStore((s) => s.isGuest);
  const continueAsGuest = useGameStore((s) => s.continueAsGuest);
  const storedName = useGameStore((s) => s.playerName);
  const storedColor = useGameStore((s) => s.avatarColor);
  const storedIcon = useGameStore((s) => s.avatarIcon);
  const eloRating = useGameStore((s) => s.eloRating);
  const socketConnected = useGameStore((s) => s.socketConnected);
  const setRoom = useGameStore((s) => s.setRoom);
  const setDraftBoard = useGameStore((s) => s.setDraftBoard);
  const setActiveGame = useGameStore((s) => s.setActiveGame);
  const setFinishedGame = useGameStore((s) => s.setFinishedGame);
  const matchmakingActive = useGameStore((s) => s.matchmakingActive);
  const setMatchmakingActive = useGameStore((s) => s.setMatchmakingActive);
  const matchFound = useGameStore((s) => s.matchFound);
  const setMatchFound = useGameStore((s) => s.setMatchFound);
  const showToast = useGameStore((s) => s.showToast);

  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [botModalOpen, setBotModalOpen] = useState(false);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [busyAction, setBusyAction] = useState<'create' | 'join' | 'bot' | 'queue' | null>(null);

  const notifyError = (message: string) => {
    errorHaptic();
    showToast({ variant: 'error', message });
  };

  const displayName =
    storedName.trim() ||
    authUser?.displayName ||
    authUser?.email.split('@')[0].slice(0, 20) ||
    (playerId ? `Player${playerId.slice(-4).toUpperCase()}` : 'Player');

  const resolvePlayName = (): string => displayName;

  const handleCreateRoom = async () => {
    if (!playerId) return;
    const validName = resolvePlayName();

    setBusyAction('create');
    try {
      const res = await socketApi.createRoom({
        playerId,
        playerName: validName,
        avatarColor: storedColor,
        avatarIcon: storedIcon,
      });
      if (!res.ok) {
        notifyError(res.error.message);
        return;
      }
      setRoom(res.room);
      setDraftBoard(res.draftBoard);
      router.push(`/lobby/${res.roomId}`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to create room.');
    } finally {
      setBusyAction(null);
    }
  };

  const joinByCode = async (rawCode: string) => {
    if (!playerId) return;
    const validName = resolvePlayName();

    const code = rawCode.trim().toUpperCase();
    if (!/^[A-Z2-9]{6}$/.test(code)) {
      notifyError('Enter a valid 6-character room code.');
      return;
    }

    setBusyAction('join');
    try {
      const res = await socketApi.joinRoom({
        roomId: code,
        playerId,
        playerName: validName,
        avatarColor: storedColor,
        avatarIcon: storedIcon,
      });
      if (!res.ok) {
        notifyError(res.error.message);
        return;
      }
      setJoinModalOpen(false);
      setRoomCodeInput('');
      setRoom(res.room);
      setDraftBoard(res.draftBoard);
      if (res.activeGame) {
        setActiveGame(res.activeGame, false);
        router.push(`/game/${res.room.roomId}`);
      } else if (res.finishedGame) {
        setFinishedGame(res.finishedGame);
        router.push(`/result/${res.room.roomId}`);
      } else {
        router.push(`/lobby/${res.room.roomId}`);
      }
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to join room.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickPlay = async () => {
    if (!playerId) return;
    const validName = resolvePlayName();

    setBusyAction('queue');
    try {
      const res = await socketApi.joinQueue({
        playerId,
        playerName: validName,
        avatarColor: storedColor,
        avatarIcon: storedIcon,
      });
      if (!res.ok) {
        notifyError(res.error.message);
        return;
      }
      if (res.status === 'searching') {
        setMatchmakingActive(true);
      }
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to enter matchmaking.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelQueue = async () => {
    const pendingMatch = matchFound;
    setMatchmakingActive(false);
    setMatchFound(null);
    if (!playerId) return;
    try {
      if (pendingMatch) {
        await socketApi.leaveRoom({ roomId: pendingMatch.roomId, playerId });
      } else {
        await socketApi.leaveQueue({ playerId });
      }
    } catch {
      // ignore
    }
  };

  const handleStartBotMatch = async (
    difficulty: BotDifficulty,
    turnDurationSeconds: TurnDurationSeconds
  ) => {
    if (!playerId) return;
    const validName = resolvePlayName();

    setBusyAction('bot');
    try {
      const res = await socketApi.createBotMatch({
        playerId,
        playerName: validName,
        avatarColor: storedColor,
        avatarIcon: storedIcon,
        difficulty,
        turnDurationSeconds,
      });
      if (!res.ok) {
        notifyError(res.error.message);
        return;
      }
      setBotModalOpen(false);
      setRoom(res.room);
      setDraftBoard(res.draftBoard);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to start bot match.');
    } finally {
      setBusyAction(null);
    }
  };

  const renderLogo = () => (
    <View style={styles.heroWrap}>
      <View style={styles.logoRow}>
        {BINGO_LETTERS.map((letter, idx) => {
          const palette = BINGO_TILE_PALETTE[letter];
          return (
            <View
              key={letter}
              style={[
                styles.logoTileOuter,
                { transform: [{ rotate: TILE_TILTS[idx] }] },
              ]}
            >
              <View style={[styles.logoTileLip, { backgroundColor: palette.lip }]} />
              <View style={[styles.logoTileFace, { backgroundColor: palette.bg }]}>
                <View style={styles.logoGloss} />
                <Text style={[styles.logoLetter, { color: palette.text }]}>
                  {letter}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
      <View style={styles.duelBadge}>
        <Ionicons name="sparkles" size={13} color={COLORS.gold} />
        <Text style={styles.duelText}>2-PLAYER REAL-TIME DUEL</Text>
      </View>
    </View>
  );

  // Hold the dark backdrop until persisted identity hydrates to prevent Home -> Welcome flash
  if (!hydrated) {
    return <GameBackdrop>{null}</GameBackdrop>;
  }

  // Initial Login / Play as Guest choice screen
  if (!authChoiceMade && !authUser) {
    return (
      <GameBackdrop>
        <SafeAreaView style={styles.safe}>
          <View style={styles.welcomeContainer}>
            <View style={styles.welcomeTop}>
              <Pressable
                onPress={() => {
                  tapHaptic();
                  router.push('/settings');
                }}
                style={styles.settingsBtn}
                hitSlop={8}
                accessibilityLabel="Open settings"
              >
                <Ionicons name="settings-sharp" size={19} color={COLORS.gold} />
              </Pressable>
            </View>

            {renderLogo()}

            <View style={[styles.welcomeCard, SHADOWS.panel]}>
              <Text style={styles.welcomeTitle}>WELCOME, PLAYER!</Text>
              <Text style={styles.welcomeSub}>
                Sign in with Supabase to sync your wins and match history across devices, or jump straight in as a guest.
              </Text>

              <ArcadeButton
                label="Login / Create Account"
                variant="emerald"
                icon={<Ionicons name="shield-checkmark" size={20} color="#FFFFFF" />}
                onPress={() => setAuthOpen(true)}
              />

              <ArcadeButton
                label="Play as Guest"
                variant="amber"
                icon={<Ionicons name="play" size={20} color="#FFFFFF" />}
                onPress={() => void continueAsGuest()}
              />
            </View>
          </View>

          <AuthModal visible={authOpen} onClose={() => setAuthOpen(false)} />
        </SafeAreaView>
      </GameBackdrop>
    );
  }

  return (
    <GameBackdrop>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Top Utility Row */}
          <View style={styles.topRow}>
            <Pressable
              onPress={() => {
                tapHaptic();
                setAuthOpen(true);
              }}
              style={[styles.authPill, !isGuest && styles.authPillSignedIn]}
            >
              <Ionicons
                name={isGuest ? 'person-outline' : 'shield-checkmark'}
                size={13}
                color={isGuest ? COLORS.textSecondary : COLORS.emeraldBright}
              />
              <Text
                style={[
                  styles.authPillText,
                  !isGuest && { color: COLORS.emeraldBright },
                ]}
                numberOfLines={1}
              >
                {isGuest ? 'Guest • Sign In' : displayName}
              </Text>
            </Pressable>

            <View style={styles.topRight}>
              <View style={styles.connPill}>
                <View
                  style={[
                    styles.connDot,
                    { backgroundColor: socketConnected ? COLORS.emeraldBright : COLORS.amber },
                  ]}
                />
                <Text style={styles.connText}>
                  {socketConnected ? 'LIVE' : '...'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  tapHaptic();
                  router.push('/settings');
                }}
                style={styles.settingsBtn}
                hitSlop={8}
                accessibilityLabel="Open settings"
              >
                <Ionicons name="settings-sharp" size={19} color={COLORS.gold} />
              </Pressable>
            </View>
          </View>

          {/* Arcade B-I-N-G-O Logo */}
          {renderLogo()}

          {/* Unified Player Profile & Hub Card */}
          <Pressable
            onPress={() => {
              tapHaptic();
              router.push('/profile');
            }}
            style={({ pressed }) => [
              styles.profileCard,
              SHADOWS.panel,
              pressed && styles.profileCardPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Open profile hub"
          >
            <AvatarBadge
              name={displayName}
              color={storedColor}
              icon={storedIcon}
              size={50}
            />
            <View style={styles.profileInfo}>
              <Text style={styles.profileName} numberOfLines={1}>
                {displayName}
              </Text>
              <View style={styles.profileMetaRow}>
                <Ionicons
                  name={isGuest ? 'person' : 'shield-checkmark'}
                  size={12}
                  color={isGuest ? COLORS.textMuted : COLORS.emeraldBright}
                />
                <Text
                  style={[
                    styles.profileMetaText,
                    !isGuest && { color: COLORS.emeraldBright },
                  ]}
                  numberOfLines={1}
                >
                  {isGuest ? 'Guest' : 'Synced'} • Boards, Badges & Friends
                </Text>
              </View>
            </View>
            <View style={styles.profileCardRight}>
              <RankBadge eloRating={eloRating} compact />
              <Ionicons name="chevron-forward" size={18} color={COLORS.gold} />
            </View>
          </Pressable>

          {/* Main Action Buttons */}
          <View style={styles.actionsWrap}>
            <ArcadeButton
              label="Quick Play"
              variant="blue"
              loading={busyAction === 'queue'}
              disabled={!hydrated || busyAction !== null}
              icon={<Ionicons name="flash" size={22} color="#FFFFFF" />}
              onPress={() => void handleQuickPlay()}
            />

            <View style={styles.twoColRow}>
              <ArcadeButton
                label="Create Room"
                variant="emerald"
                size="md"
                loading={busyAction === 'create'}
                disabled={!hydrated || busyAction !== null}
                icon={<Ionicons name="add-circle" size={18} color="#FFFFFF" />}
                onPress={() => void handleCreateRoom()}
                style={{ flex: 1 }}
              />

              <ArcadeButton
                label="Join Room"
                variant="amber"
                size="md"
                disabled={!hydrated || busyAction !== null}
                icon={<Ionicons name="enter" size={18} color="#FFFFFF" />}
                onPress={() => {
                  setJoinModalOpen(true);
                }}
                style={{ flex: 1 }}
              />
            </View>

            <ArcadeButton
              label="Solo vs. AI Bot"
              variant="coral"
              size="md"
              disabled={!hydrated || busyAction !== null}
              icon={<Ionicons name="hardware-chip" size={19} color="#FFFFFF" />}
              onPress={() => {
                setBotModalOpen(true);
              }}
            />

            <View style={styles.twoColRow}>
              <ArcadeButton
                label="History"
                variant="purple"
                size="md"
                icon={<Ionicons name="time" size={18} color="#FFFFFF" />}
                onPress={() => router.push('/history')}
                style={{ flex: 1 }}
              />
              <ArcadeButton
                label="Leaderboard"
                variant="purple"
                size="md"
                icon={<Ionicons name="podium" size={18} color="#FFFFFF" />}
                onPress={() => router.push('/leaderboard')}
                style={{ flex: 1 }}
              />
            </View>
          </View>

          {/* Quick rules footer */}
          <View style={styles.rulesStrip}>
            <View style={styles.ruleItem}>
              <Ionicons name="timer" size={15} color={COLORS.gold} />
              <Text style={styles.ruleText}>Fast play</Text>
            </View>
            <View style={styles.ruleItem}>
              <Ionicons name="shuffle" size={15} color={COLORS.emeraldBright} />
              <Text style={styles.ruleText}>Custom boards</Text>
            </View>
            <View style={styles.ruleItem}>
              <Ionicons name="qr-code" size={15} color={COLORS.purple} />
              <Text style={styles.ruleText}>QR invites</Text>
            </View>
          </View>
        </ScrollView>

        {/* Join Room Modal */}
        <Modal
          visible={joinModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setJoinModalOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, SHADOWS.panel]}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>ENTER ROOM CODE</Text>
                <Pressable onPress={() => setJoinModalOpen(false)} hitSlop={10}>
                  <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
                </Pressable>
              </View>
              <Text style={styles.modalSub}>
                Ask your friend for their 6-character code or scan their QR invite.
              </Text>
              <TextInput
                value={roomCodeInput}
                onChangeText={(txt) => {
                  setRoomCodeInput(txt.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
                }}
                placeholder="ABC234"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={6}
                style={styles.codeInput}
              />
              <ArcadeButton
                label="Join Match"
                variant="emerald"
                loading={busyAction === 'join'}
                onPress={() => void joinByCode(roomCodeInput)}
              />
              <ArcadeButton
                label="Scan QR Code"
                variant="blue"
                size="md"
                icon={<Ionicons name="qr-code" size={18} color="#FFFFFF" />}
                onPress={() => {
                  setJoinModalOpen(false);
                  setScannerOpen(true);
                }}
              />
            </View>
          </View>
        </Modal>

        {/* QR Scanner Modal */}
        <QrScannerModal
          visible={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScannedRoomCode={(code) => {
            setRoomCodeInput(code);
            void joinByCode(code);
          }}
        />

        {/* Supabase Auth / Guest Modal */}
        <AuthModal visible={authOpen} onClose={() => setAuthOpen(false)} />

        {/* Solo vs. AI Bot Setup Modal */}
        <BotSetupModal
          visible={botModalOpen}
          loading={busyAction === 'bot'}
          onClose={() => setBotModalOpen(false)}
          onStart={(diff, duration) => void handleStartBotMatch(diff, duration)}
        />

        {/* Quick Play Matchmaking Modal */}
        <QuickPlayModal
          visible={matchmakingActive || Boolean(matchFound)}
          matched={matchFound}
          myName={displayName}
          myColor={storedColor}
          myIcon={storedIcon}
          onCancel={() => void handleCancelQueue()}
          onPlayBotInstead={() => {
            void handleCancelQueue();
            setBotModalOpen(true);
          }}
        />
      </SafeAreaView>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 14,
    justifyContent: 'center',
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
    gap: 18,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingsBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    maxWidth: 190,
  },
  authPillSignedIn: {
    borderColor: COLORS.emeraldBright,
  },
  authPillText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
  },
  connPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(22, 16, 51, 0.78)',
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  connDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  connText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  heroWrap: {
    alignItems: 'center',
    gap: 14,
    marginVertical: 4,
  },
  logoRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  logoTileOuter: {
    width: 56,
    height: 62,
    position: 'relative',
  },
  logoTileLip: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 6,
    bottom: 0,
    borderRadius: 14,
  },
  logoTileFace: {
    width: 56,
    height: 56,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.45)',
    overflow: 'hidden',
  },
  logoGloss: {
    position: 'absolute',
    top: 2,
    left: 5,
    right: 5,
    height: '38%',
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  logoLetter: {
    fontSize: 30,
    fontWeight: '900',
  },
  duelBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.goldSoft,
    borderColor: 'rgba(255,212,59,0.4)',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  duelText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.panel,
    borderRadius: 20,
    padding: 13,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
  },
  profileCardPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  profileInfo: {
    flex: 1,
    gap: 3,
  },
  profileCardRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  profileName: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
  },
  profileMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  profileMetaText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    flexShrink: 1,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 90, 95, 0.14)',
    borderWidth: 1,
    borderColor: COLORS.coral,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  errorText: {
    color: '#FFC9C9',
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  actionsWrap: {
    gap: 11,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  rulesStrip: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 4,
  },
  ruleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  ruleText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 6, 26, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.panel,
    borderRadius: 24,
    padding: 22,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
  },
  modalSub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  codeInput: {
    backgroundColor: COLORS.panelInset,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    color: COLORS.gold,
    fontSize: 28,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 6,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
  },
  modalError: {
    color: '#FF8787',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  welcomeContainer: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 14,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  welcomeTop: {
    position: 'absolute',
    top: 14,
    right: 20,
  },
  welcomeCard: {
    backgroundColor: COLORS.panel,
    borderRadius: 24,
    padding: 22,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 14,
  },
  welcomeTitle: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
  },
  welcomeSub: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 4,
  },
});
