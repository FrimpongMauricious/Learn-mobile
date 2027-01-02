/**
 * Feature switches for code that needs native modules missing from Expo Go.
 * Ads are on (free users only); purchases are still off. Turn one on only in a development
 * or store build; in Expo Go the loaders in src/services/nativeModules.ts return null anyway.
 */

/** Google Mobile Ads (react-native-google-mobile-ads), for free users only. */
export const ADS_ENABLED = true;

/** RevenueCat purchases / Premium (react-native-purchases, react-native-purchases-ui). */
export const PURCHASES_ENABLED = false;
