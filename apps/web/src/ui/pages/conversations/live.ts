/**
 * Conversations change while people look at them: the open chat refreshes every 5 s, the list
 * every 10 s and the inbox counts every 15 s (also in the background, for the hand-off alert).
 * Everything goes through TanStack Query, so server-sent events can replace this later.
 */
export const LIVE_DETAIL = { refetchInterval: 5_000, refetchOnWindowFocus: true } as const;
export const LIVE_LIST = { refetchInterval: 10_000, refetchOnWindowFocus: true } as const;
export const LIVE_COUNTS = { refetchInterval: 15_000, refetchIntervalInBackground: true } as const;
