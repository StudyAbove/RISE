import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '../../../components/BackButton';
import { useCurrentDate } from '../../../hooks/useCurrentDate';
import { colors } from '../../../theme/colors';
import { StreakAssignmentsList } from '../components/StreakAssignmentsList';
import { StreakBadges } from '../components/StreakBadges';
import { StreakWeekRow } from '../components/StreakWeekRow';
import { useStreakData } from '../hooks/useStreakData';
import { getResetMessage } from '../utils/resetMessages';
import type { StreakSummary } from '../utils/streak';
import { styles } from './StreakScreen.styles';

const SUN_IMAGE = require('../../../../assets/images/streak/sun.png');
// Same hills as Home's morning sky, faded at the bottom of the page.
const HILLS_IMAGE = require('../../../../assets/images/home/sky-morning.png');

// Shown while a streak is going, or before the first one.
const QUOTE = '“Progress, not perfection, leads to brighter tomorrows.”';

/** The line under the streak count. */
function getCaption({ current, lastBrokenStreak }: StreakSummary) {
  if (current > 0) return 'days and counting!';
  if (lastBrokenStreak > 0) return `Your ${lastBrokenStreak}-day streak ended, and that still counts.`;
  return 'Turn something in on time to start a streak.';
}

function StatCard({ value, label }: { value: number; label: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.statCard}>
      {/* Shrinks instead of wrapping if a streak ever gets very long. */}
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

/**
 * Your Streak (#7): how many days in a row the student has turned in work on
 * time, this week at a glance, and their longest streak. Opened from the
 * streak indicator on Home.
 */
export function StreakScreen() {
  const insets = useSafeAreaInsets();
  const now = useCurrentDate();
  const { status, streak, badges, reload, trackingEnabled, setTrackingEnabled } =
    useStreakData(now);
  const paused = !trackingEnabled;

  return (
    <View style={styles.screen}>
      <Image
        source={HILLS_IMAGE}
        resizeMode="cover"
        style={styles.hills}
        accessibilityIgnoresInvertColors
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 },
        ]}
      >
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            Your Streak
          </Text>
          {/* After the full-width title so it sits on top and gets the taps. */}
          <View style={styles.backButtonContainer}>
            <BackButton />
          </View>
        </View>

        <Image source={SUN_IMAGE} style={styles.sun} accessibilityIgnoresInvertColors />

        {status === 'loading' && (
          <View style={styles.statusCard}>
            <ActivityIndicator color={colors.deepOlive} />
            <Text style={styles.statusText} accessibilityLiveRegion="polite">
              Loading your streak…
            </Text>
          </View>
        )}

        {status === 'signedOut' && (
          <View style={styles.statusCard}>
            <Text style={styles.statusText}>Sign in to RISE to see your streak.</Text>
          </View>
        )}

        {status === 'error' && (
          <View style={styles.statusCard}>
            <Text accessibilityRole="alert" style={styles.statusText}>
              Couldn’t load your streak.
            </Text>

            <Pressable
              accessibilityRole="button"
              onPress={reload}
              style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
            >
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        )}

        {streak && (
          <>
            <Text style={styles.streakCount}>
              {streak.current} {streak.current === 1 ? 'day' : 'days'}
            </Text>
            <Text style={styles.streakCaption}>
              {paused ? 'Paused. Your streak is safe.' : getCaption(streak)}
            </Text>

            {/* Turned off in Settings (#15): the numbers below are frozen. */}
            {paused && (
              <View style={styles.pausedCard} accessibilityLiveRegion="polite">
                <Text style={styles.pausedText}>
                  Streak tracking is paused. Nothing counts while it’s off.
                </Text>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setTrackingEnabled(true)}
                  style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
                >
                  <Text style={styles.retryText}>Turn back on</Text>
                </Pressable>
              </View>
            )}

            <View style={styles.week}>
              <StreakWeekRow week={streak.week} today={now} />
            </View>

            <View style={styles.stats}>
              <StatCard value={streak.current} label="Current Streak" />
              <StatCard value={streak.longest} label="Longest Streak" />
              <StatCard value={streak.totalWeeks} label="Total Weeks" />
            </View>

            {badges && <StreakBadges badges={badges} />}

            {streak.currentAssignments.length > 0 && (
              <StreakAssignmentsList assignments={streak.currentAssignments} />
            )}

            {/* After a streak ends, encourage starting again instead (#11). */}
            {paused ? null : streak.current === 0 && streak.lastBrokenStreak > 0 ? (
              <View style={styles.quoteCard} accessibilityLiveRegion="polite">
                <Text style={styles.quoteText}>{getResetMessage(now)}</Text>
              </View>
            ) : (
              <View style={styles.quoteCard}>
                <Text style={styles.quoteText}>{QUOTE}</Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
