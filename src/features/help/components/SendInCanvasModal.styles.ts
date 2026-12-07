import { StyleSheet } from 'react-native';

import { canvasColors, colors } from '../../../theme/colors';

// The rest of the layout is shared with BookingRequiredModal.styles.
export const styles = StyleSheet.create({
  // Soft tints of Canvas's orange around its logo.
  iconOuter: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FCEAE5',
  },
  iconInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softWhite,
  },
  logo: {
    width: 22,
    height: 22,
  },
  cancel: {
    borderWidth: 1.5,
    borderColor: colors.deepOlive,
    backgroundColor: colors.softWhite,
  },
  // Sending acts in Canvas, so it uses Canvas's color.
  send: {
    backgroundColor: canvasColors.brandOrange,
  },
  sendText: {
    color: colors.softWhite,
  },
});
