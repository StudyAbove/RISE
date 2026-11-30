import { StyleSheet } from 'react-native';

import { colors } from '../../../theme/colors';

const TRACK_HEIGHT = 6;
const THUMB_SIZE = 18;

// Follows the Figma "Mood Slider": a pale track filled in sage, with a sage thumb.
export const styles = StyleSheet.create({
  // Taller than the track, so it's easy to tap.
  touchArea: {
    flex: 1,
    height: 44,
    justifyContent: 'center',
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    backgroundColor: colors.mistGreen,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: colors.softSage,
  },
  thumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    marginLeft: -THUMB_SIZE / 2,
    backgroundColor: colors.softSage,
    borderWidth: 2,
    borderColor: colors.softWhite,
  },
});
