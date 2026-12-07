import { Image, Modal, Pressable, Text, View } from 'react-native';

import { styles as popupStyles } from './BookingRequiredModal.styles';
import { styles } from './SendInCanvasModal.styles';

const CANVAS_LOGO = require('../../../../assets/icons/canvas/canvas-logo.png');

type Props = {
  visible: boolean;
  /** e.g. "CECS 323". */
  classLabel: string;
  onCancel: () => void;
  onSend: () => void;
};

/**
 * Asks before RISE sends an extension email as a Canvas message, since it
 * goes to the professor from the student's own Canvas account. Laid out like
 * the Figma "Office Hours Warning Popup".
 */
export function SendInCanvasModal({ visible, classLabel, onCancel, onSend }: Props) {
  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onCancel}>
      <View style={popupStyles.backdrop}>
        <View accessibilityViewIsModal style={popupStyles.card}>
          <View style={styles.iconOuter}>
            <View style={styles.iconInner}>
              <Image source={CANVAS_LOGO} style={styles.logo} accessibilityIgnoresInvertColors />
            </View>
          </View>

          <Text accessibilityRole="header" style={popupStyles.title}>
            Send in Canvas?
          </Text>
          <Text style={popupStyles.body}>
            This sends your email to your {classLabel} professor as a Canvas message from your account. The Rise
            extension sends it the next time Chrome is open with Rise connected.
          </Text>

          <View style={popupStyles.buttons}>
            <Pressable
              accessibilityRole="button"
              onPress={onCancel}
              style={({ pressed }) => [popupStyles.button, styles.cancel, pressed && popupStyles.pressed]}
            >
              <Text style={popupStyles.buttonText}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onSend}
              style={({ pressed }) => [popupStyles.button, styles.send, pressed && popupStyles.pressed]}
            >
              <Text style={[popupStyles.buttonText, styles.sendText]}>Send</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
