import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text } from 'react-native';
import { apiRequest } from '@/api/client';
import { GlassPanel, Screen } from '@/components/ui';
import { colors, spacing } from '@/theme';
interface Item { id: string; createdAt: string; denomination: string | null; confidenceLevel: string | null; status: string; predictionMode: string; }
export default function History() { const [items, setItems] = useState<Item[]>([]); const [error, setError] = useState(''); useEffect(() => { apiRequest<{ history: Item[] }>('/history').then((r) => setItems(r.history)).catch((e) => setError(e instanceof Error ? e.message : 'Unable to load history.')); }, []); return <Screen>{error ? <Text accessibilityRole="alert" style={styles.muted}>{error}</Text> : null}<FlatList data={items} keyExtractor={(item) => item.id} ListEmptyComponent={<Text style={styles.muted}>No saved scans yet.</Text>} contentContainerStyle={styles.list} renderItem={({ item }) => <GlassPanel><Text style={styles.amount}>{item.denomination ? `₹${item.denomination}` : item.status}</Text><Text style={styles.muted}>{new Date(item.createdAt).toLocaleString()} · {item.predictionMode}</Text></GlassPanel>} /></Screen>; }
const styles = StyleSheet.create({ list: { gap: spacing.md }, amount: { color: colors.text, fontSize: 22, fontWeight: '800' }, muted: { color: colors.textMuted, fontSize: 16 } });
