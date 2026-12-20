import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Board, CellCoord } from '@bingo/contracts';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { COLORS, SHADOWS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';

interface DraftBoardModalProps {
  visible: boolean;
  board: Board | null;
  isReady: boolean;
  onClose: () => void;
  onReshuffle: () => Promise<void>;
  onSwapCells: (from: CellCoord, to: CellCoord) => Promise<void>;
  onToggleReady: (ready: boolean) => Promise<void>;
}

export function DraftBoardModal({
  visible,
  board,
  isReady,
  onClose,
  onReshuffle,
  onSwapCells,
  onToggleReady,
}: DraftBoardModalProps) {
  const [selected, setSelected] = useState<CellCoord | null>(null);
  const [busy, setBusy] = useState(false);

  const handleCellPress = async (coord: CellCoord) => {
    tapHaptic();
    if (!selected) {
      setSelected(coord);
      return;
    }
    if (selected.row === coord.row && selected.col === coord.col) {
      setSelected(null);
      return;
    }
    setBusy(true);
    const from = selected;
    setSelected(null);
    try {
      await onSwapCells(from, coord);
    } finally {
      setBusy(false);
    }
  };

  const handleReshuffle = async () => {
    setSelected(null);
    setBusy(true);
    try {
      await onReshuffle();
    } finally {
      setBusy(false);
    }
  };

  const handleLockToggle = async () => {
    setSelected(null);
    setBusy(true);
    try {
      await onToggleReady(!isReady);
      if (!isReady) onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, SHADOWS.panel]}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>ARRANGE YOUR BOARD</Text>
              <Text style={styles.sub}>
                {selected ? 'Tap a second tile to swap!' : 'Tap any 2 numbers to swap positions'}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>

          {board && (
            <View style={styles.grid}>
              {board.map((row, rIdx) => (
                <View key={`dr-${rIdx}`} style={styles.row}>
                  {row.map((num, cIdx) => {
                    const isPicked = selected?.row === rIdx && selected?.col === cIdx;
                    return (
                      <Pressable
                        key={`dc-${rIdx}-${cIdx}`}
                        onPress={() => void handleCellPress({ row: rIdx, col: cIdx })}
                        disabled={busy}
                        style={[styles.cell, isPicked && styles.cellSelected]}
                      >
                        <Text style={[styles.cellText, isPicked && styles.cellTextSelected]}>
                          {num}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          )}

          <View style={styles.actions}>
            <ArcadeButton
              label="Reshuffle"
              variant="amber"
              size="md"
              loading={busy}
              icon={<Ionicons name="shuffle" size={18} color="#FFFFFF" />}
              onPress={() => void handleReshuffle()}
              style={{ flex: 1 }}
            />
            <ArcadeButton
              label={isReady ? 'Unlock' : 'Lock In'}
              variant={isReady ? 'slate' : 'emerald'}
              size="md"
              loading={busy}
              icon={
                <Ionicons
                  name={isReady ? 'lock-open' : 'checkmark-circle'}
                  size={18}
                  color="#FFFFFF"
                />
              }
              onPress={() => void handleLockToggle()}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 6, 26, 0.84)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.panel,
    borderRadius: 24,
    padding: 18,
    borderWidth: 2,
    borderColor: COLORS.panelBorder,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  sub: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  grid: {
    backgroundColor: COLORS.panelInset,
    borderRadius: 16,
    padding: 8,
    gap: 6,
    borderWidth: 1.5,
    borderColor: COLORS.panelBorder,
  },
  row: {
    flexDirection: 'row',
    gap: 6,
  },
  cell: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: 10,
    backgroundColor: COLORS.tileIdleBg,
    borderBottomWidth: 3,
    borderBottomColor: COLORS.tileIdleLip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellSelected: {
    backgroundColor: COLORS.gold,
    borderBottomColor: COLORS.goldLip,
    transform: [{ scale: 1.06 }],
  },
  cellText: {
    color: COLORS.textDark,
    fontSize: 18,
    fontWeight: '900',
  },
  cellTextSelected: {
    color: '#1C1440',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
});
