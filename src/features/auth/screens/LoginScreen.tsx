import { useEffect, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';

import { OnboardingLayout } from '../../onboarding/components/OnboardingLayout';
import { colors, statusColors } from '../../../theme/colors';
import { fonts } from '../../../theme/typography';
import { loginWithSchoolEmail } from '../services/authService';

// Taller than most onboarding pages, so more of the sunrise shows, like Welcome.
const LOGIN_HEADER_HEIGHT = 245;

type LoginScreenProps = {
  authLinkError?: string;
};

export default function LoginScreen({
  authLinkError = '',
}: LoginScreenProps) {
  const navigation = useNavigation();

  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  useEffect(() => {
    if (authLinkError) {
      setSuccessMessage('');
      setError(authLinkError);
    }
  }, [authLinkError]);

  async function handleLogin() {
    Keyboard.dismiss();

    const trimmedEmail = email.trim().toLowerCase();

    setSuccessMessage('');

    if (!trimmedEmail) {
      setError('Enter your school email.');
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(trimmedEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    if (!trimmedEmail.endsWith('.edu')) {
      setError('A school email ending in .edu is required.');
      return;
    }

    setError('');
    setIsSubmitting(true);

    try {
      await loginWithSchoolEmail(trimmedEmail);

      setSuccessMessage(
        'Check your school email for a login link.',
      );
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'EMAIL_NOT_REGISTERED') {
          setError(
            'No account was found with this school email. Please sign up first.',
          );
          return;
        }

        const message = err.message.toLowerCase();

        if (message.includes('rate limit')) {
          setError(
            'Too many login emails were requested. Please wait a few minutes and try again.',
          );
          return;
        }

        setError('Something went wrong. Please try again.');
      } else {
        setError('Something went wrong. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleDismissKeyboard() {
    Keyboard.dismiss();
  }

  return (
    // The same sunrise and card as Welcome and the rest of onboarding, which
    // also keeps the email field above the keyboard.
    <OnboardingLayout headerHeight={LOGIN_HEADER_HEIGHT} showBackButton>
      <TouchableWithoutFeedback
        onPress={handleDismissKeyboard}
        accessible={false}
      >
        <View style={styles.screenContent}>
          <View style={styles.contentCard}>
            <View>
              <Text style={styles.title}>Welcome Back!</Text>

              <Text style={styles.subtitle}>
                Log in with your school email to continue using RISE.
              </Text>

              <View style={styles.formSection}>
                <Text style={styles.label}>School email</Text>

                <TextInput
                  style={[
                    styles.input,
                    error ? styles.inputError : undefined,
                  ]}
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);

                    if (error) {
                      setError('');
                    }

                    if (successMessage) {
                      setSuccessMessage('');
                    }
                  }}
                  placeholder="Enter your email ending with .edu"
                  placeholderTextColor={colors.mutedGrayGreen}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  editable={!isSubmitting}
                  onSubmitEditing={handleLogin}
                  accessibilityLabel="School email"
                />

                {error ? (
                  <Text style={styles.errorText}>
                    {error}
                  </Text>
                ) : null}

                {successMessage ? (
                  <Text style={styles.successText}>
                    {successMessage}
                  </Text>
                ) : null}

                <Pressable
                  style={({ pressed }) => [
                    styles.loginButton,
                    pressed && styles.loginButtonPressed,
                    isSubmitting && styles.loginButtonDisabled,
                  ]}
                  onPress={handleLogin}
                  disabled={isSubmitting}
                  accessibilityRole="button"
                  accessibilityLabel="Log in"
                >
                  <Text style={styles.loginButtonText}>
                    {isSubmitting ? 'Sending link...' : 'Log in'}
                  </Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.signUpSection}>
              <View style={styles.signUpPromptRow}>
                <View style={styles.divider} />

                <Text style={styles.signUpText}>
                  Don’t have an account?
                </Text>

                <View style={styles.divider} />
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Sign up"
                onPress={() => {
                  Keyboard.dismiss();
                  navigation.navigate('CreateAccount');
                }}
              >
                <Text style={styles.signUpLink}>
                  Sign up
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </TouchableWithoutFeedback>
    </OnboardingLayout>
  );
}

const styles = StyleSheet.create({
  screenContent: {
    flexGrow: 1,
  },

  // Inside the onboarding card, which already adds the padding and corners.
  contentCard: {
    flex: 1,
    justifyContent: 'space-between',
  },

  title: {
    fontFamily: fonts.heading.bold,
    fontSize: 30,
    color: colors.deepOlive,
  },

  subtitle: {
    marginTop: 12,
    maxWidth: 340,
    fontFamily: fonts.body.regular,
    fontSize: 16,
    lineHeight: 23,
    color: colors.mutedGrayGreen,
  },

  formSection: {
    marginTop: 34,
  },

  label: {
    marginBottom: 10,
    fontFamily: fonts.body.semiBold,
    fontSize: 15,
    color: colors.deepOlive,
  },

  input: {
    height: 56,
    borderWidth: 1.5,
    borderColor: colors.mistGreen,
    borderRadius: 14,
    backgroundColor: colors.softWhite,
    paddingHorizontal: 16,
    fontFamily: fonts.body.regular,
    fontSize: 15,
    color: colors.deepOlive,
  },

  inputError: {
    borderColor: statusColors.urgentRed,
  },

  errorText: {
    marginTop: 8,
    fontFamily: fonts.body.regular,
    fontSize: 12,
    lineHeight: 17,
    color: statusColors.urgentRed,
  },

  successText: {
    marginTop: 8,
    fontFamily: fonts.body.regular,
    fontSize: 12,
    lineHeight: 17,
    color: colors.eucalyptus,
  },

  loginButton: {
    marginTop: 26,
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.eucalyptus,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loginButtonPressed: {
    opacity: 0.82,
  },

  loginButtonDisabled: {
    opacity: 0.5,
  },

  loginButtonText: {
    fontFamily: fonts.body.semiBold,
    fontSize: 16,
    color: colors.softWhite,
  },

  signUpSection: {
    alignItems: 'center',
    marginTop: 40,
    marginBottom: 48,
  },

  signUpPromptRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },

  divider: {
    flex: 1,
    height: 1,
    backgroundColor: colors.mistGreen,
    maxWidth: 80,
  },

  signUpText: {
    marginHorizontal: 14,
    fontFamily: fonts.body.regular,
    fontSize: 14,
    color: colors.mutedGrayGreen,
  },

  signUpLink: {
    marginTop: 10,
    fontFamily: fonts.body.semiBold,
    fontSize: 17,
    color: colors.eucalyptus,
    textDecorationLine: 'underline',
  },
});