import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '@/theme/colors';

function ballColorForNumber(num: number): { outer: string; inner: string } {
  if (num <= 5) return { outer: '#FF5A5F', inner: '#FFF5F5' };
  if (num <= 10) return { outer: '#3B82F6', inner: '#EFF6FF' };
  if (num <= 15) return { outer: '#F59E0B', inner: '#FFFBEB' };
  if (num <= 20) return { outer: '#10B981', inner: '#ECFDF5' };
  return { outer: '#A855F7', inner: '#FAF5FF' };
}

interface BingoBallProps {
  number: number | null;
  size?: number;
}

export function BingoBall({ number, size = 58 }: BingoBallProps) {
  const popAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (number === null) return;
    popAnim.setValue(0.4);
    Animated.spring(popAnim, {
      toValue: 1,
      speed: 22,
      bounciness: 16,
      useNativeDriver: true,
    }).start();
  }, [number, popAnim]);

  const colors = number ? ballColorForNumber(number) : { outer: COLORS.panelLight, inner: COLORS.panel };

  return (
    <Animated.View
      style={[
        styles.outer,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.outer,
          borderColor: 'rgba(255,255,255,0.4)',
          transform: [{ scale: popAnim }],
        },
      ]}
    >
      <View
        style={[
          styles.shine,
          {
            width: size * 0.45,
            height: size * 0.22,
            borderRadius: size * 0.14,
            top: size * 0.08,
            left: size * 0.16,
          },
        ]}
      />
      <View
        style={[
          styles.inner,
          {
            width: size * 0.66,
            height: size * 0.66,
            borderRadius: (size * 0.66) / 2,
            backgroundColor: colors.inner,
          },
        ]}
      >
        <Text
          style={[
            styles.number,
            {
              fontSize: size * 0.36,
              color: number ? COLORS.textDark : COLORS.textMuted,
            },
          ]}
        >
          {number ?? '—'}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  shine: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.4)',
    transform: [{ rotate: '-20deg' }],
  },
  inner: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(0,0,0,0.08)',
  },
  number: {
    fontWeight: '900',
  },
});
