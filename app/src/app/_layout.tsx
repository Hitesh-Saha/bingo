import { StatusBar } from 'expo-status-bar';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastHost } from '@/components/ui/ToastHost';
import { useSocketSync } from '@/hooks/useSocketSync';
import { COLORS } from '@/theme/colors';

function SocketCoordinator() {
  useSocketSync();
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
    </SafeAreaProvider>
  );
}
