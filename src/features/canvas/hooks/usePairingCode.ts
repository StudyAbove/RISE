import { useCallback, useEffect, useState } from 'react';

import { createExtensionPairingCode, type ExtensionPairingCode } from '../../../repositories/canvasRepository';

/**
 * The code a student types into the Canvas extension to connect it (#22):
 * a fresh one whenever `active` turns on, ticking down once a second, with
 * a way to get a new one. Used by Settings → Canvas and onboarding.
 */
export function usePairingCode(active: boolean) {
  const [pairingCode, setPairingCode] = useState<ExtensionPairingCode | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => new Date());

  const getNewCode = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      setPairingCode(await createExtensionPairingCode());
    } catch (codeError) {
      console.log('Could not create an extension code:', codeError);
      setError('Could not get a code. Check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (active) getNewCode();
  }, [active, getNewCode]);

  // Ticks the countdown once a second while it's showing.
  useEffect(() => {
    if (!active) return;

    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, [active]);

  return {
    pairingCode,
    isLoading,
    error,
    now,
    isExpired: pairingCode !== null && pairingCode.expiresAt <= now,
    getNewCode,
  };
}
