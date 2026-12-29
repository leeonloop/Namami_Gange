import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle, Defs, LinearGradient, Path, Rect, Stop,
} from 'react-native-svg';
import { colors } from '../theme';

// Full-screen water backdrop. expo-linear-gradient is not installed, so
// the gradient is drawn with react-native-svg (already a dependency):
// a diagonal deep-navy -> teal -> aqua wash, soft light pools, rising
// bubbles and layered wave silhouettes along the bottom edge. Glass
// cards float over this; nothing here intercepts touches.
export default function WaterBackground() {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.deep }]} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="water" x1="0" y1="0" x2="0.7" y2="1">
            <Stop offset="0" stopColor="#032e42" />
            <Stop offset="0.38" stopColor="#065a6e" />
            <Stop offset="0.72" stopColor="#087f8c" />
            <Stop offset="1" stopColor="#0d9b8a" />
          </LinearGradient>
          <LinearGradient id="sheen" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#ffffff" stopOpacity="0" />
            <Stop offset="0.5" stopColor="#bff3ec" stopOpacity="0.20" />
            <Stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </LinearGradient>
        </Defs>

        <Rect x="0" y="0" width="400" height="800" fill="url(#water)" />
        {/* Diagonal light sheen, like sun through the surface */}
        <Path d="M-40 800 L190 0 L300 0 L90 800 Z" fill="url(#sheen)" />
        <Path d="M120 800 L330 0 L385 0 L190 800 Z" fill="url(#sheen)" opacity="0.6" />

        {/* Soft light pools */}
        <Circle cx="56" cy="120" r="130" fill="#2dd4bf" opacity="0.10" />
        <Circle cx="368" cy="300" r="150" fill="#38bdf8" opacity="0.10" />
        <Circle cx="70" cy="560" r="120" fill="#2dd4bf" opacity="0.08" />

        {/* Rising bubbles */}
        {[
          [42, 640, 5], [78, 520, 3], [330, 600, 6], [358, 470, 3.5],
          [300, 180, 4], [36, 300, 3], [150, 700, 4], [250, 90, 3],
          [368, 720, 4.5], [110, 180, 2.5],
        ].map(([cx, cy, r], i) => (
          <Circle
            key={i} cx={cx} cy={cy} r={r}
            fill="none" stroke="#d9fbf4" strokeWidth="1" opacity="0.35"
          />
        ))}

        {/* Layered waves along the bottom */}
        <Path
          d="M0 700 C70 668 130 724 200 696 C270 668 330 720 400 692 L400 800 L0 800 Z"
          fill="#ffffff" opacity="0.07"
        />
        <Path
          d="M0 736 C80 706 140 756 215 730 C285 706 340 752 400 728 L400 800 L0 800 Z"
          fill="#ffffff" opacity="0.10"
        />
        <Path
          d="M0 768 C90 742 160 786 235 764 C305 744 350 782 400 762 L400 800 L0 800 Z"
          fill="#032e42" opacity="0.18"
        />
        {/* Fine wave lines near the top, under the header */}
        <Path
          d="M0 96 C60 80 120 108 200 92 C280 76 340 106 400 90"
          fill="none" stroke="#a7f3ea" strokeWidth="1.4" opacity="0.28"
        />
        <Path
          d="M0 116 C60 100 120 128 200 112 C280 96 340 126 400 110"
          fill="none" stroke="#a7f3ea" strokeWidth="1.2" opacity="0.16"
        />
      </Svg>
    </View>
  );
}
