import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LANGUAGES, type Language } from '@/domain/user';
import { en } from './locales/en';
import { es } from './locales/es';

const STORAGE_KEY = 'portal-language';

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.includes(value as Language);
}

/** The browser's language when the portal speaks it; Spanish otherwise. */
export function browserLanguage(): Language {
  const preferred = typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]);
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    if (isLanguage(base)) return base;
  }
  return 'es';
}

/** The last language used on this browser, so the login screen opens in it before any session. */
function rememberedLanguage(): Language | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isLanguage(stored) ? stored : null;
  } catch {
    return null;
  }
}

/** Translations are bundled (two small files): ready synchronously, no loading state. */
void i18next.use(initReactI18next).init({
  resources: { es: { translation: es }, en: { translation: en } },
  lng: rememberedLanguage() ?? browserLanguage(),
  fallbackLng: 'es',
  supportedLngs: [...LANGUAGES],
  interpolation: { escapeValue: false }, // React already escapes.
  returnNull: false,
  initAsync: false,
});

/** Shows the portal in `language`: texts, number/date formats and the page's `lang`. */
export function applyLanguage(language: Language): void {
  if (i18next.language !== language) void i18next.changeLanguage(language);
  document.documentElement.lang = language;
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Private mode: the next visit just starts from the browser language.
  }
}

/** The language on screen. */
export function currentLanguage(): Language {
  return isLanguage(i18next.language) ? i18next.language : 'es';
}

document.documentElement.lang = currentLanguage();

export { i18next as i18n };
