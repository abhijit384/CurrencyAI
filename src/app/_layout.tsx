import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/contexts/AuthContext';
import { ScanProvider } from '@/contexts/ScanContext';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { colors } from '@/theme';

export default function RootLayout() {
  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><SettingsProvider><AuthProvider><ScanProvider><StatusBar style="light" /><Stack screenOptions={{ headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.text, contentStyle: { backgroundColor: colors.background }, animation: 'fade' }}><Stack.Screen name="index" options={{ headerShown: false }} /><Stack.Screen name="auth/welcome" options={{ headerShown: false }} /><Stack.Screen name="auth/login" options={{ title: 'Sign in' }} /><Stack.Screen name="auth/signup" options={{ title: 'Create account' }} /><Stack.Screen name="(tabs)" options={{ headerShown: false }} /><Stack.Screen name="scan/camera" options={{ title: 'Scan currency' }} /><Stack.Screen name="scan/processing" options={{ title: 'Analyzing', gestureEnabled: false }} /><Stack.Screen name="scan/result" options={{ title: 'Result', gestureEnabled: false }} /></Stack></ScanProvider></AuthProvider></SettingsProvider></SafeAreaProvider></GestureHandlerRootView>;
}
