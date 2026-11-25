import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Language, SessionUser } from '@/domain/user';
import { useServices } from '@/ui/services-context';
import { SESSION_KEY } from '@/ui/session';
import { applyLanguage, isLanguage } from './i18n';

/** Shows the portal in the language the signed-in user chose, on any device they sign in from. */
export function useUserLanguage(user: SessionUser): void {
  useEffect(() => {
    if (user.locale) applyLanguage(user.locale);
  }, [user.locale]);
}

/** The language on screen and how to change it: at once on screen, then saved on the user. */
export function useLanguage() {
  const { i18n } = useTranslation();
  const { auth } = useServices();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (language: Language) => auth.setLanguage(language),
    onSuccess: (user) => queryClient.setQueryData(SESSION_KEY, user),
  });
  const language: Language = isLanguage(i18n.language) ? i18n.language : 'es';

  const setLanguage = (next: Language) => {
    applyLanguage(next);
    save.mutate(next);
  };
  return { language, setLanguage };
}
