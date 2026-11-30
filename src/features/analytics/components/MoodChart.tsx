import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { MOODS } from '../../../repositories/moodCheckInsRepository';
import { analyticsColors, colors } from '../../../theme/colors';
import { fonts, textStyles } from '../../../theme/typography';
import { nearestMood, type MoodPoint } from '../utils/moodTrends';

export const MOOD_LABELS = { low: 'Low', neutral: 'Neutral', good: 'Good', fantastic: 'Fantastic' } as const;

const DOT_RADIUS = 4;
const AXIS_LINE_HEIGHT = 14;

/** Read aloud for the chart, e.g. "Monday: Low, Tuesday: no check-in". */
export function describeMoodPoints(points: MoodPoint[] | null): string {
  if (!(points ?? []).some((point) => point.value !== null)) return 'No check-ins yet';

  return (points ?? [])
    .map((point) =>
      `${point.name}: ${point.value === null ? 'no check-in' : MOOD_LABELS[nearestMood(point.value)]}`,
    )
    .join(', ');
}

/**
 * The Mood trends line, from Low to Fantastic (#29). Small and bare on the
 * overview; large on Moods & Breaks, with the mood levels, guide lines and
 * full day names.
 */
export function MoodChart({
  points,
  size = 'small',
}: {
  points: MoodPoint[] | null;
  size?: 'small' | 'large';
}) {
  const [width, setWidth] = useState(0);
  const large = size === 'large';
  const height = large ? 180 : 72;
  const hasCheckIns = (points ?? []).some((point) => point.value !== null);

  // Points sit in the middle of equal columns, so they line up with the labels.
  const columnWidth = points && points.length > 0 ? width / points.length : 0;
  const x = (index: number) => columnWidth * (index + 0.5);
  const y = (value: number) =>
    DOT_RADIUS + (1 - value / (MOODS.length - 1)) * (height - DOT_RADIUS * 2);

  const plotted = (points ?? [])
    .map((point, index) => ({ ...point, index }))
    .filter((point): point is MoodPoint & { index: number; value: number } => point.value !== null);

  return (
    <View accessible accessibilityLabel={`Mood Trends. ${describeMoodPoints(points)}`} style={styles.body}>
      {large && (
        <View
          style={[
            styles.yAxis,
            {
              height: height - DOT_RADIUS * 2 + AXIS_LINE_HEIGHT,
              marginTop: DOT_RADIUS - AXIS_LINE_HEIGHT / 2,
            },
          ]}
        >
          {[...MOODS].reverse().map((mood) => (
            <Text key={mood} style={styles.axisLabel}>
              {MOOD_LABELS[mood]}
            </Text>
          ))}
        </View>
      )}

      <View style={[styles.plot, large && styles.largePlot]}>
        <View style={{ height }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {width > 0 && (
            <Svg width={width} height={height}>
              {large &&
                MOODS.map((_, value) => (
                  <Line
                    key={value}
                    x1={0}
                    x2={width}
                    y1={y(value)}
                    y2={y(value)}
                    stroke={analyticsColors.gridLine}
                    strokeWidth={1}
                  />
                ))}
              {plotted.length > 1 && (
                <Polyline
                  points={plotted.map((point) => `${x(point.index)},${y(point.value)}`).join(' ')}
                  fill="none"
                  stroke={analyticsColors.moodLine}
                  strokeWidth={large ? 3 : 2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
              {plotted.map((point) => (
                <Circle
                  key={point.index}
                  cx={x(point.index)}
                  cy={y(point.value)}
                  r={large ? DOT_RADIUS + 1 : DOT_RADIUS}
                  fill={analyticsColors.moodDot}
                />
              ))}
            </Svg>
          )}
          {points !== null && !hasCheckIns && (
            <View style={styles.emptyOverlay}>
              <Text style={styles.empty}>Your mood check-ins show up here.</Text>
            </View>
          )}
        </View>

        <View style={styles.xAxis}>
          {(points ?? []).map((point, index) => (
            <Text key={index} style={styles.xLabel} numberOfLines={1}>
              {large ? point.label : point.shortLabel}
            </Text>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    flexDirection: 'row',
    gap: 8,
  },
  // Each label is centered on its line in the chart.
  yAxis: {
    justifyContent: 'space-between',
  },
  axisLabel: {
    ...textStyles.caption,
    lineHeight: AXIS_LINE_HEIGHT,
    color: colors.mutedGrayGreen,
  },
  plot: {
    flex: 1,
    gap: 8,
  },
  largePlot: {
    marginLeft: 12,
    gap: 12,
  },
  emptyOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: colors.softWhite,
    fontFamily: fonts.body.regular,
    fontSize: 12,
    color: colors.mutedGrayGreen,
  },
  xAxis: {
    flexDirection: 'row',
  },
  xLabel: {
    flex: 1,
    textAlign: 'center',
    ...textStyles.caption,
    color: colors.mutedGrayGreen,
  },
});
