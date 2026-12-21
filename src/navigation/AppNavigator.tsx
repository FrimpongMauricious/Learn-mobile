import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer, Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { LoadingOverlay } from '../components';
import { useAuth } from '../context/AuthContext';
import { DeckDetailScreen } from '../screens/DeckDetailScreen';
import { LibraryScreen } from '../screens/LibraryScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { QuizResultScreen } from '../screens/QuizResultScreen';
import { QuizScreen } from '../screens/QuizScreen';
import { RegenerateQuestionsScreen } from '../screens/RegenerateQuestionsScreen';
import { RegisterScreen } from '../screens/RegisterScreen';
import { UploadScreen } from '../screens/UploadScreen';
import { colors } from '../theme/colors';
import { AppTabParamList, AuthStackParamList, LibraryStackParamList } from './types';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const LibraryStack = createNativeStackNavigator<LibraryStackParamList>();
const Tab = createBottomTabNavigator<AppTabParamList>();

const navigationTheme: Theme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.card,
    text: colors.text,
    border: colors.border,
    notification: colors.error,
  },
};

function AuthNavigator() {
  return (
    <AuthStack.Navigator initialRouteName="Login" screenOptions={{ headerShown: false }}>
      <AuthStack.Screen name="Login" component={LoginScreen} />
      <AuthStack.Screen name="Register" component={RegisterScreen} />
    </AuthStack.Navigator>
  );
}

function LibraryNavigator() {
  return (
    <LibraryStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerShadowVisible: false,
      }}
    >
      <LibraryStack.Screen name="Library" component={LibraryScreen} options={{ title: 'Library' }} />
      <LibraryStack.Screen name="DeckDetail" component={DeckDetailScreen} options={{ title: 'Deck' }} />
      <LibraryStack.Screen name="Quiz" component={QuizScreen} options={{ title: 'Quiz' }} />
      <LibraryStack.Screen name="QuizResult" component={QuizResultScreen} options={{ title: 'Results' }} />
      <LibraryStack.Screen
        name="RegenerateQuestions"
        component={RegenerateQuestionsScreen}
        options={{ title: 'Regenerate questions' }}
      />
    </LibraryStack.Navigator>
  );
}

function AppTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tab.Screen name="LibraryTab" component={LibraryNavigator} options={{ title: 'Library' }} />
      <Tab.Screen name="Upload" component={UploadScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  const { userId, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingOverlay />;
  }

  return (
    <NavigationContainer theme={navigationTheme}>
      {userId === null ? <AuthNavigator /> : <AppTabNavigator />}
    </NavigationContainer>
  );
}
