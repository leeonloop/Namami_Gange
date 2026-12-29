import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Polyline, Line, Circle } from 'react-native-svg';

// Simple SVG line chart: history (teal) + forecast (orange), WQI 0-100.
export default function ForecastChart({ history = [], forecast = [] }) {
  const width = 340, height = 180, pad = 24;
  const all = [...history, ...forecast.map((f) => f.wqi)];
  if (all.length < 2) return <Text>Not enough data</Text>;
  const min = Math.min(...all) - 5, max = Math.max(...all) + 5;
  const x = (i) => pad + (i * (width - 2 * pad)) / (all.length - 1);
  const y = (v) => height - pad - ((v - min) * (height - 2 * pad)) / (max - min);
  const histPts = history.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const fcPts = forecast
    .map((f, i) => `${x(history.length + i)},${y(f.wqi)}`)
    .join(' ');
  return (
    <View style={styles.card}>
      <Text style={styles.title}>WQI — last 30 days + forecast</Text>
      <Svg width={width} height={height}>
        <Line x1={pad} y1={y(60)} x2={width - pad} y2={y(60)} stroke="#cbd5d1" strokeDasharray="4 4" />
        <Polyline points={histPts} fill="none" stroke="#14919b" strokeWidth="2.5" />
        <Polyline
          points={`${x(history.length - 1)},${y(history[history.length - 1])} ${fcPts}`}
          fill="none" stroke="#e07a2f" strokeWidth="2.5" strokeDasharray="6 4" />
        {forecast.map((f, i) => (
          <Circle key={f.date} cx={x(history.length + i)} cy={y(f.wqi)} r="3" fill="#e07a2f" />
        ))}
      </Svg>
      <Text style={styles.legend}>— history   - - forecast   ··· Moderate threshold (60)</Text>
    </View>
  );
}
const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginVertical: 8 },
  title: { fontWeight: '700', marginBottom: 8, color: '#14332c' },
  legend: { color: '#567', fontSize: 12 },
});
