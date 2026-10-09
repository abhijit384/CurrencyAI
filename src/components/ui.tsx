import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { type PropsWithChildren, useEffect } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type PressableProps,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, palette, radii, spacing } from '@/theme';
import { useSettings } from '@/contexts/SettingsContext';

export function Screen({ children, style, ...props }: PropsWithChildren<ViewProps>) {
  const { theme } = useSettings();
  return (
    <LinearGradient
      colors={
        theme === 'light' ? ['#F4F8F5', '#E8F0EB', '#F5F7F3'] : ['#060D0B', '#0B1712', '#070B0A']
      }
      style={styles.screenGradient}
    >
      <View
        pointerEvents="none"
        accessible={false}
        style={[
          styles.ambientGlow,
          { backgroundColor: theme === 'light' ? 'rgba(18,125,83,0.08)' : 'rgba(45,211,143,0.11)' },
        ]}
      />
      <View
        pointerEvents="none"
        accessible={false}
        style={[
          styles.lowerGlow,
          {
            backgroundColor: theme === 'light' ? 'rgba(212,175,93,0.07)' : 'rgba(212,175,93,0.06)',
          },
        ]}
      />
      <SafeAreaView style={[styles.screen, style]} {...props}>
        {children}
      </SafeAreaView>
    </LinearGradient>
  );
}
export function GlassPanel({
  children,
  style,
  blur = true,
  ...props
}: PropsWithChildren<ViewProps> & { blur?: boolean }) {
  const { theme } = useSettings();
  const current = palette(theme);
  const content = (
    <>
      <LinearGradient
        pointerEvents="none"
        colors={
          theme === 'light'
            ? ['rgba(255,255,255,0.75)', 'rgba(48,217,139,0.035)', 'rgba(255,255,255,0.24)']
            : ['rgba(255,255,255,0.075)', 'rgba(48,217,139,0.025)', 'rgba(2,10,7,0.18)']
        }
        style={StyleSheet.absoluteFill}
      />
      <View
        pointerEvents="none"
        style={[
          styles.panelHighlight,
          {
            backgroundColor:
              theme === 'light' ? 'rgba(255,255,255,0.48)' : 'rgba(255,255,255,0.08)',
          },
        ]}
      />
      {children}
    </>
  );
  const panelStyle = [
    styles.panel,
    {
      backgroundColor: theme === 'light' ? 'rgba(255,255,255,0.76)' : 'rgba(16,32,25,0.72)',
      borderColor: current.border,
      shadowOpacity: theme === 'light' ? 0.09 : 0.28,
    },
    style,
  ];
  return blur ? (
    <BlurView intensity={theme === 'light' ? 12 : 24} tint={theme} style={panelStyle} {...props}>
      {content}
    </BlurView>
  ) : (
    <View style={panelStyle} {...props}>
      {content}
    </View>
  );
}
export function DepthButton({
  children,
  style,
  disabled,
  variant = 'primary',
  ...props
}: PropsWithChildren<PressableProps> & { variant?: 'primary' | 'danger' | 'secondary' }) {
  const { settings } = useSettings();
  const { theme } = useSettings();
  const current = palette(theme);
  const buttonGradient = variant === 'danger'
    ? theme === 'light' ? ['#FFD2D1', '#F47779', '#A52C43'] as const : ['#FF9B9D', '#E64D63', '#8D1F38'] as const
    : variant === 'secondary'
      ? theme === 'light' ? ['#F0FFF8', '#9AD8BC', '#39856A'] as const : ['#BBF8DC', '#5BBE91', '#24684B'] as const
      : theme === 'light' ? ['#DFFFF0', '#41CE99', '#0C7954'] as const : ['#A8F8D1', '#34D698', '#08754D'] as const;
  const buttonBorder = variant === 'danger' ? 'rgba(255,180,186,0.76)' : 'rgba(223,255,239,0.78)';
  const buttonGlow = variant === 'danger' ? '#E65268' : current.emerald;
  const pressed = useSharedValue(0);
  const motion = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.018 }, { translateY: pressed.value * 1.5 }],
  }));
  return (
    <Animated.View style={motion}>
      <Pressable
        accessible
        accessibilityRole="button"
        accessibilityLabel={typeof children === 'string' ? children : undefined}
        accessibilityState={{ disabled: Boolean(disabled) }}
        disabled={disabled}
        onPressIn={() => {
          pressed.value = settings.reducedMotion
            ? 0
            : withSpring(1, { damping: 18, stiffness: 260 });
        }}
        onPressOut={() => {
          pressed.value = settings.reducedMotion
            ? 0
            : withSpring(0, { damping: 16, stiffness: 220 });
        }}
        style={(state) => [
          styles.button,
          { borderColor: buttonBorder, shadowColor: buttonGlow },
          state.pressed && { opacity: 0.96 },
          disabled && styles.disabled,
          typeof style === 'function' ? style(state) : style,
        ]}
        {...props}
      >
        <LinearGradient
          colors={buttonGradient}
          style={styles.buttonGradient}
        >
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255,255,255,0.52)', 'rgba(255,255,255,0.13)', 'transparent']}
            style={styles.buttonSheen}
          />
          <View pointerEvents="none" style={styles.buttonInnerRim} />
          <Text
            style={[
              styles.buttonText,
              { color: variant === 'danger' ? '#381118' : '#06291C' },
              settings.largeText && { fontSize: 20 },
            ]}
          >
            {children}
          </Text>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}
