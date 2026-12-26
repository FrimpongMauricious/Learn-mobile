import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { DecksProvider } from './src/context/DecksContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { initFeedback } from './src/feedback';
import { AppNavigator } from './src/navigation/AppNavigator';

/** Holds a plain themed view until the fonts and the saved theme preference are loaded. */
function AppShell() {
  const { colors, isReady } = useTheme();
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });

  // If fonts fail to load, carry on with the system font rather than blocking the app.
  if ((!fontsLoaded && !fontError) || !isReady) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.progress} />
      </View>
    );
  }

  return (
    <AuthProvider>
      <DecksProvider>
        <AppNavigator />
      </DecksProvider>
    </AuthProvider>
  );
}

export default function App() {
  // Preload sound effects and read the Sound / Vibration switches once.
  useEffect(() => {
    initFeedback();
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
