import React from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import Svg, { Polyline, Polygon, Line, Circle, Text as SvgText } from 'react-native-svg';
import { colors, card, sectionTitle, sectionSub } from '../theme';

// WQI line chart: last 30 days (teal) + forecast (saffron, dashed) with a
// shaded confidence band from the API's wqi_ci_low / wqi_ci_high fields.
export default function ForecastChart({ history = [], forecast = [], days = 7 }) {
  const width = Math.min(Dimensions.get('window').width - 28, 560);
  const height = 210;
  const padL = 34, padR = 10, padT = 14, padB = 26;

  const fcValues = forecast.map((f) => f.wqi);
  const band = forecast.flatMap((f) => [f.wqi_ci_low, f.wqi_ci_high])
    .filter((v) => v != null);
  const all = [...history, ...fcValues, ...band];
  if (all.length < 2 || history.length === 0) {
    return (
      <View style={card}>
        <Text style={sectionTitle}>Water Quality Index trend</Text>
        <Text style={styles.empty}>Not enough data to draw the chart yet.</Text>
      </View>
    );
  }

  // Keep the axis honest: pad a little, clamp to the 0-100 WQI scale.
  const min = Math.max(0, Math.floor((Math.min(...all) - 4) / 10) * 10);
  const max = Math.min(100, Math.ceil((Math.max(...all) + 4) / 10) * 10);
  const total = history.length + forecast.length;
  const x = (i) => padL + (i * (width - padL - padR)) / (total - 1);
  const y = (v) => padT + ((max - v) * (height - padT - padB)) / (max - min);

  const histPts = history.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const fcStart = history.length - 1;
  const fcPts = [
    `${x(fcStart)},${y(history[fcStart])}`,
    ...forecast.map((f, i) => `${x(history.length + i)},${y(f.wqi)}`),
  ].join(' ');

  // Confidence band polygon: upper edge forward, lower edge back.
  const upper = forecast.map((f, i) => `${x(history.length + i)},${y(f.wqi_ci_high ?? f.wqi)}`);
  const lower = forecast
    .map((f, i) => `${x(history.length + i)},${y(f.wqi_ci_low ?? f.wqi)}`)
    .reverse();
  const bandPts = [...upper, ...lower].join(' ');

  const gridValues = [min, Math.round((min + max) / 2), max];
  const showThreshold = min < 60 && max > 60;

  return (
    <View style={card}>
      <Text style={sectionTitle}>Water Quality Index trend</Text>
      <Text style={sectionSub}>Observed last 30 days and {days}-day forecast</Text>
      <Svg width={width} height={height}>
        {gridValues.map((v) => (
          <React.Fragment key={v}>
            <Line x1={padL} y1={y(v)} x2={width - padR} y2={y(v)}
              stroke={colors.border} strokeWidth="1" />
            <SvgText x={padL - 6} y={y(v) + 4} fontSize="10"
              fill={colors.muted} textAnchor="end">{v}</SvgText>
          </React.Fragment>
        ))}
        {showThreshold && (
          <>
            <Line x1={padL} y1={y(60)} x2={width - padR} y2={y(60)}
              stroke={colors.muted} strokeWidth="1" strokeDasharray="3 4" />
            <SvgText x={width - padR} y={y(60) - 5} fontSize="9"
              fill={colors.muted} textAnchor="end">Moderate from 60</SvgText>
          </>
        )}
        {forecast.length > 0 && (
          <Polygon points={bandPts} fill={colors.saffron} opacity="0.14" />
        )}
        <Polyline points={histPts} fill="none" stroke={colors.teal} strokeWidth="2.5" />
        <Polyline points={fcPts} fill="none" stroke={colors.saffron}
          strokeWidth="2.5" strokeDasharray="6 4" />
        <Circle cx={x(fcStart)} cy={y(history[fcStart])} r="3.5" fill={colors.teal} />
        {forecast.length > 0 && (
          <Circle cx={x(total - 1)} cy={y(fcValues[fcValues.length - 1])}
            r="3.5" fill={colors.saffron} />
        )}
        <SvgText x={padL} y={height - 8} fontSize="10" fill={colors.muted}>30 days ago</SvgText>
        <SvgText x={x(fcStart)} y={height - 8} fontSize="10"
          fill={colors.muted} textAnchor="middle">Today</SvgText>
        <SvgText x={width - padR} y={height - 8} fontSize="10"
          fill={colors.muted} textAnchor="end">+{days} days</SvgText>
      </Svg>
      <View style={styles.legend}>
        <View style={[styles.swatch, { backgroundColor: colors.teal }]} />
        <Text style={styles.legendText}>Observed</Text>
        <View style={[styles.swatch, { backgroundColor: colors.saffron }]} />
        <Text style={styles.legendText}>Forecast</Text>
        <View style={[styles.swatch, { backgroundColor: colors.saffron, opacity: 0.25 }]} />
        <Text style={styles.legendText}>Confidence range</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { color: colors.muted, fontSize: 13 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' },
  swatch: { width: 14, height: 4, borderRadius: 2 },
  legendText: { color: colors.muted, fontSize: 12, marginRight: 8 },
});
