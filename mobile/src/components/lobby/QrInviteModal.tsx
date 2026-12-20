import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { COLORS, SHADOWS } from '@/theme/colors';

interface QrInviteModalProps {
  visible: boolean;
  roomId: string;
  onClose: () => void;
}

export function QrInviteModal({ visible, roomId, onClose }: QrInviteModalProps) {
  const inviteUrl = `bingo://lobby/${roomId}`;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, SHADOWS.panel]}>
          <View style={styles.header}>
            <Text style={styles.title}>SCAN TO JOIN</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <View style={styles.qrFrame}>
            <QRCode value={inviteUrl} size={196} backgroundColor="#FFFFFF" color="#1C1440" />
          </View>

          <Text style={styles.code}>{roomId}</Text>
          <Text style={styles.link}>{inviteUrl}</Text>

          <ArcadeButton
            label="Done"
            variant="purple"
            size="md"
            onPress={onClose}
            style={{ width: '100%' }}
          />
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
    padding: 22,
  },
  card: {
    width: '100%',
    maxWidth: 330,
    backgroundColor: COLORS.panel,
    borderRadius: 26,
    padding: 22,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.gold,
    gap: 12,
  },
  header: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: COLORS.gold,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  qrFrame: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    marginVertical: 4,
  },
  code: {
    color: COLORS.textPrimary,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 5,
  },
  link: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
});
