import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { InviteModal } from '@/components/social/InviteModal';
import { ToastHost } from '@/components/ui/ToastHost';
import { useSocketSync } from '@/hooks/useSocketSync';
import { useGameStore } from '@/store/useGameStore';
import { COLORS } from '@/theme/colors';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function SocketCoordinator() {
  useSocketSync();
  const hydrated = useGameStore((s) => s.hydrated);

  useEffect(() => {
    if (hydrated) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [hydrated]);

  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SocketCoordinator />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: COLORS.bgDeep },
          animation: 'fade',
        }}
      />
      <ToastHost />
      <InviteModal />
    </SafeAreaProvider>
  );
}
