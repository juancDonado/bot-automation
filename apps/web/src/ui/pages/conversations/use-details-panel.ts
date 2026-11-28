import { useState } from 'react';

// New key: the panel grew into the conversation details, so it starts open for everyone again.
const PREFERENCE_KEY = 'inbox-details-panel';

function readOpen(): boolean {
  try {
    return localStorage.getItem(PREFERENCE_KEY) !== 'closed';
  } catch {
    return true;
  }
}

/** Whether the details column next to the chat is open (it starts open); remembered per browser. */
export function useDetailsPanelOpen(): readonly [boolean, () => void] {
  const [open, setOpen] = useState(readOpen);
  const toggle = () =>
    setOpen((current) => {
      try {
        localStorage.setItem(PREFERENCE_KEY, current ? 'closed' : 'open');
      } catch {
        // Private mode or blocked storage: the choice just does not survive a reload.
      }
      return !current;
    });
  return [open, toggle] as const;
}
