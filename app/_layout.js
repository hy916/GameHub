import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppAlertProvider } from '../components/game/AppAlert';
import { LanProvider } from '../contexts/LanContext';

export default function RootLayout() {
  return (
    <AppAlertProvider>
      <LanProvider>
        <StatusBar hidden />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="game" />
        </Stack>
      </LanProvider>
    </AppAlertProvider>
  );
}
