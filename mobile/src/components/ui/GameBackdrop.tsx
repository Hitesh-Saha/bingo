import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS } from '@/theme/colors';

const FLOATING_ORBS = [
  { size: 170, top: -35, left: -45, color: 'rgba(168, 85, 247, 0.16)', drift: 14, duration: 5200 },
  { size: 210, top: 140, right: -75, color: 'rgba(59, 130, 246, 0.13)', drift: 18, duration: 6400 },
  { size: 150, bottom: 70, left: -40, color: 'rgba(16, 185, 129, 0.13)', drift: 12, duration: 5800 },
  { size: 190, bottom: -55, right: -30, color: 'rgba(255, 146, 43, 0.12)', drift: 16, duration: 6100 },
] as const;

const SPARKLES = [
  { top: '12%', left: '14%', size: 6, color: '#FFD43B' },
  { top: '20%', right: '18%', size: 5, color: '#FF5A5F' },
  { top: '42%', left: '8%', size: 4, color: '#38D9A9' },
  { top: '58%', right: '10%', size: 6, color: '#A855F7' },
  { top: '76%', left: '22%', size: 5, color: '#3B82F6' },
  { top: '84%', right: '26%', size: 4, color: '#FFD43B' },
] as const;

export function GameBackdrop({ children }: { children: React.ReactNode }) {
  const anims = useRef(FLOATING_ORBS.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    const loops = anims.map((val, idx) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(val, {
            toValue: 1,
            duration: FLOATING_ORBS[idx].duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: 0,
            duration: FLOATING_ORBS[idx].duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      )
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [anims]);

  return (
    <LinearGradient
      colors={[COLORS.bgGlow, COLORS.bgMid, COLORS.bgDeep]}
      locations={[0, 0.45, 1]}
      style={styles.container}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {FLOATING_ORBS.map((orb, idx) => {
          const translateY = anims[idx].interpolate({
            inputRange: [0, 1],
            outputRange: [0, orb.drift],
          });
          const positionStyle: Record<string, number> = {
            width: orb.size,
            height: orb.size,
            borderRadius: orb.size / 2,
          };
          if ('top' in orb) positionStyle.top = orb.top;
          if ('bottom' in orb) positionStyle.bottom = orb.bottom;
          if ('left' in orb) positionStyle.left = orb.left;
          if ('right' in orb) positionStyle.right = orb.right;

          return (
            <Animated.View
              key={idx}
              style={[
                styles.orb,
                positionStyle,
                { backgroundColor: orb.color, transform: [{ translateY }] },
              ]}
            />
          );
        })}

        {SPARKLES.map((s, idx) => (
          <View
            key={`sp-${idx}`}
            style={[
              styles.sparkle,
              {
                top: s.top,
                width: s.size,
                height: s.size,
                borderRadius: s.size / 2,
                backgroundColor: s.color,
                ...('left' in s ? { left: s.left } : { right: s.right }),
              },
            ]}
          />
        ))}
      </View>

      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  orb: {
    position: 'absolute',
  },
  sparkle: {
    position: 'absolute',
    opacity: 0.45,
  },
});
