import { useEffect } from 'react';
import { AppState } from 'react-native';

import { flushPendingBreakSessions } from '../repositories/pendingBreakSessions';

/** Retry saved breaks without blocking navigation or study sessions. */
export function usePendingBreakSync(): void {
  useEffect(() => {
    function retryPendingBreaks() {
      void flushPendingBreakSessions().catch((error: unknown) => {
        console.log('Pending break upload deferred:', error);
      });
    }

    retryPendingBreaks();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') retryPendingBreaks();
    });

    const interval = setInterval(() => {
      if (AppState.currentState === 'active') retryPendingBreaks();
    }, 60000);

    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, []);
}