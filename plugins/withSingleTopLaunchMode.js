// Sets the main Android activity's launchMode to "singleTop".
// Expo's template uses "singleTask", which can cancel a Google Play purchase while the user
// verifies payment in another app (RevenueCat's react-native-purchases README, "Android").
const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

module.exports = function withSingleTopLaunchMode(config) {
  return withAndroidManifest(config, (cfg) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    activity.$['android:launchMode'] = 'singleTop';
    return cfg;
  });
};
