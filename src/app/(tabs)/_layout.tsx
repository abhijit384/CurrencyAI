import { SymbolView, type AndroidSymbol } from 'expo-symbols';
import { Tabs } from 'expo-router';
import { StyleSheet, View, type ColorValue } from 'react-native';
import { BlurView } from 'expo-blur';
import { palette } from '@/theme';
import { voiceGuidance } from '@/accessibility/VoiceAssistantService';
import { useSettings } from '@/contexts/SettingsContext';
import { VoiceCommandButton } from '@/components/VoiceCommandButton';

type TabIconProps = {
  android: AndroidSymbol;
  ios: 'house.fill' | 'clock.arrow.circlepath' | 'gearshape.fill' | 'person.crop.circle.fill';
};

function tabIcon({ android, ios }: TabIconProps) {
  return function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return (
      <View style={[styles.tabIconShell, focused && styles.tabIconShellActive]}>
        <SymbolView name={{ android, ios }} size={size} tintColor={color} />
      </View>
    );
  };
}

const styles = StyleSheet.create({
  tabIconShell: {
    width: 38,
    height: 34,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.055)',
  },
  tabIconShellActive: {
    backgroundColor: 'rgba(48,217,139,0.14)',
    borderColor: 'rgba(87,231,164,0.3)',
  },
});

export default function TabsLayout() {
  const { theme } = useSettings();
  const current = palette(theme);
  return (
    <Tabs
      screenListeners={({ navigation }) => ({
        tabPress: () => {
          if (!navigation.isFocused()) voiceGuidance.leaveCurrent();
        },
      })}
      screenOptions={{
        headerStyle: { backgroundColor: current.background },
        headerTintColor: current.text,
        headerRight: () => <VoiceCommandButton />,
        tabBarStyle: {
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          height: 76,
          marginHorizontal: 14,
          marginBottom: 7,
          paddingTop: 7,
          paddingBottom: 7,
          borderRadius: 25,
          overflow: 'hidden',
          elevation: 12,
          shadowColor: '#000',
          shadowOpacity: theme === 'light' ? 0.09 : 0.28,
          shadowRadius: 22,
          shadowOffset: { width: 0, height: 8 },
        },
        tabBarBackground: () => (
          <BlurView
            intensity={theme === 'light' ? 28 : 42}
            tint={theme}
            style={[
              StyleSheet.absoluteFill,
              {
                borderWidth: 1,
                borderColor: current.border,
                backgroundColor:
                  theme === 'light' ? 'rgba(255,255,255,0.58)' : 'rgba(12,27,21,0.72)',
              },
            ]}
          />
        ),
        tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
        tabBarActiveTintColor: current.emerald,
        tabBarInactiveTintColor: current.textMuted,
      }}
    >
      <Tabs.Screen
        name="home"
        options={{ title: 'Home', tabBarIcon: tabIcon({ android: 'home', ios: 'house.fill' }) }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'History',
          tabBarIcon: tabIcon({ android: 'history', ios: 'clock.arrow.circlepath' }),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: tabIcon({ android: 'settings', ios: 'gearshape.fill' }),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: tabIcon({ android: 'person', ios: 'person.crop.circle.fill' }),
        }}
      />
    </Tabs>
  );
}
