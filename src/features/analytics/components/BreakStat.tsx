import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';
import type { Change } from '../utils/analyticsPeriods';
import { ChangeLine } from './ChangeLine';

/** "2h 15m Total Break Time" or "12 Total Breaks", with an icon on the left (#29). */
export function BreakStat({
  icon,
  value,
  label,
  change = null,
}: {
  icon: ReactNode;
  /** null while loading or when it couldn't load. */
  value: string | null;
  label: string;
  change?: Change | null;
}) {
  return (
    <View style={styles.stat}>
      <View style={styles.icon}>{icon}</View>
      <View style={styles.text}>
        <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
          {value ?? '–'}
        </Text>
        <Text style={styles.label}>{label}</Text>
        {value !== null && change && (
          <View style={styles.change}>
            <ChangeLine change={change} showArrow={false} style={styles.changeText} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stat: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  icon: {
    paddingTop: 6,
  },
  text: {
    flex: 1,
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
  change: {
    marginTop: 6,
  },
  changeText: {
    fontSize: 12,
  },
});
