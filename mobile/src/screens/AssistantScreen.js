import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { api } from '../api';
import ChatBox from '../components/ChatBox';
import StationChips from '../components/StationChips';
import {
  EmptyState, ErrorBanner, GlassCard, LoadingState, SectionHeader,
} from '../components/ui';
import { colors, label as labelStyle, radius } from '../theme';
import { prettyDateTime } from '../utils/format';

// Assistant tab: the RAG chat (works anonymously) with a station
// context picker, plus the signed-in user's saved chat history.
export default function AssistantScreen({
  stations, stationId, onSelectStation, user, onGoAccount,
}) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState(null);

  const selected = stations.find((st) => st.station_id === stationId);

  const loadHistory = useCallback(async () => {
    if (!user) { setHistory([]); return; }
    setLoading(true);
    try {
      setError('');
      const d = await api.chatHistory();
      setHistory(Array.isArray(d.history) ? d.history : []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const stationNameFor = (id) => {
    const st = stations.find((s) => s.station_id === id);
    return st ? st.station_name : id;
  };

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={(
        <RefreshControl
          refreshing={refreshing}
          tintColor="#ffffff"
          onRefresh={async () => {
            setRefreshing(true);
            await loadHistory();
            setRefreshing(false);
          }}
        />
      )}>
      <Text style={[labelStyle, styles.onWaterLabel]}>Ask about station</Text>
      <StationChips stations={stations} stationId={stationId} onSelect={onSelectStation} />

      <ChatBox
        stationId={stationId}
        stationName={selected ? selected.station_name : undefined}
        signedIn={!!user}
        onAnswered={loadHistory}
      />

      {!user && (
        <GlassCard dark>
          <Text style={styles.noteTitle}>Your questions are not being saved</Text>
          <Text style={styles.noteText}>
            The assistant works without an account. Sign in and every
            question and answer is kept in your history below.
          </Text>
          <TouchableOpacity style={styles.noteBtn} onPress={onGoAccount}>
            <Text style={styles.noteBtnText}>Sign in or create account</Text>
          </TouchableOpacity>
        </GlassCard>
      )}

      {user && (
        <GlassCard>
          <SectionHeader
            title="Your chat history"
            sub={history.length
              ? `${history.length} saved conversation${history.length === 1 ? '' : 's'}, newest first. Tap to expand.`
              : 'Questions you ask while signed in are saved here.'}
          />
          <ErrorBanner message={error} onRetry={loadHistory} />
          {loading && history.length === 0 && <LoadingState text="Loading history…" />}
          {!loading && history.length === 0 && !error && (
            <EmptyState title="No saved questions yet" sub="Ask the assistant above and it will appear here." />
          )}
          {history.map((h, i) => {
            const key = h.id != null ? h.id : i;
            const open = expanded === key;
            return (
              <TouchableOpacity
                key={key}
                style={styles.historyRow}
                onPress={() => setExpanded(open ? null : key)}
                accessibilityRole="button">
                <View style={styles.historyTop}>
                  <Text style={styles.historyMeta} numberOfLines={1}>
                    {h.station_id ? `${stationNameFor(h.station_id)} · ` : ''}
                    {prettyDateTime(h.created_at)}
                  </Text>
                  <Text style={styles.expandHint}>{open ? 'Hide' : 'Show'}</Text>
                </View>
                <Text style={styles.historyQ} numberOfLines={open ? undefined : 2}>
                  {h.question}
                </Text>
                <Text style={styles.historyA} numberOfLines={open ? undefined : 2}>
                  {h.answer}
                </Text>
              </TouchableOpacity>
            );
          })}
        </GlassCard>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 118 },
  onWaterLabel: { color: colors.onWaterSoft },
  noteTitle: { color: colors.onWater, fontWeight: '800', fontSize: 15.5 },
  noteText: { color: colors.onWaterSoft, fontSize: 13.5, lineHeight: 19, marginTop: 6 },
  noteBtn: {
    alignSelf: 'flex-start', marginTop: 13, backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8,
  },
  noteBtnText: { color: colors.tealDark, fontWeight: '700', fontSize: 13 },
  historyRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 11 },
  historyTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  historyMeta: { color: colors.muted, fontSize: 12, flex: 1 },
  expandHint: { color: colors.teal, fontSize: 12, fontWeight: '700' },
  historyQ: { color: colors.ink, fontWeight: '700', fontSize: 14, lineHeight: 19, marginTop: 5 },
  historyA: { color: colors.muted, fontSize: 13.5, lineHeight: 19, marginTop: 3 },
});
