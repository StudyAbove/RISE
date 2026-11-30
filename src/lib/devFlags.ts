/**
 * Development-only switches, read from .env. They are always off in release
 * builds because `__DEV__` is false there.
 */

/**
 * Saves the Analytics choice on this device only instead of the Supabase
 * profile, so it can be tested before the analytics_disabled migration is
 * deployed. Turn on with EXPO_PUBLIC_DEV_LOCAL_ANALYTICS_PREFERENCE=true in .env.
 */
export const DEV_LOCAL_ANALYTICS_PREFERENCE =
  __DEV__ && process.env.EXPO_PUBLIC_DEV_LOCAL_ANALYTICS_PREFERENCE === 'true';

/**
 * Skips login and shows sample data instead of Supabase data, for testing
 * screens without a magic link. Turn on with EXPO_PUBLIC_DEV_SKIP_AUTH=true in .env.
 */
export const DEV_SKIP_AUTH =
  __DEV__ && process.env.EXPO_PUBLIC_DEV_SKIP_AUTH === 'true';

/**
 * Saves the AI assistance choice on this device only instead of the Supabase
 * profile, so it can be tested before the ai_disabled migration is deployed.
 * The Edge Functions don't see it in this mode; the app does. Turn on with
 * EXPO_PUBLIC_DEV_LOCAL_AI_PREFERENCE=true in .env.
 */
export const DEV_LOCAL_AI_PREFERENCE =
  __DEV__ && process.env.EXPO_PUBLIC_DEV_LOCAL_AI_PREFERENCE === 'true';
