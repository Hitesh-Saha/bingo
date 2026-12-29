import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  BOT_DIFFICULTIES,
  BOT_PROFILES,
  BotDifficulty,
  DEFAULT_TURN_DURATION_SECONDS,
  TURN_DURATION_OPTIONS,
  TurnDurationSeconds,
} from '@bingo/contracts';
import { BoardThemeChipButton, BoardThemeModal } from '@/components/settings/BoardThemeModal';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { COLORS, SHADOWS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';

interface BotSetupModalProps {
  visible: boolean;
  loading?: boolean;
  onClose: () => void;
  onStart: (difficulty: BotDifficulty, turnDurationSeconds: TurnDurationSeconds) => void;
}

export function BotSetupModal({
  visible,
  loading = false,
  onClose,
  onStart,
}: BotSetupModalProps) {
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [turnDuration, setTurnDuration] = useState<TurnDurationSeconds>(
    DEFAULT_TURN_DURATION_SECONDS
  );
  const [themeOpen, setThemeOpen] = useState(false);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, SHADOWS.panel]}>
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Ionicons name="hardware-chip" size={20} color={COLORS.gold} />
              <Text style={styles.title}>SOLO VS. AI BOT</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <Text style={styles.sectionLabel}>SELECT DIFFICULTY</Text>
          <View style={styles.difficultyList}>
            {BOT_DIFFICULTIES.map((diff) => {
              const profile = BOT_PROFILES[diff];
              const active = difficulty === diff;
              return (
                <Pressable
                  key={diff}
                  onPress={() => {
                    tapHaptic();
                    setDifficulty(diff);
                  }}
                  style={[
                    styles.diffCard,
                    active && { borderColor: profile.color, backgroundColor: COLORS.panelLight },
                  ]}
                >
                  <View style={[styles.diffDot, { backgroundColor: profile.color }]}>
                    <Ionicons
                      name={diff === 'easy' ? 'happy' : diff === 'medium' ? 'bulb' : 'flame'}
                      size={18}
                      color="#FFFFFF"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.diffTitle, active && { color: COLORS.gold }]}>
                      {profile.label} • {profile.name}
                    </Text>
                    <Text style={styles.diffDesc}>{profile.desc}</Text>
                  </View>
                  {active && <Ionicons name="checkmark-circle" size={22} color={profile.color} />}
                </Pressable>
              );
            })}
          </View>

          <View style={styles.timerRow}>
            <View style={styles.timerLabelWrap}>
              <Ionicons name="timer" size={16} color={COLORS.gold} />
              <Text style={styles.sectionLabel}>TIMER</Text>
            </View>
            <View style={styles.timerOptions}>
              {TURN_DURATION_OPTIONS.map((sec) => {
                const active = turnDuration === sec;
                return (
                  <Pressable
                    key={sec}
                    onPress={() => {
                      tapHaptic();
                      setTurnDuration(sec);
                    }}
                    style={[styles.timerPill, active && styles.timerPillActive]}
                  >
                    <Text style={[styles.timerText, active && styles.timerTextActive]}>
                      {sec}s
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <BoardThemeChipButton onPress={() => setThemeOpen(true)} />

          <ArcadeButton
            label="Start Practice Match"
            variant="emerald"
            loading={loading}
            icon={<Ionicons name="play" size={20} color="#FFFFFF" />}
            onPress={() => onStart(difficulty, turnDuration)}
          />
        </View>
      </View>

      <BoardThemeModal visible={themeOpen} onClose={() => setThemeOpen(false)} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 6, 26, 0.84)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.panel,
    borderRadius: 24,
    padding: 20,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 14,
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
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  difficultyList: {
    gap: 8,
  },
  diffCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 15,
    backgroundColor: COLORS.panelInset,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
  },
  diffDot: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diffTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '900',
  },
  diffDesc: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 1,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  timerLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  timerOptions: {
    flexDirection: 'row',
    gap: 6,
  },
  timerPill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: COLORS.panelInset,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
  },
  timerPillActive: {
    backgroundColor: COLORS.gold,
    borderColor: '#FFFFFF',
  },
  timerText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '900',
  },
  timerTextActive: {
    color: '#1C1440',
  },
});
