import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandMark, Button, ErrorBanner, InfoBanner, TextField } from '../components';
import { useAuth } from '../context/AuthContext';
import { AuthStackParamList } from '../navigation/types';
import { Palette } from '../theme/colors';
import { MIN_TOUCH, screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export function LoginScreen({ navigation }: Props) {
  const { login, sessionNotice } = useAuth();
  const styles = useThemedStyles(makeAuthStyles);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reach the server. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <BrandMark />
          <Text style={styles.heading}>Your slides, turned into a game.</Text>
          <Text style={styles.subtitle}>Log in to keep studying.</Text>

          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@school.edu"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="At least 8 characters"
            secureTextEntry
            autoCapitalize="none"
          />

          {!!error && <ErrorBanner variant="inline" message={error} />}
          {!error && !!sessionNotice && <InfoBanner message={sessionNotice} />}

          <Button
            title="Log in"
            onPress={handleSubmit}
            disabled={!email || !password}
            loading={isSubmitting}
            style={styles.submitButton}
          />

          <View style={styles.footer}>
            <Pressable
              onPress={() => navigation.navigate('Register')}
              style={styles.linkRow}
              accessibilityRole="link"
            >
              <Text style={styles.linkText}>
                New here? <Text style={styles.linkAccent}>Create an account</Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export const makeAuthStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    flex: {
      flex: 1,
    },
    content: {
      flexGrow: 1,
      paddingHorizontal: screenPadding.auth,
      paddingTop: spacing.xxxl,
      paddingBottom: spacing.xxl,
    },
    heading: {
      ...typography.heroTitle,
      color: colors.text,
      marginTop: spacing.xxxl + spacing.lg,
      marginBottom: spacing.sm,
    },
    subtitle: {
      ...typography.bodyRegular,
      color: colors.textMuted,
      marginBottom: spacing.xxxl,
    },
    submitButton: {
      marginTop: spacing.sm,
    },
    footer: {
      flexGrow: 1,
      justifyContent: 'flex-end',
      marginTop: spacing.xxl,
    },
    linkRow: {
      minHeight: MIN_TOUCH,
      alignItems: 'center',
      justifyContent: 'center',
    },
    linkText: {
      ...typography.body,
      color: colors.textMuted,
    },
    linkAccent: {
      fontFamily: typography.button.fontFamily,
      color: colors.accentText,
    },
  });
