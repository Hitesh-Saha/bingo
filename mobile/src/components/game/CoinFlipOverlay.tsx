import React, { useEffect, useRef } from 'react';
import { Animated, Modal, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '@/theme/colors';

interface CoinFlipOverlayProps {
  visible: boolean;
  starterName: string;
  isMe: boolean;
  onFinish: () => void;
}

export function CoinFlipOverlay({
  visible,
  starterName,
  isMe,
  onFinish,
}: CoinFlipOverlayProps) {
  const spinAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    if (!visible) return;
    spinAnim.setValue(0);
    scaleAnim.setValue(0.6);

    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: 1,
        speed: 18,
        bounciness: 12,
        useNativeDriver: true,
      }),
      Animated.timing(spinAnim, {
        toValue: 3,
        duration: 950,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      onFinish();
    }, 1550);

    return () => clearTimeout(timer);
  }, [visible, onFinish, spinAnim, scaleAnim]);

  const rotateY = spinAnim.interpolate({
    inputRange: [0, 3],
    outputRange: ['0deg', '1080deg'],
  });

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <Animated.View style={[styles.card, SHADOWS.panel, { transform: [{ scale: scaleAnim }] }]}>
          <Text style={styles.kicker}>COIN FLIP</Text>
          <Animated.View
            style={[
              styles.coin,
              {
                backgroundColor: isMe ? COLORS.emerald : COLORS.amber,
                transform: [{ rotateY }],
              },
            ]}
          >
            <Ionicons name="flash" size={34} color="#FFFFFF" />
          </Animated.View>
          <Text style={styles.headline}>
            {isMe ? 'YOU GO FIRST!' : `${starterName.toUpperCase()} GOES FIRST!`}
          </Text>
          <Text style={styles.sub}>
            {isMe ? 'Pick your opening number' : 'Watch your board light up'}
          </Text>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 6, 26, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: COLORS.panel,
    borderRadius: 28,
    paddingVertical: 30,
    paddingHorizontal: 22,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.gold,
    gap: 14,
  },
  kicker: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 2,
  },
  coin: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: COLORS.gold,
  },
  headline: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 0.6,
  },
  sub: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
