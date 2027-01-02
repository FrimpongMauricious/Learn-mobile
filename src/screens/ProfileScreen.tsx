import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import Constants from 'expo-constants';
import React, { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, ScrollViewInstance, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Badge, Button, Card, PremiumChip, SegmentedControl, SegmentOption, Toast } from '../components';
import { DEFAULT_PLAN, PLAN_ORDER, PLANS, PlanId } from '../config/pricing';
import { useAuth } from '../context/AuthContext';
import { useDecks } from '../context/DecksContext';
import { useFeedback } from '../feedback';
import { usePremium } from '../hooks/usePremium';
import { AppTabParamList } from '../navigation/types';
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

type Props = BottomTabScreenProps<AppTabParamList, 'Profile'>;

export function ProfileScreen({ route, navigation }: Props) {
  const { user, logout } = useAuth();
  const { isPremium } = usePremium();
  const { decks, attempts } = useDecks();
  const { colors, preference, setPreference } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { settings: feedbackSettings, setSoundEnabled, setHapticsEnabled } = useFeedback();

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

  // Opened with focus "plan" (e.g. from the quota limit sheet): scroll to the "Your plan" card.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [planCardY, setPlanCardY] = useState<number | null>(null);
  const focus = route.params?.focus;
  useEffect(() => {
    if (focus !== 'plan' || planCardY === null) {
      return;
    }
    scrollRef.current?.scrollTo({ y: Math.max(0, planCardY - spacing.lg), animated: true });
    navigation.setParams({ focus: undefined });
  }, [focus, planCardY, navigation]);

  const displayName = user?.username ?? '—';
  const plan = PLANS[selectedPlan];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content}>
        <Text style={styles.screenTitle}>Profile</Text>

        <View style={styles.identityRow}>
          <View style={isPremium && styles.avatarRing}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{nameInitials(user?.username ?? '')}</Text>
            </View>
          </View>
          <View style={styles.flexText}>
            <View style={styles.nameRow}>
              <Text style={styles.username} numberOfLines={1}>
                {displayName}
              </Text>
              {isPremium && <PremiumChip />}
            </View>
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

        <Card style={styles.settingsCard}>
          <SettingRow
            icon="volume-medium-outline"
            label="Sound effects"
            value={feedbackSettings.sound}
            onChange={setSoundEnabled}
          />
          <View style={styles.settingsDivider} />
          <SettingRow
            icon="phone-portrait-outline"
            label="Vibration"
            value={feedbackSettings.haptics}
            onChange={setHapticsEnabled}
          />
        </Card>

        {/* Measured so "Go Premium" elsewhere (e.g. the quota limit sheet) can scroll here. */}
        <View collapsable={false} onLayout={(event) => setPlanCardY(event.nativeEvent.layout.y)}>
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

interface SettingRowProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** A labelled on/off switch row. */
function SettingRow({ icon, label, value, onChange }: SettingRowProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingIcon}>
        <Ionicons name={icon} size={20} color={colors.textSoft} />
      </View>
      <Text style={styles.settingLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.borderStrong, true: colors.accent }}
        thumbColor={colors.surface}
        ios_backgroundColor={colors.borderStrong}
        accessibilityLabel={label}
      />
    </View>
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
    // Premium only: a thin ring with a small gap around the avatar.
    avatarRing: {
      borderRadius: 999,
      borderWidth: 2,
      borderColor: colors.ring,
      padding: 2,
    },
    avatarText: {
      ...typography.sectionTitle,
      color: colors.onViolet,
    },
    flexText: {
      flex: 1,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    username: {
      ...typography.sectionTitle,
      flexShrink: 1,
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
    settingsCard: {
      paddingVertical: spacing.xs,
      ...cardShadow(scheme),
    },
    settingRow: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    settingIcon: {
      width: 36,
      height: 36,
      borderRadius: radius.iconSquare,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    settingLabel: {
      ...typography.cardTitle,
      flex: 1,
      color: colors.text,
    },
    settingsDivider: {
      height: 1,
      backgroundColor: colors.border,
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
