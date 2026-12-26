import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, DeckTile, IconButton, Toast } from '../../components';
import { CodeDisplay, EmptyPlayerTile, PlayerTile, ReconnectingBanner } from '../../components/battle';
import { useDecks } from '../../context/DecksContext';
import { useTheme } from '../../context/ThemeContext';
import { useBattle } from '../../hooks/useBattle';
import { BattleStackParamList } from '../../navigation/types';
import { ColorScheme } from '../../context/ThemeContext';
import { cardShadow, Palette } from '../../theme/colors';
import { MIN_TOUCH, screenPadding, spacing } from '../../theme/spacing';
import { fonts, typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { BattleDeckRef, BattlePlayer, BattleSettings } from '../../types';
import { battleSettingsLabel } from '../../utils/battleSettings';
import { usePhaseRoute } from './battleNavigation';
import { BattleSettingsSheet } from './BattleSettingsSheet';
import { DeckPickerSheet } from './DeckPickerSheet';

type Props = NativeStackScreenProps<BattleStackParamList, 'BattleLobby'>;

const TOAST_DURATION_MS = 2000;

export function BattleLobbyScreen({ navigation, route }: Props) {
  const { battleId } = route.params;
  const battle = useBattle(battleId);
  const { meta, players, isHost, actions } = battle;
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { decks } = useDecks();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Settings only change while the battle is waiting in the lobby, and only by the host.
  const canEditSettings = isHost && battle.phase === 'lobby';
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'warning' } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  usePhaseRoute(navigation, 'BattleLobby', battleId, battle.phase, actions.leave);

  // Leaving the lobby any way except moving on to the game (a replace) leaves the battle.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (e.data.action.type !== 'REPLACE') {
          actions.leave();
        }
      }),
    [navigation, actions]
  );

  useEffect(
    () => () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
    },
    []
  );

  const showToast = (message: string, tone: 'success' | 'warning' = 'success') => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }
    setToast({ message, tone });
    toastTimer.current = setTimeout(() => setToast(null), TOAST_DURATION_MS);
  };

  // Server errors (e.g. a failed Start or settings change) arrive as notices.
  const noticeId = battle.notice?.id ?? null;
  const noticeText = battle.notice?.message ?? null;
  useEffect(() => {
    if (noticeId !== null && noticeText) {
      showToast(noticeText, 'warning');
    }
    // showToast only touches refs and state setters, so it isn't a dependency.
  }, [noticeId, noticeText]);

  useEffect(() => {
    if (!canEditSettings) {
      setSettingsOpen(false);
    }
  }, [canEditSettings]);

  const handleSaveSettings = (settings: BattleSettings) => {
    setSettingsOpen(false);
    actions.updateSettings(settings);
  };

  const handleChangeDeck = (deck: BattleDeckRef) => {
    setPickerOpen(false);
    actions.changeDeck(deck);
  };

  if (!meta) {
    // The battle ended or was left (e.g. after a remount); go back to Battle home.
    return (
      <SafeAreaView style={[styles.container, styles.centered]} edges={['top']}>
        <Text style={styles.waitingText}>This battle has ended.</Text>
        <Button title="Back to Battle" variant="secondary" onPress={() => navigation.popToTop()} />
      </SafeAreaView>
    );
  }

  const slots: (BattlePlayer | null)[] = Array.from({ length: meta.maxPlayers }, (_, i) => players[i] ?? null);
  const rows: (BattlePlayer | null)[][] = [];
  for (let i = 0; i < slots.length; i += 2) {
    rows.push(slots.slice(i, i + 2));
  }
  const canStart = players.length >= 2;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ReconnectingBanner connection={battle.connection} />
      <View style={styles.header}>
        <IconButton
          icon="chevron-back"
          variant="outlined"
          onPress={() => navigation.goBack()}
          accessibilityLabel="Leave lobby"
        />
        <Text style={styles.headerTitle}>Battle lobby</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.deckCard}>
          <DeckTile deckId={meta.deck.id} title={meta.deck.title} size={44} />
          <Pressable
            style={styles.flexText}
            onPress={() => setSettingsOpen(true)}
            disabled={!canEditSettings}
            accessibilityRole={canEditSettings ? 'button' : 'text'}
            accessibilityHint={canEditSettings ? 'Opens battle settings' : undefined}
          >
            <Text style={styles.deckTitle} numberOfLines={1}>
              {meta.deck.title}
            </Text>
            <View style={styles.metaRow}>
              <Text style={styles.deckMeta} numberOfLines={1}>
                {battleSettingsLabel(meta)}
              </Text>
              {canEditSettings && (
                <>
                  <Ionicons name="options-outline" size={14} color={colors.accentText} />
                  <Text style={styles.settingsLink}>Settings</Text>
                </>
              )}
            </View>
          </Pressable>
          {isHost && battle.canChangeDeck && (
            <Pressable
              onPress={() => setPickerOpen(true)}
              disabled={(decks?.length ?? 0) === 0}
              style={styles.changeButton}
              accessibilityRole="button"
              accessibilityLabel="Change deck"
            >
              <Text style={styles.changeText}>Change</Text>
            </Pressable>
          )}
        </Card>

        <CodeDisplay code={meta.code} deckTitle={meta.deck.title} onCopied={() => showToast('Code copied')} />

        <View style={styles.playersHeader}>
          <Text style={styles.sectionTitle}>Players</Text>
          <Text style={styles.joinedText}>
            {players.length} of {meta.maxPlayers} joined
          </Text>
        </View>

        <View style={styles.grid}>
          {rows.map((row, r) => (
            <View key={r} style={styles.gridRow}>
              {row.map((player, c) =>
                player ? <PlayerTile key={player.id} player={player} /> : <EmptyPlayerTile key={`empty-${r}-${c}`} />
              )}
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {isHost ? (
          <>
            <Button title="Start battle" icon="flash-outline" onPress={actions.start} disabled={!canStart} />
            {!canStart && <Text style={styles.hint}>Waiting for at least 1 more player</Text>}
          </>
        ) : (
          <View style={styles.waitingRow}>
            <ActivityIndicator color={colors.progress} />
            <Text style={styles.waitingText}>Waiting for the host to start…</Text>
          </View>
        )}
      </View>

      <BattleSettingsSheet
        visible={settingsOpen}
        settings={meta}
        deckQuestionCount={meta.deckQuestionCount}
        onSave={handleSaveSettings}
        onClose={() => setSettingsOpen(false)}
      />
      <DeckPickerSheet
        visible={pickerOpen}
        decks={decks ?? []}
        onPick={handleChangeDeck}
        onClose={() => setPickerOpen(false)}
      />
      <Toast message={toast?.message ?? null} tone={toast?.tone} />
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette, scheme: ColorScheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    centered: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.lg,
      paddingHorizontal: screenPadding.default,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.sm,
      paddingBottom: spacing.md,
    },
    headerTitle: {
      fontFamily: fonts.displayBold,
      fontSize: 26,
      lineHeight: 32,
      color: colors.text,
    },
    content: {
      paddingHorizontal: screenPadding.default,
      paddingBottom: spacing.xxl,
      gap: spacing.lg,
    },
    deckCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.md + 2,
      paddingRight: spacing.sm,
      ...cardShadow(scheme),
    },
    flexText: {
      flex: 1,
    },
    deckTitle: {
      ...typography.cardTitle,
      color: colors.text,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: 2,
    },
    deckMeta: {
      ...typography.bodyRegular,
      fontSize: 14,
      color: colors.textMuted,
      flexShrink: 1,
    },
    settingsLink: {
      ...typography.caption,
      fontSize: 13,
      color: colors.accentText,
    },
    changeButton: {
      minHeight: MIN_TOUCH,
      minWidth: MIN_TOUCH,
      justifyContent: 'center',
      paddingHorizontal: spacing.sm,
    },
    changeText: {
      ...typography.cardTitle,
      fontSize: 15,
      color: colors.accentText,
    },
    playersHeader: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      marginTop: spacing.xs,
    },
    sectionTitle: {
      ...typography.cardTitle,
      fontSize: 17,
      color: colors.text,
    },
    joinedText: {
      ...typography.bodyRegular,
      fontSize: 14,
      color: colors.textMuted,
    },
    grid: {
      gap: spacing.sm,
    },
    gridRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    footer: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.md,
      paddingBottom: spacing.lg,
      backgroundColor: colors.bg,
      gap: spacing.sm,
    },
    hint: {
      ...typography.small,
      color: colors.textMuted,
      textAlign: 'center',
    },
    waitingRow: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
    },
    waitingText: {
      ...typography.body,
      color: colors.textMuted,
    },
  });
