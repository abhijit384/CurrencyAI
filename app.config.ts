import type { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'CurrencyAI',
  slug: 'currencyai',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'currencyai',
  userInterfaceStyle: 'dark',
  icon: './assets/images/icon.png',
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.currencyai.mobile',
    infoPlist: {
      NSCameraUsageDescription: 'CurrencyAI uses the camera to identify supported Indian currency notes.',
    },
  },
  android: {
    package: 'com.currencyai.mobile',
    adaptiveIcon: {
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundColor: '#07110D',
    },
    permissions: ['CAMERA'],
  },
  plugins: [
    'expo-router',
    'expo-dev-client',
    'expo-font',
    'expo-image',
    'expo-status-bar',
    'expo-web-browser',
    ['expo-splash-screen', { image: './assets/images/splash-icon.png', resizeMode: 'contain', backgroundColor: '#07110D' }],
    ['expo-camera', { cameraPermission: 'Allow CurrencyAI to identify currency notes.' }],
    ['expo-secure-store', { configureAndroidBackup: true }],
    'react-native-fast-tflite',
  ],
  experiments: { typedRoutes: true },
  extra: {
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:5000',
    recognitionMode: process.env.EXPO_PUBLIC_RECOGNITION_MODE ?? 'backend',
    modelUrl: process.env.EXPO_PUBLIC_TFLITE_MODEL_URL ?? '',
    eas: { projectId: process.env.EAS_PROJECT_ID },
  },
});
