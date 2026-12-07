import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import { OnboardingLayout } from '../../onboarding/components/OnboardingLayout';
import { styles } from './WelcomeScreen.styles';

// Taller than most onboarding steps, so more of the sunrise shows on the
// first page (the same as "Check your inbox").
const WELCOME_HEADER_HEIGHT = 245;

/**
 * The first page: the same sunrise and card as the rest of onboarding, with
 * a way to create an account or log in. It comes before the onboarding
 * steps, so it has no page dots.
 */
export default function WelcomeScreen() {
  const navigation = useNavigation();

  return (
    <OnboardingLayout headerHeight={WELCOME_HEADER_HEIGHT} scrollable={false}>
      {/* RISE's tagline. */}
      <Text style={styles.tagline}>STUDY · BALANCE · GROW</Text>

      <Text style={styles.title}>
        A healthier and{'\n'}
        brighter study{'\n'}
        experience.
      </Text>

      <Text style={styles.subtitle}>
        Your calendar and Canvas, together in one place, so you can balance it all without the stress or the
        last-minute rush.
      </Text>

      <View style={styles.buttonSection}>
        <Pressable
          style={({ pressed }) => [styles.createAccountButton, pressed && styles.buttonPressed]}
          onPress={() => navigation.navigate('CreateAccount')}
          accessibilityRole="button"
          accessibilityLabel="Create Account"
        >
          <Text style={styles.createAccountButtonText}>Create Account</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.loginButton, pressed && styles.buttonPressed]}
          onPress={() => navigation.navigate('Login')}
          accessibilityRole="button"
          accessibilityLabel="Log In"
        >
          <Text style={styles.loginButtonText}>Log In</Text>
        </Pressable>
      </View>

    </OnboardingLayout>
  );
}
