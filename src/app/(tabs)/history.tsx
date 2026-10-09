import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { LocalizedText as Text } from '@/i18n/LocalizedText';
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
import { registerVoiceActionHandler } from '@/accessibility/voiceCommandActions';
import type { VoiceAction } from '@/accessibility/voiceCommands';

export default function History() {
  const voice = useScreenVoice('history', voiceStrings.history);
  const { theme } = useSettings();
  const current = palette(theme);
  const [items, setItems] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [refresh, setRefresh] = useState(0);
  const deleteHistory = useCallback(async () => {
    if (deleting || items.length === 0) return;
    setDeleting(true);
    setError('');
    setActionMessage('');
    try {
      await apiRequest<{ deletedCount: number }>('/history', { method: 'DELETE' });
      setItems([]);
      setConfirmDelete(false);
      setActionMessage('Your saved scan history was deleted.');
      voice.speak('HISTORY_DELETED', 'Your saved scan history was deleted.', 'INFORMATION', 'STATUS');
    } catch {
      const message = 'Unable to delete scan history. Please try again.';
      setError(message);
      setConfirmDelete(false);
      voice.error(message);
    } finally {
      setDeleting(false);
    }
  }, [deleting, items.length, voice]);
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
  useFocusEffect(
    useCallback(
      () => registerVoiceActionHandler((action: VoiceAction) => {
        if (action === 'refresh-history') {
          setRefresh((value) => value + 1);
          return 'Refreshing scan history.';
        }
        if (action === 'request-delete-history') {
          if (items.length === 0) return 'There are no saved scans to delete.';
          setActionMessage('');
          setConfirmDelete(true);
          return 'Delete confirmation opened. Say confirm delete all scans to permanently delete history, or keep my history to cancel.';
        }
        if (action === 'confirm-delete-history') {
          if (!confirmDelete) return 'Open delete scan history first. No scans were deleted.';
          void deleteHistory();
          return 'Deleting all saved scan history.';
        }
        if (action === 'cancel-delete-history') {
          setConfirmDelete(false);
          return 'Keeping your scan history.';
        }
        return null;
      }),
      [items.length, confirmDelete, deleteHistory],
    ),
  );

  return (
    <Screen>
      <View style={styles.headingBlock}>
        <Text style={[styles.eyebrow, { color: current.gold }]}>YOUR ACTIVITY</Text>
        <Text accessibilityRole="header" style={[styles.pageTitle, { color: current.text }]}>
          Scan history
        </Text>
        <Text style={[styles.muted, { color: current.textMuted }]}>
          Your saved note checks, in one place.
        </Text>
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[styles.muted, { color: current.textMuted }]}>
          {error}
        </Text>
      ) : null}
      {actionMessage ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.muted, { color: current.emerald }]}>
          {actionMessage}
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
          <GlassPanel
            blur={false}
            accessible
            accessibilityLabel={historyLabel(item)}
            style={styles.historyCard}
          >
            <View style={styles.historyTop}>
              <Text style={[styles.amount, { color: current.gold }]}>
                {item.denomination
                  ? `₹${item.denomination}`
                  : historyRecognitionStatus(item.status)}
              </Text>
              <View style={[styles.historyDot, { backgroundColor: current.emerald }]} />
            </View>
            <Text style={[styles.muted, { color: current.textMuted }]}>
              {new Date(item.createdAt).toLocaleString()}
            </Text>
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
        {items.length > 0 && !confirmDelete ? (
          <DepthButton
            variant="danger"
            disabled={loading || deleting}
            accessibilityHint="Opens a confirmation before permanently deleting all saved scans from your account."
            onPress={() => { setActionMessage(''); setConfirmDelete(true); }}
          >
            Delete scan history
          </DepthButton>
        ) : null}
        {confirmDelete ? (
          <GlassPanel style={styles.confirmCard}>
            <Text accessibilityRole="header" style={[styles.confirmTitle, { color: current.text }]}>Delete all saved scans?</Text>
            <Text style={[styles.muted, { color: current.textMuted }]}>This permanently removes your saved scan history from your account.</Text>
            <DepthButton
              variant="secondary"
              disabled={deleting}
              accessibilityState={{ disabled: deleting }}
              onPress={() => setConfirmDelete(false)}
            >
              Keep my history
            </DepthButton>
            <DepthButton
              variant="danger"
              disabled={deleting}
              accessibilityState={{ disabled: deleting, busy: deleting }}
              onPress={() => void deleteHistory()}
            >
              {deleting ? 'Deleting scan history' : 'Confirm delete all scans'}
            </DepthButton>
          </GlassPanel>
        ) : null}
        <RepeatInstruction voice={voice} />
      </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  list: { gap: spacing.md, paddingVertical: spacing.md, paddingBottom: spacing.lg },
  headingBlock: { gap: spacing.xs, paddingTop: spacing.md },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.8 },
  pageTitle: { fontSize: 32, lineHeight: 38, fontWeight: '900', letterSpacing: -0.65 },
  historyCard: { gap: spacing.xs, borderRadius: 24, padding: spacing.lg },
  historyTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  historyDot: { width: 7, height: 7, borderRadius: 4 },
  actions: { gap: spacing.sm },
  confirmCard: { gap: spacing.md },
  confirmTitle: { fontSize: 19, lineHeight: 26, fontWeight: '800' },
  amount: { fontSize: 22, fontWeight: '800' },
  muted: { fontSize: 16 },
});
