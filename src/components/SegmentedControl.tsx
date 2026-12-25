import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { ColorScheme, useTheme } from '../context/ThemeContext';
import { cardShadow, Palette } from '../theme/colors';
import { MIN_TOUCH, radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}

/** segmentBg track with the selected option as a raised segmentOn pill. */
export function SegmentedControl<T extends string>({ options, value, onChange, style }: SegmentedControlProps<T>) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  return (
    <View style={[styles.track, style]} accessibilityRole="radiogroup">
      {options.map((option) => {
        const selected = option.value === value;
        const color = selected ? colors.text : colors.textMuted;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.segmentSelected]}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
          >
            {!!option.icon && <Ionicons name={option.icon} size={18} color={color} />}
            <Text style={[styles.label, { color }]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: Palette, scheme: ColorScheme) =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      backgroundColor: colors.segmentBg,
      borderRadius: radius.input,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.xs,
      gap: spacing.xs,
    },
    segment: {
      flex: 1,
      minHeight: MIN_TOUCH,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      borderRadius: radius.iconSquare,
      paddingHorizontal: spacing.sm,
    },
    segmentSelected: {
      backgroundColor: colors.segmentOn,
      ...cardShadow(scheme),
    },
    label: {
      ...typography.body,
      fontFamily: typography.cardTitle.fontFamily,
    },
  });
