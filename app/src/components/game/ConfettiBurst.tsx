import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, View } from 'react-native';

const CONFETTI_COLORS = ['#FFD43B', '#FF5A5F', '#38D9A9', '#3B82F6', '#A855F7', '#FF922B'];

interface Piece {
  x: number;
  driftX: number;
  rotateDeg: number;
  color: string;
  size: number;
  delay: number;
}

export function ConfettiBurst({ triggerKey, count = 28 }: { triggerKey: number | string; count?: number }) {
  const { width, height } = Dimensions.get('window');
  const progress = useRef(new Animated.Value(0)).current;

  const pieces = useMemo<Piece[]>(() => {
    return Array.from({ length: count }, (_, idx) => ({
      x: (width * (idx + 0.5)) / count + (Math.random() - 0.5) * 40,
      driftX: (Math.random() - 0.5) * 140,
      rotateDeg: (Math.random() > 0.5 ? 1 : -1) * (240 + Math.random() * 360),
      color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
      size: 7 + Math.random() * 7,
      delay: Math.random() * 0.25,
    }));
  }, [triggerKey, count, width]);

  useEffect(() => {
    if (!triggerKey) return;
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 2100,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [triggerKey, progress]);

  if (!triggerKey) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pieces.map((p, idx) => {
        const localProgress = progress.interpolate({
          inputRange: [0, p.delay, 1],
          outputRange: [0, 0, 1],
          extrapolate: 'clamp',
        });

        const translateY = localProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [-30, height * 0.85],
        });
        const translateX = localProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, p.driftX],
        });
        const rotate = localProgress.interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', `${p.rotateDeg}deg`],
        });
        const opacity = localProgress.interpolate({
          inputRange: [0, 0.1, 0.78, 1],
          outputRange: [0, 1, 1, 0],
        });

        return (
          <Animated.View
            key={`${triggerKey}-${idx}`}
            style={[
              styles.piece,
              {
                left: p.x,
                width: p.size,
                height: p.size * 0.55,
                backgroundColor: p.color,
                opacity,
                transform: [{ translateY }, { translateX }, { rotate }],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  piece: {
    position: 'absolute',
    top: 0,
    borderRadius: 2,
  },
});
