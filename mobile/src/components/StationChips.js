import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { categoryColor, colors, radius } from '../theme';

// Horizontal station picker shared by Dashboard, Assistant and the
// admin broadcast form. The dot carries the station's latest WQI
// category; the active chip fills with teal.
export default function StationChips({ stations, stationId, onSelect, showWqi = true }) {
  if (!stations || stations.length === 0) {
    return <Text style={styles.empty}>No stations loaded yet.</Text>;
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.row}
      contentContainerStyle={styles.rowContent}>
      {stations.map((st) => {
        const active = st.station_id === stationId;
        return (
          <TouchableOpacity
            key={st.station_id}
            style={[styles.chip, active && styles.chipActive]}
            onPress={() => onSelect(st.station_id)}
            accessibilityRole="button">
            <View style={[styles.dot, { backgroundColor: categoryColor(st.latest_category) }]} />
            <View>
              <Text style={[styles.name, active && styles.nameActive]}>{st.station_name}</Text>
              <Text style={[styles.meta, active && styles.metaActive]}>
                {st.state ? `${st.state}` : ''}
                {showWqi && st.latest_wqi != null
                  ? `${st.state ? ' · ' : ''}WQI ${st.latest_wqi}`
                  : ''}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { marginBottom: 14 },
  rowContent: { paddingRight: 4 },
  empty: { color: colors.onWaterSoft, fontSize: 13, marginBottom: 14 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(255,255,255,0.78)',
    borderWidth: 1, borderColor: colors.glassBorder,
    borderRadius: radius.md, paddingHorizontal: 13, paddingVertical: 9, marginRight: 9,
  },
  chipActive: { backgroundColor: colors.teal, borderColor: 'rgba(255,255,255,0.5)' },
  dot: { width: 9, height: 9, borderRadius: 5 },
  name: { color: colors.ink, fontWeight: '700', fontSize: 13.5 },
  nameActive: { color: '#fff' },
  meta: { color: colors.muted, fontSize: 11.5, marginTop: 1 },
  metaActive: { color: colors.onWaterSoft },
});
