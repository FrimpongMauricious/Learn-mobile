import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  createNavigationContainerRef,
  DarkTheme,
  DefaultTheme,
  getFocusedRouteNameFromRoute,
  NavigationContainer,
  Theme,
} from '@react-navigation/native';
import { createNativeStackNavigator, NativeStackNavigationOptions } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LoadingOverlay, Toast } from '../components';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useUploadJob } from '../context/UploadJobContext';
import { BATTLE_MOCK, battleService } from '../hooks/useBattle';
import { readActiveBattle } from '../services/activeBattle';
import { DeckDetailScreen } from '../screens/DeckDetailScreen';
import { LibraryScreen } from '../screens/LibraryScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { QuizResultScreen } from '../screens/QuizResultScreen';
import { QuizScreen } from '../screens/QuizScreen';
import { RegenerateQuestionsScreen } from '../screens/RegenerateQuestionsScreen';
import { RegisterScreen } from '../screens/RegisterScreen';
import { UploadScreen } from '../screens/UploadScreen';
import {
  BattleCountdownScreen,
  BattleHomeScreen,
  BattleLobbyScreen,
  BattlePodiumScreen,
  BattleQuestionScreen,
  BattleReviewScreen,
  BattleRoundScreen,
} from '../screens/battle';
import { radius, spacing } from '../theme/spacing';
import { fonts } from '../theme/typography';
import {
  AppTabParamList,
  AuthStackParamList,
  BATTLE_GAME_ROUTES,
  BattleStackParamList,
  LibraryStackParamList,
} from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const LibraryStack = createNativeStackNavigator<LibraryStackParamList>();
const BattleStack = createNativeStackNavigator<BattleStackParamList>();
const Tab = createBottomTabNavigator<AppTabParamList>();

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

function isBattleGameRoute(route: Parameters<typeof getFocusedRouteNameFromRoute>[0]): boolean {
  if (route.name !== 'Battle') {
    return false;
  }
  const focused = getFocusedRouteNameFromRoute(route);
  return focused !== undefined && BATTLE_GAME_ROUTES.has(focused);
}

const TAB_ICONS: Record<keyof AppTabParamList, { active: IoniconName; inactive: IoniconName }> = {
  LibraryTab: { active: 'book', inactive: 'book-outline' },
  Battle: { active: 'flash', inactive: 'flash-outline' },
  Upload: { active: 'cloud-upload', inactive: 'cloud-upload-outline' },
  Profile: { active: 'person', inactive: 'person-outline' },
};

function AuthNavigator() {
  const { colors } = useTheme();
  return (
    <AuthStack.Navigator
      initialRouteName="Login"
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
    >
      <AuthStack.Screen name="Login" component={LoginScreen} />
      <AuthStack.Screen name="Register" component={RegisterScreen} />
    </AuthStack.Navigator>
  );
}

function LibraryNavigator() {
  const { colors } = useTheme();
  const screenOptions = useMemo<NativeStackNavigationOptions>(
    () => ({
      headerStyle: { backgroundColor: colors.bg },
      headerTintColor: colors.text,
      headerTitleStyle: { fontFamily: fonts.semibold, fontSize: 17, color: colors.text },
      headerShadowVisible: false,
      contentStyle: { backgroundColor: colors.bg },
    }),
    [colors]
  );

  return (
    <LibraryStack.Navigator screenOptions={screenOptions}>
      {/* Library, Quiz and Results draw their own headers. */}
      <LibraryStack.Screen name="Library" component={LibraryScreen} options={{ title: 'Library', headerShown: false }} />
      <LibraryStack.Screen name="DeckDetail" component={DeckDetailScreen} options={{ title: 'Deck' }} />
      <LibraryStack.Screen name="Quiz" component={QuizScreen} options={{ title: 'Quiz', headerShown: false }} />
      <LibraryStack.Screen
        name="QuizResult"
        component={QuizResultScreen}
        options={{ title: 'Results', headerShown: false }}
      />
      <LibraryStack.Screen
        name="RegenerateQuestions"
        component={RegenerateQuestionsScreen}
        options={{ title: 'Regenerate questions' }}
      />
    </LibraryStack.Navigator>
  );
}

function BattleNavigator() {
  const { colors } = useTheme();
  return (
    <BattleStack.Navigator
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}
    >
      <BattleStack.Screen name="BattleHome" component={BattleHomeScreen} />
      <BattleStack.Screen name="BattleLobby" component={BattleLobbyScreen} />
      {/* Game phases swap with replace; no swipe-back so a stray gesture can't leave the game. */}
      <BattleStack.Group screenOptions={{ gestureEnabled: false, animation: 'fade' }}>
        <BattleStack.Screen name="BattleCountdown" component={BattleCountdownScreen} />
        <BattleStack.Screen name="BattleQuestion" component={BattleQuestionScreen} />
        <BattleStack.Screen name="BattleRound" component={BattleRoundScreen} />
        <BattleStack.Screen name="BattlePodium" component={BattlePodiumScreen} />
      </BattleStack.Group>
      <BattleStack.Screen name="BattleReview" component={BattleReviewScreen} />
    </BattleStack.Navigator>
  );
}