export function TiltCard({ children }: PropsWithChildren) {
  return <GlassPanel style={styles.tiltCard}>{children}</GlassPanel>;
}
export function CurrencyOrb({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = reducedMotion
      ? 1
      : withRepeat(
          withTiming(1.045, { duration: 2200, easing: Easing.inOut(Easing.ease) }),
          -1,
          true,
        );
  }, [pulse, reducedMotion]);
  const animated = useAnimatedStyle(() => ({
    transform: [
      { perspective: 800 },
      { rotateX: '-7deg' },
      { rotateY: '9deg' },
      { scale: pulse.value },
    ],
  }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.orbShadow, animated]}
    >
      <LinearGradient colors={['#284D3D', '#102A20', '#07130E']} style={styles.orb}>
        <View style={styles.orbRim} />
        <View style={styles.orbReflection} />
        <Text style={styles.orbText}>₹</Text>
        <Text style={styles.orbCaption}>AI VISION</Text>
      </LinearGradient>
    </Animated.View>
  );
}
export const AIOrb = CurrencyOrb;
export function VoiceWave({ enabled = true }: { enabled?: boolean }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.wave, !enabled && { opacity: 0.35 }]}
    >
      {[12, 24, 34, 20, 28].map((height, i) => (
        <View key={i} style={[styles.waveBar, { height }]} />
      ))}
    </View>
  );
}
export function ScanFrame({
  reducedMotion = false,
  style,
}: {
  reducedMotion?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const sweep = useSharedValue(0);
  useEffect(() => {
    sweep.value = reducedMotion
      ? 0
      : withRepeat(withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [reducedMotion, sweep]);
  const beamStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (sweep.value - 0.5) * 1 }],
    top: `${10 + sweep.value * 78}%`,
    opacity: reducedMotion ? 0.45 : 0.7,
  }));
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.scanFrame, style]}
    >
      <View style={[styles.corner, styles.topLeft]} />
      <View style={[styles.corner, styles.topRight]} />
      <View style={[styles.corner, styles.bottomLeft]} />
      <View style={[styles.corner, styles.bottomRight]} />
      <Animated.View style={[styles.scanLine, beamStyle]}>
        <LinearGradient
          colors={['transparent', 'rgba(65,231,156,0.95)', 'transparent']}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}
