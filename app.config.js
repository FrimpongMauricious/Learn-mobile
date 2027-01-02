// Dynamic config layered on top of app.json (Expo passes app.json in as `config`).
// Only values that must come from the environment live here; everything else stays in app.json.

// Google's official TEST AdMob Android app ID. Set EXPO_PUBLIC_ADMOB_ANDROID_APP_ID (in .env or an
// EAS environment variable) to switch to the real ID: no code change needed.
const ADMOB_TEST_ANDROID_APP_ID = 'ca-app-pub-3940256099942544~3347511713';

module.exports = ({ config }) => {
  const androidAppId =
    process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID?.trim() || ADMOB_TEST_ANDROID_APP_ID;

  return {
    ...config,
    plugins: [
      ...(config.plugins ?? []),
      // Android only for now; iOS is not configured yet (the plugin warns about a missing iosAppId).
      ['react-native-google-mobile-ads', { androidAppId }],
      // RevenueCat: purchases need the main activity's launchMode to be singleTop or standard.
      './plugins/withSingleTopLaunchMode',
    ],
  };
};
