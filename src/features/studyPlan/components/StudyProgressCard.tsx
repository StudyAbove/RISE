import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colors, homeColors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';
import type { StudyProgress } from '../utils/studyProgress';

// Ring colors follow the Study page mockup, with In Progress in a deeper gold
// than the mockup's pale yellow so it stays distinct from the green and the
// empty track for colorblind students. Need to Start is the light track: the
// part of the ring with nothing done yet.
const SEGMENT_COLORS = {
  completed: colors.eucalyptus,
  inProgress: homeColors.helpGold,
  needToStart: colors.mistGreen,
} as const;

// Leaves about 92px inside the ring, room for "Overall Progress".
const SIZE = 116;
const STROKE = 12;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// A thin white gap between segments, so they read as separate pieces.
const GAP = 2;

type Segment = { key: keyof typeof SEGMENT_COLORS; count: number };

/** The donut: completed, then in progress, then need to start, clockwise from the top. */
function ProgressRing({ progress }: { progress: StudyProgress }) {
  const segments: Segment[] = [
    { key: 'completed', count: progress.completed },
    { key: 'inProgress', count: progress.inProgress },
    { key: 'needToStart', count: progress.needToStart },
  ];
  const shown = segments.filter((s) => s.count > 0);
  const gap = shown.length > 1 ? GAP : 0;

  let offset = 0;

  return (
    <Svg width={SIZE} height={SIZE} accessible={false}>
      {/* Start at 12 o'clock and go clockwise. */}
      {shown.map((segment) => {
        const length = (segment.count / progress.total) * CIRCUMFERENCE;
        const arc = (
          <Circle
            key={segment.key}
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke={SEGMENT_COLORS[segment.key]}
            strokeWidth={STROKE}
            strokeDasharray={`${Math.max(length - gap, 0)} ${CIRCUMFERENCE}`}
            strokeDashoffset={-offset}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        );

        offset += length;
        return arc;
      })}
    </Svg>
  );
}

function LegendRow({
  label,
  count,
  color,
}: {
  label: string;
  count: number;
  color: string;
}) {
  return (
    <View style={styles.legendRow}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendLabel}>{label}</Text>
      <Text style={styles.legendCount}>{count}</Text>
    </View>
  );
}

/**
 * Overall progress on work that's due soon (Study page mockup): a donut with
 * the percent in the middle, and how many assignments are completed, in
 * progress, or not started yet.
 */
export function StudyProgressCard({ progress }: { progress: StudyProgress }) {
  return (
    <View
      accessible
      accessibilityLabel={`Overall progress on work due soon, ${progress.overallPercent}%. ${progress.completed} completed, ${progress.inProgress} in progress, ${progress.needToStart} need to start.`}
      style={styles.card}
    >
      <View style={styles.ringWrap}>
        <ProgressRing progress={progress} />

        <View style={styles.ringCenter} pointerEvents="none">
          <Text style={styles.percent}>{progress.overallPercent}%</Text>
          <Text style={styles.percentLabel}>Overall Progress</Text>
        </View>
      </View>

      <View style={styles.legend}>
        <LegendRow label="Completed" count={progress.completed} color={SEGMENT_COLORS.completed} />
        <LegendRow label="In Progress" count={progress.inProgress} color={SEGMENT_COLORS.inProgress} />
        <LegendRow label="Need to Start" count={progress.needToStart} color={SEGMENT_COLORS.needToStart} />
      </View>
    </View>
  );
}

// Sizes from the Study page mockup.
const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  ringWrap: {
    width: SIZE,
    height: SIZE,
  },
  ringCenter: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  percent: {
    fontFamily: fonts.heading.bold,
    fontSize: 24,
    color: colors.deepOlive,
  },
  percentLabel: {
    fontFamily: fonts.body.regular,
    fontSize: 10,
    color: colors.mutedGrayGreen,
  },
  legend: {
    flex: 1,
    gap: 10,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.mistGreen,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    // Keeps the light Need to Start dot visible on white.
    borderWidth: 1,
    borderColor: colors.softSage,
  },
  legendLabel: {
    flex: 1,
    fontFamily: fonts.body.regular,
    fontSize: 13,
    color: colors.deepOlive,
  },
  legendCount: {
    fontFamily: fonts.body.bold,
    fontSize: 13,
    color: colors.deepOlive,
  },
});
