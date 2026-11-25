import { Languages } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, type Language } from '@/domain/user';
import { SelectMenu } from '@/ui/components/ui/select-menu';
import { applyLanguage, currentLanguage } from '@/ui/i18n/i18n';
import { useLanguage } from '@/ui/i18n/use-language';
import { cn } from '@/ui/lib/cn';

interface PickerProps {
  value: Language;
  onChange: (language: Language) => void;
  variant: 'field' | 'sidebar';
  className?: string;
}

function LanguagePicker({ value, onChange, variant, className }: PickerProps) {
  const { t } = useTranslation();
  const labelId = useId();
  return (
    <div className={cn('flex items-center gap-2 text-xs', className)}>
      <Languages className="h-3.5 w-3.5 flex-none" aria-hidden />
      <span id={labelId} className="sr-only">
        {t('language.label')}
      </span>
      <SelectMenu
        aria-labelledby={labelId}
        variant={variant}
        value={value}
        searchable={false}
        // Each language is named in itself, so anyone finds theirs.
        options={LANGUAGES.map((language) => ({
          value: language,
          label: t(`language.${language}`, { lng: language }),
        }))}
        onChange={onChange}
        className="flex-1"
      />
    </div>
  );
}

/** In the menu: the signed-in user's language, saved on their account. */
export function LanguageMenu({ className }: { className?: string }) {
  const { language, setLanguage } = useLanguage();
  return <LanguagePicker value={language} onChange={setLanguage} variant="sidebar" className={className} />;
}

/** Before signing in: only this browser's language (saved on the account once signed in). */
export function GuestLanguageMenu({ className }: { className?: string }) {
  useTranslation(); // Re-render when the language changes.
  return <LanguagePicker value={currentLanguage()} onChange={applyLanguage} variant="field" className={className} />;
}
