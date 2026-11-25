import { Link, useRouter } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/components/ui/button';

function StatusPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-[50vh] place-items-center p-6 text-center">
      <div className="grid max-w-md gap-3">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {children}
      </div>
    </div>
  );
}

function HomeLink() {
  const { t } = useTranslation();
  return (
    <Link to="/" className="text-sm text-info underline-offset-4 hover:underline">
      {t('status.home')}
    </Link>
  );
}

export function ForbiddenPage() {
  const { t } = useTranslation();
  return (
    <StatusPage title={t('status.forbiddenTitle')}>
      <p className="text-sm text-muted-foreground">{t('status.forbiddenBody')}</p>
      <HomeLink />
    </StatusPage>
  );
}

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <StatusPage title={t('status.notFoundTitle')}>
      <p className="text-sm text-muted-foreground">{t('status.notFoundBody')}</p>
      <HomeLink />
    </StatusPage>
  );
}

export function ErrorPage() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <StatusPage title={t('status.errorTitle')}>
      <p className="text-sm text-muted-foreground">{t('status.errorBody')}</p>
      <div>
        <Button variant="outline" onClick={() => void router.invalidate()}>
          {t('common.retry')}
        </Button>
      </div>
    </StatusPage>
  );
}
