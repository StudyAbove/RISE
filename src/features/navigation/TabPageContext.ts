import { createContext } from 'react';

/**
 * True for screens opened inside a tab's stack, where the tab bar sits below
 * them and already leaves room for the home indicator. False for screens on
 * the root stack, which cover the tab bar.
 */
export const TabPageContext = createContext(false);
