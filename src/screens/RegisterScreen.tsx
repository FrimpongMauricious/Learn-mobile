import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useRef, useState } from 'react';
import { Pressable, Text, TextInputInstance, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandMark, Button, ErrorBanner, FormScrollView, TextField } from '../components';
import { useAuth } from '../context/AuthContext';
import { AuthStackParamList } from '../navigation/types';
import { useThemedStyles } from '../theme/useThemedStyles';
import { makeAuthStyles } from './LoginScreen';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(email: string, username: string, password: string, confirmPassword: string): string | null {
  if (!email || !username || !password || !confirmPassword) {
    return 'All fields are required.';
  }
  if (!EMAIL_REGEX.test(email)) {
    return 'Enter a valid email address.';
  }
  if (password.length < 8) {
    return 'Password must be at least 8 characters.';
  }
  if (password !== confirmPassword) {
    return 'Passwords do not match.';
  }
  return null;
}

export function RegisterScreen({ navigation }: Props) {
  const { register } = useAuth();
  const styles = useThemedStyles(makeAuthStyles);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const usernameRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmPasswordRef = useRef<TextInputInstance>(null);
  /** Bumped after every attempt (even one that fails validation) so both passwords hide again. */
  const [submitCount, setSubmitCount] = useState(0);

  const handleSubmit = async () => {
    if (isSubmitting) {
      return;
    }
    const validationError = validate(email.trim(), username.trim(), password, confirmPassword);
    if (validationError) {
      setError(validationError);
      setSubmitCount((n) => n + 1);
      return;
    }

    setError(null);
    setIsSubmitting(true);
    try {
      await register(email.trim(), username.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reach the server. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
      setSubmitCount((n) => n + 1);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <FormScrollView contentContainerStyle={styles.content}>
        <BrandMark />
        <Text style={styles.heading}>Create your account</Text>
        <Text style={styles.subtitle}>Start turning your slides into quizzes.</Text>

        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@school.edu"
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          autoCapitalize="none"
          returnKeyType="next"
          onSubmitEditing={() => usernameRef.current?.focus()}
        />
        <TextField
          ref={usernameRef}
          label="Username"
          value={username}
          onChangeText={setUsername}
          placeholder="yourname"
          autoCapitalize="none"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
        />
        <TextField
          ref={passwordRef}
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="At least 8 characters"
          secure="new-password"
          concealKey={submitCount}
          returnKeyType="next"
          onSubmitEditing={() => confirmPasswordRef.current?.focus()}
        />
        <TextField
          ref={confirmPasswordRef}
          label="Confirm password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Re-enter your password"
          secure="new-password"
          concealKey={submitCount}
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
        />

        {!!error && <ErrorBanner variant="inline" message={error} />}

        <Button title="Create account" onPress={handleSubmit} loading={isSubmitting} style={styles.submitButton} />

        <View style={styles.footer}>
          <Pressable onPress={() => navigation.navigate('Login')} style={styles.linkRow} accessibilityRole="link">
            <Text style={styles.linkText}>
              Already have an account? <Text style={styles.linkAccent}>Log in</Text>
            </Text>
          </Pressable>
        </View>
      </FormScrollView>
    </SafeAreaView>
  );
}
