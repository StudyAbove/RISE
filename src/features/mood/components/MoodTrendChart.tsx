import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, G, Line, Polyline } from 'react-native-svg';

import {
  MOOD_LEVELS,
  MOOD_LINES,
  MOOD_LINE_KEYS,
  getChartHeight,
  getMoodLevel,
  type MoodTrendPoint,
} from '../utils/moodTrends';
import {
  COMPACT_PLOT_HEIGHT,
  DOT_RADIUS,
  PLOT_HEIGHT,
  PLOT_INSET,
  PLOT_PADDING,
  X_LABEL_WIDTH,
  chartColors,
  styles,
} from './MoodTrendChart.styles';

// More labels than this crowd each other, so the rest are skipped.
const MAX_X_LABELS = 7;

interface MoodTrendChartProps {
  points: MoodTrendPoint[];
  /** How many check-ins the points come from. */
  checkInCount: number;
  /** The range in words, e.g. "this week", for VoiceOver. */
  period: string;
  /**
   * The small version on the Analytics overview: no levels, legend or grid,
   * a shorter chart, and one letter per day.
   */
  compact?: boolean;
}

/** What VoiceOver reads instead of the drawing. */
export function describeMoodTrend(points: MoodTrendPoint[], checkInCount: number, period: string) {
  const lines = MOOD_LINE_KEYS.flatMap((line) => {
    const scores = points.flatMap((point) => {
      const score = point[line];
      return score === null ? [] : [score];
    });
    if (scores.length === 0) return [];

    const average = scores.reduce((sum, score) => sum + score, 0) / scores.length;
    return [`${MOOD_LINES[line].label.toLowerCase()} mostly ${getMoodLevel(average)}`];
  });

  if (lines.length === 0) {
    return `Mood trend: no check-ins ${period}.`;
  }

  const checkIns = checkInCount === 1 ? '1 check-in' : `${checkInCount} check-ins`;
  const summary = lines.join(', ');

  return `Mood trend ${period}: ${summary.charAt(0).toUpperCase()}${summary.slice(1)}, from ${checkIns}.`;
}

/**
 * The "Mood trends" line chart (#52): academic readiness and emotional strain
 * for each day, week or month, on a Low / Mid / High scale. Points without
 * those moods are left out and each line joins the ones on either side.
 */
export function MoodTrendChart({ points, checkInCount, period, compact = false }: MoodTrendChartProps) {
  const [width, setWidth] = useState(0);
  const plotHeight = compact ? COMPACT_PLOT_HEIGHT : PLOT_HEIGHT;
  const drawingHeight = plotHeight + PLOT_PADDING * 2;

  /** How far down a score sits in the drawing. */
  const toY = (score: number) => PLOT_PADDING + (1 - getChartHeight(score)) * plotHeight;

  const xFor = (index: number) =>
    points.length === 1
      ? width / 2
      : PLOT_INSET + (index * (width - PLOT_INSET * 2)) / (points.length - 1);

  const lines = MOOD_LINE_KEYS.map((line) => ({
    line,
    color: chartColors[line],
    dots: points.flatMap((point, index) => {
      const score = point[line];
      return score === null ? [] : [{ x: xFor(index), y: toY(score), key: index }];
    }),
  }));
  const isEmpty = lines.every(({ dots }) => dots.length === 0);
  const labelStep = Math.ceil(points.length / MAX_X_LABELS);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={describeMoodTrend(points, checkInCount, period)}
    >
      {!compact && (
        <View style={styles.legend}>
          {MOOD_LINE_KEYS.map((line) => (
            <View key={line} style={styles.legendItem}>
              <View style={[styles.legendSwatch, { backgroundColor: chartColors[line] }]} />
              <Text style={styles.legendLabel}>{MOOD_LINES[line].label}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.row}>
        {!compact && (
          <View style={[styles.yAxis, { height: drawingHeight }]}>
            {MOOD_LEVELS.map(({ label, score }) => (
              // Centered on its line.
              <Text key={label} style={[styles.yLabel, { top: toY(score) - 6 }]}>
                {label}
              </Text>
            ))}
          </View>
        )}

        <View
          testID="mood-trend-plot"
          style={styles.plot}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        >
          <Svg width={width} height={drawingHeight}>
            {!compact &&
              MOOD_LEVELS.map(({ label, score }) => (
                <Line
                  key={label}
                  x1={0}
                  x2={width}
                  y1={toY(score)}
                  y2={toY(score)}
                  stroke={chartColors.grid}
                  strokeWidth={1}
                />
              ))}
            {width > 0 &&
              lines.map(({ line, color, dots }) => (
                <G key={line}>
                  {dots.length > 1 && (
                    <Polyline
                      points={dots.map(({ x, y }) => `${x},${y}`).join(' ')}
                      fill="none"
                      stroke={color}
                      strokeWidth={2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  )}
                  {dots.map(({ x, y, key }) => (
                    <Circle key={key} cx={x} cy={y} r={DOT_RADIUS} fill={color} />
                  ))}
                </G>
              ))}
          </Svg>

          <View style={styles.xAxis}>
            {width > 0 &&
              points.map(({ label }, index) =>
                index % labelStep === 0 ? (
                  <Text
                    key={label}
                    numberOfLines={1}
                    style={[styles.xLabel, { left: xFor(index) - X_LABEL_WIDTH / 2 }]}
                  >
                    {compact ? label.charAt(0) : label}
                  </Text>
                ) : null,
              )}
          </View>

          {isEmpty && (
            <View style={[styles.empty, { height: drawingHeight }]}>
              <Text style={styles.emptyText}>Check in on Home to see your mood here.</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
