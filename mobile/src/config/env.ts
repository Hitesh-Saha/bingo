import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Resolves the BINGO backend server URL.
 * Override with EXPO_PUBLIC_SERVER_URL in .env for physical devices or production.
 */
function resolveDefaultServerUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_SERVER_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }

  // Web runs in browser against localhost:4000
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location.hostname) {
      return `http://${window.location.hostname}:4000`;
    }
    return 'http://localhost:4000';
  }

  // In Expo Go on a physical phone, derive the dev machine LAN IP from hostUri
  const hostUri = Constants.expoConfig?.hostUri;
  if (hostUri) {
    const host = hostUri.split(':')[0];
    if (host && host !== 'localhost') {
      return `http://${host}:4000`;
    }
  }

  // Android emulator maps host loopback to 10.0.2.2
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4000';
  }

  return 'http://localhost:4000';
}

export const SERVER_URL = resolveDefaultServerUrl();
