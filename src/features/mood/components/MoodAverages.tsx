import { Image, Text, View } from 'react-native';

import { MOODS, type MoodRatings } from '../../../repositories/moodCheckInsRepository';
import { MOOD_DETAILS } from '../utils/moodDetails';
import { styles } from './MoodAverages.styles';

/**
 * Each emotion's average over the range (#52), as bars like the Figma
 * "Break Types" card. Moods the student never set show a dash.
 */
export function MoodAverages({ averages }: { averages: MoodRatings }) {
  return (
    <View>
      {MOODS.map((mood) => {
        const { label, icon } = MOOD_DETAILS[mood];
        const value = averages[mood];

        return (
          <View
            key={mood}
            accessible
            accessibilityLabel={`${label}: ${value === undefined ? 'no ratings' : `${value} out of 5`}`}
            style={styles.row}
          >
            <View style={styles.iconCircle}>
              <Image source={icon} style={styles.icon} accessibilityIgnoresInvertColors />
            </View>
            <Text style={styles.label}>{label}</Text>
            <View style={styles.track}>
              {value !== undefined && (
                <View style={[styles.fill, { width: `${(value / 5) * 100}%` }]} />
              )}
            </View>
            <Text style={styles.value}>{value === undefined ? '–' : value.toFixed(1)}</Text>
          </View>
        );
      })}
    </View>
  );
}
