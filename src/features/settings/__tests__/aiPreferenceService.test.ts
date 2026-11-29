import { supabase } from '../../../lib/supabase';
import {
  fetchAiDisabled,
  loadAiDisabled,
  saveAiDisabled,
} from '../services/aiPreferenceService';

const mockStore = new Map<string, string>();

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStore.get(key) ?? null,
    setItemSync: (key: string, value: string) => {
      mockStore.set(key, value);
    },
  },
}));

// The local testing mode: nothing goes to Supabase.
jest.mock('../../../lib/devFlags', () => ({
  DEV_LOCAL_AI_PREFERENCE: true,
}));

describe('aiPreferenceService with DEV_LOCAL_AI_PREFERENCE', () => {
  beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
  });

  it('starts with AI on', async () => {
    expect(loadAiDisabled()).toBe(false);
    await expect(fetchAiDisabled()).resolves.toBe(false);
  });

  it('saves and reads the choice on this device only', async () => {
    await saveAiDisabled(true);

    expect(loadAiDisabled()).toBe(true);
    await expect(fetchAiDisabled()).resolves.toBe(true);

    await saveAiDisabled(false);

    expect(loadAiDisabled()).toBe(false);
    expect(supabase.from).not.toHaveBeenCalled();
    expect(supabase.auth.getSession).not.toHaveBeenCalled();
  });
});
