import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LIVE_COUNTS } from '@/ui/pages/conversations/live';
import { conversationCountsKey } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';

const PREFERENCE_KEY = 'inbox-alerts';

function readPreference(): boolean {
  try {
    return localStorage.getItem(PREFERENCE_KEY) === 'on';
  } catch {
    return false;
  }
}

function writePreference(on: boolean): void {
  try {
    localStorage.setItem(PREFERENCE_KEY, on ? 'on' : 'off');
  } catch {
    // Private mode or blocked storage: the preference just does not survive a reload.
  }
}

/** Two short tones; silently nothing when the browser has no Web Audio or blocks it. */
function chime(): void {
  try {
    const context = new AudioContext();
    [880, 660].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.value = 0.08;
      oscillator.connect(gain).connect(context.destination);
      const start = context.currentTime + index * 0.18;
      oscillator.start(start);
      oscillator.stop(start + 0.15);
    });
    // Browsers cap open audio contexts: close it once both tones ended.
    setTimeout(() => void context.close().catch(() => undefined), 600);
  } catch {
    // No sound available.
  }
}

function canNotify(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

/**
 * Polls the inbox counts of the company on screen (every 15 s, also in the background) and,
 * when a new conversation waits for a person with nobody on it, plays a chime and shows a
 * browser notification — only if the person turned alerts on. The tab title always carries
 * how many wait. The first answer only sets the baseline: loading the portal never alerts.
 */
export function useInboxAlerts(tenantId: string | undefined, enabled: boolean) {
  const { t } = useTranslation();
  const { conversations } = useServices();
  const router = useRouter();
  const [alertsOn, setAlertsOn] = useState(readPreference);
  const previous = useRef<number | undefined>(undefined);
  const active = enabled && tenantId !== undefined;
  const query = useQuery({
    queryKey: conversationCountsKey(tenantId ?? ''),
    queryFn: () => conversations.counts(tenantId ?? ''),
    enabled: active,
    ...LIVE_COUNTS,
  });
  const unassigned = active ? (query.data?.unassigned ?? 0) : 0;

  useEffect(() => {
    previous.current = undefined;
  }, [tenantId]);

  useEffect(() => {
    if (!active || query.data === undefined) return;
    const before = previous.current;
    previous.current = query.data.unassigned;
    if (before === undefined || query.data.unassigned <= before || !alertsOn) return;
    chime();
    if (canNotify()) {
      try {
        const notification = new Notification(t('alerts.title'), { body: t('alerts.body') });
        notification.onclick = () => {
          window.focus();
          if (tenantId !== undefined) {
            void router.navigate({ to: '/t/$tenantId/conversations', params: { tenantId } });
          }
        };
      } catch {
        // Some browsers (Android Chrome) only allow notifications from a service worker.
      }
    }
  }, [active, alertsOn, query.data, router, t, tenantId]);

  useEffect(() => {
    const title = t('common.appName');
    document.title = unassigned > 0 ? `(${unassigned}) ${title}` : title;
  }, [t, unassigned]);

  const toggleAlerts = useCallback(() => {
    const next = !alertsOn;
    if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      void Notification.requestPermission();
    }
    writePreference(next);
    setAlertsOn(next);
  }, [alertsOn]);

  return { unassigned, alertsOn, toggleAlerts };
}
