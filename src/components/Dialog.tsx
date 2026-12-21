import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { Button } from './Button';

interface DialogProps {
  visible: boolean;
  title: string;
  message?: string;
  /** Extra content between the message and the buttons, e.g. a text input. */
  children?: React.ReactNode;
  error?: string | null;
  confirmLabel: string;
  confirmVariant?: 'primary' | 'danger';
  confirmDisabled?: boolean;
  /** While true both buttons are disabled and the confirm button shows a spinner. */
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** A centered modal dialog with Cancel / confirm buttons. Can't be dismissed while busy. */
export function Dialog({
  visible,
  title,
  message,
  children,
  error,
  confirmLabel,
  confirmVariant = 'primary',
  confirmDisabled = false,
  busy = false,
  onConfirm,
  onCancel,
}: DialogProps) {
  const handleCancel = () => {
    if (!busy) {
      onCancel();
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleCancel}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.backdrop} onPress={handleCancel} />
        <View style={styles.dialog}>
          <Text style={styles.title}>{title}</Text>
          {!!message && <Text style={styles.message}>{message}</Text>}
          {children}
          {!!error && <Text style={styles.error}>{error}</Text>}
          <View style={styles.buttons}>
            <Button
              title="Cancel"
              variant="secondary"
              onPress={handleCancel}
              disabled={busy}
              style={styles.button}
            />
            <Button
              title={confirmLabel}
              variant={confirmVariant}
              onPress={onConfirm}
              disabled={confirmDisabled}
              loading={busy}
              style={styles.button}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  dialog: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  message: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  error: {
    color: colors.error,
    fontSize: 13,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  button: {
    flex: 1,
  },
});
