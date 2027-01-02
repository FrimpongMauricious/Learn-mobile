import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AdsLifecycle } from './src/components/AdsLifecycle';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { DecksProvider } from './src/context/DecksContext';
import { QuotaProvider } from './src/context/QuotaContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { UploadJobProvider } from './src/context/UploadJobContext';
import { initFeedback } from './src/feedback';
import { AppNavigator } from './src/navigation/AppNavigator';
// Side effect only: in Expo Go (dev), logs once that ads and purchases are unavailable.
import './src/services/nativeModules';

// Keep the native splash up until the first screen can be drawn (see AppShell).
SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Never hold the splash longer than this, even if something is still loading. */
const SPLASH_MAX_MS = 3000;
/** The first screen fades in over the splash's background. */
const FADE_IN_MS = 200;

/**
 * Renders nothing (the splash is still showing) until the fonts, the saved theme preference, the
 * auth session and the sounds are ready, or SPLASH_MAX_MS has passed; then hides the splash and
 * fades the first screen in.
 */
function AppShell({ soundsReady }: { soundsReady: boolean }) {
  const { colors, isReady: themeReady } = useTheme();
  const { isLoading: authLoading } = useAuth();
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });

  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), SPLASH_MAX_MS);
    return () => clearTimeout(timer);
  }, []);

  // If fonts fail to load, carry on with the system font rather than blocking the app.
  const fontsReady = fontsLoaded || !!fontError;
  const ready = (fontsReady && themeReady && !authLoading && soundsReady) || timedOut;

  const opacity = useRef(new Animated.Value(0)).current;
  const shown = useRef(false);
  const handleLayout = useCallback(() => {
    if (shown.current) {
      return;
    }
    shown.current = true;
    SplashScreen.hideAsync().catch(() => undefined);
    Animated.timing(opacity, { toValue: 1, duration: FADE_IN_MS, useNativeDriver: true }).start();
  }, [opacity]);

  if (!ready) {
    return null;
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]} onLayout={handleLayout}>
      <Animated.View style={[styles.root, { opacity }]}>
        <AppNavigator />
      </Animated.View>
    </View>
  );
}

export default function App() {
  // Preload sound effects and read the Sound / Vibration switches once.
  const [soundsReady, setSoundsReady] = useState(false);
  useEffect(() => {
    initFeedback().finally(() => setSoundsReady(true));
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <QuotaProvider>
            <AdsLifecycle />
            <DecksProvider>
              <UploadJobProvider>
                <AppShell soundsReady={soundsReady} />
              </UploadJobProvider>
            </DecksProvider>
          </QuotaProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
