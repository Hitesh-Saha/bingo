import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { useGameStore } from '@/store/useGameStore';

function canVibrate(): boolean {
  return Platform.OS !== 'web' && useGameStore.getState().hapticsEnabled;
}

export function tapHaptic(): void {
  if (!canVibrate()) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function stampHaptic(): void {
  if (!canVibrate()) return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

export function lineCompleteHaptic(): void {
  if (!canVibrate()) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function errorHaptic(): void {
  if (!canVibrate()) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}
