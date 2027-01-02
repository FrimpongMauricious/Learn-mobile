import React, { useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePremium } from '../hooks/usePremium';
import { adsAllowed, adUnitId, isAdsReady, subscribeAdsReady } from '../services/ads';
import { loadMobileAds } from '../services/nativeModules';
import { Palette } from '../theme/colors';
import { useThemedStyles } from '../theme/useThemedStyles';

/**
 * A standard 320×50 banner for free users, centred on the theme background (placed at the bottom of
 * a screen, above the tab bar). Anchored adaptive is deprecated in favour of the large anchored size,
 * which is too tall here (about a sixth of the screen).
 * Takes no space until an ad has loaded, and renders nothing if it fails, for Premium users, or
 * where ads can't run (Expo Go, ads switched off, no consent).
 */
export function AdBanner() {
  const styles = useThemedStyles(makeStyles);
  const { isPremium } = usePremium();
  const ready = useSyncExternalStore(subscribeAdsReady, isAdsReady);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');

  const mod = ready && !isPremium && adsAllowed() ? loadMobileAds() : null;
  const unitId = mod ? adUnitId('banner') : null;
  if (!mod || !unitId || status === 'failed') {
    return null;
  }

  const { BannerAd, BannerAdSize } = mod;
  return (
    <View style={status === 'loaded' ? styles.banner : styles.collapsed}>
      <BannerAd
        unitId={unitId}
        size={BannerAdSize.BANNER}
        onAdLoaded={() => setStatus('loaded')}
        onAdFailedToLoad={(error) => {
          if (__DEV__) {
            console.log('[ads] banner failed to load', error?.message ?? '');
          }
          setStatus('failed');
        }}
      />
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    // The 320×50 ad centred; the theme background fills the sides on wider screens.
    banner: {
      alignItems: 'center',
      backgroundColor: colors.bg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    // Loading: attached so it can load, but no space reserved.
    collapsed: {
      height: 0,
      overflow: 'hidden',
    },
  });
