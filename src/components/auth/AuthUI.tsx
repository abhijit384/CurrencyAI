import { useEffect, useRef, useState, type PropsWithChildren, type Ref } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { voiceRouter } from '@/accessibility/voiceNavigation';
import { useSettings } from '@/contexts/SettingsContext';
import { authPalette, authTheme as a } from '@/theme';
import { passwordStrength, validPassword } from '@/auth/validation';
import type { AuthVoice } from '@/auth/useAuthForm';
import { GlassPanel } from '@/components/ui';

export function AuthLayout({ children, back = true }: PropsWithChildren<{ back?: boolean }>) {
  const { theme } = useSettings();
  const current = authPalette(theme);
  return (
    <LinearGradient
      colors={[current.background, current.backgroundEnd, current.background]}
      style={styles.flex}
    >
      <SafeAreaView style={styles.flex}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerStyle={styles.scroll}
          >
            <View style={styles.container}>
              <View style={styles.top}>
                {back ? (
                  <AuthLink
                    label="‹  Back"
                    accessibilityLabel="Go back"
                    onPress={() =>
                      voiceRouter.canGoBack()
                        ? voiceRouter.back()
                        : voiceRouter.replace('/auth/welcome')
                    }
                  />
                ) : (
                  <View style={{ width: 48 }} />
                )}
                <View accessible accessibilityLabel="CurrencyAI" style={styles.wordmark}>
                  <BrandMark />
                  <Text style={[styles.brand, { color: current.text }]}>CurrencyAI</Text>
                </View>
              </View>
              {children}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}
export function BrandMark() {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={styles.mark}
    >
      <Image
        source={require('../../../assets/images/icon.png')}
        resizeMode="cover"
        style={styles.markImage}
      />
    </View>
  );
}
export function AuthHeader({
  title,
  description,
  eyebrow = 'SECURE ACCESS',
}: {
  title: string;
  description: string;
  eyebrow?: string;
}) {
  const { settings, theme } = useSettings();
  const current = authPalette(theme);
  return (
    <View style={styles.header}>
      <Text style={[styles.eyebrow, { color: current.gold }]}>{eyebrow}</Text>
      <Text
        accessibilityRole="header"
        style={[
          styles.title,
          { color: current.text, fontSize: settings.largeText ? 38 : a.heading },
        ]}
      >
        {title}
      </Text>
      <Text
        style={[
          styles.body,
          { color: current.muted },
          settings.largeText && { fontSize: 18, lineHeight: 28 },
        ]}
      >
        {description}
      </Text>
    </View>
  );
}
export function AuthCard({ children }: PropsWithChildren) {
  const { theme } = useSettings();
  const current = authPalette(theme);
  return (
    <GlassPanel
      style={[
        styles.card,
        {
          backgroundColor: theme === 'light' ? 'rgba(255,255,255,0.82)' : 'rgba(16,28,23,0.82)',
          borderColor: current.border,
        },
      ]}
    >
      {children}
    </GlassPanel>
  );
}
export function AuthSteps({ active, reset = false }: { active: number; reset?: boolean }) {
  const labels = reset ? ['Email', 'Verify', 'New password'] : ['Account', 'Verify', 'Ready'];
  return (
    <View
      accessible
      accessibilityLabel={`Step ${active + 1} of 3: ${labels[active]}`}
      style={styles.steps}
    >
      {labels.map((label, i) => (
        <View key={label} style={styles.step}>
          <Text style={[styles.stepLabel, i === active && { color: a.mint }]}>
            {i + 1} {label}
          </Text>
          <View style={[styles.stepLine, i <= active && { backgroundColor: a.emerald }]} />
        </View>
      ))}
    </View>
  );
}
export function AuthButton({
  label,
  onPress,
  busy = false,
  disabled = false,
  secondary = false,
  hint,
  socialProvider,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  secondary?: boolean;
  hint?: string;
  socialProvider?: 'google' | 'microsoft';
}) {
  const { settings, theme } = useSettings();
  const current = authPalette(theme);
  const pressed = useSharedValue(0);
  const motion = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.015 }, { translateY: pressed.value * 1.5 }],
  }));
  return (
    <Animated.View style={motion}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled: disabled || busy, busy }}
        disabled={disabled || busy}
        onPress={onPress}
        onPressIn={() => {
          pressed.value = settings.reducedMotion ? 0 : withTiming(1, { duration: 100 });
        }}
        onPressOut={() => {
          pressed.value = settings.reducedMotion ? 0 : withTiming(0, { duration: 140 });
        }}
        style={({ pressed: down }) => [
          styles.button,
          secondary && styles.secondary,
          {
            backgroundColor: secondary ? current.surface : current.emerald,
            borderColor: current.border,
          },
          { minHeight: settings.extraLargeControls ? 64 : a.controlHeight },
          down && { opacity: 0.85 },
          (disabled || busy) && { opacity: 0.65 },
        ]}
      >
        {socialProvider ? (
          <View style={styles.socialButtonContent}>
            <SocialProviderMark provider={socialProvider} surfaceColor={current.surface} />
            {busy && (
              <ActivityIndicator accessible={false} color={secondary ? current.text : '#FFFFFF'} />
            )}
            <Text
              style={[
                styles.buttonText,
                { color: secondary ? current.text : '#FFFFFF' },
                settings.largeText && { fontSize: 19 },
              ]}
            >
              {label}
            </Text>
          </View>
        ) : (
          <>
            {busy && (
              <ActivityIndicator accessible={false} color={secondary ? current.text : '#FFFFFF'} />
            )}
            <Text
              style={[
                styles.buttonText,
                { color: secondary ? current.text : '#FFFFFF' },
                settings.largeText && { fontSize: 19 },
              ]}
            >
              {label}
            </Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}
function SocialProviderMark({
  provider,
  surfaceColor,
}: {
  provider: 'google' | 'microsoft';
  surfaceColor: string;
}) {
  if (provider === 'microsoft') {
    return (
      <View
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={styles.microsoftMark}
      >
        <View style={[styles.microsoftTile, { backgroundColor: '#F25022' }]} />
        <View style={[styles.microsoftTile, { backgroundColor: '#7FBA00' }]} />
        <View style={[styles.microsoftTile, { backgroundColor: '#00A4EF' }]} />
        <View style={[styles.microsoftTile, { backgroundColor: '#FFB900' }]} />
      </View>
    );
  }
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={styles.googleMark}
    >
      <View style={[styles.googleMarkHole, { backgroundColor: surfaceColor }]} />
      <View style={styles.googleMarkBar} />
    </View>
  );
}
export function AuthLink({
  label,
  onPress,
  accessibilityLabel = label,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  disabled?: boolean;
}) {
  const { theme } = useSettings();
  const current = authPalette(theme);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.linkButton, { opacity: disabled ? 0.6 : pressed ? 0.75 : 1 }]}
    >
      <Text style={[styles.link, { color: current.mint }]}>{label}</Text>
    </Pressable>
  );
}
export function AuthRepeat({ voice }: { voice: AuthVoice }) {
  return (
    <AuthLink
      label="Repeat voice instructions"
      accessibilityLabel="Repeat current instruction"
      onPress={voice.repeat}
    />
  );
}
export function AuthField({
  label,
  error,
  inputRef,
  password = false,
  ...props
}: TextInputProps & {
  label: string;
  error?: string;
  inputRef?: Ref<TextInput>;
  password?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  const { settings, theme } = useSettings();
  const current = authPalette(theme);
  return (
    <View style={styles.fieldGroup}>
      <Text
        style={[styles.label, { color: current.muted }, settings.largeText && { fontSize: 16 }]}
      >
        {label}
      </Text>
      <View
        style={[
          styles.fieldShell,
          focused && { borderColor: current.emerald },
          {
            backgroundColor: current.field,
            borderColor: focused ? current.emerald : current.border,
          },
          error && { borderColor: current.danger },
          settings.highContrast && { borderWidth: 2 },
        ]}
      >
        <TextInput
          {...props}
          ref={inputRef}
          accessibilityLabel={`${label}${password ? ', password field' : ''}${error ? `. ${error}` : ''}`}
          accessibilityHint={
            props.accessibilityHint ??
            (password ? 'Use Show or Hide to change password visibility.' : undefined)
          }
          secureTextEntry={password && !shown}
          placeholderTextColor={current.muted}
          autoCapitalize={props.autoCapitalize ?? 'none'}
          autoCorrect={props.autoCorrect ?? false}
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
          style={[
            styles.input,
            { color: current.text },
            settings.largeText && { fontSize: 18 },
            props.style,
          ]}
        />
        {password && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
            accessibilityHint="Changes password visibility. Your password is never spoken by app voice guidance."
            accessibilityState={{ selected: shown, disabled: props.editable === false }}
            disabled={props.editable === false}
            onPress={() => setShown((value) => !value)}
            style={styles.visibility}
          >
            <Text style={styles.visibilityText}>{shown ? 'Hide' : 'Show'}</Text>
          </Pressable>
        )}
      </View>
      {error && <Text style={styles.fieldError}>{error}</Text>}
    </View>
  );
}
export function AuthNotice({ text, success = false }: { text: string; success?: boolean }) {
  const current = authPalette(useSettings().theme);
  if (!text) return null;
  return (
    <View style={[styles.notice, success && { borderColor: a.emeraldDark }]}>
      <Text
        accessible
        accessibilityRole={success ? 'text' : 'alert'}
        accessibilityLiveRegion={success ? 'polite' : 'none'}
        style={[styles.noticeText, { color: success ? current.success : current.danger }]}
      >
        {success ? '✓  ' : '!  '}
        {text}
      </Text>
    </View>
  );
}
export function PasswordGuide({
  value,
  confirm,
  voice,
  focused,
}: {
  value: string;
  confirm: string;
  voice: AuthVoice;
  focused: boolean;
}) {
  const strength = passwordStrength(value);
  const lastSpoken = useRef('');
  const summary = value
    ? `Password strength ${strength.label}. ${validPassword(value) ? 'Length requirement met.' : 'Use 8 to 128 characters.'}`
    : '';
  useEffect(() => {
    if (
      !focused ||
      !summary ||
      voice.screenReader ||
      !voice.isCurrent() ||
      summary === lastSpoken.current
    )
      return;
    const timer = setTimeout(() => {
      if (voice.isCurrent()) {
        lastSpoken.current = summary;
        voice.speak('PASSWORD_GUIDE', summary, 'FORM_INSTRUCTION', 'INFORMATION');
      }
    }, 1100);
    return () => clearTimeout(timer);
  }, [focused, summary, voice]);
  return (
    <View style={styles.guide}>
      <View
        accessible
        accessibilityLabel={`Password strength: ${strength.label}. This is a guide, not a requirement.`}
      >
        <View style={styles.strengthTop}>
          <Text style={styles.small}>Strength guide</Text>
          <Text style={[styles.small, { color: a.mint }]}>{strength.label}</Text>
        </View>
        <View style={styles.meter}>
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={[
                styles.meterPart,
                i <= strength.score && {
                  backgroundColor: strength.score <= 1 ? a.gold : a.emerald,
                },
              ]}
            />
          ))}
        </View>
      </View>
      <Text style={styles.small}>{value.length >= 8 ? '✓' : '○'} At least 8 characters</Text>
      <Text style={styles.small}>
        {value.length <= 128 ? '✓' : '!'} No more than 128 characters
      </Text>
      <Text style={styles.small}>A longer, varied password is recommended.</Text>
      {confirm.length > 0 && (
        <Text style={[styles.small, { color: confirm === value ? a.mint : a.danger }]}>
          {confirm === value ? '✓  Passwords match' : '!  Passwords do not match'}
        </Text>
      )}
    </View>
  );
}
export function AuthHero() {
  const { settings } = useSettings();
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = settings.reducedMotion ? 1 : withTiming(1, { duration: a.motionMs });
  }, [progress, settings.reducedMotion]);
  const animation = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * 12 }],
  }));
  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      pointerEvents="none"
      style={[styles.hero, animation]}
    >
      <View style={styles.heroOrbit} />
      <View style={styles.heroOrbitSmall} />
      <View style={styles.visionShadow} />
      <LinearGradient colors={['#315A46', '#1C3328', '#111D17']} style={styles.visionCard}>
        <View style={styles.cornerTL} />
        <View style={styles.cornerBR} />
        <View style={styles.visionEye}>
          <View style={styles.visionPupil} />
        </View>
        <View style={styles.scanLine} />
        <View style={styles.detailRow}>
          <View style={styles.detailLine} />
          <View style={styles.detailDot} />
          <View style={styles.detailDot} />
          <View style={styles.detailDot} />
        </View>
      </LinearGradient>
      <View style={styles.heroBadge}>
        <View style={styles.heroBadgeDot} />
        <Text style={styles.heroBadgeText}>VISION + VOICE</Text>
      </View>
    </Animated.View>
  );
}
const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 32 },
  container: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: 24 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  wordmark: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brand: { color: a.text, fontSize: 17, fontWeight: '700', letterSpacing: -0.4 },
  mark: {
    width: 32,
    height: 32,
    overflow: 'hidden',
    borderRadius: 10,
  },
  markImage: { width: '100%', height: '100%' },
  header: { gap: 10 },
  eyebrow: { color: a.gold, fontWeight: '700', letterSpacing: 2, fontSize: 11 },
  title: { color: a.text, fontWeight: '700', letterSpacing: -1.2, fontSize: a.heading },
  body: { color: a.muted, fontSize: a.body, lineHeight: 25 },
  card: {
    backgroundColor: a.surface,
    borderColor: a.border,
    borderWidth: 1,
    borderRadius: a.radius,
    padding: 20,
    gap: 18,
    boxShadow: '0px 12px 28px rgba(0,0,0,0.18)',
  },
  steps: { flexDirection: 'row', gap: 12 },
  step: { flex: 1, gap: 8 },
  stepLabel: { color: a.muted, fontSize: 12, fontWeight: '600' },
  stepLine: { height: 2, backgroundColor: a.border, borderRadius: 2 },
  button: {
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: a.emerald,
    borderWidth: 1,
    borderColor: '#73E9BA',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    boxShadow: '0px 4px 0px #15583E',
  },
  secondary: {
    backgroundColor: '#1B2721',
    borderColor: a.border,
    boxShadow: '0px 3px 0px #090F0C',
  },
  buttonText: {
    color: '#082218',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    flexShrink: 1,
  },
  socialButtonContent: {
    width: '100%',
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  googleMark: {
    width: 23,
    height: 23,
    borderRadius: 12,
    borderWidth: 3,
    borderTopColor: '#4285F4',
    borderRightColor: '#34A853',
    borderBottomColor: '#FBBC05',
    borderLeftColor: '#EA4335',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleMarkHole: { width: 11, height: 11, borderRadius: 6 },
  googleMarkBar: {
    position: 'absolute',
    right: -3,
    width: 10,
    height: 3,
    backgroundColor: '#4285F4',
  },
  microsoftMark: { width: 22, height: 22, flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  microsoftTile: { width: 10, height: 10 },
  linkButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: 12,
    alignItems: 'center',
  },
  link: { color: a.mint, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  fieldGroup: { gap: 8 },
  label: { color: a.text, fontSize: a.label, fontWeight: '600' },
  fieldShell: {
    backgroundColor: a.field,
    borderRadius: a.fieldRadius,
    borderWidth: 1,
    borderColor: a.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: a.controlHeight,
    color: a.text,
    paddingHorizontal: 14,
    paddingVertical: 15,
    fontSize: 16,
  },
  visibility: { minWidth: 56, minHeight: 56, paddingHorizontal: 10, justifyContent: 'center' },
  visibilityText: { color: a.mint, fontSize: 13, fontWeight: '600' },
  fieldError: { color: a.danger, fontSize: 13, lineHeight: 19 },
  notice: {
    borderWidth: 1,
    borderColor: '#734349',
    borderRadius: 12,
    padding: 12,
    backgroundColor: '#19221D',
  },
  noticeText: { fontSize: 15, lineHeight: 23 },
  small: { color: a.muted, fontSize: 12, lineHeight: 19 },
  guide: { gap: 6 },
  strengthTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  meter: { flexDirection: 'row', gap: 5, marginVertical: 7 },
  meterPart: { flex: 1, height: 3, borderRadius: 3, backgroundColor: a.border },
  hero: {
    height: 244,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  heroOrbit: {
    position: 'absolute',
    width: 234,
    height: 234,
    borderRadius: 117,
    borderWidth: 1,
    borderColor: '#233F30',
    transform: [{ scaleX: 1.2 }, { rotate: '20deg' }],
  },
  heroOrbitSmall: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 1,
    borderColor: '#203729',
  },
  visionShadow: {
    position: 'absolute',
    width: 196,
    height: 132,
    backgroundColor: '#0A100D',
    borderRadius: 25,
    transform: [{ rotate: '-10deg' }, { translateY: 16 }, { translateX: 6 }],
  },
  visionCard: {
    width: 204,
    height: 142,
    borderRadius: 24,
    borderColor: '#50725A',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-10deg' }],
    boxShadow: '0px 16px 28px rgba(0,0,0,0.30)',
  },
  cornerTL: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 17,
    height: 17,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderColor: a.mint,
    borderTopLeftRadius: 5,
  },
  cornerBR: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    width: 17,
    height: 17,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderColor: a.mint,
    borderBottomRightRadius: 5,
  },
  visionEye: {
    width: 70,
    height: 42,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: '#A3E9C1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  visionPupil: { width: 22, height: 22, borderRadius: 11, borderWidth: 5, borderColor: a.emerald },
  scanLine: {
    position: 'absolute',
    left: 27,
    right: 27,
    top: 72,
    height: 1,
    backgroundColor: '#A3E9C14D',
  },
  detailRow: {
    position: 'absolute',
    bottom: 20,
    left: 23,
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
  },
  detailLine: { width: 42, height: 3, borderRadius: 2, backgroundColor: '#78B792' },
  detailDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: a.gold },
  heroBadge: {
    position: 'absolute',
    bottom: 7,
    borderWidth: 1,
    borderColor: '#3D5947',
    backgroundColor: '#15231B',
    borderRadius: 40,
    paddingVertical: 10,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  heroBadgeDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: a.emerald },
  heroBadgeText: { color: a.mint, fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
});
