import { useState } from 'react';
import { ScrollView, Text, View, Pressable } from 'react-native';
import Svg, { Polyline, Circle, Line } from 'react-native-svg';
import { series } from '@/domain/history';
import type { WeightUnit } from '@/domain/types';
import { ui, Action } from './Controls';
import { colors, touchTargets } from '@/theme/tokens';

const labels = { e1rm: 'E1RM', weight: 'Load', reps: 'Reps' };
export function ProgressChart({
  points,
  unit,
  bodyweight,
}: {
  points: ReturnType<typeof series>;
  unit: WeightUnit;
  bodyweight: boolean;
}) {
  const [metric, select] = useState<keyof typeof labels>(
    bodyweight ? 'reps' : 'e1rm'
  );
  const [id, inspect] = useState('');
  const [containerWidth, setContainerWidth] = useState(280);
  const selected =
    points.find((p) => p.session.id === id) ?? points[points.length - 1];
  const values = points.map((p) => p[metric]);
  const max = Math.max(...values),
    min = Math.min(...values);
  const suffix = metric === 'reps' ? 'reps' : unit;
  const step = touchTargets.minimum;
  const width = Math.max(containerWidth, step * points.length);
  const coords = values.map((v, i) => ({
    x:
      points.length === 1
        ? width / 2
        : step / 2 + ((width - step) * i) / (points.length - 1),
    y: max === min ? 80 : 24 + (112 * (max - v)) / (max - min),
  }));
  return (
    <>
      <View style={ui.line}>
        {(Object.keys(labels) as (keyof typeof labels)[])
          .filter((k) => !bodyweight || k === 'reps')
          .map((k) => (
            <Action
              key={k}
              label={labels[k]}
              primary={metric === k}
              onPress={() => select(k)}
            />
          ))}
      </View>
      <Text style={[ui.label, { color: colors.prGold }]}>
        All-time best · {max} {suffix}
      </Text>
      <View
        onLayout={(event) => {
          const measured = Math.floor(event.nativeEvent.layout.width);
          if (measured > 0 && measured !== containerWidth) {
            setContainerWidth(measured);
          }
        }}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
          <Svg width={width} height={160}>
            {[24, 80, 136].map((y) => (
              <Line
                key={y}
                x1={0}
                x2={width}
                y1={y}
                y2={y}
                stroke={colors.borderStrong}
              />
            ))}
            <Polyline
              points={coords.map(({ x, y }) => x + ',' + y).join(' ')}
              stroke={colors.crimsonPrimary}
              strokeWidth={3}
              fill="none"
            />
            {coords.map(({ x, y }, i) => (
              <Circle
                key={i}
                cx={x}
                cy={y}
                r={points[i] === selected ? 7 : 5}
                fill={
                  points[i] === selected ? colors.prGold : colors.inkPrimary
                }
              />
            ))}
          </Svg>
          {coords.map(({ x, y }, i) => (
            <Pressable
              accessibilityRole="button"
              key={i}
              accessibilityLabel={'Inspect ' + labels[metric] + ' ' + (i + 1)}
              onPress={() => inspect(points[i].session.id)}
              style={{
                position: 'absolute',
                left: x - step / 2,
                top: y - step / 2,
                width: step,
                height: step,
              }}
            />
          ))}
          </View>
        </ScrollView>
      </View>
      <Text accessibilityLiveRegion="polite" style={ui.body}>
        {new Date(selected.session.startedAt).toLocaleDateString()} ·{' '}
        {labels[metric]} {selected[metric]} {suffix}
      </Text>
    </>
  );
}
