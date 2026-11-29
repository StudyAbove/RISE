import Storage from 'expo-sqlite/kv-store';

import { DEV_LOCAL_AI_PREFERENCE } from '../../../lib/devFlags';
import { supabase } from '../../../lib/supabase';

/**
 * Whether the student turned off RISE's AI features (time estimates,
 * microtask plans, extension emails and the extension's syllabus pull).
 *
 * The profile's ai_disabled column is the source of truth, and every AI Edge
 * Function checks it. This device keeps a copy so screens can read the choice
 * right away without waiting on the network.
 */
const AI_DISABLED_KEY =
  'rise.aiDisabled';

/** The last value saved on this device. AI is on until turned off. */
export function loadAiDisabled(): boolean {
  try {
    return Storage.getItemSync(AI_DISABLED_KEY) === 'true';
  } catch (error) {
    console.log(
      'Could not load AI preference:',
      error,
    );

    return false;
  }
}

function rememberAiDisabled(
  disabled: boolean,
): void {
  try {
    Storage.setItemSync(
      AI_DISABLED_KEY,
      disabled ? 'true' : 'false',
    );
  } catch (error) {
    console.log(
      'Could not save AI preference:',
      error,
    );
  }
}

/**
 * Reads the choice from the student's profile and updates this device's copy.
 * Signed out, it falls back to this device's copy.
 */
export async function fetchAiDisabled(): Promise<boolean> {
  if (DEV_LOCAL_AI_PREFERENCE) {
    return loadAiDisabled();
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) {
    return loadAiDisabled();
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('ai_disabled')
    .eq('id', session.user.id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  const disabled =
    data?.ai_disabled === true;

  rememberAiDisabled(disabled);

  return disabled;
}

/** Saves the choice to the student's profile, then to this device. */
export async function saveAiDisabled(
  disabled: boolean,
): Promise<void> {
  if (DEV_LOCAL_AI_PREFERENCE) {
    rememberAiDisabled(disabled);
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
    .update({ ai_disabled: disabled })
    .eq('id', user.id);

  if (error) {
    throw error;
  }

  rememberAiDisabled(disabled);
}
