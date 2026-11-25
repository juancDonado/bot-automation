import 'i18next';
import type { es } from './locales/es';

// Typed keys: `t('auth.login.title')` is checked against the Spanish source at build time.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof es };
    returnNull: false;
  }
}
