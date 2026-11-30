import {
  useEffect,
  useState,
} from 'react';
import {
  Image,
  Modal,
  Pressable,
  Text,
  View,
} from 'react-native';

import AnalyticsIcon from '../../../../assets/icons/settings-analytics.svg';

import {
  ANALYTICS_WARNING,
  ANALYTICS_WARNING_TITLE,
  ANALYTICS_TOGGLE_LABEL,
} from '../analyticsCopy';

import {
  fetchAnalyticsDisabled,
  loadAnalyticsDisabled,
  saveAnalyticsDisabled,
} from '../services/analyticsPreferenceService';

import {
  SettingsToggle,
} from './SettingsToggle';

import {
  styles,
} from './NotificationSettingsRow.styles';

import {
  styles as modalStyles,
} from '../screens/SettingsScreen.styles';

// The warning triangle used on Settings confirmations like Delete Account.
const warningIcon =
  require(
    '../../../../assets/icons/delete-account-warning.png',
  );

/**
 * "Analytics" switch, on unless the student turned Analytics off.
 * Switching it off asks them to confirm first, since RISE then stops saving
 * their history. Switching it back on needs no confirmation.
 */
export function AnalyticsSettingsRow() {
  const [
    analyticsDisabled,
    setAnalyticsDisabled,
  // null until this device's copy of the choice is read.
  ] = useState<boolean | null>(null);

  const [
    isWarningVisible,
    setIsWarningVisible,
  ] = useState(false);

  const [
    isSaving,
    setIsSaving,
  ] = useState(false);

  const [
    errorMessage,
    setErrorMessage,
  ] = useState('');

  // This device's copy first, then the profile, since the choice may have
  // changed on another device.
  useEffect(() => {
    let active = true;

    loadAnalyticsDisabled()
      .then((disabledOnDevice) => {
        if (!active) return;

        setAnalyticsDisabled(disabledOnDevice);

        return fetchAnalyticsDisabled().then((disabled) => {
          if (active) setAnalyticsDisabled(disabled);
        });
      })
      .catch((error) => {
        console.log(
          'Could not load analytics preference:',
          error,
        );
      });

    return () => {
      active = false;
    };
  }, []);

  async function save(disabled: boolean) {
    setIsSaving(true);
    setErrorMessage('');

    try {
      await saveAnalyticsDisabled(disabled);
      setAnalyticsDisabled(disabled);
      return true;
    } catch (error) {
      console.log(
        'Could not update analytics preference:',
        error,
      );
      setErrorMessage(
        'Couldn’t save this setting. Please try again.',
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  function handleToggle() {
    if (isSaving || analyticsDisabled === null) return;

    if (analyticsDisabled) {
      void save(false);
      return;
    }

    setErrorMessage('');
    setIsWarningVisible(true);
  }

  function handleCancel() {
    if (isSaving) return;

    setIsWarningVisible(false);
  }

  async function handleConfirm() {
    if (isSaving) return;

    if (await save(true)) {
      setIsWarningVisible(false);
    }
  }

  return (
    <>
      <View
        style={styles.card}
      >
        <AnalyticsIcon
          width={24}
          height={24}
          style={styles.icon}
        />

        <Text
          style={styles.label}
        >
          {ANALYTICS_TOGGLE_LABEL}
        </Text>

        <SettingsToggle
          value={analyticsDisabled !== true}
          onPress={handleToggle}
          label={ANALYTICS_TOGGLE_LABEL}
          disabled={isSaving || analyticsDisabled === null}
        />
      </View>

      {errorMessage !== '' && !isWarningVisible && (
        <Text
          accessibilityRole="alert"
          style={modalStyles.modalMessage}
        >
          {errorMessage}
        </Text>
      )}

      <Modal
        visible={isWarningVisible}
        transparent
        animationType="fade"
        onRequestClose={handleCancel}
      >
        <View style={modalStyles.overlay}>
          <View
            style={[
              modalStyles.modalCard,
              modalStyles.logoutModalCard,
            ]}
          >
            <View style={modalStyles.deleteAccountWarningOuter}>
              <View style={modalStyles.deleteAccountWarningInner}>
                <Image
                  source={warningIcon}
                  style={modalStyles.deleteAccountWarningIcon}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />
              </View>
            </View>

            <Text style={modalStyles.modalTitle}>
              {ANALYTICS_WARNING_TITLE}
            </Text>

            <Text style={modalStyles.modalMessage}>
              {ANALYTICS_WARNING}
            </Text>

            {errorMessage !== '' && (
              <Text
                accessibilityRole="alert"
                style={modalStyles.modalMessage}
              >
                {errorMessage}
              </Text>
            )}

            <View style={modalStyles.modalActions}>
              <Pressable
                style={({ pressed }) => [
                  modalStyles.modalButton,
                  modalStyles.modalCancelButton,
                  pressed && modalStyles.pressed,
                ]}
                onPress={handleCancel}
                disabled={isSaving}
                accessibilityRole="button"
                accessibilityLabel="Keep analytics on"
              >
                <Text style={modalStyles.modalCancelButtonText}>
                  Cancel
                </Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  modalStyles.modalButton,
                  modalStyles.modalLogoutButton,
                  pressed && modalStyles.pressed,
                  isSaving && modalStyles.disabledButton,
                ]}
                onPress={() => void handleConfirm()}
                disabled={isSaving}
                accessibilityRole="button"
                accessibilityLabel="Confirm turning off analytics"
              >
                <Text style={modalStyles.modalLogoutButtonText}>
                  {isSaving ? 'Turning off...' : 'Turn off'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
