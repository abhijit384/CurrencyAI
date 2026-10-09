import type { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'CurrencyAI',
  slug: 'currencyai',
  owner: 'abhijit4141s-team',
  version: '3.0.0',
  orientation: 'portrait',
  scheme: 'currencyai',
  userInterfaceStyle: 'automatic',
  icon: './assets/images/icon.png',
  updates: {
    url: 'https://u.expo.dev/13809402-2f8c-40c7-8573-2270c55e0793',
  },
  runtimeVersion: {
    policy: 'appVersion',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.currencyai.mobile',
    infoPlist: {
      NSCameraUsageDescription:
        'CurrencyAI uses the camera to identify supported Indian currency notes.',
      NSPhotoLibraryUsageDescription: 'Choose one currency-note image for analysis.',
    },
  },
  android: {
    package: 'com.currencyai.mobile',
    versionCode: 11,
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
    [
      'expo-speech-recognition',
      {
        microphonePermission: 'CurrencyAI uses the microphone only when you start voice input.',
        speechRecognitionPermission: 'CurrencyAI uses speech recognition to transcribe commands and support messages you choose to speak.',
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/images/icon.png',
        resizeMode: 'contain',
        backgroundColor: '#07110D',
      },
    ],
    ['expo-camera', { cameraPermission: 'Allow CurrencyAI to identify currency notes.' }],
    [
      'expo-image-picker',
      {
        photosPermission: 'Choose one currency-note image for analysis.',
        microphonePermission: false,
      },
    ],
    ['expo-secure-store', { configureAndroidBackup: true }],
    'react-native-fast-tflite',
  ],
  experiments: { typedRoutes: true },
  extra: {
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://currencyai-5lac.onrender.com',
    recognitionMode: process.env.EXPO_PUBLIC_RECOGNITION_MODE ?? 'on-device',
    eas: { projectId: process.env.EAS_PROJECT_ID || '13809402-2f8c-40c7-8573-2270c55e0793' },
  },
});
