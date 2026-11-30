import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, statusColors } from '../../../theme/colors';
import { fonts, textStyles } from '../../../theme/typography';
import { formatStudyTime } from '../../studySessions/utils/studyTime';
import type { Change } from '../utils/analyticsPeriods';
import { BREAK_KIND_LABELS, BREAK_KINDS, type BreakTypeTime } from '../utils/breakSummary';
import { BreakKindIcon } from './BreakIcons';

/** "+12%" big, with "from last week" under it, as in the Figma. */
function splitChange(change: Change) {
  const match = change.text.match(/^(\S+) (from .+)$/);
  return match ? { amount: match[1], rest: match[2] } : { amount: change.text, rest: '' };
}

/**
 * "Break Types" from the Figma "Moods & Breaks" screen (#29): time spent on
 * each kind of break, from the breaks saved in the database, with bars
 * relative to the most. Every kind is always listed with its picture, even
 * before the times load or when they can't.
 */
export function BreakTypesCard({
  types,
  change,
}: {
  types: BreakTypeTime[] | null;
  /** Total break time compared with the period before; left out for Total. */
  change: Change | null;
}) {
  const rows: (Omit<BreakTypeTime, 'seconds'> & { seconds: number | null })[] =
    types ?? BREAK_KINDS.map((breakType) => ({ breakType, label: BREAK_KIND_LABELS[breakType], seconds: null }));
  const most = Math.max(0, ...rows.map((type) => type.seconds ?? 0));
  const { amount, rest } = change ? splitChange(change) : { amount: '', rest: '' };
  const changeColor = change?.direction === 'up' ? statusColors.positiveGreen : colors.mutedGrayGreen;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Break Types
        </Text>
        {types !== null && change && (
          <View accessible accessibilityLabel={change.text} style={styles.change}>
            <View style={styles.changeAmountRow}>
              {change.direction !== 'same' && (
                // "arrow-up" / "arrow-down" from Untitled UI Icons (MIT License).
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
                  <Path
                    d={change.direction === 'up' ? 'M12 19V5M12 5L5 12M12 5L19 12' : 'M12 5V19M12 19L19 12M12 19L5 12'}
                    stroke={changeColor}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              )}
              <Text style={[styles.changeAmount, { color: changeColor }]}>{amount}</Text>
            </View>
            {rest !== '' && <Text style={styles.changeRest}>{rest}</Text>}
          </View>
        )}
      </View>

      {rows.map((type) => (
        <View
          key={type.breakType}
          accessible
          accessibilityLabel={`${type.label}, ${type.seconds === null ? 'not available' : formatStudyTime(type.seconds)}`}
          style={styles.row}
        >
          <View style={styles.iconCircle}>
            <BreakKindIcon breakType={type.breakType} />
          </View>
          <Text style={styles.name} numberOfLines={1}>
            {type.label}
          </Text>
          <View style={styles.track}>
            {type.seconds !== null && type.seconds > 0 && (
              <View style={[styles.fill, { width: `${(type.seconds / most) * 100}%` }]} />
            )}
          </View>
          <Text style={styles.time}>{type.seconds === null ? '–' : formatStudyTime(type.seconds)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 18,
    gap: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  title: {
    ...textStyles.sectionTitle,
    color: colors.deepOlive,
  },
  change: {
    alignItems: 'flex-end',
  },
  changeAmountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  changeAmount: {
    fontFamily: fonts.body.semiBold,
    fontSize: 18,
  },
  changeRest: {
    fontFamily: fonts.body.regular,
    fontSize: 12,
    color: colors.deepOlive,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.mistGreen,
  },
  name: {
    flex: 1,
    fontFamily: fonts.body.regular,
    fontSize: 14,
    color: colors.deepOlive,
  },
  track: {
    width: 90,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: statusColors.progressTrack,
  },
  fill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: colors.softSage,
  },
  time: {
    minWidth: 40,
    textAlign: 'right',
    fontFamily: fonts.body.regular,
    fontSize: 13,
    color: colors.deepOlive,
  },
});
