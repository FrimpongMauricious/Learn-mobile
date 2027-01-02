import { Ionicons } from '@expo/vector-icons';
import { NavigationContext } from '@react-navigation/native';
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  KeyboardTypeOptions,
  Platform,
  Pressable,
  ReturnKeyTypeOptions,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputInstance,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Palette } from '../theme/colors';
import { MIN_TOUCH, radius, spacing } from '../theme/spacing';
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
  /**
   * A password field with a show/hide eye. "password" for signing in, "new-password" when creating
   * one (so password managers offer to generate and save it). Starts hidden, and hides again when
   * the screen loses focus or `concealKey` changes. Autocorrect and capitals are off.
   */
  secure?: 'password' | 'new-password';
  /** For a `secure` field: changing this hides the password again (e.g. pass a submit counter). */
  concealKey?: number;
  keyboardType?: KeyboardTypeOptions;
  /** Autofill hints (Android / iOS), e.g. "email" + "emailAddress". `secure` sets its own. */
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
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
  secure,
  concealKey,
  keyboardType,
  autoComplete,
  textContentType,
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

  const inputRef = useRef<TextInputInstance | null>(null);
  const setInputRef = useCallback(
    (node: TextInputInstance | null) => {
      inputRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref]
  );

  // Password visibility, per field (showing one password doesn't show another).
  const [revealed, setRevealed] = useState(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  // Hidden again after a submit (the screen changes concealKey)...
  useEffect(() => setRevealed(false), [concealKey]);
  // ...and whenever the screen loses focus. No navigator (e.g. a standalone preview): skip.
  const navigation = useContext(NavigationContext);
  useEffect(() => navigation?.addListener('blur', () => setRevealed(false)), [navigation]);

  // Android can move the cursor when the input type changes: put it back at the end.
  const toggledRef = useRef(false);
  useEffect(() => {
    if (!toggledRef.current) {
      return;
    }
    toggledRef.current = false;
    const input = inputRef.current;
    if (input?.isFocused()) {
      requestAnimationFrame(() => {
        const end = valueRef.current.length;
        inputRef.current?.setSelection(end, end);
      });
    }
  }, [revealed]);

  const toggleRevealed = () => {
    toggledRef.current = true;
    setRevealed((shown) => !shown);
  };

  const isSecure = !!secure;
  const hidden = isSecure && !revealed;

  return (
    <View style={[styles.container, style]}>
      {!!label && <Text style={styles.label}>{label}</Text>}
      <View>
        <TextInput
          ref={setInputRef}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.placeholder}
          secureTextEntry={hidden}
          // Revealed on Android: the visible-password keyboard keeps suggestions and learning off.
          keyboardType={isSecure ? (revealed && Platform.OS === 'android' ? 'visible-password' : 'default') : keyboardType}
          autoCapitalize={isSecure ? 'none' : autoCapitalize}
          autoCorrect={isSecure ? false : undefined}
          spellCheck={isSecure ? false : undefined}
          autoComplete={secure ?? autoComplete}
          textContentType={secure ? (secure === 'new-password' ? 'newPassword' : 'password') : textContentType}
          importantForAutofill={isSecure ? 'yes' : undefined}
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
            isSecure && styles.inputWithToggle,
            isFocused && styles.inputFocused,
            !!error && styles.inputError,
            !editable && styles.inputDisabled,
          ]}
        />
        {isSecure && (
          // A plain Pressable takes no focus, so the input keeps it and the keyboard stays open
          // (FormScrollView's keyboardShouldPersistTaps="handled" lets the tap through).
          <Pressable
            onPress={toggleRevealed}
            disabled={!editable}
            style={({ pressed }) => [styles.toggle, pressed && styles.togglePressed]}
            accessibilityRole="button"
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
          >
            <Ionicons name={revealed ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {!!error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

/** The eye button's width; it spans the input's full height (52), so the touch area is 48×52. */
const TOGGLE_SIZE = 48;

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
    // Room on the right for the eye button.
    inputWithToggle: {
      paddingRight: TOGGLE_SIZE + spacing.xs,
    },
    toggle: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      right: spacing.xs / 2,
      width: TOGGLE_SIZE,
      minHeight: MIN_TOUCH,
      alignItems: 'center',
      justifyContent: 'center',
    },
    togglePressed: {
      opacity: 0.6,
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
