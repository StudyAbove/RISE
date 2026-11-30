import { createNativeStackNavigator } from '@react-navigation/native-stack';

import type { AnalyticsStackParamList } from '../../navigation/types';
import { AnalyticsScreen } from '../screens/AnalyticsScreen';
import { MoodBreaksScreen } from '../screens/MoodBreaksScreen';
import { StudyTimeScreen } from '../screens/StudyTimeScreen';

const Stack = createNativeStackNavigator<AnalyticsStackParamList>();

/**
 * The Analytics tab (#29). Its detail pages open inside the tab, so the nav
 * bar stays on screen with Analytics highlighted, and tapping the tab again
 * returns to the overview.
 */
export function AnalyticsStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AnalyticsOverview" component={AnalyticsScreen} />
      <Stack.Screen name="StudyTime" component={StudyTimeScreen} />
      <Stack.Screen name="MoodBreaks" component={MoodBreaksScreen} />
    </Stack.Navigator>
  );
}
