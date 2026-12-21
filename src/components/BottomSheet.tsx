import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { spacing } from '../theme/spacing';

export interface BottomSheetAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
}

interface BottomSheetProps {
  visible: boolean;
  title?: string;
  actions: BottomSheetAction[];
  onClose: () => void;
}

/** A plain Modal that slides up from the bottom with a list of actions and a Cancel row. */
export function BottomSheet({ visible, title, actions, onClose }: BottomSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close menu" />
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          {!!title && (
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
          )}
          {actions.map((action) => (
            <Pressable
              key={action.label}
              onPress={action.onPress}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              accessibilityRole="button"
            >
              <Text style={[styles.rowText, action.destructive && styles.rowTextDestructive]}>
                {action.label}
              </Text>
            </Pressable>
          ))}
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.row, styles.cancelRow, pressed && styles.rowPressed]}
            accessibilityRole="button"
          >
            <Text style={[styles.rowText, styles.cancelText]}>Cancel</Text>
          </Pressable>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  title: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    paddingVertical: spacing.sm,
    textAlign: 'center',
  },
  row: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowPressed: {
    opacity: 0.6,
  },
  rowText: {
    color: colors.text,
    fontSize: 16,
    textAlign: 'center',
  },
  rowTextDestructive: {
    color: colors.error,
    fontWeight: '600',
  },
  cancelRow: {
    borderBottomWidth: 0,
    marginTop: spacing.sm,
  },
  cancelText: {
    color: colors.textMuted,
    fontWeight: '600',
  },
});
