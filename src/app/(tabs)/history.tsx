import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { apiRequest } from '@/api/client';
import { DepthButton, GlassPanel, Screen } from '@/components/ui';
import { useScreenVoice } from '@/accessibility/VoiceGuidanceProvider';
import { voiceStrings } from '@/accessibility/voiceStrings';
import { RepeatInstruction } from '@/accessibility/VoiceControls';
import {
  historyLabel,
  historyRecognitionStatus,
  type HistoryEntry,
} from '@/accessibility/historyLabel';
import { palette, spacing } from '@/theme';
import { useSettings } from '@/contexts/SettingsContext';

export default function History() {
  const voice = useScreenVoice('history', voiceStrings.history);
  const { theme } = useSettings();
  const current = palette(theme);
  const [items, setItems] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (!voice.active) return;
      const controller = new AbortController();
      setLoading(true);
      setError('');
      void apiRequest<{ history: HistoryEntry[] }>('/history', {
        signal: controller.signal,
        headers: refresh > 0 ? { 'Cache-Control': 'no-cache' } : undefined,
      })
        .then((result) => {
          if (!controller.signal.aborted && voice.isCurrent()) setItems(result.history);
        })
        .catch(() => {
          if (!controller.signal.aborted && voice.isCurrent()) {
            setError('Unable to load history. Choose Refresh history to try again.');
            voice.error('Unable to load history. Choose Refresh history to try again.');
          }
        })
        .finally(() => {
          if (!controller.signal.aborted && voice.isCurrent()) setLoading(false);
        });
      return () => controller.abort();
    }, [voice, refresh]),
  );
  return (
    <Screen>
      <Text accessibilityRole="header" style={[styles.amount, { color: current.text }]}>
        Scan history
      </Text>
      {error ? (
        <Text accessibilityRole="alert" style={[styles.muted, { color: current.textMuted }]}>
          {error}
        </Text>
      ) : null}
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          <Text style={[styles.muted, { color: current.textMuted }]}>
            {loading
              ? 'Loading saved scans.'
              : error
                ? 'History could not be loaded.'
                : 'No saved scans yet.'}
          </Text>
        }
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <GlassPanel accessible accessibilityLabel={historyLabel(item)}>
            <Text style={[styles.amount, { color: current.text }]}>
              {item.denomination ? `₹${item.denomination}` : historyRecognitionStatus(item.status)}
            </Text>
            <Text style={[styles.muted, { color: current.textMuted }]}>{new Date(item.createdAt).toLocaleString()}</Text>
            <Text style={[styles.muted, { color: current.textMuted }]}>
              {item.confidenceLevel
                ? `${item.confidenceLevel.toLowerCase()} recognition confidence`
                : 'Recognition confidence unavailable'}
            </Text>
          </GlassPanel>
        )}
      />
      <View style={styles.actions}>
        <DepthButton
          disabled={loading}
          accessibilityState={{ disabled: loading, busy: loading }}
          onPress={() => setRefresh((value) => value + 1)}
        >
          Refresh history
        </DepthButton>
        <RepeatInstruction voice={voice} />
      </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  list: { gap: spacing.md, paddingVertical: spacing.md },
  actions: { gap: spacing.sm },
  amount: { fontSize: 22, fontWeight: '800' },
  muted: { fontSize: 16 },
});
