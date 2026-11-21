import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { ADMIN, OWNER, signedInAs, tenantsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';

const conversation = (id: string, name: string, extra: object = {}) => ({
  id,
  channel: 'WHATSAPP',
  contact: { externalId: '5219933333333', displayName: name },
  status: 'OPEN',
  lastMessageAt: '2026-11-14T15:22:00.000Z',
  lastMessagePreview: 'Gracias, quedo atento',
  hasLead: false,
  hasHandoff: false,
  ...extra,
});

const LAURA = conversation('conv_1', 'Laura Gómez', { hasLead: true });
const PEDRO = conversation('conv_2', 'Pedro Díaz', { status: 'WAITING_HUMAN', hasHandoff: true });

/** Answers the list of `tenantId` and records every query it received. */
function conversationsAre(
  tenantId: string,
  pages: Record<string, { conversations: object[]; nextCursor: string | null }>,
) {
  const queries: Record<string, string>[] = [];
  server.use(
    http.get(`/portal/tenants/${tenantId}/conversations`, ({ request }) => {
      const query = Object.fromEntries(new URL(request.url).searchParams);
      queries.push(query);
      return HttpResponse.json(pages[query.cursor ?? 'first'] ?? { conversations: [], nextCursor: null });
    }),
  );
  return queries;
}

const list = () => within(screen.getByRole('list', { name: 'Conversaciones' }));

describe('conversations', () => {
  it('lists the conversations with their contact, preview and marks', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [LAURA, PEDRO], nextCursor: null } });
    renderApp('/t/tenant_1/conversations');

    const laura = within(await screen.findByRole('link', { name: /Laura Gómez/ }));
    expect(laura.getByText('Gracias, quedo atento')).toBeInTheDocument();
    expect(laura.getByText('Lead')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /Pedro Díaz/ })).getByText('Derivada')).toBeInTheDocument();
    expect(
      screen.getByText('Solo lectura. Responder desde el portal queda para una etapa siguiente.'),
    ).toBeInTheDocument();
  });

  it('filters by leads, status, channel and search', async () => {
    signedInAs(OWNER);
    const queries = conversationsAre('tenant_1', { first: { conversations: [LAURA], nextCursor: null } });
    const app = renderApp('/t/tenant_1/conversations');
    await screen.findByRole('link', { name: /Laura Gómez/ });

    await app.user.click(screen.getByLabelText('Solo leads'));
    await waitFor(() => expect(queries.at(-1)).toEqual({ onlyLeads: 'true' }));

    await app.user.selectOptions(screen.getByLabelText('Estado'), 'Esperando humano');
    await app.user.selectOptions(screen.getByLabelText('Canal'), 'Instagram');
    await waitFor(() =>
      expect(queries.at(-1)).toEqual({ onlyLeads: 'true', status: 'WAITING_HUMAN', channel: 'INSTAGRAM' }),
    );

    await app.user.type(screen.getByLabelText('Buscar'), 'laura');
    await waitFor(() => expect(queries.at(-1)).toMatchObject({ search: 'laura' }));
    // Typing is debounced: one request for the whole word, not one per letter.
    expect(queries.filter((query) => query.search !== undefined)).toHaveLength(1);
  });

  it('loads the next page with the cursor of the previous one', async () => {
    signedInAs(OWNER);
    const queries = conversationsAre('tenant_1', {
      first: { conversations: [LAURA], nextCursor: 'cursor_2' },
      cursor_2: { conversations: [PEDRO], nextCursor: null },
    });
    const app = renderApp('/t/tenant_1/conversations');

    await app.user.click(await screen.findByRole('button', { name: 'Cargar más' }));

    expect(await screen.findByRole('link', { name: /Pedro Díaz/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Laura Gómez/ })).toBeInTheDocument();
    expect(queries.at(-1)).toEqual({ cursor: 'cursor_2' });
    expect(screen.queryByRole('button', { name: 'Cargar más' })).not.toBeInTheDocument();
  });

  it('brings new conversations without leaving the screen', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [LAURA], nextCursor: null } });
    const app = renderApp('/t/tenant_1/conversations');
    await screen.findByRole('link', { name: /Laura Gómez/ });

    conversationsAre('tenant_1', { first: { conversations: [PEDRO, LAURA], nextCursor: null } });
    await app.user.click(screen.getByRole('button', { name: 'Actualizar' }));

    expect(await screen.findByRole('link', { name: /Pedro Díaz/ })).toBeInTheDocument();
  });

  it('says so when nothing matches', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', {});
    renderApp('/t/tenant_1/conversations');

    expect(await screen.findByText('No hay conversaciones que coincidan')).toBeInTheDocument();
  });

  it('opens a conversation as a chat with what the bot did marked on the timeline', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [LAURA], nextCursor: null } });
    server.use(
      http.get('/portal/tenants/tenant_1/conversations/conv_1', () =>
        HttpResponse.json({
          conversation: LAURA,
          timeline: [
            {
              kind: 'message',
              id: 'm1',
              direction: 'INBOUND',
              content: { type: 'TEXT', text: 'Hola, me interesa el plan pro' },
              deliveryStatus: 'SENT',
              at: '2026-11-14T15:20:00.000Z',
            },
            {
              kind: 'tool',
              toolName: 'registrar_lead',
              succeeded: true,
              countedAsLead: true,
              at: '2026-11-14T15:20:05.000Z',
            },
            {
              kind: 'tool',
              toolName: 'consultar_stock',
              succeeded: false,
              countedAsLead: false,
              at: '2026-11-14T15:20:06.000Z',
            },
            {
              kind: 'message',
              id: 'm2',
              direction: 'OUTBOUND',
              content: { type: 'IMAGE', mediaUrl: 'https://x/y.jpg', mimeType: 'image/jpeg', caption: 'Catálogo' },
              deliveryStatus: 'SENT',
              at: '2026-11-14T15:20:10.000Z',
            },
            { kind: 'handoff', at: '2026-11-14T15:21:00.000Z' },
          ],
        }),
      ),
    );
    const app = renderApp('/t/tenant_1/conversations');

    await app.user.click(await screen.findByRole('link', { name: /Laura Gómez/ }));

    const timeline = within(await screen.findByRole('log', { name: 'Conversación con Laura Gómez' }));
    expect(timeline.getByText('Hola, me interesa el plan pro')).toBeInTheDocument();
    expect(timeline.getByText('Lead registrado')).toBeInTheDocument();
    expect(timeline.getByText('Tool consultar_stock (falló)')).toBeInTheDocument();
    expect(timeline.getByText('Imagen: Catálogo')).toBeInTheDocument();
    expect(timeline.getByText('Derivada a humano')).toBeInTheDocument();
    expect(app.href()).toBe('/t/tenant_1/conversations/conv_1');
  });

  it('says so when the conversation does not exist', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [LAURA], nextCursor: null } });
    server.use(
      http.get('/portal/tenants/tenant_1/conversations/nope', () =>
        HttpResponse.json({ message: 'Conversation "nope" was not found.' }, { status: 404 }),
      ),
    );
    renderApp('/t/tenant_1/conversations/nope');

    expect(await screen.findByText('No encontramos esa conversación')).toBeInTheDocument();
  });

  it('never shows a conversation of the previous company while the next one loads', async () => {
    signedInAs(ADMIN);
    tenantsAre();
    conversationsAre('tenant_1', { first: { conversations: [LAURA], nextCursor: null } });
    server.use(
      http.get('/portal/tenants/tenant_2/conversations', async () => {
        await delay(150);
        return HttpResponse.json({ conversations: [conversation('conv_9', 'Martín Ruiz')], nextCursor: null });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations');
    await screen.findByRole('link', { name: /Laura Gómez/ });

    await screen.findByRole('option', { name: 'Dental Sonrisa' });
    await app.user.selectOptions(screen.getByLabelText('Empresa'), 'Dental Sonrisa');

    await waitFor(() => expect(app.href()).toBe('/t/tenant_2/conversations'));
    expect(screen.queryByText('Laura Gómez')).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Martín Ruiz/ })).toBeInTheDocument();
    expect(list().getAllByRole('listitem')).toHaveLength(1);
  });
});
