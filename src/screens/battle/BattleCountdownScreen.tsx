import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconButton } from '../../components';
import { AvatarStack, CountdownRing, ReconnectingBanner } from '../../components/battle';
import { useFeedback } from '../../feedback';
import { useBattle } from '../../hooks/useBattle';
import { useSecondsLeft } from '../../hooks/useNow';
import { BattleStackParamList } from '../../navigation/types';
import { ColorScheme } from '../../context/ThemeContext';
import { Palette } from '../../theme/colors';
import { MIN_TOUCH, radius, screenPadding, spacing } from '../../theme/spacing';
import { typography } from '../../theme/typography';
import { useThemedStyles } from '../../theme/useThemedStyles';
import { battleSettingsLabel } from '../../utils/battleSettings';
import { useConfirmLeave, usePhaseRoute } from './battleNavigation';

type Props = NativeStackScreenProps<BattleStackParamList, 'BattleCountdown'>;

/** Matches the backend's 5-second countdown (5-4-3-2-1). */
const COUNTDOWN_SECONDS = 5;

export function BattleCountdownScreen({ navigation, route }: Props) {
  const { battleId } = route.params;
  const battle = useBattle(battleId);
  const styles = useThemedStyles(makeStyles);

  usePhaseRoute(navigation, 'BattleCountdown', battleId, battle.phase, battle.actions.leave);
  const leave = useCallback(() => {
    battle.actions.leave();
    navigation.popToTop();
  }, [battle.actions, navigation]);
  const confirmLeave = useConfirmLeave(leave);

  const { meta, players } = battle;

  // A tick on each number of the 5-4-3-2-1.
  const { playTick } = useFeedback();
  const isCounting = battle.phase === 'countdown';
  const secondsLeft = useSecondsLeft(isCounting ? battle.phaseEndsAt : null);
  useEffect(() => {
    if (isCounting && secondsLeft > 0) {
      playTick();
    }
  }, [isCounting, secondsLeft, playTick]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ReconnectingBanner connection={battle.connection} />
      <View style={styles.top}>
        <IconButton icon="close" variant="outlined" onPress={confirmLeave} accessibilityLabel="Leave battle" />
        <View style={styles.chipWrap}>
          {meta && (
            <View style={styles.deckChip}>
              <Text style={styles.deckChipText} numberOfLines={1}>
                {meta.deck.title} · {battleSettingsLabel(meta)}
              </Text>
            </View>
          )}
        </View>
        {/* Balances the close button so the chip stays centred. */}
        <View style={styles.spacer} />
      </View>

      <View style={styles.middle}>
        <CountdownRing totalSeconds={COUNTDOWN_SECONDS} endsAt={battle.phaseEndsAt} />
        <Text style={styles.title}>Get ready!</Text>
        <Text style={styles.subtitle}>Faster correct answers score more points.</Text>
      </View>

      <View style={styles.bottom}>
        <AvatarStack players={players} size={44} />
        <Text style={styles.playersText}>
          {players.length} {players.length === 1 ? 'player' : 'players'}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (colors: Palette, scheme: ColorScheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
      paddingHorizontal: screenPadding.default,
    },
    top: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingTop: spacing.sm,
    },
    chipWrap: {
      flex: 1,
      alignItems: 'center',
      paddingHorizontal: spacing.sm,
    },
    spacer: {
      width: MIN_TOUCH,
    },
    deckChip: {
      maxWidth: '100%',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.pill,
      backgroundColor: scheme === 'dark' ? colors.surfaceAlt : colors.surface,
    },
    deckChipText: {
      ...typography.cardTitle,
      fontSize: 15,
      color: colors.textSoft,
    },
    middle: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      ...typography.score,
      color: colors.text,
      marginTop: spacing.xxxl + spacing.sm,
    },
    subtitle: {
      ...typography.bodyRegular,
      fontSize: 16,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: spacing.sm,
    },
    bottom: {
      alignItems: 'center',
      gap: spacing.md,
      paddingBottom: spacing.xxxl,
    },
    playersText: {
      ...typography.bodyRegular,
      fontSize: 16,
      color: colors.textMuted,
    },
  });
