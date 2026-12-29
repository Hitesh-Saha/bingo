import { useEffect } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BoardThemePicker } from '@/components/settings/BoardThemePicker';
import { fetchPlayerThemes, savePlayerBoardTheme } from '@/services/themesApi';
import { useGameStore } from '@/store/useGameStore';
import { BOARD_THEMES, BoardThemeId, getEffectiveBoardTheme } from '@/theme/boardThemes';
import { COLORS, SHADOWS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';

interface BoardThemeModalProps {
  visible: boolean;
  onClose: () => void;
}

export function BoardThemeModal({ visible, onClose }: BoardThemeModalProps) {
  const playerId = useGameStore((s) => s.playerId);
  const isGuest = useGameStore((s) => s.isGuest);
  const boardTheme = useGameStore((s) => s.boardTheme);
  const unlockedBoardThemes = useGameStore((s) => s.unlockedBoardThemes);
  const unlockedAchievements = useGameStore((s) => s.unlockedAchievements);
  const setBoardTheme = useGameStore((s) => s.setBoardTheme);
  const applyThemeProfile = useGameStore((s) => s.applyThemeProfile);
  const showToast = useGameStore((s) => s.showToast);

  useEffect(() => {
    if (!visible || !playerId || isGuest) return;
    let active = true;
    void fetchPlayerThemes(playerId)
      .then((profile) => {
        if (active && profile) {
          void applyThemeProfile(profile);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [visible, playerId, isGuest, applyThemeProfile]);

  const effectiveTheme = getEffectiveBoardTheme(
    boardTheme,
    unlockedAchievements,
    isGuest,
    unlockedBoardThemes
  );

  const handleSelect = async (themeId: BoardThemeId) => {
    await setBoardTheme(themeId);
    if (!isGuest && playerId) {
      try {
        const res = await savePlayerBoardTheme(playerId, themeId);
        if (res.ok) {
          await applyThemeProfile(res.profile);
        } else {
          errorHaptic();
          showToast({ variant: 'warning', message: res.error });
          return;
        }
      } catch {
        // Keep local selection when offline
      }
    }
    showToast({
      variant: 'success',
      message: `Switched board to ${BOARD_THEMES[themeId].name}!`,
      autoDismissMs: 1800,
    });
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, SHADOWS.panel]}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="color-palette" size={20} color={COLORS.gold} />
              <Text style={styles.title}>CHOOSE BOARD</Text>
            </View>
            <Pressable
              onPress={() => {
                tapHaptic();
                onClose();
              }}
              hitSlop={10}
              accessibilityLabel="Close board theme picker"
            >
              <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
            <BoardThemePicker
              selectedThemeId={effectiveTheme.id}
              unlockedAchievements={unlockedAchievements}
              unlockedBoardThemes={unlockedBoardThemes}
              isGuest={isGuest}
              embedded
              onSelectTheme={(id) => void handleSelect(id)}
              onLockedPress={(theme) => {
                showToast({
                  variant: 'info',
                  title: 'BOARD LOCKED',
                  message: isGuest
                    ? `Sign in and complete "${theme.unlockHint}" to unlock ${theme.name}.`
                    : theme.unlockHint,
                  autoDismissMs: 3200,
                });
              }}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Compact selector chip used inside Lobby, Bot Setup, and Quick Play modals.
 */
export function BoardThemeChipButton({
  onPress,
}: {
  onPress: () => void;
}) {
  const boardTheme = useGameStore((s) => s.boardTheme);
  const unlockedBoardThemes = useGameStore((s) => s.unlockedBoardThemes);
  const unlockedAchievements = useGameStore((s) => s.unlockedAchievements);
  const isGuest = useGameStore((s) => s.isGuest);

  const active = getEffectiveBoardTheme(
    boardTheme,
    unlockedAchievements,
    isGuest,
    unlockedBoardThemes
  );

  return (
    <Pressable
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      style={({ pressed }) => [styles.chipBtn, pressed && styles.chipBtnPressed]}
      accessibilityLabel="Switch board theme"
    >
      <View style={styles.chipLeft}>
        <View style={styles.chipDots}>
          {active.previewSwatches.map((hex, idx) => (
            <View
              key={`${active.id}-${idx}`}
              style={[styles.chipDot, { backgroundColor: hex }]}
            />
          ))}
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.chipLabel}>BOARD THEME</Text>
          <Text style={styles.chipName} numberOfLines={1}>
            {active.name}
          </Text>
        </View>
      </View>
      <View style={styles.chipAction}>
        <Text style={styles.chipActionText}>Switch</Text>
        <Ionicons name="chevron-forward" size={13} color={COLORS.gold} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 6, 26, 0.86)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '84%',
    backgroundColor: COLORS.panel,
    borderRadius: 24,
    padding: 18,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
  },
  scroll: {
    paddingBottom: 6,
  },
  chipBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.panelInset,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    gap: 8,
  },
  chipBtnPressed: {
    borderColor: COLORS.gold,
    opacity: 0.9,
  },
  chipLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  chipDots: {
    flexDirection: 'row',
    gap: 3,
  },
  chipDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  chipLabel: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1,
  },
  chipName: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  chipAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(255, 212, 59, 0.14)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  chipActionText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '900',
  },
});
