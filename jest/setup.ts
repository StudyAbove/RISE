// Global setup that runs before every test file.

// Safe-area insets come from native code, so use the library's Jest mock
// (iPhone-like insets) instead.
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);

// The real Supabase client needs network access and env vars, so tests get a
// signed-out stand-in. Tests that need a signed-in user can override this
// with their own jest.mock('<path>/lib/supabase', ...).
jest.mock('../src/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({ data: { session: null } })),
      onAuthStateChange: jest.fn(() => ({
        data: {
          subscription: {
            unsubscribe: jest.fn(),
          },
        },
      })),
    },
    from: jest.fn(() => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
      }),
    })),
  },
}));

// Tests run as if Google sign-in is configured, like a real build. Tests of
// the unconfigured case clear this before loading the module under test.
process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ??=
  'test-ios-client-id.apps.googleusercontent.com';
