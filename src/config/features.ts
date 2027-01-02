/**
 * Feature switches for code that needs native modules missing from Expo Go.
 * Both are off, so nothing ad or purchase related runs yet. Turn one on only in a development
 * or store build; in Expo Go the loaders in src/services/nativeModules.ts return null anyway.
 */

/** Google Mobile Ads (react-native-google-mobile-ads). */
export const ADS_ENABLED = false;

/** RevenueCat purchases / Premium (react-native-purchases, react-native-purchases-ui). */
export const PURCHASES_ENABLED = false;
