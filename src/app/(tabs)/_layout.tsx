import { SymbolView, type AndroidSymbol } from 'expo-symbols';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { colors } from '@/theme';
import { voiceGuidance } from '@/accessibility/VoiceAssistantService';

type TabIconProps = {
  android: AndroidSymbol;
  ios: 'house.fill' | 'clock.arrow.circlepath' | 'gearshape.fill' | 'person.crop.circle.fill';
};

function tabIcon({ android, ios }: TabIconProps) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <SymbolView name={{ android, ios }} size={size} tintColor={color} />;
  };
}

export default function TabsLayout() {
  return (
    <Tabs
      screenListeners={({ navigation }) => ({
        tabPress: () => {
          if (!navigation.isFocused()) voiceGuidance.leaveCurrent();
        },
      })}
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 72,
          paddingTop: 7,
          paddingBottom: 7,
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
        tabBarActiveTintColor: colors.emerald,
        tabBarInactiveTintColor: colors.textMuted,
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
