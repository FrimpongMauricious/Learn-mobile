import Constants from 'expo-constants';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Badge, Button, Card, SegmentedControl, SegmentOption, Toast } from '../components';
import { DEFAULT_PLAN, PLAN_ORDER, PLANS, PlanId } from '../config/pricing';
import { useAuth } from '../context/AuthContext';
import { useDecks } from '../context/DecksContext';
import { ColorScheme, ThemePreference, useTheme } from '../context/ThemeContext';
import { cardShadow, fixedColors, Palette } from '../theme/colors';
import { radius, screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { nameInitials } from '../utils/format';

const TOAST_DURATION_MS = 2500;

const APPEARANCE_OPTIONS: SegmentOption<ThemePreference>[] = [
  { value: 'dark', label: 'Dark', icon: 'moon-outline' },
  { value: 'light', label: 'Light', icon: 'sunny-outline' },
  { value: 'system', label: 'System', icon: 'desktop-outline' },
];

export function ProfileScreen() {
  const { user, logout } = useAuth();
  const { decks, attempts } = useDecks();
  const { colors, preference, setPreference } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const [selectedPlan, setSelectedPlan] = useState<PlanId>(DEFAULT_PLAN);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    },
    []
  );

  const showToast = (message: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast(message);
    toastTimerRef.current = setTimeout(() => setToast(null), TOAST_DURATION_MS);
  };

  const displayName = user?.username ?? '—';
  const plan = PLANS[selectedPlan];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.screenTitle}>Profile</Text>

        <View style={styles.identityRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{nameInitials(user?.username ?? '')}</Text>
          </View>
          <View style={styles.flexText}>
            <Text style={styles.username} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={styles.email} numberOfLines={1}>
              {user?.email ?? '—'}
            </Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>{decks?.length ?? 0}</Text>
            <Text style={styles.statLabel}>Decks</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>{attempts.length}</Text>
            <Text style={styles.statLabel}>Quizzes taken</Text>
          </Card>
        </View>

        <Text style={styles.sectionLabel}>Appearance</Text>
        <SegmentedControl options={APPEARANCE_OPTIONS} value={preference} onChange={setPreference} />

        <View style={styles.premiumCard}>
          <View style={styles.premiumHeader}>
            <Text style={styles.premiumEyebrow}>Your plan</Text>
            <Badge
              label={user?.isPremium ? 'PREMIUM' : 'FREE'}
              color={colors.onViolet}
              backgroundColor={colors.violet}
            />
          </View>

          {user?.isPremium ? (
            <Text style={styles.premiumTitle}>You're on Premium. Thanks for studying with us!</Text>
          ) : (
            <>
              <Text style={styles.premiumTitle}>Study without ads</Text>
              <Text style={styles.premiumBody}>Upgrade to remove ads while you study.</Text>

              <View style={styles.plansRow}>
                {PLAN_ORDER.map((id) => {
                  const option = PLANS[id];
                  const selected = id === selectedPlan;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => setSelectedPlan(id)}
                      style={[styles.planTile, selected && styles.planTileSelected]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <View style={styles.planNameRow}>
                        <Text style={styles.planName}>{option.name}</Text>
                        {!!option.tag && (
                          <View style={styles.planTag}>
                            <Text style={styles.planTagText}>{option.tag}</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.planPrice}>{option.price}</Text>
                      <Text style={styles.planDetail}>{option.detail}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Button
                title={`Go Premium · ${plan.price}`}
                variant="violet"
                icon="diamond-outline"
                onPress={() => showToast('Premium is coming soon')}
              />
            </>
          )}
        </View>

        <Button title="Log out" variant="danger-outline" icon="log-out-outline" onPress={logout} />

        <Text style={styles.version}>
          {Constants.expoConfig?.name ?? 'Learn'} · version {Constants.expoConfig?.version ?? '1.0.0'}
        </Text>
      </ScrollView>
      <Toast message={toast} />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette, scheme: ColorScheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    content: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xxxl,
      gap: spacing.xl,
    },
    screenTitle: {
      ...typography.screenTitle,
      color: colors.text,
    },
    identityRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
    },
    avatar: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: colors.violet,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: {
      ...typography.sectionTitle,
      color: colors.onViolet,
    },
    flexText: {
      flex: 1,
    },
    username: {
      ...typography.sectionTitle,
      color: colors.text,
    },
    email: {
      ...typography.bodyRegular,
      color: colors.textMuted,
      marginTop: 2,
    },
    statsRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    statCard: {
      flex: 1,
      ...cardShadow(scheme),
    },
    statValue: {
      ...typography.bigNumber,
      color: colors.text,
    },
    statLabel: {
      ...typography.label,
      color: colors.textMuted,
      marginTop: spacing.xs,
    },
    sectionLabel: {
      ...typography.label,
      color: colors.textSoft,
      marginBottom: -spacing.sm,
    },
    premiumCard: {
      backgroundColor: colors.premiumBg,
      borderWidth: 1,
      borderColor: colors.premiumBorder,
      borderRadius: radius.hero,
      padding: spacing.xl,
      gap: spacing.md,
    },
    premiumHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    premiumEyebrow: {
      ...typography.label,
      color: colors.textMuted,
    },
    premiumTitle: {
      ...typography.sectionTitle,
      color: colors.text,
    },
    premiumBody: {
      ...typography.bodyRegular,
      color: colors.textMuted,
      marginTop: -spacing.sm,
    },
    plansRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    planTile: {
      flex: 1,
      backgroundColor: colors.surface,
      borderWidth: 2,
      borderColor: colors.border,
      borderRadius: radius.option,
      padding: spacing.md,
      minHeight: 112,
    },
    planTileSelected: {
      borderColor: colors.violet,
    },
    planNameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
    },
    planName: {
      ...typography.label,
      color: colors.textSoft,
    },
    planTag: {
      backgroundColor: fixedColors.heroBg,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
    },
    planTagText: {
      ...typography.badge,
      fontSize: 10,
      letterSpacing: 0,
      color: fixedColors.heroInk,
    },
    planPrice: {
      ...typography.price,
      color: colors.text,
      marginTop: spacing.sm,
    },
    planDetail: {
      ...typography.small,
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    version: {
      ...typography.small,
      color: colors.textFaint,
      textAlign: 'center',
      marginTop: -spacing.sm,
    },
  });
