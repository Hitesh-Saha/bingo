import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ToastVariant, useGameStore } from '@/store/useGameStore';
import { COLORS, SHADOWS } from '@/theme/colors';
import { tapHaptic } from '@/utils/haptics';

const VARIANT_META: Record<
  ToastVariant,
  { border: string; bg: string; iconBg: string; icon: keyof typeof Ionicons.glyphMap; text: string }
> = {
  error: {
    border: COLORS.coral,
    bg: '#2A1324',
    iconBg: 'rgba(255, 90, 95, 0.22)',
    icon: 'alert-circle',
    text: '#FFE3E3',
  },
  success: {
    border: COLORS.emeraldBright,
    bg: '#11292C',
    iconBg: 'rgba(18, 184, 134, 0.22)',
    icon: 'checkmark-circle',
    text: '#E6FCF5',
  },
  warning: {
    border: COLORS.gold,
    bg: '#2B2216',
    iconBg: 'rgba(255, 212, 59, 0.22)',
    icon: 'warning',
    text: '#FFF3BF',
  },
  info: {
    border: COLORS.blue,
    bg: '#162144',
    iconBg: 'rgba(59, 130, 246, 0.22)',
    icon: 'information-circle',
    text: '#DBEAFE',
  },
};

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const toast = useGameStore((s) => s.toast);
  const dismissToast = useGameStore((s) => s.dismissToast);
  const slideAnim = useRef(new Animated.Value(-100)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return;

    slideAnim.setValue(-90);
    opacityAnim.setValue(0);

    Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: 0,
        speed: 24,
        bounciness: 8,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 160,
        useNativeDriver: true,
      }),
    ]).start();

    const duration = toast.autoDismissMs ?? 4500;
    if (duration <= 0) return;

    const timer = setTimeout(() => {
      dismissToast(toast.id);
    }, duration);

    return () => clearTimeout(timer);
  }, [toast, dismissToast, slideAnim, opacityAnim]);

  if (!toast) return null;

  const meta = VARIANT_META[toast.variant];

  const handleDismiss = () => {
    tapHaptic();
    dismissToast(toast.id);
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.host, { top: Math.max(insets.top, 10) + 6 }]}
    >
      <Animated.View
        style={[
          styles.toast,
          SHADOWS.panel,
          {
            backgroundColor: meta.bg,
            borderColor: meta.border,
            opacity: opacityAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        <View style={[styles.iconWrap, { backgroundColor: meta.iconBg }]}>
          <Ionicons name={meta.icon} size={18} color={meta.border} />
        </View>

        <View style={styles.textCol}>
          {toast.title ? (
            <Text style={[styles.title, { color: meta.border }]} numberOfLines={1}>
              {toast.title}
            </Text>
          ) : null}
          <Text style={[styles.message, { color: meta.text }]}>{toast.message}</Text>
        </View>

        <Pressable
          onPress={handleDismiss}
          style={styles.closeBtn}
          hitSlop={10}
          accessibilityLabel="Dismiss notification"
        >
          <Ionicons name="close" size={18} color={meta.text} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
    zIndex: 9999,
    elevation: 50,
  },
  toast: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingVertical: 11,
    paddingLeft: 11,
    paddingRight: 8,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 1,
  },
  title: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  message: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 17,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
});
