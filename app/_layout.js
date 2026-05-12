import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { OnlineProvider } from '../contexts/OnlineContext';

export default function RootLayout() {
  return (
    <OnlineProvider>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="game" />
      </Stack>
    </OnlineProvider>
  );
}
