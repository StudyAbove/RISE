import { StyleSheet, Text, View } from 'react-native';

import FileIcon from '../../../../assets/icons/file-06.svg';
import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

/**
 * "Assignments Completed" from the Figma "Analytics Overview" (#28):
 * assignments finished on time this week. Sits next to the study time card,
 * which it matches. The comparison with last week comes with the analytics
 * charts (#29), like the study time card's.
 */
export function CompletedAssignmentsCard({ count }: { count: number | null }) {
  // null while loading or when it couldn't load.
  const value = count === null ? '–' : String(count);
  const label = count === 1 ? 'Assignment completed this week' : 'Assignments completed this week';

  return (
    <View
      accessible
      accessibilityLabel={
        count === null ? 'Assignments completed this week, not available' : `${count} ${label.toLowerCase()}`
      }
      style={styles.card}
    >
      <FileIcon width={26} height={26} />
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

// Same as the study time card, from the Figma "Analytics Overview".
const styles = StyleSheet.create({
  card: {
    width: '48%',
    minHeight: 124,
    padding: 16,
    gap: 6,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  value: {
    fontFamily: fonts.heading.bold,
    fontSize: 24,
    color: colors.deepOlive,
  },
  label: {
    fontFamily: fonts.body.regular,
    fontSize: 12,
    color: colors.deepOlive,
  },
});
