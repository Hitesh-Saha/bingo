import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatDuration } from '@bingo/contracts';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { COLORS, SHADOWS } from '@/theme/colors';

interface QuickPlayModalProps {
  visible: boolean;
  onCancel: () => void;
  onPlayBotInstead: () => void;
}

export function QuickPlayModal({
  visible,
  onCancel,
  onPlayBotInstead,
}: QuickPlayModalProps) {
  const [waitedSeconds, setWaitedSeconds] = useState(0);
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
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
  }, [visible, pulseAnim]);

  const ringScale = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.85, 1.9],
  });
  const ringOpacity = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.7, 0],
  });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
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
    padding: 24,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.blue,
    gap: 14,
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
