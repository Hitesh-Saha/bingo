import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { BINGO_LETTERS, BingoLetter } from '@bingo/contracts';
import { Ionicons } from '@expo/vector-icons';
import { useGameStore } from '@/store/useGameStore';
import {
  BOARD_THEMES,
  BoardThemeDefinition,
  BoardThemeId,
  getEffectiveBoardTheme,
} from '@/theme/boardThemes';
import { COLORS } from '@/theme/colors';

interface BingoLetterTileProps {
  letter: BingoLetter;
  crossed: boolean;
  compact?: boolean;
  theme: BoardThemeDefinition;
}

function BingoLetterTile({ letter, crossed, compact = false, theme }: BingoLetterTileProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const stampAnim = useRef(new Animated.Value(crossed ? 1 : 0)).current;
  const prevCrossed = useRef(crossed);
  const palette = theme.headerPalette[letter];

  useEffect(() => {
    if (crossed && !prevCrossed.current) {
      Animated.parallel([
        Animated.sequence([
          Animated.spring(scaleAnim, {
            toValue: 1.24,
            speed: 30,
            bounciness: 14,
            useNativeDriver: true,
          }),
          Animated.spring(scaleAnim, {
            toValue: 1,
            speed: 22,
            bounciness: 10,
            useNativeDriver: true,
          }),
        ]),
        Animated.spring(stampAnim, {
          toValue: 1,
          speed: 26,
          bounciness: 12,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      stampAnim.setValue(crossed ? 1 : 0);
    }
    prevCrossed.current = crossed;
  }, [crossed, scaleAnim, stampAnim]);

  const size = compact ? 32 : 52;
  const lip = compact ? 3 : 5;

  return (
    <Animated.View
      style={[
        styles.tileWrap,
        {
          width: size,
          height: size + lip,
          transform: [{ scale: scaleAnim }],
        },
      ]}
    >
      {/* 3D Lip */}
      <View
        style={[
          styles.tileLip,
          {
            top: lip,
            backgroundColor: crossed ? palette.lip : theme.headerIdleLip,
            borderRadius: compact ? 8 : 13,
          },
        ]}
      />
      {/* Tile Face */}
      <View
        style={[
          styles.tileFace,
          {
            height: size,
            borderRadius: compact ? 8 : 13,
            backgroundColor: crossed ? palette.bg : theme.headerIdleBg,
            borderColor: crossed ? theme.headerCrossedBorder : theme.headerIdleBorder,
            borderWidth: crossed ? 2 : 1.5,
          },
        ]}
      >
        <View
          style={[
            styles.gloss,
            {
              opacity: crossed ? 0.28 : 0.08,
            },
          ]}
        />
        <Text
          style={[
            styles.letter,
            {
              fontSize: compact ? 16 : 26,
              color: crossed ? palette.text : theme.headerIdleText,
              opacity: crossed ? 0.42 : 1,
            },
          ]}
        >
          {letter}
        </Text>

        {/* Crossed-out diagonal strike + badge */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.crossOverlay,
            {
              opacity: stampAnim,
              transform: [
                {
                  scale: stampAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.4, 1],
                  }),
                },
              ],
            },
          ]}
        >
          <View
            style={[
              styles.slashA,
              {
                width: compact ? 24 : 38,
                height: compact ? 3 : 4.5,
              },
            ]}
          />
          <View
            style={[
              styles.slashB,
              {
                width: compact ? 24 : 38,
                height: compact ? 3 : 4.5,
              },
            ]}
          />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

interface BingoHeaderProps {
  bingoCount: number;
  showPrivacyNote?: boolean;
  compact?: boolean;
  themeId?: BoardThemeId;
}

export function BingoHeader({
  bingoCount,
  showPrivacyNote = true,
  compact = false,
  themeId,
}: BingoHeaderProps) {
  const selectedTheme = useGameStore((s) => s.boardTheme);
  const unlockedBoardThemes = useGameStore((s) => s.unlockedBoardThemes);
  const unlockedAchievements = useGameStore((s) => s.unlockedAchievements);
  const isGuest = useGameStore((s) => s.isGuest);
  const theme = themeId
    ? BOARD_THEMES[themeId]
    : getEffectiveBoardTheme(
        selectedTheme,
        unlockedAchievements,
        isGuest,
        unlockedBoardThemes
      );

  return (
    <View style={[styles.container, compact && styles.containerCompact]}>
      <View style={[styles.row, compact && styles.rowCompact]}>
        {BINGO_LETTERS.map((letter, index) => (
          <BingoLetterTile
            key={letter}
            letter={letter}
            crossed={index < bingoCount}
            compact={compact}
            theme={theme}
          />
        ))}
      </View>
      {showPrivacyNote && (
        <View style={styles.privacyChip}>
          <Ionicons name="lock-closed" size={11} color={COLORS.gold} />
          <Text style={styles.privacyText}>
            Your progress: {bingoCount}/5 • Hidden from opponent
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: 8,
  },
  containerCompact: {
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
  },
  rowCompact: {
    gap: 5,
  },
  tileWrap: {
    position: 'relative',
  },
  tileLip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  tileFace: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  gloss: {
    position: 'absolute',
    top: 2,
    left: 4,
    right: 4,
    height: '38%',
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
  },
  letter: {
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  crossOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slashA: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
    transform: [{ rotate: '45deg' }],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.4,
    shadowRadius: 2,
  },
  slashB: {
    position: 'absolute',
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
    transform: [{ rotate: '-45deg' }],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.4,
    shadowRadius: 2,
  },
  privacyChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 212, 59, 0.12)',
    borderColor: 'rgba(255, 212, 59, 0.35)',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  privacyText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '700',
  },
});
