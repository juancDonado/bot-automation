import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/ui/components/page-header';

/** Stand-in for a screen that is not built yet. */
export function PlaceholderPage({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={title} />
      <p className="text-sm text-muted-foreground">{t('status.underConstruction')}</p>
    </>
  );
}
