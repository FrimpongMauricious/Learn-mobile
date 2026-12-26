import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import ConfettiCannon from 'react-native-confetti-cannon';
import { useReduceMotion } from '../../hooks/useNow';
import { fixedColors } from '../../theme/colors';

/** Waits for the podium's entrance (and for the Reduce Motion setting to be read) before firing. */
const FIRE_DELAY_MS = 500;
const COUNT_WINNER = 180;
const COUNT_PLACED = 80;

interface PodiumConfettiProps {
  /** The current user's final rank: 1 → big burst, 2–3 → small burst, otherwise nothing. */
  rank: number;
}

/** One burst of confetti from the top centre; never blocks taps and never fires twice. */
export function PodiumConfetti({ rank }: PodiumConfettiProps) {
  const reduceMotion = useReduceMotion();
  const { width } = useWindowDimensions();
  const [firing, setFiring] = useState(false);
  const fired = useRef(false);
  const eligible = rank >= 1 && rank <= 3;

  useEffect(() => {
    if (!eligible || fired.current) {
      return;
    }
    const timer = setTimeout(() => {
      fired.current = true;
      setFiring(true);
    }, FIRE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [eligible]);

  if (!firing || reduceMotion) {
    return null;
  }
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <ConfettiCannon
        count={rank === 1 ? COUNT_WINNER : COUNT_PLACED}
        origin={{ x: width / 2, y: -10 }}
        colors={[...fixedColors.confetti]}
        fadeOut
        onAnimationEnd={() => setFiring(false)}
      />
    </View>
  );
}
