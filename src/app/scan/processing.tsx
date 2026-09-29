import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { StyleSheet, Text } from 'react-native';
import { apiRequest } from '@/api/client';
import { CurrencyDecisionEngine } from '@/decision/CurrencyDecisionEngine';
import { ProcessingRing, Screen } from '@/components/ui';
import { useScan } from '@/contexts/ScanContext';
import type { DecisionInput, PredictionMode, RecognitionDecision } from '@/types/recognition';
import { colors, spacing } from '@/theme';

const quality = { acceptable: true, blurScore: null, brightness: 'unknown' as const, contrast: 'unknown' as const, glareDetected: false, noteCoverage: null, perspectiveAcceptable: null, multipleNotesLikely: false, reasonCodes: ['DEMO_QUALITY'] };
export default function Processing() { const { state, setDecision } = useScan(); const started = useRef(false); useEffect(() => { if (started.current) return; started.current = true; const run = async () => { const mode = (Constants.expoConfig?.extra?.recognitionMode ?? 'backend') as PredictionMode; let decision: RecognitionDecision; try { if (!state.imageBase64) throw new Error('IMAGE_DATA_MISSING'); if (mode === 'mock') { const input: DecisionInput = { ml: { className: '100', probability: 0.91, modelVersion: 'demo-only' }, ocr: null, gemini: null, quality, predictionMode: 'mock', mlAvailable: true }; decision = new CurrencyDecisionEngine().decide(input); } else if (mode === 'backend') { decision = await apiRequest<RecognitionDecision>('/analysis/image', { method: 'POST', body: JSON.stringify({ imageBase64: state.imageBase64 }) }); } else { decision = { status: 'MODEL_UNAVAILABLE', finalDenomination: null, confidenceLevel: null, reasonCodes: ['REAL_MODEL_ASSET_REQUIRED'], needsRetake: false, predictionMode: 'on-device', isDemo: false }; } } catch (error) { decision = { status: 'ANALYSIS_UNAVAILABLE', finalDenomination: null, confidenceLevel: null, reasonCodes: [error instanceof Error ? error.message : 'UNKNOWN_ERROR'], needsRetake: true, predictionMode: mode, isDemo: false }; } setDecision(decision); router.replace('/scan/result'); }; void run(); }, [setDecision, state.imageBase64]); return <Screen style={styles.screen}><ProcessingRing /><Text accessibilityLiveRegion="polite" style={styles.title}>Analyzing the note…</Text><Text style={styles.subtitle}>Checking image quality, denomination evidence and safety rules.</Text></Screen>; }
const styles = StyleSheet.create({ screen: { alignItems: 'center', justifyContent: 'center', gap: spacing.lg }, title: { color: colors.text, fontSize: 26, fontWeight: '900' }, subtitle: { color: colors.textMuted, fontSize: 17, textAlign: 'center' } });
