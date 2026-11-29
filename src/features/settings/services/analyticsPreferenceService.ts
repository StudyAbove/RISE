import Storage from 'expo-sqlite/kv-store';

import { DEV_LOCAL_ANALYTICS_PREFERENCE } from '../../../lib/devFlags';
import { supabase } from '../../../lib/supabase';

/**
 * Whether the student turned off Analytics, so RISE stops saving their
 * history (such as recorded study sessions).
 *
 * The profile's analytics_disabled column is the source of truth, and the
 * database drops new study sessions while it's on. This device keeps a copy
 * so saving can be skipped right away without waiting on the network.
 */
const ANALYTICS_DISABLED_KEY =
  'rise.analyticsDisabled';

/** The last value saved on this device. Analytics is on until turned off. */
export function loadAnalyticsDisabled(): boolean {
  try {
    return Storage.getItemSync(ANALYTICS_DISABLED_KEY) === 'true';
  } catch (error) {
    console.log(
      'Could not load analytics preference:',
      error,
    );

    return false;
  }
}

function rememberAnalyticsDisabled(
  disabled: boolean,
): void {
  try {
    Storage.setItemSync(
      ANALYTICS_DISABLED_KEY,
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
 * Reads the choice from the student's profile and updates this device's copy.
 * Signed out, it falls back to this device's copy.
 */
export async function fetchAnalyticsDisabled(): Promise<boolean> {
  if (DEV_LOCAL_ANALYTICS_PREFERENCE) {
    return loadAnalyticsDisabled();
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return loadAnalyticsDisabled();
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('analytics_disabled')
    .eq('id', session.user.id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  const disabled =
    data?.analytics_disabled === true;

  rememberAnalyticsDisabled(disabled);

  return disabled;
}

/** Saves the choice to the student's profile, then to this device. */
export async function saveAnalyticsDisabled(
  disabled: boolean,
): Promise<void> {
  if (DEV_LOCAL_ANALYTICS_PREFERENCE) {
    rememberAnalyticsDisabled(disabled);
    return;
  }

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

  const { error } = await supabase
    .from('profiles')
    .update({ analytics_disabled: disabled })
    .eq('id', user.id);

  if (error) {
    throw error;
  }

  rememberAnalyticsDisabled(disabled);
}
