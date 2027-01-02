import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, ErrorBanner, FormScrollView, InfoBanner } from '../../components';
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
import { BattleDeckRef, BattlePhase, BattleProfile, BattleSettings } from '../../types';
import {
  BATTLE_CONNECT_ERROR,
  BATTLE_UNAVAILABLE_MESSAGE,
  describeBattleError,
} from '../../services/battleErrors';
import {
  clampBattleSettings,
  DEFAULT_BATTLE_SETTINGS,
  MAX_BATTLE_QUESTIONS,
  MAX_BATTLE_SECONDS,
  MIN_BATTLE_QUESTIONS,
  MIN_BATTLE_SECONDS,
} from '../../utils/battleSettings';
import { loadLastBattleSettings, saveLastBattleSettings } from '../../services/battlePrefs';
import { BattleSettingsSheet } from './BattleSettingsSheet';
import { DeckPickerSheet } from './DeckPickerSheet';

type Props = NativeStackScreenProps<BattleStackParamList, 'BattleHome'>;

// The defaults a new battle starts with; the host can change them in the lobby.
/** Space kept below the code boxes while typing: the error line plus the "Join battle" button. */
// error line (8 + ~20) + button gap (16) + Button height (56) + breathing room (16)
const JOIN_FOCUS_MARGIN = spacing.sm + 20 + spacing.lg + 56 + spacing.lg;

const HOW_IT_WORKS = [
  { value: `${MIN_BATTLE_QUESTIONS}–${MAX_BATTLE_QUESTIONS}`, label: 'questions · host chooses' },
  { value: `${MIN_BATTLE_SECONDS}–${MAX_BATTLE_SECONDS}s`, label: 'per question · host chooses' },
  { value: '1000', label: 'max points per question' },
];

/** Lets one sheet's Modal finish closing before the next opens (iOS drops a Modal presented mid-dismiss). */
const SHEET_SWAP_MS = Platform.OS === 'ios' ? 350 : 0;

type GameRoute = 'BattleLobby' | 'BattleCountdown' | 'BattleQuestion' | 'BattleRound' | 'BattlePodium';

/** Where to reopen a resumed battle. */
const RESUME_ROUTES: Partial<Record<BattlePhase, GameRoute>> = {
  lobby: 'BattleLobby',
  countdown: 'BattleCountdown',
  question: 'BattleQuestion',
  round: 'BattleRound',
  finished: 'BattlePodium',
};

