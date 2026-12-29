import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { Board, GRID_SIZE, LineId, getLineCells } from '@bingo/contracts';
import { useGameStore } from '@/store/useGameStore';
import {
  BOARD_THEMES,
  BoardThemeDefinition,
  BoardThemeId,
  getEffectiveBoardTheme,
} from '@/theme/boardThemes';
import { SHADOWS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';
import { playSound } from '@/utils/sounds';

interface TileProps {
  value: number;
  crossed: boolean;
  inCompletedLine: boolean;
  isLastCalled: boolean;
  interactive: boolean;
  compact: boolean;
  theme: BoardThemeDefinition;
  onPress: (num: number) => void;
}

function GridTile({
  value,
  crossed,
  inCompletedLine,
  isLastCalled,
  interactive,
  compact,
  theme,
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
    ? theme.tileLineBg
    : crossed
    ? theme.tileCrossedBg
    : theme.tileIdleBg;

  const lip = inCompletedLine
    ? theme.tileLineLip
    : crossed
    ? theme.tileCrossedLip
    : theme.tileIdleLip;

  const textColor = inCompletedLine
    ? theme.tileLineText
    : crossed
    ? theme.tileCrossedText
    : theme.tileIdleText;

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
                ? theme.tileLastRing
                : inCompletedLine
                ? theme.tileLineBorder
                : crossed
                ? theme.tileCrossedBorder
                : theme.tileIdleBorder,
              borderWidth: isLastCalled ? (compact ? 2 : 3) : compact ? 1 : 1.5,
            },
          ]}
        >
          {!crossed && (
            <View
              style={[
                styles.tileGloss,
                {
                  borderRadius: radius - 3,
                  backgroundColor: `rgba(255,255,255,${theme.tileGlossOpacity})`,
                },
              ]}
            />
          )}

          <Text
            style={[
              styles.tileNumber,
              {
                color: textColor,
                fontSize: compact ? 12 : 21,
                opacity: crossed && theme.stampStyle === 'dab'
                  ? 0.92
                  : crossed && !inCompletedLine
                  ? 0.55
                  : crossed
                  ? 0.65
                  : 1,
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
              {theme.stampStyle === 'dab' ? (
                <View
                  style={{
                    width: '74%',
                    height: '74%',
                    borderRadius: 999,
                    backgroundColor: inCompletedLine
                      ? theme.stampLineColor
                      : theme.stampColor,
                    borderWidth: compact ? 1.5 : 2.5,
                    borderColor: inCompletedLine
                      ? theme.tileLineBorder
                      : theme.tileCrossedBorder,
                  }}
                />
              ) : (
                <>
                  <View
                    style={[
                      styles.slash,
                      {
                        width: compact ? '72%' : '68%',
                        height: compact ? 2 : 3.5,
                        backgroundColor: inCompletedLine
                          ? theme.stampLineColor
                          : theme.stampColor,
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
                          ? theme.stampLineColor
                          : theme.stampColor,
                        transform: [{ rotate: '-45deg' }],
                      },
                    ]}
                  />
                </>
              )}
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
  themeId?: BoardThemeId;
}

export function BingoGrid({
  board,
  calledNumbers,
  completedLines,
  lastNumber,
  interactive,
  onSelectNumber,
  compact = false,
  themeId,
}: BingoGridProps) {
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

  const [gridSize, setGridSize] = useState<{ width: number; height: number } | null>(null);
  const gap = compact ? 4 : 8;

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

  const strikeSegments = useMemo(() => {
    if (!gridSize || completedLines.length === 0) return [];
    const { width, height } = gridSize;
    const cellW = (width - gap * (GRID_SIZE - 1)) / GRID_SIZE;
    const cellH = (height - gap * (GRID_SIZE - 1)) / GRID_SIZE;
    const padX = cellW * 0.24;
    const padY = cellH * 0.24;

    const center = (row: number, col: number) => ({
      x: col * (cellW + gap) + cellW / 2,
      y: row * (cellH + gap) + cellH / 2,
    });

    return completedLines.map((lineId) => {
      const cells = getLineCells(lineId);
      const start = center(cells[0].row, cells[0].col);
      const end = center(cells[cells.length - 1].row, cells[cells.length - 1].col);

      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const signX = dx === 0 ? 0 : dx > 0 ? 1 : -1;
      const signY = dy === 0 ? 0 : dy > 0 ? 1 : -1;

      return {
        lineId,
        x1: start.x - signX * padX,
        y1: start.y - signY * padY,
        x2: end.x + signX * padX,
        y2: end.y + signY * padY,
      };
    });
  }, [gridSize, completedLines, gap]);

  const handleGridLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setGridSize((prev) =>
        prev && Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5
          ? prev
          : { width, height }
      );
    }
  };

  const outerStroke = compact ? 5 : 10;
  const innerStroke = compact ? 2.8 : 5.5;

  return (
    <View
      style={[
        styles.boardFrame,
        {
          backgroundColor: theme.frameBg,
          borderColor:
            interactive && !compact ? theme.frameActiveBorder : theme.frameBorder,
        },
        compact ? styles.boardFrameCompact : SHADOWS.panel,
      ]}
    >
      <View
        style={[styles.gridInner, compact && styles.gridInnerCompact]}
        onLayout={handleGridLayout}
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
                theme={theme}
                onPress={(selected) => onSelectNumber?.(selected)}
              />
            ))}
          </View>
        ))}

        {/* Vector strike-through lines across every completed row, column, and diagonal */}
        {gridSize && strikeSegments.length > 0 && (
          <Svg
            pointerEvents="none"
            width={gridSize.width}
            height={gridSize.height}
            style={StyleSheet.absoluteFill}
          >
            {strikeSegments.map((seg) => (
              <React.Fragment key={seg.lineId}>
                <Line
                  x1={seg.x1}
                  y1={seg.y1}
                  x2={seg.x2}
                  y2={seg.y2}
                  stroke={theme.strikeOuter}
                  strokeWidth={outerStroke}
                  strokeLinecap="round"
                />
                <Line
                  x1={seg.x1}
                  y1={seg.y1}
                  x2={seg.x2}
                  y2={seg.y2}
                  stroke={theme.strikeInner}
                  strokeWidth={innerStroke}
                  strokeLinecap="round"
                />
              </React.Fragment>
            ))}
          </Svg>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  boardFrame: {
    borderRadius: 22,
    padding: 10,
    borderWidth: 2,
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
  },
  gridInner: {
    position: 'relative',
    gap: 8,
  },
  gridInnerCompact: {
    gap: 4,
  },
  boardFrameCompact: {
    padding: 5,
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
