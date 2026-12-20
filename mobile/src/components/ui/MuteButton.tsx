import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useGameStore } from '@/store/useGameStore';
import { COLORS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';

export function MuteButton() {
  const muted = useGameStore((s) => s.muted);
  const toggleMuted = useGameStore((s) => s.toggleMuted);

  return (
    <Pressable
      onPress={() => {
        tapHaptic();
        void toggleMuted();
      }}
      style={[styles.btn, muted && styles.btnMuted]}
      hitSlop={8}
      accessibilityLabel={muted ? 'Unmute sounds' : 'Mute sounds'}
    >
      <Ionicons
        name={muted ? 'volume-mute' : 'volume-high'}
        size={18}
        color={muted ? COLORS.coral : COLORS.gold}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnMuted: {
    borderColor: COLORS.coral,
    backgroundColor: 'rgba(255, 90, 95, 0.14)',
  },
});
