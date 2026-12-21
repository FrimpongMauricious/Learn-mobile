import { Ionicons } from '@expo/vector-icons';
import { CompositeScreenProps, useFocusEffect } from '@react-navigation/native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { deleteDeck, renameDeck } from '../api/backendApi';
import { describeBackendError } from '../api/errors';
import { BottomSheet, Card, Dialog, EmptyState, ErrorBanner, LoadingOverlay } from '../components';
import { useAuth } from '../context/AuthContext';
import { useDecks } from '../context/DecksContext';
import { AppTabParamList, LibraryStackParamList } from '../navigation/types';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { Deck } from '../types';

type Props = CompositeScreenProps<
  NativeStackScreenProps<LibraryStackParamList, 'Library'>,
  BottomTabScreenProps<AppTabParamList>
>;

const MAX_TITLE_LENGTH = 200;
const TOAST_DURATION_MS = 2500;

const CANNOT_REGENERATE_MESSAGE =
  'This deck was created before regeneration was available. Re-upload the file to regenerate questions.';

export function LibraryScreen({ navigation }: Props) {
  const { userId } = useAuth();
  const { decks, isRefreshing, initialError, refreshError, refresh, refreshIfStale, updateDeck, removeDeck } =
    useDecks();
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
      const updated = await renameDeck(renameTarget.id, userId, { title: trimmedRename });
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
      await deleteDeck(deleteTarget.id, userId);
      removeDeck(deleteTarget.id);
      setDeleteTarget(null);
      showToast(`Deleted '${deleteTarget.title}'.`);
    } catch (err) {
      setActionError(
        describeBackendError(err, {
          409: "This deck couldn't be deleted right now, for example while a battle is using it. Try again later.",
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
        title={menuDeck?.title}
        onClose={closeMenu}
        actions={
          menuDeck
            ? [
                { label: 'Regenerate questions', onPress: () => handleRegenerate(menuDeck) },
                { label: 'Rename', onPress: () => openRename(menuDeck) },
                { label: 'Delete deck', onPress: () => openDelete(menuDeck), destructive: true },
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
        <TextInput
          value={renameText}
          onChangeText={setRenameText}
          placeholder="Deck title"
          placeholderTextColor={colors.textMuted}
          maxLength={MAX_TITLE_LENGTH}
          editable={!actionBusy}
          autoFocus
          selectTextOnFocus
          returnKeyType="done"
          onSubmitEditing={submitRename}
          style={styles.renameInput}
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

  const toastView = toast ? (
    <View style={styles.toast} pointerEvents="none">
      <Text style={styles.toastText}>{toast}</Text>
    </View>
  ) : null;

  // Background refreshes never blank the list: a small status row shows progress or a failed refresh.
  const statusRow =
    refreshError !== null ? (
      <View style={styles.statusRow}>
        <Text style={styles.statusErrorText} numberOfLines={1}>
          Couldn't refresh.
        </Text>
        <Pressable onPress={() => refresh()} disabled={isRefreshing} hitSlop={8}>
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
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
          <ErrorBanner message={initialError} onRetry={() => refresh()} />
        </SafeAreaView>
      );
    }
    return <LoadingOverlay message="Loading your decks…" />;
  }

  if (decks.length === 0) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        {statusRow}
        <EmptyState
          message="No decks yet. Upload your first slides to get started."
          actionLabel="Upload slides"
          onAction={() => navigation.navigate('Upload')}
        />
        {toastView}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {statusRow}
      <FlatList
        data={decks}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isPullRefreshing}
            onRefresh={handlePullToRefresh}
            tintColor={colors.primary}
          />
        }
        renderItem={({ item }) => (
          <Pressable onPress={() => navigation.navigate('DeckDetail', { deck: item })}>
            <Card style={styles.card}>
              <View style={styles.titleRow}>
                <Text style={styles.deckTitle}>{item.title}</Text>
                <Pressable
                  onPress={() => setMenuDeck(item)}
                  hitSlop={12}
                  style={({ pressed }) => [styles.menuButton, pressed && styles.menuButtonPressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`Actions for ${item.title}`}
                >
                  <Ionicons name="ellipsis-vertical" size={20} color={colors.textMuted} />
                </Pressable>
              </View>
              <Text style={styles.deckSubject}>{item.subject}</Text>
              <View style={styles.metaRow}>
                <View style={styles.levelBadge}>
                  <Text style={styles.levelText}>{item.level}</Text>
                </View>
                <Text style={styles.questionCount}>
                  {item.questionCount === 1 ? '1 question' : `${item.questionCount} questions`}
                </Text>
              </View>
            </Card>
          </Pressable>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      />
      {modals}
      {toastView}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    padding: spacing.lg,
  },
  card: {
    gap: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  deckTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  menuButton: {
    padding: spacing.xs,
    marginRight: -spacing.xs,
    marginTop: -spacing.xs,
    borderRadius: 16,
  },
  menuButtonPressed: {
    backgroundColor: colors.border,
  },
  renameInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
  statusText: {
    color: colors.textMuted,
    fontSize: 12,
  },
  statusErrorText: {
    color: colors.textMuted,
    fontSize: 12,
  },
  statusRetry: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  toast: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.xl,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  toastText: {
    color: colors.text,
    fontSize: 14,
    textAlign: 'center',
  },
  deckSubject: {
    color: colors.textMuted,
    fontSize: 14,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  levelBadge: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  levelText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  questionCount: {
    color: colors.textMuted,
    fontSize: 13,
  },
});
