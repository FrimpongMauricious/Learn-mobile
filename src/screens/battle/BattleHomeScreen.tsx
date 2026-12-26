import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, ErrorBanner } from '../../components';
import { BATTLE_CODE_LENGTH, CodeInput } from '../../components/battle';
import { useAuth } from '../../context/AuthContext';
import { useDecks } from '../../context/DecksContext';
import { ColorScheme } from '../../context/ThemeContext';
import { battleService } from '../../hooks/useBattle';
import { BattleStackParamList } from '../../navigation/types';
import { cardShadow, fixedColors, Palette } from '../../theme/colors';
import { MIN_TOUCH, radius, screenPadding, spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { BattleDeckRef, BattleProfile } from '../../types';
import { DEFAULT_BATTLE_SETTINGS } from '../../utils/battleSettings';
import { DeckPickerSheet } from './DeckPickerSheet';

type Props = NativeStackScreenProps<BattleStackParamList, 'BattleHome'>;

// The defaults a new battle starts with; the host can change them in the lobby.
const HOW_IT_WORKS = [
  { value: String(DEFAULT_BATTLE_SETTINGS.questionCount), label: 'questions' },
  { value: `${DEFAULT_BATTLE_SETTINGS.secondsPerQuestion}s`, label: 'per question' },
  { value: '1000', label: 'max points' },
];

export function BattleHomeScreen({ navigation }: Props) {
  const styles = useThemedStyles(makeStyles);
  const { decks } = useDecks();
  const { userId, user } = useAuth();
  const profile: BattleProfile = { userId: userId ?? '', username: user?.username ?? 'You' };
  const [pickerOpen, setPickerOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lockRef = useRef(false);

  const hasDecks = (decks?.length ?? 0) > 0;
  const canJoin = code.length === BATTLE_CODE_LENGTH && !busy;

  const run = async (task: () => Promise<string>) => {
    if (lockRef.current) {
      return;
    }
    lockRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const battleId = await task();
      navigation.navigate('BattleLobby', { battleId });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't reach the battle. Try again.");
    } finally {
      lockRef.current = false;
      setBusy(false);
    }
  };

  const handlePick = (deck: BattleDeckRef) => {
    setPickerOpen(false);
    run(() => battleService.createBattle(deck, profile));
  };

  const handleJoin = () => {
    if (code.length !== BATTLE_CODE_LENGTH) {
      return;
    }
    run(async () => {
      const id = await battleService.joinBattle(code, profile);
      setCode('');
      return id;
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Battle</Text>
          <Text style={styles.subtitle}>Quiz your friends live on the same deck.</Text>

          {!!error && <ErrorBanner message={error} style={styles.error} />}

          {/* Always-dark host card; the circles sit in the corners, clear of the text. */}
          <View style={styles.hostCard}>
            <View style={[styles.circle, styles.circleTop]} pointerEvents="none" />
            <View style={[styles.circle, styles.circleBottom]} pointerEvents="none" />

            <View style={styles.hostIcon}>
              <Ionicons name="flash-outline" size={24} color={fixedColors.heroInk} />
            </View>
            <Text style={styles.hostTitle}>Host a battle</Text>
            <Text style={styles.hostBody}>Pick a deck, share the code, and race up to 5 friends.</Text>
            <Pressable
              onPress={() => setPickerOpen(true)}
              disabled={!hasDecks || busy}
              style={({ pressed }) => [
                styles.hostButton,
                (!hasDecks || busy) && styles.disabled,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !hasDecks || busy }}
            >
              <Text style={styles.hostButtonText}>Choose a deck</Text>
              <Ionicons name="arrow-forward" size={20} color={fixedColors.heroInk} />
            </Pressable>
            {!hasDecks && (
              <Text style={styles.hostHint}>
                {decks === null ? 'Loading your decks…' : 'Upload a deck first to host a battle.'}
              </Text>
            )}
          </View>

          <Card style={styles.joinCard}>
            <Text style={styles.joinTitle}>Join a battle</Text>
            <Text style={styles.joinBody}>Enter the 5-letter code from your host.</Text>
            <CodeInput value={code} onChange={setCode} onSubmit={handleJoin} />
            <Button
              title="Join battle"
              variant="violet"
              onPress={handleJoin}
              disabled={!canJoin}
              loading={busy && code.length === BATTLE_CODE_LENGTH}
              style={styles.joinButton}
            />
          </Card>

          <Text style={styles.sectionTitle}>How it works</Text>
          <View style={styles.statsRow}>
            {HOW_IT_WORKS.map((item) => (
              <Card key={item.label} style={styles.statCard}>
                <Text style={styles.statValue}>{item.value}</Text>
                <Text style={styles.statLabel} numberOfLines={1}>
                  {item.label}
                </Text>
              </Card>
            ))}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <DeckPickerSheet
        visible={pickerOpen}
        decks={decks ?? []}
        onPick={handlePick}
        onClose={() => setPickerOpen(false)}
      />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette, scheme: ColorScheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    flex: {
      flex: 1,
    },
    content: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.xxl,
      paddingBottom: spacing.xxxl,
    },
    title: {
      ...typography.heroTitle,
      color: colors.text,
    },
    subtitle: {
      ...typography.bodyRegular,
      fontSize: 16,
      color: colors.textMuted,
      marginTop: spacing.xs,
      marginBottom: spacing.xl,
    },
    error: {
      marginBottom: spacing.lg,
    },
    hostCard: {
      backgroundColor: fixedColors.darkCard,
      borderRadius: radius.sheet,
      padding: spacing.xl,
      overflow: 'hidden',
      marginBottom: spacing.lg,
    },
    circle: {
      position: 'absolute',
      borderRadius: 999,
    },
    circleTop: {
      width: 140,
      height: 140,
      top: -70,
      right: -70,
      backgroundColor: fixedColors.darkCardCircleLime,
    },
    circleBottom: {
      width: 120,
      height: 120,
      bottom: -60,
      right: -60,
      backgroundColor: fixedColors.darkCardCircleViolet,
    },
    hostIcon: {
      width: 44,
      height: 44,
      borderRadius: radius.iconSquare,
      backgroundColor: fixedColors.heroBg,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.lg,
    },
    hostTitle: {
      fontFamily: fonts.displayBold,
      fontSize: 24,
      lineHeight: 30,
      color: fixedColors.darkCardText,
    },
    hostBody: {
      ...typography.bodyRegular,
      color: fixedColors.darkCardTextMuted,
      marginTop: spacing.sm,
      paddingRight: spacing.xxxl,
    },
    hostButton: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: MIN_TOUCH,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: fixedColors.heroBg,
      marginTop: spacing.xl,
    },
    hostButtonText: {
      ...typography.button,
      color: fixedColors.heroInk,
    },
    hostHint: {
      ...typography.small,
      color: fixedColors.darkCardTextMuted,
      marginTop: spacing.sm,
    },
    joinCard: {
      padding: spacing.xl,
      borderRadius: radius.sheet,
      marginBottom: spacing.xxl,
      ...cardShadow(scheme),
    },
    joinTitle: {
      fontFamily: fonts.displayBold,
      fontSize: 24,
      lineHeight: 30,
      color: colors.text,
    },
    joinBody: {
      ...typography.bodyRegular,
      color: colors.textMuted,
      marginTop: spacing.xs,
      marginBottom: spacing.lg,
    },
    joinButton: {
      marginTop: spacing.lg,
    },
    sectionTitle: {
      ...typography.cardTitle,
      fontSize: 17,
      color: colors.text,
      marginBottom: spacing.md,
    },
    statsRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    statCard: {
      flex: 1,
      paddingHorizontal: spacing.md,
    },
    statValue: {
      fontFamily: fonts.displayBold,
      fontSize: 20,
      lineHeight: 26,
      color: colors.text,
    },
    statLabel: {
      ...typography.small,
      color: colors.textMuted,
      marginTop: spacing.xs,
    },
    disabled: {
      opacity: 0.45,
    },
    pressed: {
      opacity: 0.85,
    },
  });
