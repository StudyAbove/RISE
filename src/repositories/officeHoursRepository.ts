import { DEV_SKIP_AUTH } from '../lib/devFlags';
import { supabase } from '../lib/supabase';

/**
 * One office-hours entry from a class's syllabus (#74), read by the
 * syllabus extraction (#91). An appointment-only entry has no day or times.
 */
export type OfficeHoursSlot = {
  /** 0 = Sunday … 6 = Saturday, or null for "by appointment". */
  dayOfWeek: number | null;
  /** "HH:MM", 24-hour, in the class's local time. */
  start: string | null;
  end: string | null;
  location: string | null;
  /** A booking page, or a Zoom link for the meeting itself. */
  bookingLink: string | null;
  /** True when the student must book or ask first. */
  requiredBooking: boolean;
};

export type OfficeHoursInfo = {
  professorName: string | null;
  professorEmail: string | null;
  slots: OfficeHoursSlot[];
};

type OfficeHoursRow = {
  day_of_week: number | null;
  start_time: string | null;
  end_time: string | null;
  office_location: string | null;
  booking_link: string | null;
  required_booking: boolean;
};

/** "13:00:00" → "13:00". */
function toTime(value: string | null): string | null {
  return value ? value.slice(0, 5) : null;
}

/**
 * The office hours found in a class's syllabus, or null when the class has
 * no syllabus saved yet. Row-level security limits it to the student's own
 * classes.
 */
export async function fetchOfficeHours(courseId: string): Promise<OfficeHoursInfo | null> {
  if (DEV_SKIP_AUTH) {
    return null;
  }

  const { data, error } = await supabase
    .from('syllabi')
    .select(
      'professor_name, professor_email, office_hours(day_of_week, start_time, end_time, office_location, booking_link, required_booking)',
    )
    .eq('course_id', courseId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) return null;

  const row = data as unknown as {
    professor_name: string | null;
    professor_email: string | null;
    office_hours: OfficeHoursRow[] | null;
  };

  return {
    professorName: row.professor_name?.trim() || null,
    professorEmail: row.professor_email?.trim() || null,
    slots: (row.office_hours ?? []).map((slot) => ({
      dayOfWeek: slot.day_of_week,
      start: toTime(slot.start_time),
      end: toTime(slot.end_time),
      location: slot.office_location?.trim() || null,
      bookingLink: slot.booking_link?.trim() || null,
      requiredBooking: slot.required_booking,
    })),
  };
}
