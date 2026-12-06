import { Linking, Pressable, Text, View } from 'react-native';

import MapPinIcon from '../../../../assets/icons/calendar/details/map-pin.svg';
import type { OfficeHoursSlot } from '../../../repositories/officeHoursRepository';
import { getLinkLabel, getOfficeHoursWeek } from '../utils/officeHours';
import { styles } from './OfficeHoursWeek.styles';

type Props = {
  slots: OfficeHoursSlot[];
  professorName: string | null;
  /** The class's color and its light tint. */
  accent: { color: string; tint: string };
};

const FULL_DAY_NAMES: Record<string, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
};

/** Opens a link from the syllabus. Ignores anything that isn't a web link. */
function openLink(url: string) {
  if (/^https?:\/\//i.test(url)) Linking.openURL(url).catch(() => {});
}

/**
 * The syllabus's office hours at a glance (#74, #75): a week strip with the
 * office hours days lit up in the class's color and their times underneath,
 * then the room and any Zoom or booking link as tappable chips.
 */
export function OfficeHoursWeek({ slots, professorName, accent }: Props) {
  const week = getOfficeHoursWeek(slots);
  const rooms = [...new Set(slots.map((slot) => slot.location).filter(Boolean))] as string[];
  const links = [...new Set(slots.map((slot) => slot.bookingLink).filter(Boolean))] as string[];
  const byAppointment = slots.some((slot) => slot.dayOfWeek === null);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Office hours{professorName ? ` with ${professorName}` : ''}</Text>

      {/* Two days to a row (Mon Tue, then Wed Thu), so times fit in full. */}
      <View style={styles.week}>
        {week.map((day) => {
          const has = day.sessions.length > 0;

          return (
            <View
              key={day.dayOfWeek}
              accessible
              accessibilityLabel={
                has ? `${FULL_DAY_NAMES[day.name]}: ${day.sessions.join(', ')}` : `${FULL_DAY_NAMES[day.name]}: none`
              }
              style={[styles.day, has && { backgroundColor: accent.tint }]}
            >
              <View style={styles.dayHeader}>
                <View style={[styles.dayCircle, has ? { backgroundColor: accent.color } : styles.dayCircleOff]}>
                  <Text style={[styles.dayLetter, !has && styles.off]}>{day.name.slice(0, 1)}</Text>
                </View>
                <Text style={[styles.dayName, !has && styles.off]}>{FULL_DAY_NAMES[day.name]}</Text>
              </View>
              {has ? (
                day.sessions.map((session) => (
                  <Text key={session} numberOfLines={1} adjustsFontSizeToFit style={styles.sessionText}>
                    {session}
                  </Text>
                ))
              ) : (
                <Text style={[styles.sessionText, styles.off]}>No office hours</Text>
              )}
            </View>
          );
        })}
      </View>

      {byAppointment && <Text style={styles.note}>Also by appointment.</Text>}

      {(rooms.length > 0 || links.length > 0) && (
        <View style={styles.chips}>
          {rooms.map((room) => (
            <View key={room} accessible accessibilityLabel={`Office: ${room}`} style={styles.chip}>
              <MapPinIcon width={16} height={16} />
              <Text style={styles.chipText}>{room}</Text>
            </View>
          ))}
          {links.map((link) => (
            <Pressable
              key={link}
              accessibilityRole="link"
              accessibilityHint={link}
              onPress={() => openLink(link)}
              style={({ pressed }) => [styles.chip, styles.linkChip, pressed && styles.pressed]}
            >
              <Text style={[styles.chipText, styles.linkText]}>{getLinkLabel(link)}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
