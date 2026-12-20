import React, { useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { COLORS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';
import { playSound } from '@/utils/sounds';

type ButtonVariant = 'emerald' | 'amber' | 'coral' | 'purple' | 'blue' | 'slate';

const VARIANT_COLORS: Record<ButtonVariant, { bg: string; lip: string; text: string }> = {
  emerald: { bg: COLORS.emerald, lip: COLORS.emeraldLip, text: '#FFFFFF' },
  amber: { bg: COLORS.amber, lip: COLORS.amberLip, text: '#FFFFFF' },
  coral: { bg: COLORS.coral, lip: COLORS.coralLip, text: '#FFFFFF' },
  purple: { bg: COLORS.purple, lip: COLORS.purpleLip, text: '#FFFFFF' },
  blue: { bg: COLORS.blue, lip: COLORS.blueLip, text: '#FFFFFF' },
  slate: { bg: COLORS.panelLight, lip: '#19123B', text: COLORS.textSecondary },
};

interface ArcadeButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  size?: 'md' | 'lg' | 'sm';
  style?: ViewStyle;
}

export function ArcadeButton({
  label,
  onPress,
  variant = 'emerald',
  icon,
  disabled = false,
  loading = false,
  size = 'lg',
  style,
}: ArcadeButtonProps) {
  const pressAnim = useRef(new Animated.Value(0)).current;
  const palette = VARIANT_COLORS[variant];
  const lipHeight = size === 'sm' ? 4 : 6;
  const verticalPad = size === 'sm' ? 10 : size === 'md' ? 13 : 16;
  const fontSize = size === 'sm' ? 13 : size === 'md' ? 15 : 17;

  const handlePressIn = () => {
    if (disabled || loading) return;
    Animated.spring(pressAnim, {
      toValue: 1,
      speed: 45,
      bounciness: 0,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(pressAnim, {
      toValue: 0,
      speed: 35,
      bounciness: 8,
      useNativeDriver: true,
    }).start();
  };

  const handlePress = () => {
    if (disabled || loading) return;
    tapHaptic();
    playSound('tap');
    onPress();
  };

  const translateY = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, lipHeight - 1],
  });

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled || loading}
      style={[
        styles.wrapper,
        { paddingBottom: lipHeight, opacity: disabled ? 0.5 : 1 },
        style,
      ]}
    >
      {/* 3D Bottom Lip */}
      <View
        style={[
          styles.lip,
          { backgroundColor: palette.lip, top: lipHeight },
        ]}
      />
      {/* Raised Face */}
      <Animated.View
        style={[
          styles.face,
          {
            backgroundColor: palette.bg,
            paddingVertical: verticalPad,
            transform: [{ translateY }],
          },
        ]}
      >
        <View style={styles.gloss} />
        {loading ? (
          <ActivityIndicator color={palette.text} />
        ) : (
          <View style={styles.row}>
            {icon}
            <Text style={[styles.label, { color: palette.text, fontSize }]}>{label}</Text>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
  },
  lip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
  },
  face: {
    borderRadius: 16,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  gloss: {
    position: 'absolute',
    top: 2,
    left: 10,
    right: 10,
    height: '38%',
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
});
