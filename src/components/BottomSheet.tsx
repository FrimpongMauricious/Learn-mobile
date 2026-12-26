import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { Button } from './Button';

export interface BottomSheetAction {
  /** Unique key for the row; defaults to the label. */
  id?: string;
  label: string;
  onPress: () => void;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  /** Custom content in place of the icon square (e.g. a deck tile). */
  leading?: React.ReactNode;
  /** Secondary line under the label. */
  subtitle?: string;
  /** Tints the action in the palette's error colours (e.g. Delete). */
  destructive?: boolean;
  /** Tints the icon in accentText (e.g. the main action). */
  highlighted?: boolean;
}

interface BottomSheetProps {
  visible: boolean;
  /** Content shown above the actions, e.g. a deck summary row. */
  header?: React.ReactNode;
  actions: BottomSheetAction[];
  onClose: () => void;
}

/** A Modal that slides up: scrim, rounded sheet with a handle, action rows and a Cancel pill. */
export function BottomSheet({ visible, header, actions, onClose }: BottomSheetProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.overlay}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close menu" />
        <SafeAreaView edges={['bottom']} style={styles.sheet}>
          <View style={styles.handle} />
          {header ? <View style={styles.header}>{header}</View> : null}

          <ScrollView style={styles.actionsScroll} contentContainerStyle={styles.actions} bounces={false}>
            {actions.map((action) => {
              const iconColor = action.destructive
                ? colors.errorText
                : action.highlighted
                  ? colors.accentText
                  : colors.textSoft;
              return (
                <Pressable
                  key={action.id ?? action.label}
                  onPress={action.onPress}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                  accessibilityRole="button"
                  accessibilityHint={action.subtitle}
                >
                  {action.leading ??
                    (!!action.icon && (
                    <View style={[styles.iconSquare, action.destructive && styles.iconSquareDestructive]}>
                      <Ionicons name={action.icon} size={20} color={iconColor} />
                    </View>
                  ))}
                  <View style={styles.rowText}>
                    <Text
                      style={[styles.rowLabel, action.destructive && styles.rowLabelDestructive]}
                      numberOfLines={1}
                    >
                      {action.label}
                    </Text>
                    {!!action.subtitle && (
                      <Text style={styles.rowSubtitle} numberOfLines={1}>
                        {action.subtitle}
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <Button title="Cancel" variant="secondary" onPress={onClose} style={styles.cancel} />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    scrim: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: colors.scrim,
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.sheet,
      borderTopRightRadius: radius.sheet,
      borderWidth: 1,
      borderBottomWidth: 0,
      borderColor: colors.border,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.md,
      paddingBottom: spacing.lg,
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.handle,
      marginBottom: spacing.lg,
    },
    header: {
      paddingHorizontal: spacing.xs,
      paddingBottom: spacing.lg,
      marginBottom: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    actionsScroll: {
      maxHeight: 440,
      flexGrow: 0,
    },
    actions: {
      paddingVertical: spacing.sm,
    },
    row: {
      minHeight: 64,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.input,
    },
    rowPressed: {
      backgroundColor: colors.surfaceAlt,
    },
    iconSquare: {
      width: 40,
      height: 40,
      borderRadius: radius.iconSquare,
      backgroundColor: colors.surfaceAlt,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconSquareDestructive: {
      backgroundColor: colors.errorBg,
    },
    rowText: {
      flex: 1,
    },
    rowLabel: {
      ...typography.cardTitle,
      fontSize: 17,
      color: colors.text,
    },
    rowLabelDestructive: {
      color: colors.errorText,
    },
    rowSubtitle: {
      ...typography.small,
      color: colors.textMuted,
      marginTop: 2,
    },
    // Filled pill (surfaceAlt) as in the design, rather than the outlined secondary look.
    cancel: {
      marginTop: spacing.md,
      backgroundColor: colors.surfaceAlt,
      borderColor: colors.border,
    },
  });
