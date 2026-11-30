import Storage from 'expo-sqlite/kv-store';

import { DEV_LOCAL_ANALYTICS_PREFERENCE } from '../../../lib/devFlags';
import { supabase } from '../../../lib/supabase';

/**
 * Whether the student turned off Analytics, so RISE stops saving their
 * history (recorded study sessions and mood check-ins).
 *
 * The profile's analytics_disabled column is the source of truth, and the
 * database drops new history while it's on. This device keeps a copy for each
 * account, so saving can be skipped right away without waiting on the
 * network, and another student signing in on the same device starts with
 * their own choice.
 */
function storageKey(userId: string): string {
  return `rise.analyticsDisabled.${userId}`;
}

/** The signed-in student's ID from the saved session, without a network call. */
async function getSignedInUserId(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  return session?.user.id ?? null;
}

function readStoredChoice(userId: string): boolean {
  try {
    return Storage.getItemSync(storageKey(userId)) === 'true';
  } catch (error) {
    console.log(
      'Could not load analytics preference:',
      error,
    );

    return false;
  }
}

function rememberAnalyticsDisabled(
  userId: string,
  disabled: boolean,
): void {
  try {
    Storage.setItemSync(
      storageKey(userId),
      disabled ? 'true' : 'false',
    );
  } catch (error) {
    console.log(
      'Could not save analytics preference:',
      error,
    );
  }
}

/**
 * The signed-in student's last choice saved on this device. Analytics is on
 * until they turn it off, and for no one signed in.
 */
export async function loadAnalyticsDisabled(): Promise<boolean> {
  try {
    const userId = await getSignedInUserId();

    return userId ? readStoredChoice(userId) : false;
  } catch (error) {
    console.log(
      'Could not load analytics preference:',
      error,
    );

    return false;
  }
}

/**
 * Reads the choice from the student's profile and updates this device's copy.
 * With no one signed in, Analytics counts as on.
 */
export async function fetchAnalyticsDisabled(): Promise<boolean> {
  const userId = await getSignedInUserId();

  if (!userId) {
    return false;
  }

  if (DEV_LOCAL_ANALYTICS_PREFERENCE) {
    return readStoredChoice(userId);
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('analytics_disabled')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  const disabled =
    data?.analytics_disabled === true;

  rememberAnalyticsDisabled(userId, disabled);

  return disabled;
}

/**
 * Saves the choice to the student's profile, then to this device. Throws
 * unless the profile comes back with the new value, since an update that
 * matches no profile doesn't report an error on its own.
 */
export async function saveAnalyticsDisabled(
  disabled: boolean,
): Promise<void> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    throw userError;
  }

  if (!user) {
    throw new Error('No signed-in user was found.');
  }

  if (DEV_LOCAL_ANALYTICS_PREFERENCE) {
    rememberAnalyticsDisabled(user.id, disabled);
    return;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({ analytics_disabled: disabled })
    .eq('id', user.id)
    .select('analytics_disabled')
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (data?.analytics_disabled !== disabled) {
    throw new Error('The profile was not updated.');
  }

  rememberAnalyticsDisabled(user.id, disabled);
}
