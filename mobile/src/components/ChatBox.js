import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator,
} from 'react-native';
import { api } from '../api';
import { colors, card, sectionTitle, sectionSub } from '../theme';

const SUGGESTIONS = [
  'Is the water safe for bathing here?',
  'Why is BOD high at this station?',
  'What does the forecast say for next week?',
];

// RAG + LLM chat: the answer comes from the Python backend with cited
// sources, shown as small chips under each reply.
export default function ChatBox({ stationId }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);

  async function ask(text) {
    const q = (text ?? question).trim();
    if (!q || busy) return;
    setQuestion('');
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setBusy(true);
    try {
      const d = await api.chat(q, stationId);
      setMessages((m) => [...m, {
        role: 'ai',
        text: d.answer,
        mode: d.mode,
        sources: (d.sources || []).map((s) => s.source),
      }]);
    } catch (e) {
      setMessages((m) => [...m, {
        role: 'ai',
        error: true,
        text: `Could not reach the backend at ${api.baseUrl}. Start the Python server and try again.`,
      }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={card}>
      <Text style={sectionTitle}>Water quality assistant</Text>
      <Text style={sectionSub}>
        Answers are grounded in the station data and reference documents, with sources cited.
      </Text>

      {messages.length === 0 && (
        <View style={styles.suggestions}>
          {SUGGESTIONS.map((s) => (
            <TouchableOpacity key={s} style={styles.suggestion} onPress={() => ask(s)}>
              <Text style={styles.suggestionText}>{s}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {messages.map((m, i) => (
        <View key={i} style={[
          styles.msg,
          m.role === 'user' ? styles.user : styles.ai,
          m.error && styles.errorMsg,
        ]}>
          <Text style={[styles.msgText, m.role === 'user' && styles.userText]}>{m.text}</Text>
          {m.sources && m.sources.length > 0 && (
            <View style={styles.sources}>
              {m.sources.map((s) => (
                <View key={s} style={styles.sourceChip}>
                  <Text style={styles.sourceText}>{s}</Text>
                </View>
              ))}
            </View>
          )}
          {m.mode ? <Text style={styles.mode}>{m.mode}</Text> : null}
        </View>
      ))}

      {busy && (
        <View style={styles.busy}>
          <ActivityIndicator size="small" color={colors.teal} />
          <Text style={styles.busyText}>Searching sources…</Text>
        </View>
      )}

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={question}
          onChangeText={setQuestion}
          placeholder="Ask about this station"
          placeholderTextColor={colors.muted}
          onSubmitEditing={() => ask()}
          returnKeyType="send"
        />
        <TouchableOpacity
          style={[styles.send, (busy || !question.trim()) && styles.sendDisabled]}
          onPress={() => ask()}
          disabled={busy || !question.trim()}>
          <Text style={styles.sendText}>Ask</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  suggestions: { gap: 8, marginBottom: 4 },
  suggestion: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 8,
    paddingHorizontal: 12, paddingVertical: 9, alignSelf: 'flex-start',
  },
  suggestionText: { color: colors.teal, fontSize: 13 },
  msg: { borderRadius: 12, padding: 12, marginTop: 10, maxWidth: '92%' },
  ai: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, alignSelf: 'flex-start' },
  user: { backgroundColor: colors.teal, alignSelf: 'flex-end' },
  errorMsg: { backgroundColor: colors.poorBg, borderColor: colors.poorBg },
  msgText: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  userText: { color: '#fff' },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  sourceChip: { backgroundColor: colors.tealSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  sourceText: { color: colors.tealDark, fontSize: 11 },
  mode: { color: colors.muted, fontSize: 11, marginTop: 8 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  busyText: { color: colors.muted, fontSize: 13 },
  inputRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  input: {
    flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.ink,
    backgroundColor: '#fff',
  },
  send: {
    backgroundColor: colors.teal, borderRadius: 10,
    paddingHorizontal: 18, justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.45 },
  sendText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
