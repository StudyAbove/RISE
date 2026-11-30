import { useState } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AddIcon from '../../../../assets/icons/calendar/add.svg';
import ChevronLeftIcon from '../../../../assets/icons/calendar/chevron-left.svg';
import MoreIcon from '../../../../assets/icons/calendar/more.svg';
import SearchIcon from '../../../../assets/icons/calendar/search.svg';
import {
  SKY_BOTTOM_BELOW_TEXT,
  styles as tabHeaderStyles,
} from '../../../components/TabPageHeader.styles';
import { useCurrentDate } from '../../../hooks/useCurrentDate';
import { HomeSkyBackdrop } from '../../home/components/HomeSkyBackdrop';
import { getTimeOfDay } from '../../home/utils/greeting';
import { styles } from './CalendarHeader.styles';
import { LabelGlow } from './LabelGlow';

// Extends the 24pt icons' tap area to 44pt (Apple's minimum).
const HIT_SLOP = 10;

interface CalendarHeaderProps {
  /** Shown between the arrows, e.g. "November 2026". */
  title: string;
  /** VoiceOver labels for the arrows, e.g. "Previous month". */
  previousLabel: string;
  nextLabel: string;
  onPrevious: () => void;
  onNext: () => void;
  /** Opens the Add Event form. */
  onAddEvent: () => void;
  /** Opens "Show on calendar", the filters (#79). */
  onOpenFilters: () => void;
  /** Opens calendar search (#78). */
  onOpenSearch: () => void;
  /** Whether filters are hiding any events, so VoiceOver can say so. */
  isFiltering?: boolean;
}

/**
 * Top of the Calendar page: the time-of-day sky the other tabs use, action
 * icons, and the period label with ‹ › arrows.
 */
export function CalendarHeader({
  title,
  previousLabel,
  nextLabel,
  onPrevious,
  onNext,
  onAddEvent,
  onOpenFilters,
  onOpenSearch,
  isFiltering = false,
}: CalendarHeaderProps) {
  const insets = useSafeAreaInsets();
  const date = useCurrentDate();
  const [textBottom, setTextBottom] = useState<number | null>(null);

  // Like the other tabs, the hills end just under where their title and
  // subtitle end, so the sky sits at the same height on every tab.
  const handleTextLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    setTextBottom(layout.y + layout.height);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {textBottom !== null && (
        <HomeSkyBackdrop timeOfDay={getTimeOfDay(date)} bottom={textBottom + SKY_BOTTOM_BELOW_TEXT} />
      )}

      <View style={styles.actionRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show on calendar"
          accessibilityValue={isFiltering ? { text: 'Some events hidden' } : undefined}
          hitSlop={HIT_SLOP}
          onPress={onOpenFilters}
        >
          <View style={styles.iconBox}>
            <MoreIcon width={23} height={5} />
          </View>
        </Pressable>
        <View style={styles.trailingActions}>
          <Pressable accessibilityRole="button" accessibilityLabel="Add event" hitSlop={HIT_SLOP} onPress={onAddEvent}>
            <AddIcon width={24} height={24} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Search" hitSlop={HIT_SLOP} onPress={onOpenSearch}>
            <View style={styles.iconBox}>
              <SearchIcon width={20.5} height={20.5} />
            </View>
          </Pressable>
        </View>
      </View>

      {/* Takes up the same room as the other tabs' title and subtitle, using
          their styles, so it grows with the text size the same way. The month
          sits at the bottom of it. */}
      <View style={styles.textArea} onLayout={handleTextLayout}>
        <View
          style={styles.textSpacer}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text style={tabHeaderStyles.title}>Calendar</Text>
          <Text style={tabHeaderStyles.subtitle}>Calendar</Text>
        </View>

        <View style={styles.periodRow}>
          {/* Soft cream glow that keeps the label readable over the sky. */}
          <View pointerEvents="none" style={styles.labelBackdrop}>
            <LabelGlow width={252} height={82} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={previousLabel}
            hitSlop={HIT_SLOP}
            onPress={onPrevious}
            style={styles.arrowButton}
          >
            <ChevronLeftIcon width={9.9} height={13.9} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.periodLabel}>
            {title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={nextLabel}
            hitSlop={HIT_SLOP}
            onPress={onNext}
            style={styles.arrowButton}
          >
            {/* Figma draws the right arrow as the left one flipped. */}
            <View style={styles.flipped}>
              <ChevronLeftIcon width={9.9} height={13.9} />
            </View>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
