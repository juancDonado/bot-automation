import { http, HttpResponse } from 'msw';
import { server } from './msw-server';

/** Users as the API returns them. */
export const OWNER = {
  id: 'user_owner',
  email: 'ana@casanebula.com',
  name: 'Ana Torres',
  role: 'TENANT_OWNER',
  tenantId: 'tenant_1',
  mustChangePassword: false,
  locale: null,
};
export const AGENT = {
  ...OWNER,
  id: 'user_agent',
  email: 'pedro@casanebula.com',
  name: 'Pedro Díaz',
  role: 'TENANT_AGENT',
};
export const ADMIN = {
  id: 'user_admin',
  email: 'admin@botportal.test',
  name: 'Juan Admin',
  role: 'PLATFORM_ADMIN',
  tenantId: null,
  mustChangePassword: false,
  locale: null,
};

export const TENANTS = [
  {
    id: 'tenant_1',
    name: 'Casa Nébula',
    isActive: true,
    channels: ['WHATSAPP'],
    userCount: 2,
    conversationsLast30Days: 44,
    subscription: null,
  },
  {
    id: 'tenant_2',
    name: 'Dental Sonrisa',
    isActive: true,
    channels: [],
    userCount: 1,
    conversationsLast30Days: 0,
    subscription: null,
  },
];

export const unauthorized = () => HttpResponse.json({ message: 'Unauthorized' }, { status: 401 });

/**
 * Who `GET /portal/auth/me` says is signed in (null = nobody). An owner also gets
 * their company without subscription (the layout asks for it, for the expiry banner);
 * a test can answer it differently with its own handler.
 */
export function signedInAs(user: (Record<string, unknown> & { tenantId?: string | null }) | null): void {
  server.use(http.get('/portal/auth/me', () => (user ? HttpResponse.json({ user }) : unauthorized())));
  // The layout polls the inbox counts (hand-off alert) for any company on screen.
  if (user) conversationCountsAre();
  // An open conversation shows its contact panel next to the chat.
  if (user) contactProfileIs();
  // The inbox offers the company's tags (none unless a test says so).
  if (user) tagsAre();
  // The details panel offers the pipeline stages.
  if (user) pipelineStagesAre();
  if (user?.tenantId) {
    const view = { id: user.tenantId, name: 'Casa Nébula', isActive: true, channels: ['WHATSAPP'], subscription: null };
    server.use(http.get(`/portal/tenants/${user.tenantId}`, () => HttpResponse.json(view)));
  }
}

export function tenantsAre(tenants: readonly object[] = TENANTS): void {
  server.use(http.get('/portal/tenants', () => HttpResponse.json({ tenants })));
}

export const PLATFORM_AI_ENGINE = {
  provider: 'PLATFORM',
  model: 'gpt-4o-mini',
  baseUrl: null,
  apiKeyMasked: null,
  lastError: null,
};

/** What `GET /portal/tenants/:id/ai-engine` answers (platform admin screens). */
export function aiEngineIs(view: object = PLATFORM_AI_ENGINE, tenantId = 'tenant_1'): void {
  server.use(http.get(`/portal/tenants/${tenantId}/ai-engine`, () => HttpResponse.json(view)));
}

export const CONTACT_PROFILE = {
  contact: { externalId: '5219933333333', displayName: 'Laura Gómez' },
  channel: 'WHATSAPP',
  firstContactAt: '2026-11-01T14:00:00.000Z',
  inboundMessages: 1,
  leads: 0,
  latestLead: null,
};

/** What `GET .../conversations/:id/contact` answers (any conversation unless one is given). */
export function contactProfileIs(profile: object = CONTACT_PROFILE, conversationId = ':conversationId'): void {
  server.use(
    http.get(`/portal/tenants/:tenantId/conversations/${conversationId}/contact`, () =>
      HttpResponse.json({ contact: profile }),
    ),
  );
}

/** The default pipeline as the API lists it (board order). */
export const STAGES = [
  { id: 'st_new', name: null, preset: 'new', color: 'blue', kind: 'OPEN', position: 0 },
  { id: 'st_contacted', name: null, preset: 'contacted', color: 'yellow', kind: 'OPEN', position: 1 },
  { id: 'st_proposal', name: 'Cotización', preset: 'proposal', color: 'purple', kind: 'OPEN', position: 2 },
  { id: 'st_won', name: null, preset: 'won', color: 'green', kind: 'WON', position: 0 },
  { id: 'st_lost', name: null, preset: 'lost', color: 'red', kind: 'LOST', position: 0 },
];

/** What `GET /portal/tenants/:id/pipeline/stages` answers (any company). */
export function pipelineStagesAre(stages: readonly object[] = STAGES): void {
  server.use(http.get('/portal/tenants/:tenantId/pipeline/stages', () => HttpResponse.json({ stages })));
}

/** What `GET /portal/tenants/:id/tags` answers (any company unless one is given). */
export function tagsAre(tags: readonly object[] = [], tenantId = ':tenantId'): void {
  server.use(http.get(`/portal/tenants/${tenantId}/tags`, () => HttpResponse.json({ tags })));
}

export const NO_COUNTS = { all: 0, unassigned: 0, mine: 0, leads: 0 };

/** What `GET /portal/tenants/:id/conversations/counts` answers (any company unless one is given). */
export function conversationCountsAre(counts: object = NO_COUNTS, tenantId = ':tenantId'): void {
  server.use(http.get(`/portal/tenants/${tenantId}/conversations/counts`, () => HttpResponse.json(counts)));
}
