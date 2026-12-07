import { Image, Pressable, Text, View } from 'react-native';

import { MOODS } from '../../../repositories/moodCheckInsRepository';
import { MOOD_NOT_SAVED_MESSAGE } from '../../settings/analyticsCopy';
import type { MoodCheckIn } from '../hooks/useMoodCheckIn';
import { MOOD_DETAILS } from '../utils/moodDetails';
import { MoodSlider } from './MoodSlider';
import { styles } from './MoodCheckInCard.styles';

interface MoodCheckInCardProps {
  /** From useMoodCheckIn, kept by Home so every copy of the card matches. */
  checkIn: MoodCheckIn;
  /** True while the student drags the slider. */
  onSlidingChange?: (sliding: boolean) => void;
}

/**
 * "How are you feeling today?" on Home (#63). The moods sit in a row; the
 * student taps one and rates it 1–5 on the slider under them. Ones they don't
 * touch aren't saved. Checking in again the same day changes that day's
 * answers. After saving, it confirms the check-in or offers to try again (#64).
 * While Analytics is off in Settings, check-ins aren't saved, and it says so.
 */
export function MoodCheckInCard({ checkIn, onSlidingChange }: MoodCheckInCardProps) {
  const { ratings, setRating, selectedMood, selectMood, save, saveStatus, checkedIn, canSave } =
    checkIn;
  const selected = MOOD_DETAILS[selectedMood];
  const selectedValue = ratings[selectedMood];

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        How are you feeling today?
      </Text>
      <Text style={styles.subtitle}>Tap a mood, then slide to rate it. There’s no wrong answer.</Text>

      <View style={styles.moods}>
        {MOODS.map((mood) => {
          const { label, icon } = MOOD_DETAILS[mood];
          const value = ratings[mood];
          const isSelected = mood === selectedMood;

          return (
            <Pressable
              key={mood}
              accessibilityRole="button"
              accessibilityLabel={`${label}, ${value === undefined ? 'not set' : `${value} of 5`}`}
              accessibilityState={{ selected: isSelected }}
              onPress={() => selectMood(mood)}
              style={({ pressed }) => [
                styles.mood,
                value !== undefined && styles.moodRated,
                isSelected && styles.moodSelected,
                pressed && styles.pressed,
              ]}
            >
              <Image source={icon} style={styles.icon} accessibilityIgnoresInvertColors />
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.moodLabel}>
                {label}
              </Text>
              <Text style={[styles.moodValue, value !== undefined && styles.moodValueSet]}>
                {value ?? '–'}/5
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* The slider for the mood picked above. */}
      <View style={styles.rating}>
        <View style={styles.ratingHeader}>
          <Text style={styles.ratingLabel} importantForAccessibility="no" accessibilityElementsHidden>
            {selected.label}
          </Text>
          <Text style={styles.ratingValue} importantForAccessibility="no" accessibilityElementsHidden>
            {selectedValue ?? '–'}/5
          </Text>
        </View>
        <MoodSlider
          label={selected.label}
          value={selectedValue}
          onChange={(next) => setRating(selectedMood, next)}
          onSlidingChange={onSlidingChange}
        />
        <View style={styles.scaleEnds} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text style={styles.scaleEnd}>A little</Text>
          <Text style={styles.scaleEnd}>A lot</Text>
        </View>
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

      {saveStatus === 'analyticsOff' && (
        <Text style={styles.errorText} accessibilityLiveRegion="polite" accessibilityRole="alert">
          {MOOD_NOT_SAVED_MESSAGE}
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
    </View>
  );
}
