import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { MOODS } from '../../../repositories/moodCheckInsRepository';
import { colors } from '../../../theme/colors';
import { fonts, textStyles } from '../../../theme/typography';
import { nearestMood, type MoodPoint } from '../utils/moodTrends';

const MOOD_LABELS = { low: 'Low', neutral: 'Neutral', high: 'High' } as const;

const CHART_HEIGHT = 72;
// Room so dots on the top and bottom lines aren't cut off.
const DOT_RADIUS = 4;
const AXIS_LINE_HEIGHT = 14;

/**
 * "Mood trends" from the Figma "Analytics Overview" (#29): how the student
 * felt, from Low to High, averaged for each day, week or month.
 */
export function MoodTrendsCard({ points }: { points: MoodPoint[] | null }) {
  const [width, setWidth] = useState(0);
  const hasCheckIns = (points ?? []).some((point) => point.value !== null);

  // Points sit in the middle of equal columns, so they line up with the labels.
  const columnWidth = points && points.length > 0 ? width / points.length : 0;
  const x = (index: number) => columnWidth * (index + 0.5);
  const y = (value: number) =>
    DOT_RADIUS + (1 - value / (MOODS.length - 1)) * (CHART_HEIGHT - DOT_RADIUS * 2);

  const plotted = (points ?? [])
    .map((point, index) => ({ ...point, index }))
    .filter((point): point is MoodPoint & { index: number; value: number } => point.value !== null);

  const description = hasCheckIns
    ? (points ?? [])
        .map((point) =>
          `${point.name}: ${point.value === null ? 'no check-in' : MOOD_LABELS[nearestMood(point.value)]}`,
        )
        .join(', ')
    : 'No check-ins yet';

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        Mood trends
      </Text>

      <View accessible accessibilityLabel={`Mood trends. ${description}`} style={styles.body}>
        <View style={styles.yAxis}>
          {[...MOODS].reverse().map((mood) => (
            <Text key={mood} style={styles.axisLabel}>
              {MOOD_LABELS[mood]}
            </Text>
          ))}
        </View>

        <View style={styles.plot}>
          <View
            style={styles.chart}
            onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          >
            {width > 0 && (
              <Svg width={width} height={CHART_HEIGHT}>
                {MOODS.map((_, value) => (
                  <Line
                    key={value}
                    x1={0}
                    x2={width}
                    y1={y(value)}
                    y2={y(value)}
                    stroke={colors.mistGreen}
                    strokeWidth={1}
                    strokeDasharray="3 4"
                  />
                ))}
                {plotted.length > 1 && (
                  <Polyline
                    points={plotted.map((point) => `${x(point.index)},${y(point.value)}`).join(' ')}
                    fill="none"
                    stroke={colors.eucalyptus}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                {plotted.map((point) => (
                  <Circle
                    key={point.index}
                    cx={x(point.index)}
                    cy={y(point.value)}
                    r={DOT_RADIUS}
                    fill={colors.eucalyptus}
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
                {point.label}
              </Text>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    gap: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  title: {
    ...textStyles.sectionTitle,
    color: colors.deepOlive,
  },
  body: {
    flexDirection: 'row',
    gap: 8,
  },
  // Each label is centered on its line in the chart.
  yAxis: {
    height: CHART_HEIGHT - DOT_RADIUS * 2 + AXIS_LINE_HEIGHT,
    marginTop: DOT_RADIUS - AXIS_LINE_HEIGHT / 2,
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
  chart: {
    height: CHART_HEIGHT,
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
