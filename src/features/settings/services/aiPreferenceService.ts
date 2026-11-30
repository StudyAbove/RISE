import Storage from 'expo-sqlite/kv-store';

import { DEV_LOCAL_AI_PREFERENCE } from '../../../lib/devFlags';
import { supabase } from '../../../lib/supabase';

/**
 * Whether the student turned off RISE's AI features (time estimates,
 * microtask plans, extension emails and the extension's syllabus pull).
 *
 * The profile's ai_disabled column is the source of truth, and every AI Edge
 * Function checks it. This device keeps a copy for each account, so screens
 * can read the choice right away without waiting on the network, and another
 * student signing in on the same device starts with their own choice.
 */
function storageKey(userId: string): string {
  return `rise.aiDisabled.${userId}`;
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
      'Could not load AI preference:',
      error,
    );

    return false;
  }
}

function rememberAiDisabled(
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
      'Could not save AI preference:',
      error,
    );
  }
}

/**
 * The signed-in student's last choice saved on this device. AI is on until
 * they turn it off, and for no one signed in.
 */
export async function loadAiDisabled(): Promise<boolean> {
  try {
    const userId = await getSignedInUserId();

    return userId ? readStoredChoice(userId) : false;
  } catch (error) {
    console.log(
      'Could not load AI preference:',
      error,
    );

    return false;
  }
}

/**
 * Reads the choice from the student's profile and updates this device's copy.
 * With no one signed in, AI counts as on.
 */
export async function fetchAiDisabled(): Promise<boolean> {
  const userId = await getSignedInUserId();

  if (!userId) {
    return false;
  }

  if (DEV_LOCAL_AI_PREFERENCE) {
    return readStoredChoice(userId);
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('ai_disabled')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  const disabled =
    data?.ai_disabled === true;

  rememberAiDisabled(userId, disabled);

  return disabled;
}

/**
 * Saves the choice to the student's profile, then to this device. Throws
 * unless the profile comes back with the new value, since an update that
 * matches no profile doesn't report an error on its own.
 */
export async function saveAiDisabled(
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

  if (DEV_LOCAL_AI_PREFERENCE) {
    rememberAiDisabled(user.id, disabled);
    return;
  }

  const { data, error } = await supabase
    .from('profiles')
    .update({ ai_disabled: disabled })
    .eq('id', user.id)
    .select('ai_disabled')
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (data?.ai_disabled !== disabled) {
    throw new Error('The profile was not updated.');
  }

  rememberAiDisabled(user.id, disabled);
}
