/** DEV fixture only: real result components, no recognition, Gemini, camera or voice jobs. */
import { registerRootComponent } from 'expo';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ScanResultSummary } from '../src/components/ScanResultSummary';
import { DepthButton, Screen } from '../src/components/ui';
import { spacing } from '../src/theme';
import type { RecognitionDecision } from '../src/types/recognition';

const params = new URLSearchParams(window.location.search);
const width = Number(params.get('width') ?? 360);
const fontScale = Number(params.get('scale') ?? 1);
const assessment =
  params.get('assessment') === 'fake'
    ? 'SUSPICIOUS'
    : params.get('assessment') === 'unable'
      ? 'UNABLE_TO_VERIFY'
      : 'VISUALLY_CONSISTENT';
const reasons = [
  'Portrait placement matches.',
  'Denomination text and number panels are clearly printed in the expected arrangement.',
  'RBI seal with tiger and palm tree is visible near the expected position on the note.',
];
const extended =
  'The visible printed design can be assessed across the unobscured portion of the note, including the portrait, denomination text, number panels and emblem placement. These details remain readable and provide the observations supporting this visual assessment.';
const lineExamples = [
  'Emblem matches.',
  'The portrait and denomination numeral placement match.',
  reasons[2]!,
  'Visible numeral and emblem placement match the expected banknote design, including number panel positions.',
  'Visible numeral and emblem placement match the expected banknote layout, including number panel positions and print alignment.',
];
const third = params.has('lines')
  ? (lineExamples[Number(params.get('lines')) - 1] ?? reasons[2]!)
  : params.get('long') === 'true'
    ? extended
    : reasons[2]!;
const displayed = [reasons[0]!, reasons[1]!, third];
const decision: RecognitionDecision = {
  status: 'SUCCESS',
  finalDenomination: '10',
  confidenceLevel: 'HIGH',
  reasonCodes: [],
  needsRetake: false,
  predictionMode: 'on-device',
  isDemo: false,
  visualSecurity: {
    assessment,
    status: 'NO_OBVIOUS_ANOMALY',
    message: extended,
    features: [],
    observations: displayed,
    suspiciousObservations: displayed,
    limitations: [extended],
  },
};

function Preview() {
  useEffect(() => {
    // Web-only font-size simulation for layout QA; it is not an Android device test.
    if (fontScale === 1) return;
    for (const element of document.querySelectorAll<HTMLElement>('[dir="auto"]')) {
      const computed = getComputedStyle(element);
      element.style.fontSize = `${parseFloat(computed.fontSize) * fontScale}px`;
      if (computed.lineHeight !== 'normal')
        element.style.lineHeight = `${parseFloat(computed.lineHeight) * fontScale}px`;
    }
  }, []);
  return (
    <View style={{ width, height: 760, alignSelf: 'center' }}>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width, height: 760 },
          insets: { top: 0, bottom: 0, left: 0, right: 0 },
        }}
      >
        <Screen style={{ paddingBottom: 0 }}>
          <ScrollView
            style={styles.scroll}
            removeClippedSubviews={false}
            contentContainerStyle={styles.content}
          >
            <ScanResultSummary
              decision={decision}
              announcement="10 rupees. Result."
              failureMessage=""
              largeText={params.get('large') === 'true'}
            />
            <DepthButton onPress={() => {}}>Scan Another Note</DepthButton>
          </ScrollView>
        </Screen>
      </SafeAreaProvider>
    </View>
  );
}
const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
});
registerRootComponent(Preview);
