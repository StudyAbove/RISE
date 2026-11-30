import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts, textStyles } from '../../../theme/typography';

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.warmCream,
  },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 36,
    gap: 16,
  },
  header: {
    marginTop: 12,
    marginBottom: 4,
    gap: 4,
  },
  title: {
    fontFamily: fonts.heading.bold,
    fontSize: 28,
    color: colors.deepOlive,
  },
  subtitle: {
    fontFamily: fonts.body.regular,
    fontSize: 13,
    color: colors.mutedGrayGreen,
  },
  card: {
    padding: 20,
    gap: 20,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
  cardTitle: {
    ...textStyles.sectionTitle,
    color: colors.deepOlive,
  },
  statRow: {
    flexDirection: 'row',
    gap: 14,
  },
  statCard: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    backgroundColor: colors.softWhite,
  },
});