export function BattleHomeScreen({ navigation, route }: Props) {
  const styles = useThemedStyles(makeStyles);
  const { decks } = useDecks();
  const { userId, user } = useAuth();
  const profile: BattleProfile = { userId: userId ?? '', username: user?.username ?? 'You' };
  const [pickerOpen, setPickerOpen] = useState(false);
  // The "Battle setup" step: the deck picked in the sheet and the settings it opens with.
  const [setupDeck, setSetupDeck] = useState<BattleDeckRef | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupSettings, setSetupSettings] = useState<BattleSettings>(DEFAULT_BATTLE_SETTINGS);
  const swapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (swapTimer.current) {
        clearTimeout(swapTimer.current);
      }
    };
  }, []);
  const afterSheetCloses = (next: () => void) => {
    if (swapTimer.current) {
      clearTimeout(swapTimer.current);
    }
    swapTimer.current = setTimeout(next, SHEET_SWAP_MS);
  };
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  // Banner above the cards: unavailable / couldn't connect (with Retry) / create errors.
  const [error, setError] = useState<string | null>(null);
  // Join errors from the server ("No battle with that code", "This battle is full"), under the code boxes.
  const [joinError, setJoinError] = useState<string | null>(null);
  const lockRef = useRef(false);
  const retryRef = useRef<(() => void) | null>(null);
  const notice = route.params?.notice;

  const hasDecks = (decks?.length ?? 0) > 0;
  const canJoin = code.length === BATTLE_CODE_LENGTH && !busy;

  const clearNotice = () => {
    if (notice) {
      navigation.setParams({ notice: undefined });
    }
  };

  /** Runs a battle call with one busy lock; on success hands the result to `open`. */
  const run = async <T,>(kind: 'create' | 'join' | 'resume', task: () => Promise<T>, open: (result: T) => void) => {
    if (lockRef.current) {
      return;
    }
    lockRef.current = true;
    setBusy(true);
    setError(null);
    setJoinError(null);
    retryRef.current = null;
    try {
      open(await task());
    } catch (err) {
      const message = describeBattleError(err);
      if (message === BATTLE_CONNECT_ERROR) {
        setError(message);
        retryRef.current = () => run(kind, task, open);
      } else if (message === BATTLE_UNAVAILABLE_MESSAGE || kind !== 'join') {
        setError(message);
      } else {
        setJoinError(message);
      }
    } finally {
      lockRef.current = false;
      setBusy(false);
    }
  };

  const openLobby = (battleId: string) => {
    clearNotice();
    navigation.navigate('BattleLobby', { battleId });
  };

  // App reopened / tab focused with a battle saved on this phone: resume it in the right phase.
  useFocusEffect(
    useCallback(() => {
      if (!userId || battleService.isAttached()) {
        return;
      }
      run(
        'resume',
        () => battleService.resumeSavedBattle({ userId, username: user?.username ?? 'You' }),
        (resumed) => {
          const target = resumed ? RESUME_ROUTES[resumed.phase] : undefined;
          if (resumed && target) {
            navigation.navigate(target, { battleId: resumed.battleId });
          }
        }
      );
      // run is recreated each render; resuming only depends on who is signed in.
    }, [userId])
  );

  // Picking a deck opens "Battle setup" with the host's last choices (clamped to this deck).
  const handlePick = async (deck: BattleDeckRef) => {
    setPickerOpen(false);
    const last = await loadLastBattleSettings();
    setSetupDeck(deck);
    setSetupSettings(clampBattleSettings(last, deck.questionCount ?? DEFAULT_BATTLE_SETTINGS.questionCount));
    afterSheetCloses(() => setSetupOpen(true));
  };

  const handleSetupBack = () => {
    setSetupOpen(false);
    afterSheetCloses(() => setPickerOpen(true));
  };

  const handleCreate = (settings: BattleSettings) => {
    const deck = setupDeck;
    setSetupOpen(false);
    if (!deck) {
      return;
    }
    saveLastBattleSettings(settings);
    run('create', () => battleService.createBattle(deck, profile, settings), openLobby);
  };

  const handleJoin = () => {
    if (code.length !== BATTLE_CODE_LENGTH) {
      return;
    }
    run(
      'join',
      async () => {
        const id = await battleService.joinBattle(code, profile);
        setCode('');
        return id;
      },
      openLobby
    );
  };

  const handleCodeChange = (next: string) => {
    setCode(next);
    if (joinError) {
      setJoinError(null);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* The margin keeps the error line and "Join battle" visible above the keyboard too. */}
      <FormScrollView contentContainerStyle={styles.content} focusMargin={JOIN_FOCUS_MARGIN}>
        <Text style={styles.title}>Battle</Text>
        <Text style={styles.subtitle}>Quiz your friends live on the same deck.</Text>

        {!!error && (
          <ErrorBanner
            message={error}
            onRetry={retryRef.current ? () => retryRef.current?.() : undefined}
            style={styles.error}
          />
        )}
        {!!notice && !error && <InfoBanner message={notice} style={styles.error} />}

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
          <CodeInput value={code} onChange={handleCodeChange} onSubmit={handleJoin} />
          {!!joinError && (
            <Text style={styles.joinError} accessibilityLiveRegion="polite">
              {joinError}
            </Text>
          )}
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
              <Text style={styles.statLabel} numberOfLines={2}>
                {item.label}
              </Text>
            </Card>
          ))}
        </View>
      </FormScrollView>

      <DeckPickerSheet
        visible={pickerOpen}
        decks={decks ?? []}
        onPick={handlePick}
        onClose={() => setPickerOpen(false)}
      />
      {setupDeck ? (
        <BattleSettingsSheet
          mode="setup"
          visible={setupOpen}
          settings={setupSettings}
          deckTitle={setupDeck.title}
          deckQuestionCount={setupDeck.questionCount ?? DEFAULT_BATTLE_SETTINGS.questionCount}
          onSave={handleCreate}
          onBack={handleSetupBack}
          onClose={() => setSetupOpen(false)}
        />
      ) : null}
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
    joinError: {
      ...typography.small,
      color: colors.errorText,
      marginTop: spacing.sm,
    },
    sectionTitle: {
      ...typography.cardTitle,
      fontSize: 17,
      color: colors.text,
      marginBottom: spacing.md,
    },
    statsRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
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
