import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors, statusColors } from '../../../theme/colors';
import { fonts, textStyles } from '../../../theme/typography';
import { formatStudyTime } from '../../studySessions/utils/studyTime';
import type { ClassTime } from '../utils/analyticsPeriods';

const SIZE = 100;
const STROKE = 20;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * "Time spent by class" from the Figma "Analytics Overview" (#29): a ring
 * split by class in each class's color, with the total in the middle.
 */
export function TimeByClassCard({ classes }: { classes: ClassTime[] | null }) {
  const totalSeconds = (classes ?? []).reduce((total, entry) => total + entry.seconds, 0);
  const totalText = classes === null ? '–' : formatStudyTime(totalSeconds);

  // Each class's arc starts where the one before it ended, from the top.
  let offset = 0;
  const arcs =
    totalSeconds > 0
      ? (classes ?? []).map((entry) => {
          const length = (entry.seconds / totalSeconds) * CIRCUMFERENCE;
          const arc = { key: entry.key, color: entry.color, length, offset };
          offset += length;
          return arc;
        })
      : [];

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        Time Spent Per Class
      </Text>

      <View style={styles.body}>
        <View
          accessible
          accessibilityLabel={`${totalText} total`}
          style={styles.chart}
        >
          <Svg width={SIZE} height={SIZE}>
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              stroke={statusColors.progressTrack}
              strokeWidth={STROKE}
              fill="none"
            />
            {arcs.map((arc) => (
              <Circle
                key={arc.key}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                stroke={arc.color}
                strokeWidth={STROKE}
                strokeDasharray={`${arc.length} ${CIRCUMFERENCE}`}
                strokeDashoffset={-arc.offset}
                fill="none"
                transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
              />
            ))}
          </Svg>
          <View style={styles.center} pointerEvents="none">
            <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
              {totalText}
            </Text>
            <Text style={styles.totalLabel}>total</Text>
          </View>
        </View>

        <View style={styles.legend}>
          {classes !== null && classes.length === 0 && (
            <Text style={styles.empty}>Study time you record in a focus session shows up here.</Text>
          )}
          {(classes ?? []).map((entry) => (
            <View
              key={entry.key}
              accessible
              accessibilityLabel={`${entry.label}, ${formatStudyTime(entry.seconds)}`}
              style={styles.legendRow}
            >
              <View style={[styles.dot, { backgroundColor: entry.color }]} />
              <Text style={styles.className} numberOfLines={1}>
                {entry.label}
              </Text>
              <Text style={styles.classTime}>{formatStudyTime(entry.seconds)}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    gap: 20,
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
    alignItems: 'center',
    gap: 24,
  },
  chart: {
    width: SIZE,
    height: SIZE,
  },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: STROKE + 2,
  },
  total: {
    fontFamily: fonts.heading.bold,
    fontSize: 12,
    color: colors.deepOlive,
  },
  totalLabel: {
    fontFamily: fonts.body.regular,
    fontSize: 9,
    color: colors.mutedGrayGreen,
  },
  legend: {
    flex: 1,
    gap: 14,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  className: {
    flex: 1,
    fontFamily: fonts.body.regular,
    fontSize: 14,
    color: colors.deepOlive,
  },
  classTime: {
    fontFamily: fonts.body.regular,
    fontSize: 14,
    color: colors.mutedGrayGreen,
  },
  empty: {
    fontFamily: fonts.body.regular,
    fontSize: 13,
    color: colors.mutedGrayGreen,
  },
});
