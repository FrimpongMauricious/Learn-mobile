import React from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Palette } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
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
  const styles = useThemedStyles(makeStyles);
  const handleCancel = () => {
    if (!busy) {
      onCancel();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleCancel}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={styles.scrim} onPress={handleCancel} />
        {/* Tapping the dialog (not a button or the input) closes the keyboard; the scrim cancels. */}
        <Pressable style={styles.dialog} onPress={Keyboard.dismiss} accessible={false} accessibilityViewIsModal>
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
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'center',
      padding: spacing.xl,
    },
    scrim: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: colors.scrim,
    },
    dialog: {
      backgroundColor: colors.surface,
      borderRadius: radius.hero,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.xxl,
      gap: spacing.lg,
    },
    title: {
      ...typography.sectionTitle,
      color: colors.text,
    },
    message: {
      ...typography.bodyRegular,
      color: colors.textMuted,
    },
    error: {
      ...typography.small,
      color: colors.errorText,
    },
    buttons: {
      flexDirection: 'row',
      gap: spacing.md,
      marginTop: spacing.xs,
    },
    button: {
      flex: 1,
      paddingHorizontal: spacing.md,
    },
  });
