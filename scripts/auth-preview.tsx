/** Development-only preview of the real auth routes, without native scanner imports.
 * Run Expo on 8081 and `node scripts/serve-auth-preview.mjs`, then open localhost:8082.
 * No simulated auth success or production credential storage is added here.
 */
import { registerRootComponent } from 'expo';
import { ExpoRoot, Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsProvider } from '../src/contexts/SettingsContext';
import { VoiceGuidanceProvider } from '../src/accessibility/VoiceGuidanceProvider';
import { AuthProvider } from '../src/contexts/AuthContext';
import Welcome from '../src/app/auth/welcome';
import Signup from '../src/app/auth/signup';
import Login from '../src/app/auth/login';
import Otp from '../src/app/auth/otp';
import Forgot from '../src/app/auth/forgot-password';
import ResetOtp from '../src/app/auth/reset-otp';
import ResetPassword from '../src/app/auth/reset-password';
import ResetSuccess from '../src/app/auth/reset-success';

function PreviewLayout() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <VoiceGuidanceProvider>
          <AuthProvider>
            <Stack screenOptions={{ headerShown: false, animation: 'none' }} />
          </AuthProvider>
        </VoiceGuidanceProvider>
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
const modules: Record<string, { default: () => React.JSX.Element }> = {
  './_layout.tsx': { default: PreviewLayout },
  './auth/welcome.tsx': { default: Welcome },
  './auth/signup.tsx': { default: Signup },
  './auth/login.tsx': { default: Login },
  './auth/otp.tsx': { default: Otp },
  './auth/forgot-password.tsx': { default: Forgot },
  './auth/reset-otp.tsx': { default: ResetOtp },
  './auth/reset-password.tsx': { default: ResetPassword },
  './auth/reset-success.tsx': { default: ResetSuccess },
};
const context = Object.assign((id: string) => modules[id], {
  keys: () => Object.keys(modules),
  resolve: (id: string) => id,
  id: 'currencyai-auth-preview',
});
registerRootComponent(() => <ExpoRoot context={context} />);
