import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Board, LineId, getLineCells } from '@bingo/contracts';
import { COLORS, SHADOWS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';
import { playSound } from '@/utils/sounds';

interface TileProps {
  value: number;
  crossed: boolean;
  inCompletedLine: boolean;
  isLastCalled: boolean;
  interactive: boolean;
  compact: boolean;
  onPress: (num: number) => void;
}

function GridTile({
  value,
  crossed,
  inCompletedLine,
  isLastCalled,
  interactive,
  compact,
  onPress,
}: TileProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const stampAnim = useRef(new Animated.Value(crossed ? 1 : 0)).current;
  const prevCrossed = useRef(crossed);

  useEffect(() => {
    if (crossed && !prevCrossed.current) {
      Animated.parallel([
        Animated.sequence([
          Animated.spring(scaleAnim, {
            toValue: 0.86,
            speed: 50,
            bounciness: 0,
            useNativeDriver: true,
          }),
          Animated.spring(scaleAnim, {
            toValue: 1,
            speed: 24,
            bounciness: 14,
            useNativeDriver: true,
          }),
        ]),
        Animated.spring(stampAnim, {
          toValue: 1,
          speed: 30,
          bounciness: 12,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      stampAnim.setValue(crossed ? 1 : 0);
    }
    prevCrossed.current = crossed;
  }, [crossed, scaleAnim, stampAnim]);

  const bg = inCompletedLine
    ? COLORS.tileLineBg
    : crossed
    ? COLORS.tileCrossedBg
    : COLORS.tileIdleBg;

  const lip = inCompletedLine
    ? COLORS.tileLineLip
    : crossed
    ? COLORS.tileCrossedLip
    : COLORS.tileIdleLip;

  const textColor = inCompletedLine
    ? '#3D2200'
    : crossed
    ? '#FFFFFF'
    : COLORS.textDark;

  const handlePressIn = () => {
    if (!interactive || crossed) return;
    Animated.spring(scaleAnim, {
      toValue: 0.92,
      speed: 45,
      bounciness: 0,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      speed: 30,
      bounciness: 10,
      useNativeDriver: true,
    }).start();
  };

  const handlePress = () => {
    if (!interactive || crossed) return;
    tapHaptic();
    playSound('tap');
    onPress(value);
  };

  const lipSize = compact ? 2 : 5;
  const radius = compact ? 7 : 12;

  return (
    <Animated.View
      style={[
        styles.tileOuter,
        {
          paddingBottom: lipSize,
          transform: [{ scale: scaleAnim }],
        },
      ]}
    >
      <Pressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={!interactive || crossed}
        style={styles.pressFill}
      >
        <View
          style={[
            styles.tileLip,
            {
              backgroundColor: lip,
              borderRadius: radius,
              top: lipSize,
            },
          ]}
        />
        <View
          style={[
            styles.tileFace,
            {
              backgroundColor: bg,
              borderRadius: radius,
              borderColor: isLastCalled
                ? COLORS.tileLastRing
                : inCompletedLine
                ? '#FEF08A'
                : crossed
                ? 'rgba(255,255,255,0.28)'
                : 'rgba(255,255,255,0.9)',
              borderWidth: isLastCalled ? (compact ? 2 : 3) : compact ? 1 : 1.5,
            },
          ]}
        >
          {!crossed && <View style={[styles.tileGloss, { borderRadius: radius - 3 }]} />}

          <Text
            style={[
              styles.tileNumber,
              {
                color: textColor,
                fontSize: compact ? 12 : 21,
                opacity: crossed && !inCompletedLine ? 0.55 : crossed ? 0.65 : 1,
              },
            ]}
          >
            {value}
          </Text>

          {crossed && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.stampWrap,
                {
                  opacity: stampAnim,
                  transform: [
                    {
                      scale: stampAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [1.7, 1],
                      }),
                    },
                  ],
                },
              ]}
            >
              <View
                style={[
                  styles.slash,
                  {
                    width: compact ? '72%' : '68%',
                    height: compact ? 2 : 3.5,
                    backgroundColor: inCompletedLine
                      ? 'rgba(120, 53, 15, 0.72)'
                      : 'rgba(255, 255, 255, 0.9)',
                    transform: [{ rotate: '45deg' }],
                  },
                ]}
              />
              <View
                style={[
                  styles.slash,
                  {
                    width: compact ? '72%' : '68%',
                    height: compact ? 2 : 3.5,
                    backgroundColor: inCompletedLine
                      ? 'rgba(120, 53, 15, 0.72)'
                      : 'rgba(255, 255, 255, 0.9)',
                    transform: [{ rotate: '-45deg' }],
                  },
                ]}
              />
            </Animated.View>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

interface BingoGridProps {
  board: Board;
  calledNumbers: readonly number[];
  completedLines: readonly LineId[];
  lastNumber: number | null;
  interactive: boolean;
  onSelectNumber?: (num: number) => void;
  compact?: boolean;
}

export function BingoGrid({
  board,
  calledNumbers,
  completedLines,
  lastNumber,
  interactive,
  onSelectNumber,
  compact = false,
}: BingoGridProps) {
  const calledSet = useMemo(() => new Set(calledNumbers), [calledNumbers]);
  const lineCellKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const lineId of completedLines) {
      for (const { row, col } of getLineCells(lineId)) {
        keys.add(`${row}-${col}`);
      }
    }
    return keys;
  }, [completedLines]);

  return (
    <View
      style={[
        styles.boardFrame,
        compact ? styles.boardFrameCompact : SHADOWS.panel,
        interactive && !compact && styles.boardFrameActive,
      ]}
    >
      {board.map((row, rIdx) => (
        <View key={`row-${rIdx}`} style={[styles.row, compact && styles.rowCompact]}>
          {row.map((num, cIdx) => (
            <GridTile
              key={`${rIdx}-${cIdx}-${num}`}
              value={num}
              crossed={calledSet.has(num)}
              inCompletedLine={lineCellKeys.has(`${rIdx}-${cIdx}`)}
              isLastCalled={lastNumber === num}
              interactive={interactive}
              compact={compact}
              onPress={(selected) => onSelectNumber?.(selected)}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  boardFrame: {
    backgroundColor: COLORS.panel,
    borderRadius: 22,
    padding: 10,
    gap: 8,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
  },
  boardFrameActive: {
    borderColor: COLORS.gold,
  },
  boardFrameCompact: {
    padding: 5,
    gap: 4,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  rowCompact: {
    gap: 4,
  },
  tileOuter: {
    flex: 1,
    aspectRatio: 1,
  },
  pressFill: {
    flex: 1,
    position: 'relative',
  },
  tileLip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  tileFace: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tileGloss: {
    position: 'absolute',
    top: 2,
    left: 3,
    right: 3,
    height: '38%',
    backgroundColor: 'rgba(255,255,255,0.65)',
  },
  tileNumber: {
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  stampWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slash: {
    position: 'absolute',
    borderRadius: 4,
  },
});
