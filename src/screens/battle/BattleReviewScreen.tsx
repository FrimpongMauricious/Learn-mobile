import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, IconButton, QuizReview } from '../../components';
import { useBattle } from '../../hooks/useBattle';
import { BattleStackParamList } from '../../navigation/types';
import { Palette } from '../../theme/colors';
import { screenPadding, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';

type Props = NativeStackScreenProps<BattleStackParamList, 'BattleReview'>;

/** The Results-style review of the user's answers in a finished battle. */
export function BattleReviewScreen({ navigation, route }: Props) {
  const { battleId } = route.params;
  const { meta, summary } = useBattle(battleId);
  const styles = useThemedStyles(makeStyles);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <IconButton
          icon="chevron-back"
          variant="outlined"
          onPress={() => navigation.goBack()}
          accessibilityLabel="Back"
        />
        <Text style={styles.headerTitle}>Review answers</Text>
      </View>

      {meta && summary ? (
        <ScrollView contentContainerStyle={styles.content}>
          <QuizReview
            questions={summary.review.questions}
            answers={summary.review.answers}
            deckTitle={meta.deck.title}
          />
        </ScrollView>
      ) : (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>This battle's results are no longer available.</Text>
          <Button title="Back" variant="secondary" onPress={() => navigation.goBack()} />
        </View>
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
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
      ...typography.sectionTitle,
      color: colors.text,
    },
    content: {
      paddingHorizontal: screenPadding.default,
      paddingBottom: spacing.xxl,
      gap: spacing.lg,
    },
    empty: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.lg,
      paddingHorizontal: screenPadding.default,
    },
    emptyText: {
      ...typography.body,
      color: colors.textMuted,
      textAlign: 'center',
    },
  });
