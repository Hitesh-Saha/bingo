import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '@/theme/colors';

interface AvatarBadgeProps {
  name: string;
  color: string;
  size?: number;
  isHost?: boolean;
  isWinner?: boolean;
  connected?: boolean;
  showStatus?: boolean;
}

export function AvatarBadge({
  name,
  color,
  size = 48,
  isHost = false,
  isWinner = false,
  connected = true,
  showStatus = false,
}: AvatarBadgeProps) {
  const initials = (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <View
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
            borderColor: isWinner ? COLORS.gold : 'rgba(255,255,255,0.35)',
            borderWidth: isWinner ? 3 : 2,
          },
        ]}
      >
        <View
          style={[
            styles.highlight,
            {
              width: size * 0.65,
              height: size * 0.28,
              borderRadius: size * 0.2,
              top: size * 0.08,
            },
          ]}
        />
        <Text style={[styles.initials, { fontSize: size * 0.38 }]}>{initials || '?'}</Text>
      </View>

      {(isHost || isWinner) && (
        <View
          style={[
            styles.crown,
            {
              backgroundColor: isWinner ? COLORS.gold : '#F59E0B',
            },
          ]}
        >
          <Ionicons name="trophy" size={11} color="#1C1440" />
        </View>
      )}

      {showStatus && (
        <View
          style={[
            styles.statusDot,
            { backgroundColor: connected ? COLORS.emeraldBright : COLORS.coral },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  highlight: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  initials: {
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  crown: {
    position: 'absolute',
    top: -6,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  statusDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: COLORS.panel,
  },
});
