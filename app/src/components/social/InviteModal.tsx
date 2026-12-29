import { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { socketApi } from '@/services/socket';
import { useGameStore } from '@/store/useGameStore';
import { COLORS, SHADOWS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';

/**
 * Global modal displaying incoming friend room invites & direct rematch challenges.
 */
export function InviteModal() {
  const router = useRouter();
  const pendingInvite = useGameStore((s) => s.pendingInvite);
  const setPendingInvite = useGameStore((s) => s.setPendingInvite);
  const playerId = useGameStore((s) => s.playerId);
  const playerName = useGameStore((s) => s.playerName);
  const avatarColor = useGameStore((s) => s.avatarColor);
  const avatarIcon = useGameStore((s) => s.avatarIcon);
  const setRoom = useGameStore((s) => s.setRoom);
  const setDraftBoard = useGameStore((s) => s.setDraftBoard);
  const showToast = useGameStore((s) => s.showToast);

  const [joining, setJoining] = useState(false);

  if (!pendingInvite) return null;

  const isRematch = pendingInvite.kind === 'rematch';

  const handleAccept = async () => {
    setJoining(true);
    tapHaptic();
    const targetRoomId = pendingInvite.roomId;
    try {
      const displayName =
        playerName.trim() || `Player${playerId.slice(-4).toUpperCase()}`;
      const res = await socketApi.joinRoom({
        roomId: targetRoomId,
        playerId,
        playerName: displayName,
        avatarColor,
        avatarIcon,
      });
      if (!res.ok) {
        errorHaptic();
        showToast({ variant: 'error', message: res.error.message });
        setPendingInvite(null);
        return;
      }
      setPendingInvite(null);
      setRoom(res.room);
      setDraftBoard(res.draftBoard);
      router.push(`/lobby/${res.room.roomId}`);
    } catch (err) {
      errorHaptic();
      showToast({
        variant: 'error',
        message: err instanceof Error ? err.message : 'Unable to join invite.',
      });
    } finally {
      setJoining(false);
    }
  };

  const handleDecline = () => {
    tapHaptic();
    socketApi.declineInvite({
      roomId: pendingInvite.roomId,
      fromPlayerId: playerId,
      toPlayerId: pendingInvite.fromPlayerId,
      declinerName: playerName.trim() || undefined,
    });
    setPendingInvite(null);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleDecline}>
      <View style={styles.backdrop}>
        <View style={[styles.card, SHADOWS.panel]}>
          <View style={styles.badge}>
            <Ionicons
              name={isRematch ? 'flame' : 'game-controller'}
              size={14}
              color={COLORS.bgDeep}
            />
            <Text style={styles.badgeText}>
              {isRematch ? 'REMATCH CHALLENGE' : 'ROOM INVITE'}
            </Text>
          </View>

          <AvatarBadge
            name={pendingInvite.fromPlayerName}
            color={pendingInvite.fromAvatarColor}
            icon={pendingInvite.fromAvatarIcon}
            size={64}
          />

          <Text style={styles.title}>{pendingInvite.fromPlayerName}</Text>
          <Text style={styles.sub}>
            {isRematch
              ? 'challenged you to a direct rematch!'
              : `invited you to duel in room ${pendingInvite.roomId}`}
          </Text>

          <View style={styles.actions}>
            <ArcadeButton
              label="Accept & Join"
              variant="emerald"
              loading={joining}
              icon={<Ionicons name="checkmark-circle" size={19} color="#FFFFFF" />}
              onPress={() => void handleAccept()}
            />
            <ArcadeButton
              label="Decline"
              variant="slate"
              size="sm"
              disabled={joining}
              onPress={handleDecline}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 6, 26, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.panel,
    borderRadius: 26,
    padding: 22,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.gold,
    gap: 12,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  badgeText: {
    color: COLORS.bgDeep,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '900',
  },
  sub: {
    color: COLORS.textSecondary,
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 19,
  },
  actions: {
    width: '100%',
    gap: 10,
    marginTop: 6,
  },
});
