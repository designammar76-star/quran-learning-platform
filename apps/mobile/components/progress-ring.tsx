import Svg, { Circle } from 'react-native-svg';
import { StyleSheet, Text, View } from 'react-native';

type ProgressRingProps = {
  progress: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
};

export function ProgressRing({
  progress,
  size = 66,
  strokeWidth = 6,
  label,
}: ProgressRingProps) {
  const safeProgress = Math.max(0, Math.min(100, progress));
  const center = size / 2;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - safeProgress / 100);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? 'نسبة الإنجاز'}
      accessibilityValue={{ min: 0, max: 100, now: safeProgress }}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke="#DDEFE6"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke="#087C68"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          fill="none"
          rotation={-90}
          originX={center}
          originY={center}
        />
      </Svg>
      <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
        <View style={styles.center}>
          <Text style={styles.value}>{safeProgress}%</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  value: { color: '#173A32', fontSize: 14, fontWeight: '900' },
});
