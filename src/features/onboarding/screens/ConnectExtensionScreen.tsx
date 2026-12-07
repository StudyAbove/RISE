import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import FeatureCheckIcon from '../../../../assets/icons/onboarding/feature-check.svg';
import { fetchCanvasConnection } from '../../../repositories/canvasRepository';
import { usePairingCode } from '../../canvas/hooks/usePairingCode';
import { formatTimeLeft } from '../../canvas/utils/formatLastSynced';
import { formatPairingCode, spellPairingCode } from '../../canvas/utils/formatPairingCode';
import { OnboardingButton } from '../components/OnboardingButton';
import { OnboardingLayout } from '../components/OnboardingLayout';
import { SkipButton } from '../components/SkipButton';
import { ONBOARDING_STEPS } from '../onboardingSteps';
import { onboardingTextStyles } from '../onboardingTextStyles';
import { styles } from './ConnectExtensionScreen.styles';

// How often to check whether the extension has connected.
const CONNECTION_CHECK_MS = 4000;

const STEPS = [
  'Open the link you copied in Chrome on your computer, and add the extension.',
  'Open Canvas in Chrome.',
  'Enter your school email and this code in the Rise pop-up.',
];

/**
 * Onboarding step right after copying the extension link: shows the code to
 * type into the extension, so students can connect Canvas now instead of
 * finding it later in Settings → Canvas. Notices when it connects.
 */
export function ConnectExtensionScreen() {
  const navigation = useNavigation();
  const { pairingCode, isLoading, error, now, isExpired, getNewCode } = usePairingCode(true);
  const [connected, setConnected] = useState(false);

  // Check every few seconds until the extension connects.
  useEffect(() => {
    if (connected) return;

    let active = true;
    const check = () =>
      fetchCanvasConnection()
        .then((connection) => {
          if (active && connection?.lastSyncedAt != null) setConnected(true);
        })
        .catch(() => {});

    check();
    const interval = setInterval(check, CONNECTION_CHECK_MS);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [connected]);

  function goToCalendarStep() {
    navigation.navigate('ConnectCalendar');
  }

  return (
    <OnboardingLayout
      step={ONBOARDING_STEPS.connectExtension}
      headerAction={connected ? undefined : <SkipButton onPress={goToCalendarStep} />}
    >
      <Text style={onboardingTextStyles.title}>Connect the extension</Text>

      <Text style={onboardingTextStyles.body}>
        Link the Canvas extension to your account now, so your classes show up right away.
      </Text>

      <View style={styles.steps}>
        {STEPS.map((step, index) => (
          <View key={step} style={styles.stepRow}>
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>{index + 1}</Text>
            </View>
            <Text style={styles.stepText}>{step}</Text>
          </View>
        ))}
      </View>

      <View style={styles.codeCard} accessibilityLiveRegion="polite">
        {connected ? (
          <View style={styles.connected}>
            <View style={styles.connectedCheck}>
              <FeatureCheckIcon />
            </View>
            <Text style={styles.connectedText}>Connected! Your classes are syncing.</Text>
          </View>
        ) : (
          <>
            <Text style={styles.codeLabel}>Your connection code</Text>

            {isLoading ? (
              <ActivityIndicator style={styles.loading} />
            ) : pairingCode && !isExpired ? (
              <Text
                selectable
                accessibilityLabel={`Connection code ${spellPairingCode(pairingCode.code)}`}
                style={styles.code}
              >
                {formatPairingCode(pairingCode.code)}
              </Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={getNewCode}
                style={({ pressed }) => [styles.newCodeButton, pressed && styles.pressed]}
              >
                <Text style={styles.newCodeText}>Get a new code</Text>
              </Pressable>
            )}

            <Text style={styles.codeDetail}>
              {error ||
                (pairingCode && !isExpired
                  ? `Expires in ${formatTimeLeft(pairingCode.expiresAt, now)}`
                  : isExpired
                    ? 'This code expired.'
                    : ' ')}
            </Text>
          </>
        )}
      </View>

      <OnboardingButton label="Continue" onPress={goToCalendarStep} style={styles.button} />

      {!connected && (
        <Text style={styles.laterNote}>You can also connect later in Settings → Canvas.</Text>
      )}
    </OnboardingLayout>
  );
}
