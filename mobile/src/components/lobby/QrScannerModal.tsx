import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { ArcadeButton } from '@/components/ui/ArcadeButton';
import { COLORS, SHADOWS } from '@/theme/colors';

function extractRoomCode(raw: string): string | null {
  const trimmed = raw.trim();
  const deepLinkMatch = trimmed.match(/bingo:\/\/lobby\/([A-Za-z0-9]{6})/i);
  if (deepLinkMatch) return deepLinkMatch[1].toUpperCase();
  const codeMatch = trimmed.match(/^[A-Za-z2-9]{6}$/);
  if (codeMatch) return trimmed.toUpperCase();
  return null;
}

interface QrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScannedRoomCode: (roomCode: string) => void;
}

export function QrScannerModal({
  visible,
  onClose,
  onScannedRoomCode,
}: QrScannerModalProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  const handleClose = () => {
    setScanned(false);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, SHADOWS.panel]}>
          <View style={styles.header}>
            <Text style={styles.title}>SCAN INVITE QR</Text>
            <Pressable onPress={handleClose} hitSlop={10}>
              <Ionicons name="close-circle" size={26} color={COLORS.textMuted} />
            </Pressable>
          </View>

          {Platform.OS === 'web' ? (
            <View style={styles.notice}>
              <Ionicons name="phone-portrait-outline" size={34} color={COLORS.gold} />
              <Text style={styles.noticeText}>
                QR scanning is best on iOS & Android. On Web, enter the 6-character code or open the invite link.
              </Text>
            </View>
          ) : !permission?.granted ? (
            <View style={styles.notice}>
              <Ionicons name="camera-outline" size={36} color={COLORS.gold} />
              <Text style={styles.noticeText}>
                Camera permission is needed to scan your friend's BINGO QR invite.
              </Text>
              <ArcadeButton
                label="Allow Camera"
                variant="emerald"
                size="md"
                onPress={() => void requestPermission()}
              />
            </View>
          ) : (
            <View style={styles.cameraWrap}>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={({ data }) => {
                  if (scanned) return;
                  const code = extractRoomCode(data);
                  if (code) {
                    setScanned(true);
                    onScannedRoomCode(code);
                    handleClose();
                  }
                }}
              />
              <View style={styles.reticle} pointerEvents="none" />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 6, 26, 0.86)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 360,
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
    alignItems: 'center',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1,
  },
  cameraWrap: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000',
  },
  reticle: {
    width: 190,
    height: 190,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: COLORS.gold,
  },
  notice: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 20,
    paddingHorizontal: 10,
  },
  noticeText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 19,
  },
});
