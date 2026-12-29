import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { registerPushTokenWithServer } from '@/services/socialApi';

/**
 * Requests notification permission on native devices, fetches the Expo push token,
 * and saves it to the backend for room invites, rematch challenges & leaderboard alerts.
 * Gracefully no-ops on web or simulators without push support.
 */
export async function syncPushNotifications(
  playerId: string,
  displayName?: string
): Promise<string | null> {
  if (Platform.OS === 'web' || !playerId) {
    return null;
  }

  try {
    const Notifications = await import('expo-notifications');

    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'BINGO Alerts',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 100, 200],
        lightColor: '#FFD43B',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as { easConfig?: { projectId?: string } }).easConfig?.projectId;

    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenRes.data;
    if (token) {
      await registerPushTokenWithServer(playerId, token, displayName);
      return token;
    }
    return null;
  } catch {
    // Non-fatal on simulators, Expo Go, or offline devices
    return null;
  }
}
