import { logger } from '../utils/logger';

export interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';

export function isValidExpoPushToken(token: string | null | undefined): token is string {
  if (!token) return false;
  return /^(Expo|Exponent)PushToken\[.+\]$/.test(token.trim());
}

export async function sendExpoPushNotification(message: ExpoPushMessage): Promise<boolean> {
  if (!isValidExpoPushToken(message.to)) {
    return false;
  }

  try {
    const res = await fetch(EXPO_PUSH_ENDPOINT, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: message.to.trim(),
        sound: 'default',
        title: message.title,
        body: message.body,
        data: message.data ?? {},
      }),
    });

    if (!res.ok) {
      logger.error('push', `Expo push failed with HTTP ${res.status}`);
      return false;
    }
    return true;
  } catch (err) {
    logger.error('push', 'Failed to send Expo push notification', err);
    return false;
  }
}
