import React from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline, Text as SvgText } from 'react-native-svg';
import { card, colors, sectionSub, sectionTitle } from '../theme';

// WQI line chart on a glass card: last 30 days observed (aqua-green,
// with a soft area fill) + forecast (deep blue, dashed) inside a shaded
// confidence band from the API's wqi_ci_low / wqi_ci_high fields.
export default function ForecastChart({ history = [], forecast = [], days = 7 }) {
  const { width: windowWidth } = useWindowDimensions();
  // Screen padding (16 x2) + card padding (18 x2).
  const width = Math.max(230, Math.min(windowWidth - 68, 560));
  const height = 214;
  const padL = 34; const padR = 12; const padT = 16; const padB = 28;

  const cleanHistory = (history || []).filter((v) => v != null && !Number.isNaN(Number(v)));
  const fcValues = (forecast || []).map((f) => f.wqi).filter((v) => v != null);
  const band = (forecast || [])
    .flatMap((f) => [f.wqi_ci_low, f.wqi_ci_high])
    .filter((v) => v != null);
  const all = [...cleanHistory, ...fcValues, ...band];

  if (all.length < 2 || cleanHistory.length === 0) {
    return (
      <View style={card}>
        <Text style={sectionTitle}>Water Quality Index trend</Text>
        <Text style={styles.empty}>Not enough data to draw the chart yet.</Text>
      </View>
    );
  }

  // Keep the axis honest: pad a little, clamp to the 0-100 WQI scale.
  let min = Math.max(0, Math.floor((Math.min(...all) - 4) / 10) * 10);
  let max = Math.min(100, Math.ceil((Math.max(...all) + 4) / 10) * 10);
  if (max - min < 10) { min = Math.max(0, min - 5); max = Math.min(100, max + 5); }

  const total = cleanHistory.length + forecast.length;
  const x = (i) => padL + (i * (width - padL - padR)) / Math.max(1, total - 1);
  const y = (v) => padT + ((max - v) * (height - padT - padB)) / (max - min);
  const baseline = height - padB;

  const histPts = cleanHistory.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const areaPts = `${x(0)},${baseline} ${histPts} ${x(cleanHistory.length - 1)},${baseline}`;
  const fcStart = cleanHistory.length - 1;
  const fcPts = [
    `${x(fcStart)},${y(cleanHistory[fcStart])}`,
    ...forecast.map((f, i) => `${x(cleanHistory.length + i)},${y(f.wqi)}`),
  ].join(' ');

  // Confidence band polygon: upper edge forward, lower edge back.
  const upper = forecast.map((f, i) => `${x(cleanHistory.length + i)},${y(f.wqi_ci_high ?? f.wqi)}`);
  const lower = forecast
    .map((f, i) => `${x(cleanHistory.length + i)},${y(f.wqi_ci_low ?? f.wqi)}`)
    .reverse();
  const bandPts = [...upper, ...lower].join(' ');

  const gridValues = [...new Set([min, Math.round((min + max) / 2), max])];
  const showThreshold = min < 60 && max > 60;
  const lastForecast = forecast[forecast.length - 1];

  return (
    <View style={card}>
      <Text style={sectionTitle}>Water Quality Index trend</Text>
      <Text style={sectionSub}>Observed last 30 days and {days}-day forecast</Text>
      <Svg width={width} height={height}>
        {gridValues.map((v) => (
          <React.Fragment key={v}>
            <Line
              x1={padL} y1={y(v)} x2={width - padR} y2={y(v)}
              stroke={colors.border} strokeWidth="1"
            />
            <SvgText
              x={padL - 6} y={y(v) + 4} fontSize="10"
              fill={colors.muted} textAnchor="end"
            >
              {v}
            </SvgText>
          </React.Fragment>
        ))}
        {showThreshold && (
          <>
            <Line
              x1={padL} y1={y(60)} x2={width - padR} y2={y(60)}
              stroke={colors.faint} strokeWidth="1" strokeDasharray="3 4"
            />
            <SvgText
              x={width - padR} y={y(60) - 5} fontSize="9"
              fill={colors.muted} textAnchor="end"
            >
              Moderate from 60
            </SvgText>
          </>
        )}
        <Polygon points={areaPts} fill={colors.aqua} opacity="0.13" />
        {forecast.length > 0 && (
          <Polygon points={bandPts} fill={colors.blueDeep} opacity="0.15" />
        )}
        <Polyline
          points={histPts} fill="none" stroke={colors.aqua}
          strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round"
        />
        {forecast.length > 0 && (
          <Polyline
            points={fcPts} fill="none" stroke={colors.blueDeep}
            strokeWidth="2.6" strokeDasharray="6 4"
            strokeLinejoin="round" strokeLinecap="round"
          />
        )}
        <Circle cx={x(fcStart)} cy={y(cleanHistory[fcStart])} r="4" fill={colors.aqua} stroke="#fff" strokeWidth="1.6" />
        {lastForecast && (
          <Circle
            cx={x(total - 1)} cy={y(lastForecast.wqi)} r="4"
            fill={colors.blueDeep} stroke="#fff" strokeWidth="1.6"
          />
        )}
        <SvgText x={padL} y={height - 8} fontSize="10" fill={colors.muted}>30 days ago</SvgText>
        <SvgText x={x(fcStart)} y={height - 8} fontSize="10" fill={colors.muted} textAnchor="middle">
          Today
        </SvgText>
        <SvgText x={width - padR} y={height - 8} fontSize="10" fill={colors.muted} textAnchor="end">
          {`+${days} days`}
        </SvgText>
      </Svg>
      <View style={styles.legend}>
        <View style={[styles.swatch, { backgroundColor: colors.aqua }]} />
        <Text style={styles.legendText}>Observed</Text>
        <View style={[styles.swatch, { backgroundColor: colors.blueDeep }]} />
        <Text style={styles.legendText}>Forecast</Text>
        <View style={[styles.swatch, { backgroundColor: colors.blueDeep, opacity: 0.28 }]} />
        <Text style={styles.legendText}>Confidence range</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { color: colors.muted, fontSize: 13, marginTop: 6 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, flexWrap: 'wrap' },
  swatch: { width: 15, height: 4, borderRadius: 2 },
  legendText: { color: colors.muted, fontSize: 12, marginRight: 9 },
});
