import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';

// Sizes follow the Figma "Office Hours Warning Popup". The pinks are tints of
// the urgent red used for the icon.
export const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(53, 67, 58, 0.35)',
  },
  card: {
    width: '100%',
    maxWidth: 324,
    padding: 32,
    borderRadius: 20,
    alignItems: 'center',
    backgroundColor: colors.softWhite,
  },
  iconOuter: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FBEDEB',
  },
  iconInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F2D2CE',
  },
  title: {
    marginTop: 16,
    fontFamily: fonts.heading.bold,
    fontSize: 20,
    color: colors.deepOlive,
    textAlign: 'center',
  },
  body: {
    marginTop: 14,
    fontFamily: fonts.body.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors.mutedGrayGreen,
    textAlign: 'center',
  },
  buttons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 18,
    alignSelf: 'stretch',
  },
  button: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancel: {
    backgroundColor: colors.deepOlive,
  },
  open: {
    borderWidth: 1.5,
    borderColor: colors.deepOlive,
    backgroundColor: colors.softWhite,
  },
  buttonText: {
    fontFamily: fonts.body.semiBold,
    fontSize: 14,
    color: colors.deepOlive,
  },
  cancelText: {
    color: colors.softWhite,
  },
  pressed: {
    opacity: 0.7,
  },
});
