import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { analyticsColors, colors } from '../../../theme/colors';
import { fonts, textStyles } from '../../../theme/typography';
import { MOOD_SCORE_MAX, MOOD_SCORE_MIN, type MoodPoint } from '../utils/moodTrends';

// Down the side of the large chart, evenly spaced from 1 to 5, top first.
const LEVELS = [
  { score: 5, label: 'High' },
  { score: 3, label: 'Neutral' },
  { score: 1, label: 'Low' },
];

const SERIES = [
  {
    key: 'negative',
    line: analyticsColors.moodNegativeLine,
    dot: analyticsColors.moodNegativeDot,
  },
  {
    key: 'positive',
    line: analyticsColors.moodLine,
    dot: analyticsColors.moodDot,
  },
] as const;

function hasValue(point: MoodPoint) {
  return point.negative !== null || point.positive !== null;
}

function describeValue(value: number | null) {
  return value === null ? 'no rating' : `${Math.round(value * 10) / 10} out of 5`;
}

const DOT_RADIUS = 4;
const AXIS_LINE_HEIGHT = 14;

/**
 * Read aloud for the chart, e.g. "Monday: stressed, tired and anxious 2 out
 * of 5, focused and motivated 4 out of 5, Tuesday: no check-in".
 */
export function describeMoodPoints(points: MoodPoint[] | null): string {
  if (!(points ?? []).some(hasValue)) return 'No check-ins yet';

  return (points ?? [])
    .map((point) =>
      hasValue(point)
        ? `${point.name}: stressed, tired and anxious ${describeValue(point.negative)}, ` +
          `focused and motivated ${describeValue(point.positive)}`
        : `${point.name}: no check-in`,
    )
    .join(', ');
}

/**
 * The Mood trends chart (#29): a red line for the average of stressed, tired
 * and anxious and a yellow line for focused and motivated, one dot per day
 * from 1 (Low) to 5 (High). Small and bare on the overview; large on Moods &
 * Breaks, with the levels, guide lines and full day names.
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
  const hasCheckIns = (points ?? []).some(hasValue);

  // Points sit in the middle of equal columns, so they line up with the labels.
  const columnWidth = points && points.length > 0 ? width / points.length : 0;
  const x = (index: number) => columnWidth * (index + 0.5);
  const y = (value: number) =>
    DOT_RADIUS +
    (1 - (value - MOOD_SCORE_MIN) / (MOOD_SCORE_MAX - MOOD_SCORE_MIN)) * (height - DOT_RADIUS * 2);

  const plotted = SERIES.map((series) => ({
    ...series,
    points: (points ?? [])
      .map((point, index) => ({ index, value: point[series.key] }))
      .filter((point): point is { index: number; value: number } => point.value !== null),
  }));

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
          {LEVELS.map((level) => (
            <Text key={level.score} style={styles.axisLabel}>
              {level.label}
            </Text>
          ))}
        </View>
      )}

      <View style={[styles.plot, large && styles.largePlot]}>
        <View style={{ height }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          {width > 0 && (
            <Svg width={width} height={height}>
              {large &&
                LEVELS.map((level) => (
                  <Line
                    key={level.score}
                    x1={0}
                    x2={width}
                    y1={y(level.score)}
                    y2={y(level.score)}
                    stroke={analyticsColors.gridLine}
                    strokeWidth={1}
                  />
                ))}
              {plotted.map(
                (series) =>
                  series.points.length > 1 && (
                    <Polyline
                      key={`${series.key}-line`}
                      points={series.points
                        .map((point) => `${x(point.index)},${y(point.value)}`)
                        .join(' ')}
                      fill="none"
                      stroke={series.line}
                      strokeWidth={large ? 3 : 2.5}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  ),
              )}
              {plotted.flatMap((series) =>
                series.points.map((point) => (
                  <Circle
                    key={`${series.key}-${point.index}`}
                    cx={x(point.index)}
                    cy={y(point.value)}
                    r={large ? DOT_RADIUS + 1 : DOT_RADIUS}
                    fill={series.dot}
                  />
                )),
              )}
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
