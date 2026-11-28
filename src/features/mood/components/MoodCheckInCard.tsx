import { Image, Pressable, Text, View } from 'react-native';

import { MOODS, type Mood } from '../../../repositories/moodCheckInsRepository';
import { useMoodCheckIn } from '../hooks/useMoodCheckIn';
import { MoodSlider } from './MoodSlider';
import { styles } from './MoodCheckInCard.styles';

const MOOD_DETAILS: Record<Mood, { label: string; icon: number }> = {
  stressed: { label: 'Stressed', icon: require('../../../../assets/images/mood/stressed.png') },
  tired: { label: 'Tired', icon: require('../../../../assets/images/mood/tired.png') },
  anxious: { label: 'Anxious', icon: require('../../../../assets/images/mood/anxious.png') },
  focused: { label: 'Focused', icon: require('../../../../assets/images/mood/focused.png') },
  motivated: { label: 'Motivated', icon: require('../../../../assets/images/mood/motivated.png') },
};

interface MoodCheckInCardProps {
  today: Date;
}

/**
 * "How are you feeling today?" on Home (#63), from the Figma "Mood
 * check-in" card. The student rates each mood 1–5; ones they don't touch
 * aren't saved. Checking in again the same day changes that day's answers.
 * After saving, it confirms the check-in or offers to try again (#64).
 */
export function MoodCheckInCard({ today }: MoodCheckInCardProps) {
  const { ratings, setRating, save, saveStatus, checkedIn, canSave } = useMoodCheckIn(today);

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        How are you feeling today?
      </Text>
      <Text style={styles.subtitle}>Check in with yourself. There’s no right or wrong.</Text>

      <View style={styles.moods}>
        {MOODS.map((mood) => {
          const { label, icon } = MOOD_DETAILS[mood];
          const value = ratings[mood];

          return (
            <View key={mood} style={styles.moodRow}>
              <Image source={icon} style={styles.icon} accessibilityIgnoresInvertColors />
              <Text style={styles.moodLabel} importantForAccessibility="no" accessibilityElementsHidden>
                {label}
              </Text>
              <MoodSlider
                label={label}
                value={value}
                onChange={(next) => setRating(mood, next)}
              />
              <Text style={styles.value} importantForAccessibility="no" accessibilityElementsHidden>
                {value ?? '–'}/5
              </Text>
            </View>
          );
        })}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSave }}
        disabled={!canSave}
        onPress={save}
        style={({ pressed }) => [
          styles.button,
          !canSave && styles.buttonDisabled,
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.buttonText, !canSave && styles.buttonTextDisabled]}>
          {saveStatus === 'saving' ? 'Saving…' : checkedIn ? 'Update' : 'Check in'}
        </Text>
      </Pressable>

      {saveStatus === 'saved' && (
        <Text style={styles.saved} accessibilityLiveRegion="polite" accessibilityRole="alert">
          ✓ Saved for today
        </Text>
      )}

      {saveStatus === 'error' && (
        <View style={styles.error}>
          <Text style={styles.errorText} accessibilityRole="alert">
            Couldn’t save your check-in.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={save}
            hitSlop={12}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      )}

      <Text style={styles.tagline}>Small check-ins lead to big progress.</Text>
    </View>
  );
}
