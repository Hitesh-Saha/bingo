import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BoardThemePicker } from '@/components/settings/BoardThemePicker';
import { GameBackdrop } from '@/components/ui/GameBackdrop';
import { supabaseAuth } from '@/config/supabase';
import { fetchPlayerThemes, savePlayerBoardTheme } from '@/services/themesApi';
import { useGameStore } from '@/store/useGameStore';
import {
  BOARD_THEME_LIST,
  BoardThemeId,
  getEffectiveBoardTheme,
  isBoardThemeUnlocked,
} from '@/theme/boardThemes';
import { COLORS } from '@/theme/colors';
import { errorHaptic, tapHaptic } from '@/utils/haptics';

export default function ThemesScreen() {
  const router = useRouter();
  const authUser = useGameStore((s) => s.authUser);
  const playerId = useGameStore((s) => s.playerId);
  const isGuest = useGameStore((s) => s.isGuest);
  const boardTheme = useGameStore((s) => s.boardTheme);
  const unlockedBoardThemes = useGameStore((s) => s.unlockedBoardThemes);
  const unlockedAchievements = useGameStore((s) => s.unlockedAchievements);
  const setBoardTheme = useGameStore((s) => s.setBoardTheme);
  const applyThemeProfile = useGameStore((s) => s.applyThemeProfile);
  const setAuthUser = useGameStore((s) => s.setAuthUser);
  const showToast = useGameStore((s) => s.showToast);

  useEffect(() => {
    if (!authUser) return;
    let active = true;
    void fetchPlayerThemes(authUser.id)
      .then((profile) => {
        if (active && profile) {
          void applyThemeProfile(profile);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authUser, applyThemeProfile]);

  const effectiveTheme = getEffectiveBoardTheme(
    boardTheme,
    unlockedAchievements,
    isGuest,
    unlockedBoardThemes
  );

  const unlockedCount = BOARD_THEME_LIST.filter((t) =>
    isBoardThemeUnlocked(t.id, unlockedAchievements, isGuest, unlockedBoardThemes)
  ).length;

  const handleSelectTheme = async (themeId: BoardThemeId) => {
    await setBoardTheme(themeId);
    if (!isGuest && playerId) {
      try {
        const res = await savePlayerBoardTheme(playerId, themeId);
        if (res.ok) {
          await applyThemeProfile(res.profile);
        } else {
          errorHaptic();
          showToast({ variant: 'error', message: res.error });
          return;
        }
      } catch {
        // Keep local selection when offline
      }
    }
    if (authUser && supabaseAuth) {
      const { error } = await supabaseAuth.auth.updateUser({
        data: { board_theme: themeId },
      });
      if (!error) {
        setAuthUser({ ...authUser, boardTheme: themeId });
      }
    }
    showToast({
      variant: 'success',
      message: `Board theme set to ${BOARD_THEME_LIST.find((t) => t.id === themeId)?.name ?? themeId}!`,
      autoDismissMs: 2200,
    });
  };

  return (
    <GameBackdrop>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.header}>
            <Pressable
              onPress={() => {
                tapHaptic();
                router.back();
              }}
              style={styles.backBtn}
              hitSlop={8}
              accessibilityLabel="Go back"
            >
              <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
            </Pressable>
            <Text style={styles.headerTitle}>BOARD THEMES</Text>
            <View style={styles.countPill}>
              <Text style={styles.countText}>
                {unlockedCount}/{BOARD_THEME_LIST.length}
              </Text>
            </View>
          </View>

          <BoardThemePicker
            selectedThemeId={effectiveTheme.id}
            unlockedAchievements={unlockedAchievements}
            unlockedBoardThemes={unlockedBoardThemes}
            isGuest={isGuest}
            onSelectTheme={(id) => void handleSelectTheme(id)}
            onLockedPress={(theme) => {
              showToast({
                variant: 'info',
                title: 'BOARD LOCKED',
                message: isGuest
                  ? `Sign in and complete "${theme.unlockHint}" to unlock ${theme.name}.`
                  : theme.unlockHint,
                autoDismissMs: 3500,
              });
            }}
          />
        </ScrollView>
      </SafeAreaView>
    </GameBackdrop>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingVertical: 12,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.6,
  },
  countPill: {
    minWidth: 44,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 212, 59, 0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 212, 59, 0.45)',
    alignItems: 'center',
  },
  countText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '900',
  },
});
