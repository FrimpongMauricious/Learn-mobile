import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, TextStyle, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../../context/ThemeContext';
import { useReduceMotion, useSecondsLeft } from '../../hooks/useNow';
import { serverNow } from '../../services/serverClock';
import { fonts } from '../../theme/typography';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface DeadlineRingProps {
  totalSeconds: number;
  /** Epoch ms the countdown ends; null freezes the ring where it is. */
  endsAt: number | null;
  size: number;
  strokeWidth: number;
  /** Ring colour for the given number of whole seconds left. */
  colorFor: (secondsLeft: number) => string;
  /** Colour of the empty part of the ring (default surfaceAlt). */
  trackColor?: string;
  numberStyle: TextStyle;
  /** Lowest number shown (e.g. 1 for a 3-2-1 countdown). */
  minNumber?: number;
  accessibilityLabelFor: (secondsLeft: number) => string;
}

/**
 * A ring that empties clockwise until endsAt, with the seconds left in the middle.
 * Animates smoothly; with Reduce Motion on it jumps once per second instead.
 */
export function DeadlineRing({
  totalSeconds,
  endsAt,
  size,
  strokeWidth,
  colorFor,
  trackColor,
  numberStyle,
  minNumber = 0,
  accessibilityLabelFor,
}: DeadlineRingProps) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const liveSeconds = useSecondsLeft(endsAt);
  // When endsAt becomes null (e.g. everyone answered early) the number freezes with the ring.
  const frozenSeconds = useRef(totalSeconds);
  if (endsAt !== null) {
    frozenSeconds.current = liveSeconds;
  }
  const secondsLeft = endsAt === null ? frozenSeconds.current : liveSeconds;
  const totalMs = totalSeconds * 1000;
  const progress = useRef(new Animated.Value(1)).current;

  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const center = size / 2;

  // Smooth mode: one linear animation from the current fraction to empty.
  useEffect(() => {
    if (endsAt === null) {
      progress.stopAnimation();
      return;
    }
    const remaining = Math.max(0, endsAt - serverNow());
    progress.setValue(Math.min(1, remaining / totalMs));
    if (reduceMotion) {
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: 0,
      duration: remaining,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [endsAt, reduceMotion, progress, totalMs]);

  // Reduce Motion: step once per second.
  useEffect(() => {
    if (reduceMotion && endsAt !== null) {
      progress.setValue(Math.min(1, (secondsLeft * 1000) / totalMs));
    }
  }, [reduceMotion, secondsLeft, endsAt, progress, totalMs]);

  const dashOffset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [circumference, 0],
  });
  const shown = Math.max(minNumber, secondsLeft);

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityRole="timer"
      accessibilityLabel={accessibilityLabelFor(shown)}
    >
      <Svg width={size} height={size}>
        <Circle cx={center} cy={center} r={r} stroke={trackColor ?? colors.surfaceAlt} strokeWidth={strokeWidth} fill="none" />
        <AnimatedCircle
          cx={center}
          cy={center}
          r={r}
          stroke={colorFor(secondsLeft)}
          strokeWidth={strokeWidth}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${center} ${center})`}
        />
      </Svg>
      <View style={styles.center} pointerEvents="none">
        <Text style={[{ color: colors.text }, numberStyle]}>{shown}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

interface TimerRingProps {
  secondsPerQuestion: number;
  endsAt: number | null;
}

/** 64px question timer: amber, turning red in the last 5 seconds. */
export function TimerRing({ secondsPerQuestion, endsAt }: TimerRingProps) {
  const { colors, scheme } = useTheme();
  return (
    <DeadlineRing
      totalSeconds={secondsPerQuestion}
      endsAt={endsAt}
      size={60}
      strokeWidth={6}
      colorFor={(s) => (s <= 5 ? colors.hard : colors.timer)}
      trackColor={scheme === 'dark' ? colors.surfaceAlt : colors.border}
      numberStyle={{ fontFamily: fonts.displayBold, fontSize: 22, lineHeight: 26 }}
      accessibilityLabelFor={(s) => `${s} seconds left`}
    />
  );
}

interface CountdownRingProps {
  totalSeconds: number;
  endsAt: number | null;
}

/** The large 5-4-3-2-1 ring before the first question. */
export function CountdownRing({ totalSeconds, endsAt }: CountdownRingProps) {
  const { colors, scheme } = useTheme();
  return (
    <DeadlineRing
      totalSeconds={totalSeconds}
      endsAt={endsAt}
      size={210}
      strokeWidth={14}
      colorFor={() => colors.accent}
      trackColor={scheme === 'dark' ? colors.surfaceAlt : colors.border}
      minNumber={1}
      numberStyle={{ fontFamily: fonts.displayBold, fontSize: 110, lineHeight: 120 }}
      accessibilityLabelFor={(s) => `Starting in ${s}`}
    />
  );
}