/** Tab bar height above the bottom inset. */
const TAB_BAR_HEIGHT = 84;

/** Small lime dot on the Upload tab icon while a quiz is being made. */
function RunningDot() {
  const { colors } = useTheme();
  return <View style={[dotStyles.dot, { backgroundColor: colors.ring, borderColor: colors.tabBg }]} />;
}

const dotStyles = StyleSheet.create({
  dot: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 12,
    height: 12,
    borderRadius: radius.pill,
    borderWidth: 2,
  },
});

/** "Your quiz is ready" with Open, when an upload finishes while the user is on another tab. */
function UploadReadyToast() {
  const { readyToastVisible, hideReadyToast } = useUploadJob();
  const insets = useSafeAreaInsets();
  return (
    <Toast
      message={readyToastVisible ? 'Your quiz is ready' : null}
      bottomOffset={TAB_BAR_HEIGHT + insets.bottom + spacing.md}
      action={{
        label: 'Open',
        onPress: () => {
          hideReadyToast();
          if (navigationRef.isReady()) {
            navigationRef.navigate('Upload');
          }
        },
      }}
    />
  );
}

function AppTabNavigator() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { isRunning: uploadRunning } = useUploadJob();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        // The battle game screens are full-screen: hide the tab bar there.
        tabBarStyle: isBattleGameRoute(route) ? { display: 'none' } : {
          backgroundColor: colors.tabBg,
          borderTopColor: colors.tabBorder,
          borderTopWidth: 1,
          height: TAB_BAR_HEIGHT + insets.bottom,
          paddingTop: 10,
          paddingBottom: insets.bottom + 10,
          elevation: 0,
        },
        tabBarActiveTintColor: colors.accentText,
        tabBarInactiveTintColor: colors.textFaint,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12, marginTop: 4 },
        tabBarIcon: ({ focused, color }) => {
          const icons = TAB_ICONS[route.name];
          return (
            <View>
              <Ionicons name={focused ? icons.active : icons.inactive} size={26} color={color} />
              {route.name === 'Upload' && uploadRunning && <RunningDot />}
            </View>
          );
        },
      })}
    >
      <Tab.Screen name="LibraryTab" component={LibraryNavigator} options={{ title: 'Library' }} />
      <Tab.Screen name="Battle" component={BattleNavigator} />
      <Tab.Screen
        name="Upload"
        component={UploadScreen}
        options={{ tabBarAccessibilityLabel: uploadRunning ? 'Upload, quiz in progress' : 'Upload' }}
      />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

const navigationRef = createNavigationContainerRef<AppTabParamList>();

/**
 * When the app opens (or comes back to the foreground) with a battle saved on this phone, go to
 * the Battle tab; Battle home then resumes the battle in its current phase (or clears it if over).
 */
function useResumeSavedBattle(userId: string | null, navigationReady: boolean) {
  const check = useCallback(async () => {
    if (BATTLE_MOCK || !userId || !navigationReady || battleService.isAttached()) {
      return;
    }
    const saved = await readActiveBattle();
    if (saved?.userId === userId && navigationRef.isReady()) {
      navigationRef.navigate('Battle', { screen: 'BattleHome' });
    }
  }, [userId, navigationReady]);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        check();
      }
    });
    return () => sub.remove();
  }, [check]);
}

export function AppNavigator() {
  const { userId, isLoading } = useAuth();
  const [navigationReady, setNavigationReady] = useState(false);
  useResumeSavedBattle(userId, navigationReady);
  const { colors, scheme } = useTheme();

  // The navigation background matches the palette so there's no flash between screens.
  const navigationTheme = useMemo<Theme>(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: scheme === 'dark',
      colors: {
        ...base.colors,
        primary: colors.accentText,
        background: colors.bg,
        card: colors.bg,
        text: colors.text,
        border: colors.border,
        notification: colors.errorText,
      },
    };
  }, [colors, scheme]);

  // Normally the splash covers the session restore; this only shows if it outlasts the splash's 3 s cap.
  if (isLoading) {
    return <LoadingOverlay />;
  }

  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme} onReady={() => setNavigationReady(true)}>
      {userId === null ? (
        <AuthNavigator />
      ) : (
        <>
          <AppTabNavigator />
          <UploadReadyToast />
        </>
      )}
    </NavigationContainer>
  );
}
