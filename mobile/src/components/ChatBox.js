import React, { useState } from 'react';
import {
  ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import { api } from '../api';
import { card, colors, radius, sectionSub, sectionTitle } from '../theme';
import { titleCase } from '../utils/format';

const SUGGESTIONS = [
  'Is the water safe for bathing here?',
  'Why is BOD high at this station?',
  'What does the forecast say for next week?',
];

// RAG + LLM chat on a glass card. Answers come from the Python backend
// with cited sources, shown as chips under each reply. When a user is
// signed in the API client attaches their token, so the backend saves
// the exchange to their history (onAnswered lets the screen refresh it);
// anonymously the same endpoint simply answers.
export default function ChatBox({ stationId, stationName, signedIn = false, onAnswered }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);

  async function ask(text) {
    const q = (text != null ? text : question).trim();
    if (!q || busy) return;
    setQuestion('');
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setBusy(true);
    try {
      const d = await api.chat(q, stationId);
      setMessages((m) => [...m, {
        role: 'ai',
        text: d.answer || 'No answer was returned. Please try rephrasing the question.',
        mode: d.mode,
        sources: Array.isArray(d.sources) ? d.sources : [],
      }]);
      if (onAnswered) onAnswered();
    } catch (e) {
      setMessages((m) => [...m, { role: 'ai', error: true, text: e.message }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={card}>
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={sectionTitle}>Water quality assistant</Text>
          <Text style={[sectionSub, { marginBottom: 0 }]}>
            Answers are grounded in {stationName ? `${stationName} station data` : 'station data'} and
            reference documents, with sources cited.
            {signedIn ? ' Your questions are saved to your history.' : ''}
          </Text>
        </View>
        {messages.length > 0 && (
          <TouchableOpacity onPress={() => setMessages([])} style={styles.clearBtn}>
            <Text style={styles.clearText}>Clear</Text>
          </TouchableOpacity>
        )}
      </View>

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
        <View
          key={i}
          style={[
            styles.msg,
            m.role === 'user' ? styles.user : styles.ai,
            m.error && styles.errorMsg,
          ]}>
          <Text style={[styles.msgRole, m.role === 'user' && styles.userRole]}>
            {m.role === 'user' ? 'You' : 'Assistant'}
          </Text>
          <Text style={[styles.msgText, m.role === 'user' && styles.userText]}>{m.text}</Text>
          {m.sources && m.sources.length > 0 && (
            <View style={styles.sources}>
              {m.sources.map((s, j) => (
                <View key={`${s.source || 'source'}-${j}`} style={styles.sourceChip}>
                  <Text style={styles.sourceText}>
                    {s.source || 'Reference'}
                    {s.heading ? ` · ${s.heading}` : ''}
                    {s.score != null ? ` · ${Math.round(Number(s.score) * 100) / 100}` : ''}
                  </Text>
                </View>
              ))}
            </View>
          )}
          {!!m.mode && <Text style={styles.mode}>{titleCase(m.mode)}</Text>}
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
          placeholder={stationName ? `Ask about ${stationName}` : 'Ask about this station'}
          placeholderTextColor={colors.faint}
          onSubmitEditing={() => ask()}
          returnKeyType="send"
          multiline
        />
        <TouchableOpacity
          style={[styles.send, (busy || !question.trim()) && styles.sendDisabled]}
          onPress={() => ask()}
          disabled={busy || !question.trim()}
          accessibilityRole="button">
          <Text style={styles.sendText}>Ask</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  clearBtn: {
    borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.pill,
    paddingHorizontal: 11, paddingVertical: 5, backgroundColor: 'rgba(255,255,255,0.55)',
  },
  clearText: { color: colors.tealDark, fontSize: 12, fontWeight: '700' },
  suggestions: { gap: 8, marginTop: 14 },
  suggestion: {
    borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.pill,
    paddingHorizontal: 13, paddingVertical: 8, alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.6)',
  },
  suggestionText: { color: colors.tealDark, fontSize: 13, fontWeight: '600' },
  msg: { borderRadius: 16, padding: 13, marginTop: 12, maxWidth: '94%' },
  ai: {
    backgroundColor: 'rgba(255,255,255,0.92)', borderWidth: 1,
    borderColor: colors.border, alignSelf: 'flex-start', borderBottomLeftRadius: 5,
  },
  user: { backgroundColor: colors.teal, alignSelf: 'flex-end', borderBottomRightRadius: 5 },
  errorMsg: { backgroundColor: colors.poorBg, borderColor: 'rgba(176,58,46,0.3)' },
  msgRole: {
    fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8,
    textTransform: 'uppercase', color: colors.teal, marginBottom: 4,
  },
  userRole: { color: colors.onWaterSoft },
  msgText: { color: colors.ink, fontSize: 14.5, lineHeight: 21 },
  userText: { color: '#fff' },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  sourceChip: {
    backgroundColor: colors.tealSoft, borderRadius: radius.pill,
    paddingHorizontal: 9, paddingVertical: 4,
  },
  sourceText: { color: colors.tealDark, fontSize: 11, fontWeight: '600' },
  mode: { color: colors.faint, fontSize: 11, marginTop: 8 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  busyText: { color: colors.muted, fontSize: 13 },
  inputRow: { flexDirection: 'row', gap: 9, marginTop: 16, alignItems: 'flex-end' },
  input: {
    flex: 1, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md,
    paddingHorizontal: 13, paddingVertical: 11, fontSize: 14.5, color: colors.ink,
    backgroundColor: colors.inputBg, maxHeight: 110,
  },
  send: {
    backgroundColor: colors.blueDeep, borderRadius: radius.md,
    paddingHorizontal: 20, paddingVertical: 12,
  },
  sendDisabled: { opacity: 0.45 },
  sendText: { color: '#fff', fontWeight: '700', fontSize: 14.5 },
});
