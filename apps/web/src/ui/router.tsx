import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router';
import type { Services } from '@/application/services';
import { can, type PortalAction } from '@/domain/permissions';
import type { SessionUser } from '@/domain/user';
import { AppLayout } from './layout/app-layout';
import { ChangePasswordPage } from './pages/auth/change-password-page';
import { LoginPage } from './pages/auth/login-page';
import { BotPage } from './pages/bot/bot-page';
import { type BotSearch, isBotTab } from './pages/bot/bot-tabs';
import { type DashboardSearch, isDashboardTab } from './pages/dashboard/dashboard-tabs';
import { ChannelsPage } from './pages/channels/channels-page';
import { HoursPage } from './pages/hours/hours-page';
import { PipelinePage } from './pages/pipeline/pipeline-page';
import { TagsPage } from './pages/tags/tags-page';
import { CompaniesPage } from './pages/companies/companies-page';
import { CompanyDetailPage } from './pages/companies/company-detail-page';
import { ConversationsPage } from './pages/conversations/conversations-page';
import { DashboardPage } from './pages/dashboard/dashboard-page';
import { ErrorPage, ForbiddenPage, NotFoundPage } from './pages/status-pages';
import { PlansPage } from './pages/plans/plans-page';
import { UsersPage } from './pages/users/users-page';
import { sessionQuery } from './session';

export interface RouterContext {
  queryClient: QueryClient;
  services: Services;
}

export interface LoginSearch {
  /** Path to return to after signing in. */
  redirect?: string;
  /** 1 when the user got here because their session ended. */
  expired?: number;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({ component: Outlet });

/** Typed redirect to where a user lands after signing in (see `homePath`). */
function redirectHome(user: SessionUser) {
  return user.tenantId === null
    ? redirect({ to: '/companies' })
    : redirect({ to: '/t/$tenantId/dashboard', params: { tenantId: user.tenantId } });
}

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    ...(typeof search.redirect === 'string' && { redirect: search.redirect }),
    ...(search.expired !== undefined && { expired: 1 }),
  }),
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData(sessionQuery(context.services));
    if (user) throw user.mustChangePassword ? redirect({ to: '/change-password' }) : redirectHome(user);
  },
  component: LoginPage,
});

const changePasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/change-password',
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.ensureQueryData(sessionQuery(context.services));
    if (!user) throw redirect({ to: '/login' });
    return { user };
  },
  component: ChangePasswordPage,
});

/** Everything behind the session: resolves the user and renders the layout. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: async ({ context, location }) => {
    const user = await context.queryClient.ensureQueryData(sessionQuery(context.services));
    if (!user) throw redirect({ to: '/login', search: { redirect: location.href } });
    if (user.mustChangePassword) throw redirect({ to: '/change-password' });
    return { user };
  },
  component: AppLayout,
});

/** Route guard: the UI hides what a role cannot do; the backend enforces it. */
function requireAction(action: PortalAction) {
  return ({ context }: { context: { user: SessionUser } }) => {
    if (!can(context.user, action)) throw redirect({ to: '/forbidden' });
  };
}

const indexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  beforeLoad: ({ context }) => {
    throw redirectHome(context.user);
  },
});

const forbiddenRoute = createRoute({ getParentRoute: () => appRoute, path: '/forbidden', component: ForbiddenPage });

const companiesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/companies',
  beforeLoad: requireAction('tenant.manage'),
  component: CompaniesPage,
});

const companyRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/companies/$tenantId',
  beforeLoad: requireAction('tenant.manage'),
  component: CompanyDetailPage,
});

const usersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/users',
  beforeLoad: requireAction('users.manage'),
  component: UsersPage,
});

const plansRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/plans',
  beforeLoad: requireAction('plans.manage'),
  component: PlansPage,
});

/** Screens of one company. Owners and agents only ever see their own. */
const tenantRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/t/$tenantId',
  beforeLoad: ({ context, params }) => {
    if (context.user.tenantId !== null && context.user.tenantId !== params.tenantId) {
      throw redirectHome(context.user);
    }
  },
  component: Outlet,
});

const dashboardRoute = createRoute({
  getParentRoute: () => tenantRoute,
  path: 'dashboard',
  beforeLoad: requireAction('metrics.read'),
  validateSearch: (search: Record<string, unknown>): DashboardSearch =>
    isDashboardTab(search.tab) && search.tab !== 'service' ? { tab: search.tab } : {},
  component: DashboardPage,
});

const conversationsRoute = createRoute({
  getParentRoute: () => tenantRoute,
  path: 'conversations',
  beforeLoad: requireAction('conversations.read'),
  staticData: { fullWidth: true },
  component: ConversationsPage,
});

const conversationRoute = createRoute({
  getParentRoute: () => tenantRoute,
  path: 'conversations/$conversationId',
  beforeLoad: requireAction('conversations.read'),
  staticData: { fullWidth: true },
  component: ConversationsPage,
});

const channelsRoute = createRoute({
  getParentRoute: () => tenantRoute,
  path: 'channels',
  beforeLoad: requireAction('channels.manage'),
  component: ChannelsPage,
});

const pipelineRoute = createRoute({
  getParentRoute: () => tenantRoute,
  path: 'pipeline',
  beforeLoad: requireAction('conversations.read'),
  staticData: { fullWidth: true },
  component: PipelinePage,
});

const tagsRoute = createRoute({
  getParentRoute: () => tenantRoute,
  path: 'tags',
  beforeLoad: requireAction('conversations.read'),
  component: TagsPage,
});

const hoursRoute = createRoute({
  getParentRoute: () => tenantRoute,
  path: 'hours',
  beforeLoad: requireAction('hours.manage'),
  component: HoursPage,
});

const botRoute = createRoute({
  getParentRoute: () => tenantRoute,
  path: 'bot',
  beforeLoad: requireAction('bot.manage'),
  validateSearch: (search: Record<string, unknown>): BotSearch =>
    isBotTab(search.tab) && search.tab !== 'prompt' ? { tab: search.tab } : {},
  component: BotPage,
});

const routeTree = rootRoute.addChildren([
  loginRoute,
  changePasswordRoute,
  appRoute.addChildren([
    indexRoute,
    forbiddenRoute,
    companiesRoute,
    companyRoute,
    usersRoute,
    plansRoute,
    tenantRoute.addChildren([
      dashboardRoute,
      conversationsRoute,
      conversationRoute,
      pipelineRoute,
      tagsRoute,
      channelsRoute,
      hoursRoute,
      botRoute,
    ]),
  ]),
]);

export function createAppRouter(context: RouterContext, history?: RouterHistory) {
  return createRouter({
    routeTree,
    context,
    history,
    defaultPreload: false,
    defaultNotFoundComponent: NotFoundPage,
    defaultErrorComponent: ErrorPage,
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter;
  }
  interface StaticDataRouteOption {
    /** The page uses the whole width of the window (the inbox), not the centered 1280 px column. */
    fullWidth?: boolean;
  }
}
