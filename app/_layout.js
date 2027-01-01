import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppAlertProvider } from '../components/game/AppAlert';
import { LanProvider } from '../contexts/LanContext';
import { UiThemeProvider } from '../contexts/UiThemeContext';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <UiThemeProvider>
        <AppAlertProvider>
          <LanProvider>
            <StatusBar hidden />
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="game" />
            </Stack>
          </LanProvider>
        </AppAlertProvider>
      </UiThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
