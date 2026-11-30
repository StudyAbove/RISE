import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import ChevronRightIcon from '../../../../assets/icons/settings-chevron-right.svg';
import ClockIcon from '../../../../assets/icons/clock.svg';
import FileTextIcon from '../../../../assets/icons/calendar/details/file-text.svg';
import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';
import type { Change } from '../utils/analyticsPeriods';
import { ChangeLine } from './ChangeLine';

type Stat = {
  /** null while loading or when it couldn't load. */
  value: string | null;
  /** Left out for Total, which has nothing to compare with. */
  change: Change | null;
};

function StatHalf({ icon, label, stat }: { icon: ReactNode; label: string; stat: Stat }) {
  return (
    <View style={styles.half}>
      {icon}
      <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
        {stat.value ?? '–'}
      </Text>
      <Text style={styles.label}>{label}</Text>
      {stat.value !== null && stat.change && (
        <View style={styles.change}>
          <ChangeLine change={stat.change} />
        </View>
      )}
    </View>
  );
}

function describe(label: string, { value, change }: Stat) {
  return [`${label}, ${value ?? 'not available'}`, value !== null && change ? change.text : null]
    .filter(Boolean)
    .join(', ');
}

/**
 * Assignments completed and average study time per day, side by side on
 * one card (#29). Tapping it opens the Study Time page.
 */
export function StudyOverviewCard({
  completed,
  studyTime,
  onPress,
}: {
  completed: Stat;
  studyTime: Stat;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${describe('Assignments completed', completed)}. ${describe('Average Study Time', studyTime)}`}
      accessibilityHint="Opens Study Time"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <StatHalf
        icon={<FileTextIcon width={26} height={26} />}
        label={'Assignments\nCompleted'}
        stat={completed}
      />
      <View style={styles.divider} />
      <StatHalf
        icon={<ClockIcon width={26} height={26} />}
        label="Average Study Time"
        stat={studyTime}
      />
      <View style={styles.chevron}>
        <ChevronRightIcon width={22} height={22} />
      </View>
    </Pressable>
  );
}

// Sizes from the Figma "Study Time Card".
const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    minHeight: 124,
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  pressed: {
    opacity: 0.7,
  },
  half: {
    flex: 1,
    gap: 4,
  },
  divider: {
    width: 1,
    backgroundColor: colors.mistGreen,
  },
  value: {
    marginTop: 4,
    fontFamily: fonts.heading.bold,
    fontSize: 24,
    color: colors.deepOlive,
  },
  label: {
    fontFamily: fonts.body.regular,
    fontSize: 12,
    color: colors.deepOlive,
  },
  change: {
    marginTop: 'auto',
    paddingTop: 6,
  },
  chevron: {
    position: 'absolute',
    top: 14,
    right: 12,
  },
});
