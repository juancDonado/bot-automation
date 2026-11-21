import { useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from '@tanstack/react-router';
import { ChevronDown } from 'lucide-react';
import { TENANTS_KEY } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';

/** Company screens the switcher can stay on when the admin picks another company. */
const SECTION_ROUTES = {
  dashboard: '/t/$tenantId/dashboard',
  conversations: '/t/$tenantId/conversations',
  channels: '/t/$tenantId/channels',
  bot: '/t/$tenantId/bot',
} as const;
type Section = keyof typeof SECTION_ROUTES;

function currentSection(pathname: string): Section {
  const section = /^\/t\/[^/]+\/([^/]+)/.exec(pathname)?.[1];
  return section !== undefined && section in SECTION_ROUTES ? (section as Section) : 'dashboard';
}

/** Platform admin only: picks the company whose screens are shown. */
export function CompanySwitcher({ tenantId }: { tenantId: string | undefined }) {
  const { tenants } = useServices();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const companies = useQuery({ queryKey: TENANTS_KEY, queryFn: () => tenants.list() });

  return (
    <label className="relative mb-3.5 block rounded-lg border bg-panel2 px-2.5 py-2 text-xs text-muted focus-within:ring-2 focus-within:ring-cy/70">
      Empresa
      <select
        className="block w-full cursor-pointer appearance-none truncate bg-transparent pr-5 text-[13px] text-text focus-visible:ring-0 [&>option]:bg-panel"
        value={tenantId ?? ''}
        disabled={!companies.data}
        onChange={(event) => {
          if (!event.target.value) return;
          void navigate({ to: SECTION_ROUTES[currentSection(pathname)], params: { tenantId: event.target.value } });
        }}
      >
        <option value="">{companies.isError ? 'No se pudieron cargar' : 'Elegí una empresa'}</option>
        {companies.data?.map((company) => (
          <option key={company.id} value={company.id}>
            {company.name}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute bottom-2.5 right-2.5 h-3.5 w-3.5 text-text" aria-hidden />
    </label>
  );
}
