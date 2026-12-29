import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getRankTierInfo } from '@/utils/ranks';

interface RankBadgeProps {
  eloRating: number;
  compact?: boolean;
  showElo?: boolean;
}

export function RankBadge({ eloRating, compact = false, showElo = true }: RankBadgeProps) {
  const info = getRankTierInfo(eloRating);
  return (
    <View
      style={[
        styles.pill,
        compact && styles.pillCompact,
        { backgroundColor: info.bg, borderColor: info.color },
      ]}
    >
      <Ionicons name={info.icon} size={compact ? 11 : 13} color={info.color} />
      <Text
        style={[
          styles.label,
          compact && styles.labelCompact,
          { color: info.color },
        ]}
      >
        {info.label.toUpperCase()}
        {showElo ? ` • ${eloRating}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1.5,
    alignSelf: 'flex-start',
  },
  pillCompact: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    gap: 3,
    borderWidth: 1,
  },
  label: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.7,
  },
  labelCompact: {
    fontSize: 9.5,
    letterSpacing: 0.4,
  },
});
