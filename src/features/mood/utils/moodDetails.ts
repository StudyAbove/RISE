import type { Mood } from '../../../repositories/moodCheckInsRepository';

/** Each mood's name and icon, for the check-in card and the mood trends. */
export const MOOD_DETAILS: Record<Mood, { label: string; icon: number }> = {
  stressed: { label: 'Stressed', icon: require('../../../../assets/images/mood/stressed.png') },
  tired: { label: 'Tired', icon: require('../../../../assets/images/mood/tired.png') },
  anxious: { label: 'Anxious', icon: require('../../../../assets/images/mood/anxious.png') },
  focused: { label: 'Focused', icon: require('../../../../assets/images/mood/focused.png') },
  motivated: { label: 'Motivated', icon: require('../../../../assets/images/mood/motivated.png') },
};
