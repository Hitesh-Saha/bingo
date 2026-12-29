import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, SHADOWS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';
import {
  RANK_TIER_DEFINITIONS,
  RankTierInfo,
  getNextRankProgress,
  getRankTierInfo,
} from '@/utils/ranks';

interface TierTimelineModalProps {
  visible: boolean;
  onClose: () => void;
  eloRating: number;
  peakEloRating?: number;
  playerName?: string;
}

function formatRange(tier: RankTierInfo): string {
  if (tier.maxElo === null) return `${tier.minElo}+ ELO`;
  return `${tier.minElo} – ${tier.maxElo} ELO`;
}

export function TierTimelineModal({
  visible,
  onClose,
  eloRating,
  peakEloRating,
  playerName,
}: TierTimelineModalProps) {
  const effectivePeak = Math.max(eloRating, peakEloRating ?? eloRating);
  const currentInfo = getRankTierInfo(eloRating);
  const peakInfo = getRankTierInfo(effectivePeak);
  const progressInfo = getNextRankProgress(eloRating);

  const currentIdx = RANK_TIER_DEFINITIONS.findIndex(
    (t) => t.tier === currentInfo.tier
  );
  const peakIdx = RANK_TIER_DEFINITIONS.findIndex((t) => t.tier === peakInfo.tier);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.card, SHADOWS.panel]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>RANK TIMELINE</Text>
              <Text style={styles.subtitle}>
                {playerName ? `${playerName}'s progression` : 'PvP & Quick Play ELO tiers'}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                tapHaptic();
                onClose();
              }}
              hitSlop={10}
              accessibilityLabel="Close tier timeline"
            >
              <Ionicons name="close-circle" size={28} color={COLORS.textMuted} />
            </Pressable>
          </View>

          {/* Summary Strip */}
          <View style={styles.summaryRow}>
            <View style={styles.summaryBox}>
              <Text style={styles.summaryLbl}>CURRENT</Text>
              <Text style={[styles.summaryVal, { color: currentInfo.color }]}>
                {eloRating}
              </Text>
              <Text style={styles.summaryTier}>{currentInfo.label}</Text>
            </View>
            <View style={styles.summarySep} />
            <View style={styles.summaryBox}>
              <Text style={styles.summaryLbl}>PEAK</Text>
              <Text style={[styles.summaryVal, { color: peakInfo.color }]}>
                {effectivePeak}
              </Text>
              <Text style={styles.summaryTier}>{peakInfo.label}</Text>
            </View>
            <View style={styles.summarySep} />
            <View style={styles.summaryBox}>
              <Text style={styles.summaryLbl}>NEXT GOAL</Text>
              <Text style={[styles.summaryVal, { color: COLORS.gold }]}>
                {progressInfo.next ? `+${progressInfo.pointsNeeded}` : 'MAX'}
              </Text>
              <Text style={styles.summaryTier}>
                {progressInfo.next ? progressInfo.next.label : 'Legend'}
              </Text>
            </View>
          </View>

          {/* Timeline */}
          <ScrollView
            style={styles.timelineScroll}
            showsVerticalScrollIndicator={false}
          >
            {RANK_TIER_DEFINITIONS.map((tier, idx) => {
              const isCurrent = idx === currentIdx;
              const isReached = idx <= currentIdx;
              const isPeakOnly = idx === peakIdx && peakIdx > currentIdx;
              const isWithinPeak = idx > currentIdx && idx <= peakIdx;
              const isLast = idx === RANK_TIER_DEFINITIONS.length - 1;

              return (
                <View key={tier.tier} style={styles.stepRow}>
                  {/* Node + Rail */}
                  <View style={styles.railCol}>
                    <View
                      style={[
                        styles.node,
                        {
                          backgroundColor: isReached ? tier.bg : COLORS.panelInset,
                          borderColor: isReached
                            ? tier.color
                            : isWithinPeak
                              ? tier.color
                              : COLORS.panelBorder,
                        },
                        isCurrent && styles.nodeCurrent,
                      ]}
                    >
                      <Ionicons
                        name={isReached || isWithinPeak ? tier.icon : 'lock-closed'}
                        size={16}
                        color={isReached || isWithinPeak ? tier.color : COLORS.textMuted}
                      />
                    </View>
                    {!isLast && (
                      <View
                        style={[
                          styles.rail,
                          {
                            backgroundColor:
                              idx < currentIdx
                                ? tier.color
                                : idx < peakIdx
                                  ? 'rgba(255,255,255,0.22)'
                                  : COLORS.panelBorder,
                          },
                        ]}
                      />
                    )}
                  </View>

                  {/* Tier Card */}
                  <View
                    style={[
                      styles.stepCard,
                      isCurrent && {
                        borderColor: tier.color,
                        backgroundColor: tier.bg,
                      },
                      !isReached && !isWithinPeak && styles.stepCardLocked,
                    ]}
                  >
                    <View style={styles.stepTop}>
                      <Text
                        style={[
                          styles.stepTitle,
                          { color: isReached || isWithinPeak ? tier.color : COLORS.textSecondary },
                        ]}
                      >
                        {tier.label.toUpperCase()}
                      </Text>

                      <View style={styles.badgesRow}>
                        {isCurrent && (
                          <View style={[styles.statusPill, { backgroundColor: tier.color }]}>
                            <Text style={styles.statusPillTextDark}>CURRENT</Text>
                          </View>
                        )}
                        {isPeakOnly && (
                          <View style={styles.peakPill}>
                            <Text style={[styles.peakPillText, { color: tier.color }]}>
                              PEAK
                            </Text>
                          </View>
                        )}
                        {!isCurrent && isReached && (
                          <Ionicons name="checkmark-circle" size={16} color={COLORS.emeraldBright} />
                        )}
                      </View>
                    </View>

                    <Text style={styles.stepRange}>{formatRange(tier)}</Text>

                    {isCurrent && (
                      <View style={styles.progressWrap}>
                        <View style={styles.progressTrack}>
                          <View
                            style={[
                              styles.progressFill,
                              {
                                width: `${Math.round(progressInfo.progress * 100)}%`,
                                backgroundColor: tier.color,
                              },
                            ]}
                          />
                        </View>
                        <Text style={styles.progressHint}>
                          {progressInfo.next
                            ? `${progressInfo.pointsNeeded} ELO to ${progressInfo.next.label}`
                            : 'Highest rank achieved!'}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              );
            })}
          </ScrollView>

          <Text style={styles.footerNote}>
            Wins grant at least +50 ELO (boosted by speed, fewer moves, line margin &amp; clutch tie-breaks). Losses drop ELO down to a minimum of 0.
          </Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 6, 26, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
    backgroundColor: COLORS.panel,
    borderRadius: 24,
    padding: 18,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 1,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.panelInset,
    borderRadius: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.panelBorder,
  },
  summaryBox: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  summarySep: {
    width: 1,
    height: 34,
    backgroundColor: COLORS.panelBorder,
  },
  summaryLbl: {
    color: COLORS.textMuted,
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  summaryVal: {
    fontSize: 17,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  summaryTier: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  timelineScroll: {
    flexGrow: 0,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 12,
  },
  railCol: {
    width: 36,
    alignItems: 'center',
  },
  node: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeCurrent: {
    transform: [{ scale: 1.1 }],
  },
  rail: {
    width: 3,
    flex: 1,
    minHeight: 16,
    marginVertical: 4,
    borderRadius: 2,
  },
  stepCard: {
    flex: 1,
    backgroundColor: COLORS.panelInset,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    marginBottom: 10,
    gap: 4,
  },
  stepCardLocked: {
    opacity: 0.62,
  },
  stepTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  statusPillTextDark: {
    color: '#1C1440',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  peakPill: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  peakPillText: {
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  stepRange: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressWrap: {
    gap: 4,
    marginTop: 4,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.28)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressHint: {
    color: COLORS.textPrimary,
    fontSize: 10.5,
    fontWeight: '700',
  },
  footerNote: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '600',
    textAlign: 'center',
  },
});
