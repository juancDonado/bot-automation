import { useState } from 'react';

const PREFERENCE_KEY = 'inbox-contact-panel';

function readOpen(): boolean {
  try {
    return localStorage.getItem(PREFERENCE_KEY) !== 'closed';
  } catch {
    return true;
  }
}

/** Whether the contact column next to the chat is open; remembered per browser. */
export function useContactPanelOpen(): readonly [boolean, () => void] {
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
