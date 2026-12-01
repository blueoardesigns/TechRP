import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { colors } from '../lib/theme';

const PEAKS = [18, 34, 52, 40, 56, 30, 20];
const MIN = 6;

/**
 * Seven-bar voice waveform. `active` animates the bars (the persona is speaking);
 * `idle` shows flat grey bars (connected, silent); neither shows dim placeholders.
 * Heights are a loop, not real volume — the Vapi RN SDK's volume events aren't wired.
 */
export default function VoiceWave({ active, idle }: { active: boolean; idle: boolean }) {
  const values = useRef(PEAKS.map(() => new Animated.Value(MIN))).current;

  useEffect(() => {
    if (!active) {
      values.forEach(v => Animated.timing(v, { toValue: MIN, duration: 200, useNativeDriver: false }).start());
      return;
    }
    const loops = values.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 110),
          Animated.timing(v, { toValue: PEAKS[i], duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
          Animated.timing(v, { toValue: MIN, duration: 450, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
        ]),
      ),
    );
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [active, values]);

  const color = active ? colors.accent : idle ? colors.textDim : colors.surfaceHigh;

  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {values.map((v, i) => (
        <Animated.View key={i} style={[styles.bar, { height: v, backgroundColor: color }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: 60, flexDirection: 'row', alignItems: 'center', gap: 6 },
  bar: { width: 6, borderRadius: 3 },
});