export function ProcessingRing({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const rotation = useSharedValue(0);
  useEffect(() => {
    rotation.value = reducedMotion
      ? 0
      : withRepeat(withTiming(360, { duration: 2400, easing: Easing.linear }), -1);
  }, [reducedMotion, rotation]);
  const animated = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));
  return (
    <View accessibilityLabel="Processing image" style={styles.processingShell}>
      <Animated.View style={[styles.processingRing, animated]} />
      <LinearGradient colors={['#173A2B', '#09150F']} style={styles.processingCore}>
        <Text style={styles.processingText}>AI</Text>
      </LinearGradient>
    </View>
  );
}
export function ResultRevealCard({ children }: PropsWithChildren) {
  return <GlassPanel style={styles.resultCard}>{children}</GlassPanel>;
}
export function StatusPill({ children, danger = false }: PropsWithChildren<{ danger?: boolean }>) {
  return (
    <View style={[styles.pill, danger && styles.pillDanger]}>
      <View style={[styles.pillDot, danger && styles.pillDotDanger]} />
      <Text style={styles.pillText}>{children}</Text>
    </View>
  );
}
export function ConfidenceIndicator({ level }: { level: 'HIGH' | 'MODERATE' | 'LOW' }) {
  const width = level === 'HIGH' ? '100%' : level === 'MODERATE' ? '65%' : '30%';
  return (
    <View
      accessible
      accessibilityLabel={`${level.toLowerCase()} confidence`}
      style={styles.confidenceTrack}
    >
      <View style={[styles.confidenceFill, { width }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screenGradient: { flex: 1 },
  ambientGlow: {
    position: 'absolute',
    width: 360,
    height: 360,
    borderRadius: 180,
    top: -220,
    right: -140,
    transform: [{ scaleX: 1.1 }],
  },
  lowerGlow: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    bottom: -190,
    left: -120,
  },
  screen: { flex: 1, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  panel: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(13,29,22,0.72)',
    overflow: 'hidden',
    padding: spacing.lg,
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    elevation: 8,
  },
  panelHighlight: {
    position: 'absolute',
    top: 0,
    left: spacing.lg,
    right: spacing.lg,
    height: 1,
  },
  button: {
    minHeight: 58,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: 'rgba(222,255,238,0.55)',
    shadowColor: colors.emerald,
    shadowOpacity: 0.2,
    shadowRadius: 17,
    shadowOffset: { width: 0, height: 7 },
    elevation: 7,
  },
  buttonGradient: {
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    position: 'relative',
  },
  buttonSheen: { position: 'absolute', top: 0, left: 0, right: 0, bottom: '48%' },
  buttonInnerRim: {
    position: 'absolute',
    top: 1,
    left: 1,
    right: 1,
    bottom: 1,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
  },
  buttonText: {
    color: '#06291C',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '800',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  buttonPressed: { transform: [{ translateY: 2 }, { scale: 0.985 }], opacity: 0.92 },
  disabled: { opacity: 0.42 },
  tiltCard: { minHeight: 120 },
  orbShadow: {
    width: 168,
    height: 168,
    borderRadius: 84,
    shadowColor: colors.emerald,
    shadowOpacity: 0.48,
    shadowRadius: 38,
    shadowOffset: { width: 0, height: 20 },
    elevation: 17,
  },
  orb: {
    width: 168,
    height: 168,
    borderRadius: 84,
    borderWidth: 1,
    borderColor: 'rgba(121,255,197,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  orbRim: {
    position: 'absolute',
    width: 138,
    height: 138,
    borderRadius: 69,
    borderWidth: 1,
    borderColor: 'rgba(215,184,99,0.34)',
  },
  orbReflection: {
    position: 'absolute',
    width: 94,
    height: 42,
    borderRadius: 47,
    top: 18,
    left: 31,
    backgroundColor: 'rgba(255,255,255,0.10)',
    transform: [{ rotate: '-18deg' }],
  },
  orbText: {
    color: colors.gold,
    fontSize: 70,
    lineHeight: 82,
    fontWeight: '800',
    textShadowColor: 'rgba(212,175,93,0.35)',
    textShadowRadius: 16,
  },
  orbCaption: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 2.1,
    marginTop: -7,
  },
  wave: {
    height: 40,
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveBar: { width: 4, borderRadius: 4, backgroundColor: colors.emerald, opacity: 0.84 },
  scanFrame: {
    position: 'absolute',
    left: '7%',
    right: '7%',
    top: '25%',
    height: '39%',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
  },
  corner: { position: 'absolute', width: 44, height: 44, borderColor: colors.emerald },
  topLeft: {
    top: -1,
    left: -1,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: radii.md,
  },
  topRight: {
    top: -1,
    right: -1,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: radii.md,
  },
  bottomLeft: {
    bottom: -1,
    left: -1,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: radii.md,
  },
  bottomRight: {
    bottom: -1,
    right: -1,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: radii.md,
  },
  scanLine: { position: 'absolute', left: 18, right: 18, top: '50%', height: 2 },
  processingShell: { width: 172, height: 172, alignItems: 'center', justifyContent: 'center' },
  processingRing: {
    position: 'absolute',
    width: 172,
    height: 172,
    borderRadius: 86,
    borderWidth: 5,
    borderColor: 'rgba(48,217,139,0.16)',
    borderTopColor: colors.emerald,
    borderRightColor: colors.gold,
  },
  processingCore: {
    width: 132,
    height: 132,
    borderRadius: 66,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  processingText: { color: colors.gold, fontSize: 30, fontWeight: '900', letterSpacing: 2 },
  resultCard: {
    width: '100%',
    flexShrink: 0,
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xl,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(26,113,74,0.44)',
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: 'rgba(85,232,158,0.28)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  pillDanger: { backgroundColor: 'rgba(110,38,48,0.62)', borderColor: 'rgba(255,107,118,0.35)' },
  pillDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.emerald },
  pillDotDanger: { backgroundColor: colors.danger },
  pillText: { color: colors.text, fontSize: 13, fontWeight: '800', letterSpacing: 0.7 },
  confidenceTrack: {
    width: '100%',
    height: 11,
    borderRadius: 6,
    backgroundColor: '#26372F',
    overflow: 'hidden',
  },
  confidenceFill: { height: 11, borderRadius: 6, backgroundColor: colors.emerald },
});
