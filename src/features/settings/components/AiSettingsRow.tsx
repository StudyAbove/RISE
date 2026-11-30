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

import AiIcon from '../../../../assets/icons/settings-ai.svg';

import {
  AI_ASSISTANCE_WARNING,
  AI_TOGGLE_LABEL,
} from '../aiAssistanceCopy';

import {
  fetchAiDisabled,
  loadAiDisabled,
  saveAiDisabled,
} from '../services/aiPreferenceService';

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
 * "Artificial Intelligence" switch, on unless the student turned AI off.
 * Switching it off asks them to confirm first, since it stops time estimates, microtask
 * plans, extension emails and the Chrome extension's syllabus pull.
 * Switching it back on needs no confirmation.
 */
export function AiSettingsRow() {
  const [
    aiDisabled,
    setAiDisabled,
  // null until this device's copy of the choice is read.
  ] = useState<boolean | null>(null);

  const [isLoadingPreference, setIsLoadingPreference] = useState(true);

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

    loadAiDisabled()
      .then((disabledOnDevice) => {
        if (!active) return;

        setAiDisabled(disabledOnDevice);

        return fetchAiDisabled().then((disabled) => {
          if (active) setAiDisabled(disabled);
        });
      })
      .catch((error) => {
        console.log(
          'Could not load AI preference:',
          error,
        );
      })
      .finally(() => {
        if (active) setIsLoadingPreference(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function save(disabled: boolean) {
    setIsSaving(true);
    setErrorMessage('');

    try {
      await saveAiDisabled(disabled);
      setAiDisabled(disabled);
      return true;
    } catch (error) {
      console.log(
        'Could not update AI preference:',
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
    if (isLoadingPreference || isSaving || aiDisabled === null) return;

    if (aiDisabled) {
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
        <AiIcon
          width={24}
          height={24}
          style={styles.icon}
        />

        <Text
          style={styles.label}
        >
          {AI_TOGGLE_LABEL}
        </Text>

        <SettingsToggle
          value={aiDisabled !== true}
          onPress={handleToggle}
          label={AI_TOGGLE_LABEL}
          disabled={isLoadingPreference || isSaving || aiDisabled === null}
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
              Turn off AI assistance?
            </Text>

            <Text style={modalStyles.modalMessage}>
              {AI_ASSISTANCE_WARNING}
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
                accessibilityLabel="Keep AI assistance on"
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
                accessibilityLabel="Confirm turning off AI assistance"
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
