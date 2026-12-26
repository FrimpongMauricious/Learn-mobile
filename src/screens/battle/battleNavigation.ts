import { useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect } from 'react';
import { Alert, BackHandler } from 'react-native';
import { BattleStackParamList } from '../../navigation/types';
import { BattlePhase } from '../../types';

type BattleNav = NativeStackNavigationProp<BattleStackParamList>;
type PhaseRoute = Exclude<keyof BattleStackParamList, 'BattleHome' | 'BattleReview'>;

const PHASE_ROUTES: Record<BattlePhase, PhaseRoute | null> = {
  idle: null,
  lobby: 'BattleLobby',
  countdown: 'BattleCountdown',
  question: 'BattleQuestion',
  round: 'BattleRound',
  finished: 'BattlePodium',
};

/**
 * Keeps the screen in step with the battle phase: when the phase moves on, this screen is
 * replaced by the next one (replace, so Back never steps through old questions).
 */
export function usePhaseRoute(navigation: BattleNav, currentRoute: PhaseRoute, battleId: string, phase: BattlePhase) {
  useEffect(() => {
    const target = PHASE_ROUTES[phase];
    if (target && target !== currentRoute) {
      navigation.replace(target, { battleId });
    }
  }, [phase, currentRoute, battleId, navigation]);
}

/**
 * "Leave this battle?" with Stay / Leave. Android back during the game opens it instead of
 * leaving straight away; the returned function opens it from the close (X) button.
 */
export function useConfirmLeave(onLeave: () => void): () => void {
  const confirm = useCallback(() => {
    Alert.alert('Leave this battle?', "You'll lose your place in this game.", [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: onLeave },
    ]);
  }, [onLeave]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        confirm();
        return true;
      });
      return () => sub.remove();
    }, [confirm])
  );

  return confirm;
}
