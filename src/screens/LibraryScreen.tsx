import { Ionicons } from '@expo/vector-icons';
import { CompositeScreenProps, useFocusEffect } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { deleteDeck, renameDeck } from '../api/backendApi';
import { describeBackendError } from '../api/errors';
import {
  AdBanner,
  BottomSheet,
  Card,
  DeckTile,
  Dialog,
  EmptyState,
  ErrorBanner,
  IconButton,
  LoadingOverlay,
  PremiumChip,
  TextField,
  Toast,
} from '../components';
import { useAuth } from '../context/AuthContext';
import { useDecks } from '../context/DecksContext';
import { usePremium } from '../hooks/usePremium';
import { AppTabParamList, LibraryStackParamList } from '../navigation/types';
import { ColorScheme, useTheme } from '../context/ThemeContext';
import { cardShadow, fixedColors, Palette } from '../theme/colors';
import { MIN_TOUCH, radius, screenPadding, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { Deck } from '../types';
import { greetingForNow, levelLabel, questionsLabel } from '../utils/format';

type Props = CompositeScreenProps<
  NativeStackScreenProps<LibraryStackParamList, 'Library'>,
  BottomTabScreenProps<AppTabParamList>
>;

const MAX_TITLE_LENGTH = 200;
const TOAST_DURATION_MS = 2500;

const CANNOT_REGENERATE_MESSAGE =
  'This deck was created before regeneration was available. Re-upload the file to regenerate questions.';

export function LibraryScreen({ navigation }: Props) {
  const { userId, user } = useAuth();
  const { isPremium } = usePremium();
  const {
    decks,
    bestScores,
    isRefreshing,
    initialError,
    refreshError,
    refresh,
    refreshIfStale,
    updateDeck,
    removeDeck,
  } = useDecks();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  // True only while a pull-to-refresh started by the user is running.
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);

  // Actions menu, rename and delete all act on one deck at a time.
  const [menuDeck, setMenuDeck] = useState<Deck | null>(null);
  const [renameTarget, setRenameTarget] = useState<Deck | null>(null);
  const [renameText, setRenameText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Deck | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const actionLockRef = useRef(false);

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

  // Refetch on focus only when the cached list is over 60 seconds old.
  useFocusEffect(
    useCallback(() => {
      refreshIfStale();
    }, [refreshIfStale])
  );

  const handlePullToRefresh = async () => {
    setIsPullRefreshing(true);
    try {
      await refresh();
    } finally {
      setIsPullRefreshing(false);
    }
  };

  const closeMenu = () => setMenuDeck(null);

  const handleRegenerate = (deck: Deck) => {
    closeMenu();
    if (!deck.canRegenerate) {
      Alert.alert('Regenerate questions', CANNOT_REGENERATE_MESSAGE);
      return;
    }
    navigation.navigate('RegenerateQuestions', { deck });
  };

  const openRename = (deck: Deck) => {
    closeMenu();
    setActionError(null);
    setRenameText(deck.title);
    setRenameTarget(deck);
  };

  const openDelete = (deck: Deck) => {
    closeMenu();
    setActionError(null);
    setDeleteTarget(deck);
  };

  const trimmedRename = renameText.trim();
  const renameValidationError =
    trimmedRename.length === 0
      ? 'Enter a title.'
      : trimmedRename.length > MAX_TITLE_LENGTH
        ? `Keep the title to ${MAX_TITLE_LENGTH} characters or fewer.`
        : null;

  const submitRename = async () => {
    if (!renameTarget || userId === null || renameValidationError || actionLockRef.current) {
      return;
    }
    actionLockRef.current = true;
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await renameDeck(renameTarget.id, { title: trimmedRename });
      // Keep the list's questionCount if the rename response leaves it out.
      updateDeck(renameTarget.id, { ...updated, questionCount: updated.questionCount ?? renameTarget.questionCount });
      setRenameTarget(null);
      showToast('Deck renamed.');
    } catch (err) {
      setActionError(describeBackendError(err, { 409: "This deck couldn't be renamed right now. Refresh and try again." }));
    } finally {
      actionLockRef.current = false;
      setActionBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || userId === null || actionLockRef.current) {
      return;
    }
    actionLockRef.current = true;
    setActionBusy(true);
    setActionError(null);
    try {
      await deleteDeck(deleteTarget.id);
      removeDeck(deleteTarget.id);
      setDeleteTarget(null);
      showToast(`Deleted '${deleteTarget.title}'.`);
    } catch (err) {
      setActionError(
        describeBackendError(err, {
          // The backend refuses to delete a deck that a waiting or running battle is using.
          409: 'This deck is being used in a battle. Try again when the battle ends.',
        })
      );
    } finally {
      actionLockRef.current = false;
      setActionBusy(false);
    }
  };

  const modals = (
    <>
      <BottomSheet
        visible={menuDeck !== null}
        onClose={closeMenu}
        header={
          menuDeck ? (
            <View style={styles.sheetHeader}>
              <DeckTile title={menuDeck.title} />
              <View style={styles.flexText}>
                <Text style={styles.deckTitle} numberOfLines={1}>
                  {menuDeck.title}
                </Text>
                <Text style={styles.deckMeta} numberOfLines={1}>
                  {questionsLabel(menuDeck.questionCount)} · {levelLabel(menuDeck.level)}
                </Text>
              </View>
            </View>
          ) : undefined
        }
        actions={
          menuDeck
            ? [
                {
                  label: 'Regenerate questions',
                  subtitle: 'New questions from the same file',
                  icon: 'refresh',
                  highlighted: true,
                  onPress: () => handleRegenerate(menuDeck),
                },
                { label: 'Rename', icon: 'pencil', onPress: () => openRename(menuDeck) },
                { label: 'Delete deck', icon: 'trash-outline', onPress: () => openDelete(menuDeck), destructive: true },
              ]
            : []
        }
      />

      <Dialog
        visible={renameTarget !== null}
        title="Rename deck"
        confirmLabel="Save"
        confirmDisabled={renameValidationError !== null}
        busy={actionBusy}
        error={actionError ?? (trimmedRename.length > 0 ? null : renameValidationError)}
        onConfirm={submitRename}
        onCancel={() => setRenameTarget(null)}
      >
        <TextField
          value={renameText}
          onChangeText={setRenameText}
          placeholder="Deck title"
          maxLength={MAX_TITLE_LENGTH}
          editable={!actionBusy}
          autoFocus
          selectTextOnFocus
          returnKeyType="done"
          onSubmitEditing={submitRename}
          style={styles.renameField}
        />
      </Dialog>

      <Dialog
        visible={deleteTarget !== null}
        title="Delete deck"
        message={
          deleteTarget
            ? `Delete '${deleteTarget.title}'? This removes its questions and quiz history. This can't be undone.`
            : undefined
        }
        confirmLabel="Delete"
        confirmVariant="danger"
        busy={actionBusy}
        error={actionError}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );

  // Background refreshes never blank the list: a small status row shows progress or a failed refresh.
  const statusRow =
    refreshError !== null ? (
      <View style={styles.statusRow}>
        <Text style={styles.statusText} numberOfLines={1}>
          Couldn't refresh.
        </Text>
        <Pressable
          onPress={() => refresh()}
          disabled={isRefreshing}
          hitSlop={12}
          style={styles.statusRetryButton}
          accessibilityRole="button"
        >
          <Text style={styles.statusRetry}>{isRefreshing ? 'Retrying…' : 'Retry'}</Text>
        </Pressable>
      </View>
    ) : isRefreshing && !isPullRefreshing ? (
      <View style={styles.statusRow}>
        <ActivityIndicator size="small" color={colors.textMuted} />
        <Text style={styles.statusText}>Updating…</Text>
      </View>
    ) : null;

  // Full-screen spinner / error only when nothing has ever been loaded or cached.
  if (decks === null) {
    if (initialError !== null && !isRefreshing) {
      return (
        <SafeAreaView style={[styles.container, styles.centered]} edges={['top']}>
          <ErrorBanner message={initialError} onRetry={() => refresh()} />
        </SafeAreaView>
      );
    }
    return <LoadingOverlay message="Loading your decks…" />;
  }

  const totalQuestions = decks.reduce((sum, deck) => sum + (deck.questionCount ?? 0), 0);
  const greeting = user?.username ? `${greetingForNow()}, ${user.username}` : greetingForNow();

  const header = (
    <View>
      {statusRow}
      <View style={styles.greetingRow}>
        <Text style={styles.greeting} numberOfLines={1}>
          {greeting}
        </Text>
        {isPremium && <PremiumChip size="small" />}
      </View>
      <View style={styles.titleRow}>
        <Text style={styles.screenTitle}>Your decks</Text>
        <Text style={styles.titleMeta} numberOfLines={1}>
          {decks.length === 1 ? '1 deck' : `${decks.length} decks`} · {questionsLabel(totalQuestions)}
        </Text>
      </View>

      <View style={styles.hero}>
        <Text style={styles.heroTitle}>Turn slides into a quiz</Text>
        <Text style={styles.heroBody}>PDF, PowerPoint, Word or a photo of your notes.</Text>
        <Pressable
          onPress={() => navigation.navigate('Upload')}
          style={({ pressed }) => [styles.heroButton, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Ionicons name="cloud-upload-outline" size={20} color={fixedColors.heroButtonText} />
          <Text style={styles.heroButtonText}>Upload a file</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        data={decks}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <EmptyState
            title="No decks yet"
            message="Upload your first slides to get started."
            actionLabel="Upload slides"
            onAction={() => navigation.navigate('Upload')}
          />
        }
        refreshControl={
          <RefreshControl
            refreshing={isPullRefreshing}
            onRefresh={handlePullToRefresh}
            tintColor={colors.progress}
            colors={[colors.progress]}
            progressBackgroundColor={colors.surface}
          />
        }
        renderItem={({ item }) => {
          const best = bestScores[item.id];
          return (
            <Pressable
              onPress={() => navigation.navigate('DeckDetail', { deck: item })}
              style={({ pressed }) => pressed && styles.pressed}
              accessibilityRole="button"
            >
              <Card style={styles.deckCard}>
                <DeckTile title={item.title} />
                <View style={styles.flexText}>
                  <Text style={styles.deckTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.deckMeta} numberOfLines={1}>
                    {levelLabel(item.level)} · {questionsLabel(item.questionCount)}
                  </Text>
                  {best ? (
                    <Text style={styles.bestScore} numberOfLines={1}>
                      Best score {best.score}/{best.total}
                    </Text>
                  ) : (
                    <Text style={styles.notTaken} numberOfLines={1}>
                      Not taken yet
                    </Text>
                  )}
                </View>
                <IconButton
                  icon="ellipsis-vertical"
                  onPress={() => setMenuDeck(item)}
                  accessibilityLabel={`Actions for ${item.title}`}
                  color={colors.textMuted}
                  size={20}
                />
              </Card>
            </Pressable>
          );
        }}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />
      {/* Free users: a 320×50 banner above the tab bar (no space until an ad has loaded). */}
      <AdBanner />
      {modals}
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
    centered: {
      justifyContent: 'center',
      paddingHorizontal: screenPadding.default,
    },
    listContent: {
      paddingHorizontal: screenPadding.default,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xxxl * 2,
    },
    greetingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    greeting: {
      ...typography.body,
      flexShrink: 1,
      color: colors.textMuted,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: spacing.md,
      marginTop: spacing.xs,
    },
    screenTitle: {
      ...typography.screenTitle,
      color: colors.text,
    },
    titleMeta: {
      ...typography.small,
      flexShrink: 1,
      color: colors.textMuted,
      marginBottom: spacing.xs,
    },
    hero: {
      backgroundColor: fixedColors.heroBg,
      borderRadius: radius.hero,
      padding: spacing.xxl,
      marginTop: spacing.xl,
      marginBottom: spacing.xxl,
    },
    heroTitle: {
      ...typography.sectionTitle,
      fontSize: 26,
      lineHeight: 30,
      color: fixedColors.heroInk,
    },
    heroBody: {
      ...typography.bodyRegular,
      color: fixedColors.heroInk,
      opacity: 0.75,
      marginTop: spacing.sm,
    },
    heroButton: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: MIN_TOUCH + 4,
      paddingHorizontal: spacing.xl,
      borderRadius: radius.pill,
      backgroundColor: fixedColors.heroInk,
      marginTop: spacing.xl,
    },
    heroButtonText: {
      ...typography.cardTitle,
      color: fixedColors.heroButtonText,
    },
    deckCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.md,
      paddingRight: spacing.xs,
      ...cardShadow(scheme),
    },
    flexText: {
      flex: 1,
    },
    deckTitle: {
      ...typography.cardTitle,
      fontSize: 17,
      color: colors.text,
    },
    deckMeta: {
      ...typography.small,
      color: colors.textMuted,
      marginTop: 2,
    },
    bestScore: {
      ...typography.caption,
      fontSize: 13,
      color: colors.accentText,
      marginTop: spacing.xs,
    },
    notTaken: {
      ...typography.small,
      color: colors.textFaint,
      marginTop: spacing.xs,
    },
    separator: {
      height: spacing.md,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    renameField: {
      marginBottom: 0,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      minHeight: 28,
      marginBottom: spacing.sm,
    },
    statusText: {
      ...typography.small,
      color: colors.textMuted,
    },
    statusRetryButton: {
      paddingHorizontal: spacing.xs,
    },
    statusRetry: {
      ...typography.caption,
      fontSize: 13,
      color: colors.accentText,
    },
    pressed: {
      opacity: 0.85,
    },
  });
