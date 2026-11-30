import { Modal, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { statusColors } from '../../../theme/colors';
import { styles } from './BookingRequiredModal.styles';

type Props = {
  visible: boolean;
  onCancel: () => void;
  onOpenLink: () => void;
};

/**
 * Shown when a professor wants office hours booked on their own scheduling
 * page (#74). Follows the Figma "Office Hours Warning Popup".
 */
export function BookingRequiredModal({ visible, onCancel, onOpenLink }: Props) {
  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.card}>
          <View style={styles.iconOuter}>
            <View style={styles.iconInner}>
              <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" accessible={false}>
                <Path
                  d="M12 3.5 2.5 20h19L12 3.5Z"
                  stroke={statusColors.urgentRed}
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
                <Path d="M12 10v4.5M12 17.2v.3" stroke={statusColors.urgentRed} strokeWidth={2} strokeLinecap="round" />
              </Svg>
            </View>
          </View>

          <Text accessibilityRole="header" style={styles.title}>
            Booking required
          </Text>
          <Text style={styles.body}>
            Your professor requires an appointment for office hours. You can book a time on their
            scheduling page, then add it to your calendar here.
          </Text>

          <View style={styles.buttons}>
            <Pressable
              accessibilityRole="button"
              onPress={onCancel}
              style={({ pressed }) => [styles.button, styles.cancel, pressed && styles.pressed]}
            >
              <Text style={[styles.buttonText, styles.cancelText]}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="link"
              accessibilityHint="Opens your professor's scheduling page"
              onPress={onOpenLink}
              style={({ pressed }) => [styles.button, styles.open, pressed && styles.pressed]}
            >
              <Text style={styles.buttonText}>Open link</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
