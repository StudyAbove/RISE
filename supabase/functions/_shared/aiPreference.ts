// Whether a student turned off AI features in the RISE app's Settings.
// Every Edge Function that calls a model checks this first.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const AI_DISABLED_CODE = 'ai_disabled';

export const AI_DISABLED_MESSAGE = 'AI features are turned off in RISE Settings.';

/** True when the student turned AI off. A missing profile counts as on. */
export async function isAiDisabled(client: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await client
    .from('profiles')
    .select('ai_disabled')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data?.ai_disabled === true;
}
