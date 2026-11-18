/** Conversations change while people look at them: refresh on focus and every 30 s. */
export const LIVE = { refetchInterval: 30_000, refetchOnWindowFocus: true } as const;
