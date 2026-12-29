import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AvatarIconId, QueueMatchedPayload, formatDuration } from '@bingo/contracts';
import { BoardThemeChipButton, BoardThemeModal } from '@/components/settings/BoardThemeModal';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import { COLORS, SHADOWS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';
import { playSound } from '@/utils/sounds';

interface QuickPlayModalProps {
  visible: boolean;
  matched?: QueueMatchedPayload | null;
  myName?: string;
  myColor?: string;
  myIcon?: AvatarIconId;
  onCancel: () => void;
  onPlayBotInstead: () => void;
}

export function QuickPlayModal({
  visible,
  matched = null,
  myName = 'You',
  myColor = COLORS.blue,
  myIcon = 'initials',
  onCancel,
  onPlayBotInstead,
}: QuickPlayModalProps) {
  const [waitedSeconds, setWaitedSeconds] = useState(0);
  const [remainingMs, setRemainingMs] = useState(0);
  const [themeOpen, setThemeOpen] = useState(false);
  const lastTickRef = useRef<number | null>(null);
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const countPopAnim = useRef(new Animated.Value(1)).current;

  // Radar search loop when waiting for an opponent
  useEffect(() => {
    if (!visible || matched) {
      setWaitedSeconds(0);
      return;
    }

    const timer = setInterval(() => {
      setWaitedSeconds((s) => s + 1);
    }, 1000);

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();

    return () => {
      clearInterval(timer);
      loop.stop();
    };
  }, [visible, matched, pulseAnim]);

  // Countdown tick loop once matched
  useEffect(() => {
    if (!visible || !matched) {
      setRemainingMs(0);
      lastTickRef.current = null;
      return;
    }

    const targetMs = new Date(matched.startsAt).getTime();

    const updateRemaining = () => {
      const ms = Math.max(0, targetMs - Date.now());
      setRemainingMs(ms);

      const secondsLeft = Math.ceil(ms / 1000);
      if (secondsLeft > 0 && secondsLeft !== lastTickRef.current) {
        lastTickRef.current = secondsLeft;
        playSound('tick');
        tapHaptic();
        countPopAnim.setValue(1.32);
        Animated.spring(countPopAnim, {
          toValue: 1,
          friction: 5,
          tension: 140,
          useNativeDriver: true,
        }).start();
      }
    };

    updateRemaining();
    const timer = setInterval(updateRemaining, 80);
    return () => clearInterval(timer);
  }, [visible, matched, countPopAnim]);

  const ringScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 1.9],
  });
  const ringOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.7, 0],
  });

  const totalMs = matched ? Math.max(1000, matched.countdownSeconds * 1000) : 1000;
  const secondsLeft = matched ? Math.ceil(remainingMs / 1000) : 0;
  const progressRatio = matched ? Math.max(0, Math.min(1, remainingMs / totalMs)) : 0;
  const countdownColor = secondsLeft <= 2 ? COLORS.coral : secondsLeft <= 3 ? COLORS.amber : COLORS.gold;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        {matched ? (
          <View style={[styles.card, styles.matchedCard, SHADOWS.panel]}>
            <View style={styles.matchedBadge}>
              <Ionicons name="flash" size={14} color={COLORS.bgDeep} />
              <Text style={styles.matchedBadgeText}>MATCH FOUND</Text>
            </View>

            <View style={styles.versusRow}>
              <View style={styles.fighter}>
                <AvatarBadge name={myName} color={myColor} icon={myIcon} size={56} />
                <Text style={styles.fighterName} numberOfLines={1}>
                  {myName}
                </Text>
              </View>

              <View style={styles.vsBadge}>
                <Text style={styles.vsText}>VS</Text>
              </View>

              <View style={styles.fighter}>
                <AvatarBadge
                  name={matched.opponentName}
                  color={matched.opponentColor}
                  icon={matched.opponentIcon}
                  size={56}
                />
                <Text style={styles.fighterName} numberOfLines={1}>
                  {matched.opponentName}
                </Text>
              </View>
            </View>

            <View style={styles.countdownWrap}>
              <Text style={styles.countdownLabel}>
                {secondsLeft > 0 ? 'MATCH STARTS IN' : 'STARTING MATCH...'}
              </Text>
              <Animated.Text
                style={[
                  styles.countdownNumber,
                  { color: countdownColor, transform: [{ scale: countPopAnim }] },
                ]}
              >
                {secondsLeft > 0 ? secondsLeft : 'GO!'}
              </Animated.Text>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.round(progressRatio * 100)}%`,
                      backgroundColor: countdownColor,
                    },
                  ]}
                />
              </View>
            </View>

            <Text style={styles.roomHint}>Room {matched.roomId}</Text>

            <BoardThemeChipButton onPress={() => setThemeOpen(true)} />

            <View style={styles.actions}>
              <ArcadeButton
                label="Cancel Match"
                variant="slate"
                size="sm"
                onPress={onCancel}
              />
            </View>
          </View>
        ) : (
          <View style={[styles.card, SHADOWS.panel]}>
            <View style={styles.radarWrap}>
              <Animated.View
                style={[
                  styles.radarRing,
                  { opacity: ringOpacity, transform: [{ scale: ringScale }] },
                ]}
              />
              <View style={styles.radarCenter}>
                <Ionicons name="planet" size={34} color="#FFFFFF" />
              </View>
            </View>

            <Text style={styles.title}>FINDING OPPONENT...</Text>
            <Text style={styles.sub}>
              Searching Quick Play queue • {formatDuration(waitedSeconds)}
            </Text>

            <BoardThemeChipButton onPress={() => setThemeOpen(true)} />

            <View style={styles.actions}>
              <ArcadeButton
                label="Play vs Bot Instead"
                variant="purple"
                size="md"
                icon={<Ionicons name="hardware-chip" size={18} color="#FFFFFF" />}
                onPress={onPlayBotInstead}
              />
              <ArcadeButton
                label="Cancel Search"
                variant="slate"
                size="sm"
                onPress={onCancel}
              />
            </View>
          </View>
        )}
      </View>

      <BoardThemeModal visible={themeOpen} onClose={() => setThemeOpen(false)} />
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
    padding: 24,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.blue,
    gap: 14,
  },
  matchedCard: {
    borderColor: COLORS.gold,
    gap: 16,
  },
  matchedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
  },
  matchedBadgeText: {
    color: COLORS.bgDeep,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  versusRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 2,
  },
  fighter: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
  },
  fighterName: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
  },
  vsBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.panelLight,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vsText: {
    color: COLORS.gold,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  countdownWrap: {
    width: '100%',
    alignItems: 'center',
    backgroundColor: COLORS.panelInset,
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
    gap: 6,
  },
  countdownLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.4,
  },
  countdownNumber: {
    fontSize: 48,
    fontWeight: '900',
    lineHeight: 54,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    width: '100%',
    height: 7,
    borderRadius: 999,
    backgroundColor: COLORS.panelLight,
    overflow: 'hidden',
    marginTop: 4,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  roomHint: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  radarWrap: {
    width: 110,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarRing: {
    position: 'absolute',
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 3,
    borderColor: COLORS.blue,
    backgroundColor: 'rgba(59, 130, 246, 0.18)',
  },
  radarCenter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: COLORS.blue,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: 1,
  },
  sub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  actions: {
    width: '100%',
    gap: 10,
    marginTop: 4,
  },
});
