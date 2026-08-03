import Constants from 'expo-constants';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card } from '../components';
import { useAuth } from '../context/AuthContext';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

export function ProfileScreen() {
  const { user, logout } = useAuth();

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <Card style={styles.profileCard}>
          <Text style={styles.label}>Email</Text>
          <Text style={styles.value}>{user?.email ?? '—'}</Text>

          <Text style={[styles.label, styles.spacedLabel]}>Username</Text>
          <Text style={styles.value}>{user?.username ?? '—'}</Text>

          <Text style={[styles.label, styles.spacedLabel]}>Plan</Text>
          <View style={[styles.planBadge, user?.isPremium ? styles.planBadgePremium : styles.planBadgeFree]}>
            <Text style={styles.planBadgeText}>{user?.isPremium ? 'Premium' : 'Free'}</Text>
          </View>
        </Card>

        <Button title="Log out" variant="danger" onPress={logout} style={styles.logoutButton} />

        <View style={styles.about}>
          <Text style={styles.aboutText}>
            {Constants.expoConfig?.name ?? 'Learn'} v{Constants.expoConfig?.version ?? '1.0.0'}
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    padding: spacing.lg,
    justifyContent: 'space-between',
  },
  profileCard: {
    gap: spacing.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: 12,
  },
  spacedLabel: {
    marginTop: spacing.md,
  },
  value: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  planBadge: {
    alignSelf: 'flex-start',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: spacing.xs,
  },
  planBadgeFree: {
    backgroundColor: colors.border,
  },
  planBadgePremium: {
    backgroundColor: colors.primary,
  },
  planBadgeText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  logoutButton: {
    marginTop: spacing.xl,
  },
  about: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
  },
  aboutText: {
    color: colors.textMuted,
    fontSize: 12,
  },
});
