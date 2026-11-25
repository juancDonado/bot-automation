import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { SelectMenu } from '@/ui/components/ui/select-menu';
import { TENANTS_KEY } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';

/** Company screens the switcher can stay on when the admin picks another company. */
const SECTION_ROUTES = {
  dashboard: '/t/$tenantId/dashboard',
  conversations: '/t/$tenantId/conversations',
  channels: '/t/$tenantId/channels',
  hours: '/t/$tenantId/hours',
  bot: '/t/$tenantId/bot',
} as const;
type Section = keyof typeof SECTION_ROUTES;

function currentSection(pathname: string): Section {
  const section = /^\/t\/[^/]+\/([^/]+)/.exec(pathname)?.[1];
  return section !== undefined && section in SECTION_ROUTES ? (section as Section) : 'dashboard';
}

/** Platform admin only: picks the company whose screens are shown. */
export function CompanySwitcher({ tenantId }: { tenantId: string | undefined }) {
  const { t } = useTranslation();
  const { tenants } = useServices();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const companies = useQuery({ queryKey: TENANTS_KEY, queryFn: () => tenants.list() });
  const labelId = useId();

  return (
    <div className="mb-6 grid gap-1.5 text-xs text-sidebar-foreground">
      <span id={labelId}>{t('layout.company')}</span>
      <SelectMenu
        aria-labelledby={labelId}
        variant="sidebar"
        value={tenantId ?? ''}
        disabled={!companies.data}
        placeholder={companies.isError ? t('layout.companiesFailed') : t('layout.pickCompany')}
        searchPlaceholder={t('layout.searchCompany')}
        options={companies.data?.map((company) => ({ value: company.id, label: company.name })) ?? []}
        onChange={(id) => void navigate({ to: SECTION_ROUTES[currentSection(pathname)], params: { tenantId: id } })}
      />
    </div>
  );
}
