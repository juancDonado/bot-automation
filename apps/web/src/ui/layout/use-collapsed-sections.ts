import { useCallback, useState } from 'react';

const STORAGE_KEY = 'sidebar.collapsed';

function read(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === 'string') : [];
  } catch {
    return [];
  }
}

function write(keys: readonly string[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // Private mode or blocked storage: the menu still folds, it just is not remembered.
  }
}

/** Which sections of the menu the user folded, remembered in this browser. */
export function useCollapsedSections() {
  const [collapsed, setCollapsed] = useState<readonly string[]>(read);

  const toggle = useCallback((key: string) => {
    setCollapsed((current) => {
      const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
      write(next);
      return next;
    });
  }, []);

  return { isCollapsed: (key: string) => collapsed.includes(key), toggle };
}
