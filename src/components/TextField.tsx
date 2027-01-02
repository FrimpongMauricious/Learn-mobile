import React, { useState } from 'react';
import {
  KeyboardTypeOptions,
  ReturnKeyTypeOptions,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputInstance,
  View,
  ViewStyle,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { useRevealFocusedInput } from './FormScrollView';

interface TextFieldProps {
  /** The input, e.g. to focus it from the previous field's "next" key. */
  ref?: React.Ref<TextInputInstance>;
  /** Shown above the input. Omit for a bare input (e.g. inside a dialog). */
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  error?: string;
  maxLength?: number;
  editable?: boolean;
  autoFocus?: boolean;
  selectTextOnFocus?: boolean;
  /** "next" keeps the keyboard open on submit so onSubmitEditing can focus the next field. */
  returnKeyType?: ReturnKeyTypeOptions;
  onSubmitEditing?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Label above a 52-high input; the border turns selectedBorder while focused. */
export function TextField({
  ref,
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry,
  keyboardType,
  autoCapitalize = 'sentences',
  error,
  maxLength,
  editable = true,
  autoFocus,
  selectTextOnFocus,
  returnKeyType,
  onSubmitEditing,
  style,
}: TextFieldProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [isFocused, setIsFocused] = useState(false);
  const revealFocusedInput = useRevealFocusedInput();

  return (
    <View style={[styles.container, style]}>
      {!!label && <Text style={styles.label}>{label}</Text>}
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.placeholder}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        maxLength={maxLength}
        editable={editable}
        autoFocus={autoFocus}
        selectTextOnFocus={selectTextOnFocus}
        returnKeyType={returnKeyType}
        onSubmitEditing={onSubmitEditing}
        submitBehavior={returnKeyType === 'next' ? 'submit' : 'blurAndSubmit'}
        onFocus={() => {
          setIsFocused(true);
          revealFocusedInput();
        }}
        onBlur={() => setIsFocused(false)}
        selectionColor={colors.selectedBorder}
        accessibilityLabel={label}
        style={[
          styles.input,
          isFocused && styles.inputFocused,
          !!error && styles.inputError,
          !editable && styles.inputDisabled,
        ]}
      />
      {!!error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      marginBottom: spacing.lg,
    },
    label: {
      ...typography.label,
      color: colors.textSoft,
      marginBottom: spacing.sm,
    },
    input: {
      ...typography.input,
      minHeight: 52,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.border,
      borderRadius: radius.input,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      color: colors.text,
    },
    inputFocused: {
      borderColor: colors.selectedBorder,
    },
    inputError: {
      borderColor: colors.errorBorder,
    },
    inputDisabled: {
      opacity: 0.6,
    },
    errorText: {
      ...typography.small,
      color: colors.errorText,
      marginTop: spacing.xs,
    },
  });
