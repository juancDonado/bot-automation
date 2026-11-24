import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { browserTimeZone, lastDays } from '@/domain/period';
import { ADMIN, aiEngineIs, OWNER, signedInAs, tenantsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';

const METRICS = {
  period: { from: '2026-10-16', to: '2026-11-14', tz: 'UTC' },
  totals: { conversations: 12, inboundMessages: 50, leads: 5, handoffs: 3 },
  previousTotals: { conversations: 10, inboundMessages: 100, leads: 0, handoffs: 3 },
  messagesPerDay: [
    { day: '2026-11-13', inbound: 20, botReplies: 18 },
    { day: '2026-11-14', inbound: 30, botReplies: 29 },
  ],
  outcomes: { handedOff: 3, lead: 5, resolvedByBot: 4, other: 4 },
  perChannel: [
    { channel: 'WHATSAPP', conversations: 11, leads: 5, medianResponseSeconds: 8 },
    { channel: 'INSTAGRAM', conversations: 1, leads: 0, medianResponseSeconds: null },
  ],
};

const EMPTY = {
  ...METRICS,
  totals: { conversations: 0, inboundMessages: 0, leads: 0, handoffs: 0 },
  previousTotals: { conversations: 0, inboundMessages: 0, leads: 0, handoffs: 0 },
  messagesPerDay: [],
  outcomes: { handedOff: 0, lead: 0, resolvedByBot: 0, other: 0 },
  perChannel: [],
};

/** Answers the metrics request and records every query it received. */
function metricsAre(body: object) {
  const queries: Record<string, string>[] = [];
  server.use(
    http.get('/portal/tenants/tenant_1/metrics', ({ request }) => {
      queries.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json(body);
    }),
  );
  return queries;
}

const kpi = (name: string) => within(screen.getByRole('group', { name }));

describe('dashboard', () => {
  beforeEach(() => signedInAs(OWNER));

  it('shows the four numbers of the period with their change against the previous one', async () => {
    metricsAre(METRICS);
    renderApp('/t/tenant_1/dashboard');

    await screen.findByRole('group', { name: 'Conversaciones' });
    expect(kpi('Conversaciones').getByText('12')).toBeInTheDocument();
    expect(kpi('Conversaciones').getByText('+20%')).toBeInTheDocument();
    expect(kpi('Mensajes recibidos').getByText('50')).toBeInTheDocument();
    expect(kpi('Mensajes recibidos').getByText('−50%')).toBeInTheDocument();
    // Nothing to compare against: no percentage is invented.
    expect(kpi('Leads registrados').getByText('5')).toBeInTheDocument();
    expect(kpi('Leads registrados').getByText('Sin datos previos')).toBeInTheDocument();
    expect(kpi('Derivadas a humano').getByText('0%')).toBeInTheDocument();
  });

  it('asks for the last 30 days in the time zone of the browser by default', async () => {
    const queries = metricsAre(METRICS);
    renderApp('/t/tenant_1/dashboard');

    await screen.findByRole('group', { name: 'Conversaciones' });
    expect(queries).toEqual([{ ...lastDays(30, new Date(), browserTimeZone()) }]);
  });

  it('asks again when the period changes', async () => {
    const queries = metricsAre(METRICS);
    const app = renderApp('/t/tenant_1/dashboard');

    await app.user.click(await screen.findByRole('button', { name: '7 días' }));

    await waitFor(() => expect(queries).toHaveLength(2));
    expect(queries[1]).toEqual({ ...lastDays(7, new Date(), browserTimeZone()) });
    expect(screen.getByRole('button', { name: '7 días' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('says how the conversations ended and breaks them down by channel', async () => {
    metricsAre(METRICS);
    renderApp('/t/tenant_1/dashboard');

    const outcomes = within(await screen.findByRole('list', { name: 'Cómo terminan las conversaciones' }));
    expect(outcomes.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Resueltas por el bot4 · 25%',
      'Terminaron en lead5 · 31%',
      'Derivadas a humano3 · 19%',
      'Agente o sin respuesta del bot4 · 25%',
    ]);
    expect(screen.getByText(/el bot respondió y ningún agente escribió/)).toBeInTheDocument();

    const rows = within(screen.getByRole('table', { name: 'Por canal' })).getAllByRole('row');
    expect(rows.slice(1).map((row) => row.textContent)).toEqual(['WhatsApp1158 s', 'Instagram10—']);
  });

  it('says so when the period has no conversations, instead of drawing empty charts', async () => {
    metricsAre(EMPTY);
    renderApp('/t/tenant_1/dashboard');

    expect(await screen.findByText('Todavía no hay conversaciones en este período')).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Por canal' })).not.toBeInTheDocument();
  });

  it('offers to retry when the metrics cannot be loaded', async () => {
    server.use(
      http.get('/portal/tenants/tenant_1/metrics', () => HttpResponse.json({ message: 'boom' }, { status: 500 }), {
        once: true,
      }),
    );
    const app = renderApp('/t/tenant_1/dashboard');

    expect(await screen.findByText('No pudimos cargar las métricas')).toBeInTheDocument();
    metricsAre(METRICS);
    await app.user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('group', { name: 'Conversaciones' })).toBeInTheDocument();
  });
});

describe('dashboard of the platform admin', () => {
  beforeEach(() => {
    signedInAs(ADMIN);
    tenantsAre();
    metricsAre(METRICS);
  });

  it("warns that the company's own AI engine is failing, with a link to fix it", async () => {
    aiEngineIs({
      provider: 'ANTHROPIC',
      model: 'claude-haiku-5-5',
      baseUrl: null,
      apiKeyMasked: '••••4321',
      lastError: { at: '2026-11-18T10:00:00.000Z', message: 'HTTP 401 — invalid x-api-key' },
    });
    renderApp('/t/tenant_1/dashboard');

    const alert = await screen.findByText(/El motor de IA de esta empresa está fallando/);
    expect(alert).toHaveTextContent('HTTP 401 — invalid x-api-key');
    expect(screen.getByRole('link', { name: 'Revisar el motor de IA' })).toHaveAttribute(
      'href',
      '/t/tenant_1/bot?tab=engine',
    );
  });

  it('says nothing while the engine works', async () => {
    aiEngineIs();
    renderApp('/t/tenant_1/dashboard');

    expect(await screen.findByRole('group', { name: 'Conversaciones' })).toBeInTheDocument();
    expect(screen.queryByText(/El motor de IA de esta empresa está fallando/)).not.toBeInTheDocument();
  });
});
