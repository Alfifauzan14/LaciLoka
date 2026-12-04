const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const WEB_STUB_MODULES = new Set([
  'expo-sqlite',
  'react-native-thermal-receipt-printer-image-qr',
  'react-native-ping',
  'react-native-fs',
  'react-native-share',
  'react-native-view-shot',
  'react-native-vision-camera',
]);

const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  // NetPrinter inside react-native-thermal-receipt-printer-image-qr imports react-native-ping,
  // which is unused because LaciLoka only uses offline Bluetooth (BLEPrinter).
  if (moduleName === 'react-native-ping') {
    return { type: 'empty' };
  }
  if (platform === 'web' && WEB_STUB_MODULES.has(moduleName)) {
    return { type: 'empty' };
  }
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
