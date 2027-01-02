import { NavigationProp, useNavigation } from '@react-navigation/native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { claimReward } from '../api/backendApi';
import { backendErrorCode } from '../api/errors';
import { useQuota } from '../context/QuotaContext';
import { useTheme } from '../context/ThemeContext';
import { useNow } from '../hooks/useNow';
import { AppTabParamList } from '../navigation/types';
import { adsSupported, showRewardedAd } from '../services/ads';
import { Palette } from '../theme/colors';
import { spacing } from '../theme/spacing';
import { fonts, typography } from '../theme/typography';
import { useThemedStyles } from '../theme/useThemedStyles';
import { Quota } from '../types';
import { BottomSheet, BottomSheetAction } from './BottomSheet';

/** The app calls POST /api/rewards/claim itself (otherwise only AdMob's server-side verification). */
const CLIENT_CLAIM = process.env.EXPO_PUBLIC_REWARD_CLIENT_CLAIM === 'true';
/** After a reward, poll the quota this often, for up to this long, until the bonus shows up. */
const REWARD_POLL_INTERVAL_MS = 2_000;
const REWARD_POLL_LIMIT_MS = 12_000;

const NO_REWARD_MESSAGE = 'No reward this time. Try again in a moment.';
const REWARD_LIMIT_MESSAGE = "You've used today's ad rewards.";
const REWARD_SLOW_MESSAGE = 'Your extra quiz is on its way. Check again in a minute.';

/** "5h 12m", "12m", or "under a minute". */
export function formatTimeLeft(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) {
    return 'under a minute';
  }
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface QuotaLimitSheetProps {
  visible: boolean;
  onClose: () => void;
  /** A rewarded ad unlocked one more quiz (the sheet has been closed): e.g. show a toast. */
  onRewarded: () => void;
}

/**
 * "You've used today's free quizzes": watch a rewarded ad for one more (while ad rewards are left
 * today), or go Premium. Shows when the allowance resets. Studying and battles are never limited.
 */
export function QuotaLimitSheet({ visible, onClose, onRewarded }: QuotaLimitSheetProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const navigation = useNavigation<NavigationProp<AppTabParamList>>();
  const { quota, refresh, applyQuota } = useQuota();
  const [phase, setPhase] = useState<'idle' | 'loading' | 'unlocking'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const mountedRef = useRef(true);
  useEffect(
    () => () => {
      mountedRef.current = false;
    },
    []
  );

  // Fresh numbers each time it opens; clear the last message.
  useEffect(() => {
    if (visible) {
      setMessage(null);
      refresh();
    }
  }, [visible, refresh]);

  const now = useNow(15_000, visible);
  const resetsAt = quota ? Date.parse(quota.resetsAt) : NaN;
  const resetText = Number.isFinite(resetsAt) ? `Resets in ${formatTimeLeft(Math.max(0, resetsAt - now))}` : null;

  const rewardsLeft = quota?.rewardedRemainingToday ?? 0;
  const canWatchAd = adsSupported() && rewardsLeft > 0;
  const busy = phase !== 'idle';

  const handleClose = () => {
    if (!busy) {
      onClose();
    }
  };

  const handleWatchAd = async () => {
    if (busy) {
      return;
    }
    setMessage(null);
    setPhase('loading');
    const bonusBefore = quota?.bonus ?? 0;
    let claim: Promise<{ quota: Quota | null; code: string | null }> | null = null;

    const outcome = await showRewardedAd(() => {
      if (mountedRef.current) {
        setPhase('unlocking');
      }
      if (CLIENT_CLAIM) {
        claim = claimReward()
          .then((next) => ({ quota: next, code: null }))
          .catch((err) => ({ quota: null, code: backendErrorCode(err) }));
      }
    });

    if (outcome !== 'earned') {
      if (mountedRef.current) {
        setPhase('idle');
        setMessage(NO_REWARD_MESSAGE);
      }
      return;
    }
    if (mountedRef.current) {
      setPhase('unlocking');
    }

    // Client claim (when enabled); otherwise, or if the server only trusts AdMob's callback, poll.
    const claimed = claim ? await (claim as Promise<{ quota: Quota | null; code: string | null }>) : null;
    if (claimed?.code === 'REWARD_LIMIT') {
      refresh();
      if (mountedRef.current) {
        setPhase('idle');
        setMessage(REWARD_LIMIT_MESSAGE);
      }
      return;
    }
    let unlocked = false;
    if (claimed?.quota) {
      applyQuota(claimed.quota);
      unlocked = claimed.quota.bonus > bonusBefore || claimed.quota.remaining > 0;
    }
    const deadline = Date.now() + REWARD_POLL_LIMIT_MS;
    while (!unlocked && Date.now() < deadline) {
      const latest = await refresh();
      if (latest && (latest.bonus > bonusBefore || (claimed?.code === 'NOT_NEEDED' && latest.remaining > 0))) {
        unlocked = true;
        break;
      }
      await sleep(REWARD_POLL_INTERVAL_MS);
    }

    if (!mountedRef.current) {
      return;
    }
    setPhase('idle');
    if (unlocked) {
      onClose();
      onRewarded();
    } else {
      setMessage(REWARD_SLOW_MESSAGE);
    }
  };

  const handleGoPremium = () => {
    onClose();
    // Purchases come later: the plan card on Profile for now.
    navigation.navigate('Profile', { focus: 'plan' });
  };

  const actions: BottomSheetAction[] = [];
  if (canWatchAd) {
    actions.push({
      id: 'watch-ad',
      label: phase === 'loading' ? 'Loading ad…' : phase === 'unlocking' ? 'Unlocking your quiz…' : 'Watch a short ad for 1 more quiz',
      subtitle: `${rewardsLeft} ad ${rewardsLeft === 1 ? 'reward' : 'rewards'} left today`,
      icon: 'play-circle-outline',
      leading: busy ? (
        <View style={styles.spinnerSquare}>
          <ActivityIndicator color={colors.accentText} />
        </View>
      ) : undefined,
      highlighted: true,
      disabled: busy,
      onPress: handleWatchAd,
    });
  }
  actions.push({
    id: 'premium',
    label: 'Go Premium: unlimited quizzes, no ads',
    icon: 'sparkles-outline',
    disabled: busy,
    onPress: handleGoPremium,
  });

  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      cancelTitle="Not now"
      header={
        <View>
          <Text style={styles.title}>You've used today's free quizzes</Text>
          {!!resetText && (
            <Text style={styles.reset} accessibilityLiveRegion="polite">
              {resetText}
            </Text>
          )}
        </View>
      }
      actions={actions}
    >
      {!!message && (
        <Text style={styles.message} accessibilityLiveRegion="polite">
          {message}
        </Text>
      )}
      <Text style={styles.note}>Studying your decks and battles are always free.</Text>
    </BottomSheet>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    title: {
      fontFamily: fonts.displayBold,
      fontSize: 22,
      lineHeight: 28,
      color: colors.text,
    },
    reset: {
      ...typography.small,
      color: colors.textMuted,
      marginTop: spacing.xs,
    },
    spinnerSquare: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    message: {
      ...typography.small,
      color: colors.errorText,
      paddingHorizontal: spacing.md,
      marginTop: spacing.sm,
    },
    note: {
      ...typography.small,
      color: colors.textMuted,
      paddingHorizontal: spacing.md,
      marginTop: spacing.md,
    },
  });
