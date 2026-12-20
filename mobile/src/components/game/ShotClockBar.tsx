import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '@/theme/colors';
import { playSound } from '@/utils/sounds';

interface ShotClockBarProps {
  turnDeadlineAt: string;
  turnDurationSeconds: number;
  isMyTurn: boolean;
}

export function ShotClockBar({
  turnDeadlineAt,
  turnDurationSeconds,
  isMyTurn,
}: ShotClockBarProps) {
  const [remainingSeconds, setRemainingSeconds] = useState(turnDurationSeconds);
  const progressAnim = useRef(new Animated.Value(1)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const lastTickSecRef = useRef<number | null>(null);

  useEffect(() => {
    const deadlineMs = new Date(turnDeadlineAt).getTime();
    const totalMs = Math.max(1000, turnDurationSeconds * 1000);
    lastTickSecRef.current = null;

    const updateRemaining = () => {
      const msLeft = Math.max(0, deadlineMs - Date.now());
      const secs = Math.ceil(msLeft / 1000);
      setRemainingSeconds(secs);

      // Play subtle tick in the final 5 seconds on your turn
      if (isMyTurn && secs > 0 && secs <= 5 && lastTickSecRef.current !== secs) {
        lastTickSecRef.current = secs;
        playSound('tick');
      }
    };

    updateRemaining();
    const initialRatio = Math.max(0, Math.min(1, (deadlineMs - Date.now()) / totalMs));
    progressAnim.setValue(initialRatio);
    Animated.timing(progressAnim, {
      toValue: 0,
      duration: Math.max(0, deadlineMs - Date.now()),
      useNativeDriver: false,
    }).start();

    const interval = setInterval(updateRemaining, 200);
    return () => {
      clearInterval(interval);
      progressAnim.stopAnimation();
    };
  }, [turnDeadlineAt, turnDurationSeconds, isMyTurn, progressAnim]);

  const urgent = remainingSeconds <= 5;

  useEffect(() => {
    if (!urgent) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.08,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 240,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [urgent, pulseAnim]);

  const barColor = urgent
    ? COLORS.coral
    : remainingSeconds <= 10
    ? COLORS.amber
    : isMyTurn
    ? COLORS.emeraldBright
    : COLORS.blue;

  const widthInterpolate = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.wrap}>
      <View style={styles.track}>
        <Animated.View
          style={[
            styles.fill,
            {
              width: widthInterpolate,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>

      <Animated.View
        style={[
          styles.badge,
          urgent && styles.badgeUrgent,
          { transform: [{ scale: pulseAnim }] },
        ]}
      >
        <Ionicons
          name={urgent ? 'alarm' : 'timer-outline'}
          size={12}
          color={urgent ? '#FFFFFF' : barColor}
        />
        <Text style={[styles.badgeText, urgent && { color: '#FFFFFF' }]}>
          {remainingSeconds}s
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  track: {
    flex: 1,
    height: 9,
    borderRadius: 999,
    backgroundColor: COLORS.panelInset,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minWidth: 46,
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: COLORS.panelInset,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  badgeUrgent: {
    backgroundColor: COLORS.coral,
    borderColor: '#FFFFFF',
  },
  badgeText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
});
