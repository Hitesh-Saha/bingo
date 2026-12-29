import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Line } from 'react-native-svg';
import {
  BOARD_THEME_LIST,
  BoardThemeDefinition,
  BoardThemeId,
  isBoardThemeUnlocked,
} from '@/theme/boardThemes';
import { COLORS, SHADOWS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';

function MiniBoardPreview({ theme }: { theme: BoardThemeDefinition }) {
  // Row 0 = completed line with strike, Row 1 = idle/crossed/last-called
  const cells = [
    { num: 7, state: 'line' as const },
    { num: 14, state: 'line' as const },
    { num: 21, state: 'line' as const },
    { num: 3, state: 'idle' as const },
    { num: 12, state: 'crossed' as const },
    { num: 25, state: 'last' as const },
  ];

  return (
    <View
      style={[
        styles.miniFrame,
        { backgroundColor: theme.frameBg, borderColor: theme.frameBorder },
      ]}
    >
      <View style={styles.miniRow}>
        {cells.slice(0, 3).map((cell) => (
          <View
            key={cell.num}
            style={[
              styles.miniTile,
              {
                backgroundColor: theme.tileLineBg,
                borderColor: theme.tileLineBorder,
              },
            ]}
          >
            <Text style={[styles.miniNum, { color: theme.tileLineText }]}>{cell.num}</Text>
          </View>
        ))}
        <Svg pointerEvents="none" width="100%" height={24} style={styles.miniStrike}>
          <Line
            x1="8%"
            y1="12"
            x2="92%"
            y2="12"
            stroke={theme.strikeOuter}
            strokeWidth={4}
            strokeLinecap="round"
          />
          <Line
            x1="8%"
            y1="12"
            x2="92%"
            y2="12"
            stroke={theme.strikeInner}
            strokeWidth={2.2}
            strokeLinecap="round"
          />
        </Svg>
      </View>

      <View style={styles.miniRow}>
        {cells.slice(3, 6).map((cell) => {
          const isCrossed = cell.state === 'crossed' || cell.state === 'last';
          return (
            <View
              key={cell.num}
              style={[
                styles.miniTile,
                {
                  backgroundColor: isCrossed ? theme.tileCrossedBg : theme.tileIdleBg,
                  borderColor:
                    cell.state === 'last'
                      ? theme.tileLastRing
                      : isCrossed
                      ? theme.tileCrossedBorder
                      : theme.tileIdleBorder,
                  borderWidth: cell.state === 'last' ? 1.8 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.miniNum,
                  { color: isCrossed ? theme.tileCrossedText : theme.tileIdleText },
                ]}
              >
                {cell.num}
              </Text>
              {isCrossed && theme.stampStyle === 'dab' && (
                <View
                  style={[
                    styles.miniDab,
                    { backgroundColor: theme.stampColor },
                  ]}
                />
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

interface BoardThemePickerProps {
  selectedThemeId: BoardThemeId;
  unlockedAchievements: readonly string[];
  unlockedBoardThemes?: readonly string[];
  isGuest: boolean;
  embedded?: boolean;
  onSelectTheme: (themeId: BoardThemeId) => void;
  onLockedPress?: (theme: BoardThemeDefinition) => void;
}

export function BoardThemePicker({
  selectedThemeId,
  unlockedAchievements,
  unlockedBoardThemes,
  isGuest,
  embedded = false,
  onSelectTheme,
  onLockedPress,
}: BoardThemePickerProps) {
  return (
    <View style={embedded ? styles.embeddedWrap : [styles.card, SHADOWS.panel]}>
      {!embedded && (
        <View style={styles.sectionHeader}>
          <Ionicons name="color-palette" size={18} color={COLORS.gold} />
          <Text style={styles.sectionTitle}>BOARD THEME</Text>
        </View>
      )}

      <Text style={styles.helperText}>
        {isGuest
          ? 'Royal Arcade & Neon Arcade are free. Sign in and hit milestones to unlock all 10 boards!'
          : `${BOARD_THEME_LIST.filter((t) => isBoardThemeUnlocked(t.id, unlockedAchievements, isGuest, unlockedBoardThemes)).length}/${BOARD_THEME_LIST.length} boards unlocked • Synced to database.`}
      </Text>

      <View style={styles.list}>
        {BOARD_THEME_LIST.map((theme) => {
          const unlocked = isBoardThemeUnlocked(
            theme.id,
            unlockedAchievements,
            isGuest,
            unlockedBoardThemes
          );
          const active = unlocked && selectedThemeId === theme.id;

          return (
            <Pressable
              key={theme.id}
              onPress={() => {
                if (!unlocked) {
                  errorHaptic();
                  onLockedPress?.(theme);
                  return;
                }
                tapHaptic();
                onSelectTheme(theme.id);
              }}
              style={[
                styles.themeRow,
                active && styles.themeRowActive,
                !unlocked && styles.themeRowLocked,
              ]}
              accessibilityLabel={`${theme.name} board theme${unlocked ? '' : ', locked'}`}
            >
              <MiniBoardPreview theme={theme} />

              <View style={styles.info}>
                <View style={styles.titleRow}>
                  <Text style={styles.themeName} numberOfLines={1}>
                    {theme.name}
                  </Text>
                  <View style={styles.swatches}>
                    {theme.previewSwatches.map((hex, i) => (
                      <View
                        key={`${theme.id}-${i}`}
                        style={[styles.swatchDot, { backgroundColor: hex }]}
                      />
                    ))}
                  </View>
                </View>

                <Text style={styles.tagline} numberOfLines={1}>
                  {theme.tagline}
                </Text>

                {unlocked ? (
                  <View style={[styles.statusPill, active ? styles.activePill : styles.unlockedPill]}>
                    <Ionicons
                      name={active ? 'checkmark-circle' : 'sparkles'}
                      size={11}
                      color={active ? COLORS.bgDeep : COLORS.emeraldBright}
                    />
                    <Text
                      style={[
                        styles.statusText,
                        { color: active ? COLORS.bgDeep : COLORS.emeraldBright },
                      ]}
                    >
                      {active ? 'ACTIVE' : theme.unlockHint.toUpperCase()}
                    </Text>
                  </View>
                ) : (
                  <View style={[styles.statusPill, styles.lockedPill]}>
                    <Ionicons name="lock-closed" size={11} color={COLORS.gold} />
                    <Text style={[styles.statusText, { color: COLORS.gold }]}>
                      {isGuest ? 'SIGN IN • ' : ''}
                      {theme.unlockHint}
                    </Text>
                  </View>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.panel,
    borderRadius: 22,
    padding: 16,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 10,
  },
  embeddedWrap: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionTitle: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  helperText: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 16,
  },
  list: {
    gap: 10,
  },
  themeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.panelInset,
    borderRadius: 16,
    padding: 10,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
  },
  themeRowActive: {
    borderColor: COLORS.gold,
    backgroundColor: COLORS.panelLight,
  },
  themeRowLocked: {
    opacity: 0.72,
  },
  miniFrame: {
    width: 92,
    padding: 5,
    borderRadius: 11,
    borderWidth: 1.5,
    gap: 4,
  },
  miniRow: {
    flexDirection: 'row',
    gap: 4,
    position: 'relative',
  },
  miniTile: {
    flex: 1,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  miniNum: {
    fontSize: 10,
    fontWeight: '900',
  },
  miniStrike: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  miniDab: {
    position: 'absolute',
    width: 17,
    height: 17,
    borderRadius: 9,
  },
  info: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  themeName: {
    color: COLORS.textPrimary,
    fontSize: 14.5,
    fontWeight: '900',
    flexShrink: 1,
  },
  swatches: {
    flexDirection: 'row',
    gap: 4,
  },
  swatchDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  tagline: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: 2,
  },
  activePill: {
    backgroundColor: COLORS.gold,
  },
  unlockedPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.16)',
  },
  lockedPill: {
    backgroundColor: 'rgba(255, 212, 59, 0.12)',
  },
  statusText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
});
