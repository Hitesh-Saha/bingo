import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ACHIEVEMENT_DEFINITIONS, AchievementId } from '@bingo/contracts';
import { COLORS } from '@/theme/colors';

interface AchievementsGridProps {
  unlockedIds: readonly AchievementId[];
}

export function AchievementsGrid({ unlockedIds }: AchievementsGridProps) {
  const unlockedSet = new Set(unlockedIds);

  return (
    <View style={styles.wrap}>
      <Text style={styles.summary}>
        {unlockedIds.length} / {ACHIEVEMENT_DEFINITIONS.length} BADGES UNLOCKED
      </Text>
      <View style={styles.grid}>
        {ACHIEVEMENT_DEFINITIONS.map((badge) => {
          const unlocked = unlockedSet.has(badge.id);
          return (
            <View
              key={badge.id}
              style={[
                styles.card,
                unlocked && { borderColor: badge.color, backgroundColor: COLORS.panelLight },
              ]}
            >
              <View
                style={[
                  styles.iconRing,
                  {
                    backgroundColor: unlocked ? badge.color : COLORS.panelInset,
                    borderColor: unlocked ? '#FFFFFF' : COLORS.panelBorder,
                  },
                ]}
              >
                <Ionicons
                  name={badge.icon as keyof typeof Ionicons.glyphMap}
                  size={20}
                  color={unlocked ? '#1C1440' : COLORS.textMuted}
                />
              </View>
              <Text style={[styles.title, !unlocked && styles.dimText]} numberOfLines={1}>
                {badge.title}
              </Text>
              <Text style={styles.desc} numberOfLines={2}>
                {badge.desc}
              </Text>
              <View style={[styles.statusPill, unlocked && { backgroundColor: badge.color }]}>
                <Text style={[styles.statusText, unlocked && { color: '#1C1440' }]}>
                  {unlocked ? 'UNLOCKED' : 'LOCKED'}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
    paddingBottom: 24,
  },
  summary: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  card: {
    width: '48.3%',
    backgroundColor: COLORS.panel,
    borderRadius: 18,
    padding: 13,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    gap: 6,
  },
  iconRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '900',
    textAlign: 'center',
  },
  dimText: {
    color: COLORS.textSecondary,
  },
  desc: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    minHeight: 30,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: COLORS.panelInset,
    marginTop: 2,
  },
  statusText: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
});
