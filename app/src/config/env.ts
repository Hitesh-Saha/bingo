import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Resolves the BINGO backend server URL.
 * Override with EXPO_PUBLIC_SERVER_URL in .env for physical devices or production.
 */
function resolveDefaultServerUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_SERVER_URL?.trim().replace(/\/+$/, '');
  const hostUri = Constants.expoConfig?.hostUri;
  const expoHost = hostUri ? hostUri.split(':')[0] : null;

  if (envUrl && envUrl.length > 0) {
    // On physical devices (Expo Go), "localhost" points to the phone instead of the dev machine.
    // Rewrite localhost/127.0.0.1 to Expo's LAN host automatically when available.
    const isLoopback = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(envUrl);
    if (Platform.OS !== 'web' && isLoopback) {
      if (expoHost && expoHost !== 'localhost' && expoHost !== '127.0.0.1') {
        return envUrl.replace(/\/\/(localhost|127\.0\.0\.1)/i, `//${expoHost}`);
      }
      if (Platform.OS === 'android') {
        return envUrl.replace(/\/\/(localhost|127\.0\.0\.1)/i, '//10.0.2.2');
      }
    }
    return envUrl;
  }

  // Web runs in browser against localhost:4000
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location.hostname) {
      return `http://${window.location.hostname}:4000`;
    }
    return 'http://localhost:4000';
  }

  // In Expo Go on a physical phone, derive the dev machine LAN IP from hostUri
  if (expoHost && expoHost !== 'localhost' && expoHost !== '127.0.0.1') {
    return `http://${expoHost}:4000`;
  }

  // Android emulator maps host loopback to 10.0.2.2
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000';
  }

  return 'http://localhost:4000';
}

export const SERVER_URL = resolveDefaultServerUrl();
