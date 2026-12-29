import React, { useState } from 'react';
import { View, Text, TextInput, Button, StyleSheet, ActivityIndicator } from 'react-native';
import { api } from '../api';

// RAG + LLM chat: answer comes from Python backend with cited sources.
export default function ChatBox({ stationId }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);

  async function ask() {
    const q = question.trim();
    if (!q || busy) return;
    setQuestion('');
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setBusy(true);
    try {
      const d = await api.chat(q, stationId);
      setMessages((m) => [...m, {
        role: 'ai', text: d.answer,
        meta: `${d.mode} · Sources: ${d.sources.map((s) => s.source).join(', ')}`,
      }]);
    } catch (e) {
      setMessages((m) => [...m, { role: 'ai', text: `Backend unreachable (${api.baseUrl}). Start Python server first.` }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Ask Namami Gange 🤖</Text>
      {messages.map((m, i) => (
        <View key={i} style={[styles.msg, m.role === 'user' && styles.user]}>
          <Text>{m.text}</Text>
          {m.meta ? <Text style={styles.meta}>{m.meta}</Text> : null}
        </View>
      ))}
      {busy && <ActivityIndicator />}
      <TextInput
        style={styles.input} value={question} onChangeText={setQuestion}
        placeholder="Is water safe for bathing here?" onSubmitEditing={ask} />
      <Button title="Ask" onPress={ask} color="#0b6e5d" />
    </View>
  );
}
const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginVertical: 8 },
  title: { fontWeight: '700', marginBottom: 8, color: '#14332c' },
  msg: { backgroundColor: '#f2f6f5', borderRadius: 10, padding: 10, marginVertical: 4 },
  user: { backgroundColor: '#dff3ec', alignSelf: 'flex-end' },
  meta: { color: '#567', fontSize: 11, marginTop: 6 },
  input: { borderWidth: 1, borderColor: '#bcd', borderRadius: 8, padding: 10, marginVertical: 8 },
});
