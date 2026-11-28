import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import {
  ADMIN,
  CONTACT_PROFILE,
  OWNER,
  AGENT,
  contactProfileIs,
  conversationCountsAre,
  signedInAs,
  tagsAre,
  tenantsAre,
} from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';
import { chooseOption } from '@/test/select-menu';

const conversation = (id: string, name: string, extra: object = {}) => ({
  id,
  channel: 'WHATSAPP',
  contact: { externalId: '5219933333333', displayName: name },
  status: 'OPEN',
  lastMessageAt: '2026-11-14T15:22:00.000Z',
  lastMessagePreview: 'Gracias, quedo atento',
  hasLead: false,
  hasHandoff: false,
  assignee: null,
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
    expect(within(screen.getByRole('link', { name: /Pedro Díaz/ })).getByText('Sin asignar')).toBeInTheDocument();
  });

  it('filters by leads, status, channel and search', async () => {
    signedInAs(OWNER);
    const queries = conversationsAre('tenant_1', { first: { conversations: [LAURA], nextCursor: null } });
    const app = renderApp('/t/tenant_1/conversations');
    await screen.findByRole('link', { name: /Laura Gómez/ });

    await app.user.click(screen.getByRole('button', { name: /^Leads/ }));
    await waitFor(() => expect(queries.at(-1)).toEqual({ onlyLeads: 'true' }));

    await chooseOption(app.user, screen.getByRole('button', { name: 'Estado' }), 'Esperando humano');
    await chooseOption(app.user, screen.getByRole('button', { name: 'Canal' }), 'Instagram');
    await waitFor(() =>
      expect(queries.at(-1)).toEqual({ onlyLeads: 'true', status: 'WAITING_HUMAN', channel: 'INSTAGRAM' }),
    );

    await chooseOption(app.user, screen.getByRole('button', { name: 'Ordenar' }), 'Más antiguas');
    await waitFor(() => expect(queries.at(-1)).toMatchObject({ sort: 'oldest' }));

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
          conversation: { ...LAURA, replyWindowEndsAt: null },
          timeline: [
            {
              kind: 'message',
              id: 'm1',
              direction: 'INBOUND',
              content: { type: 'TEXT', text: 'Hola, me interesa el plan pro' },
              deliveryStatus: 'SENT',
              sentBy: null,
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
              sentBy: null,
              at: '2026-11-14T15:20:10.000Z',
            },
            { kind: 'handoff', reason: 'Quiere hablar con una persona', at: '2026-11-14T15:21:00.000Z' },
            { kind: 'handoff', reason: null, at: '2026-11-14T15:22:00.000Z' },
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
    expect(timeline.getByText('El bot derivó: Quiere hablar con una persona')).toBeInTheDocument();
    // Hand-offs recorded before reasons were stored keep the plain mark.
    expect(timeline.getByText('Derivada a humano')).toBeInTheDocument();
    expect(app.href()).toBe('/t/tenant_1/conversations/conv_1');
  });

  it('shows who the customer is next to the chat, with the data of their lead, open from the start', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [LAURA], nextCursor: null } });
    server.use(
      http.get('/portal/tenants/tenant_1/conversations/conv_1', () =>
        HttpResponse.json({ conversation: { ...LAURA, replyWindowEndsAt: null }, timeline: [] }),
      ),
    );
    contactProfileIs(
      {
        ...CONTACT_PROFILE,
        inboundMessages: 4,
        leads: 1,
        latestLead: {
          toolName: 'registrar_lead',
          fields: { nombre: 'Laura Gómez', presupuesto: '1200' },
          at: '2026-11-14T15:21:00.000Z',
        },
      },
      'conv_1',
    );
    const app = renderApp('/t/tenant_1/conversations/conv_1');

    const panel = within(await screen.findByRole('complementary', { name: 'Detalles de la conversación' }));
    // Phone and channel are in the chat header: the panel says since when and how much they wrote.
    expect(await panel.findByText('Cliente desde 01/11/2026 · 4 mensajes · 1 lead')).toBeInTheDocument();
    // The lead's data starts folded.
    await app.user.click(panel.getByText('Datos del lead (2)'));
    expect(panel.getByText('presupuesto').nextSibling).toHaveTextContent('1200');

    // It folds away to give the chat more room, and the choice is remembered.
    await app.user.click(screen.getByRole('button', { name: 'Ocultar detalles' }));
    expect(screen.queryByRole('complementary', { name: 'Detalles de la conversación' })).not.toBeInTheDocument();
    expect(localStorage.getItem('inbox-details-panel')).toBe('closed');
    // Focus follows the toggle that replaces the one clicked.
    expect(screen.getByRole('button', { name: 'Mostrar detalles' })).toHaveFocus();
    await app.user.click(screen.getByRole('button', { name: 'Mostrar detalles' }));
    expect(await screen.findByRole('complementary', { name: 'Detalles de la conversación' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ocultar detalles' })).toHaveFocus();

    // Below 1280 px the same details open from the chat header.
    await app.user.click(screen.getByRole('button', { name: 'Detalles' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Detalles' }));
    expect(await dialog.findByText('presupuesto')).toBeInTheDocument();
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
    await chooseOption(app.user, screen.getByLabelText('Empresa'), 'Dental Sonrisa');

    await waitFor(() => expect(app.href()).toBe('/t/tenant_2/conversations'));
    expect(screen.queryByText('Laura Gómez')).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /Martín Ruiz/ })).toBeInTheDocument();
    expect(list().getAllByRole('listitem')).toHaveLength(1);
  });
});

describe('human inbox', () => {
  const HOUR = 60 * 60 * 1000;
  const inAWhile = () => new Date(Date.now() + 20 * HOUR).toISOString();
  const held = (assignee: object | null, replyWindowEndsAt: string | null = inAWhile()) => ({
    ...PEDRO,
    assignee,
    replyWindowEndsAt,
  });
  const MESSAGE = {
    kind: 'message',
    id: 'm1',
    direction: 'INBOUND',
    content: { type: 'TEXT', text: 'Necesito hablar con alguien' },
    deliveryStatus: 'SENT',
    sentBy: null,
    at: '2026-11-14T15:20:00.000Z',
  };

  function detailIs(conversation: object, timeline: object[] = [MESSAGE]) {
    server.use(
      http.get('/portal/tenants/tenant_1/conversations/conv_2', () => HttpResponse.json({ conversation, timeline })),
    );
  }

  it('shows how many conversations each view has and asks for the chosen one', async () => {
    signedInAs(OWNER);
    conversationCountsAre({ all: 128, unassigned: 3, mine: 2, leads: 14 });
    const queries = conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    const app = renderApp('/t/tenant_1/conversations');

    await app.user.click(await screen.findByRole('button', { name: 'Sin asignar 3' }));

    await waitFor(() => expect(queries.at(-1)).toEqual({ view: 'unassigned' }));
    expect(screen.getByRole('button', { name: 'Todas 128' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mías 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Leads 14' })).toBeInTheDocument();
  });

  it('names who attends each conversation in the list', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', {
      first: { conversations: [{ ...PEDRO, assignee: { id: 'u_juan', name: 'Juan' } }], nextCursor: null },
    });
    renderApp('/t/tenant_1/conversations');

    expect(within(await screen.findByRole('link', { name: /Pedro Díaz/ })).getByText('Juan')).toBeInTheDocument();
  });

  it('asks to take a conversation someone else attends before writing', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs(held({ id: 'u_juan', name: 'Juan' }));
    let taken = false;
    server.use(
      http.post('/portal/tenants/tenant_1/conversations/conv_2/take', () => {
        taken = true;
        return HttpResponse.json({ conversation: held({ id: OWNER.id, name: OWNER.name }), timeline: [MESSAGE] });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    expect(await screen.findByText(/La atiende Juan/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Respuesta' })).toBeDisabled();
    await app.user.click(screen.getByRole('button', { name: 'Tomar conversación' }));

    await waitFor(() => expect(taken).toBe(true));
  });

  it('sends a reply with Enter and shows it as sending', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs(held({ id: OWNER.id, name: OWNER.name }));
    const bodies: unknown[] = [];
    server.use(
      http.post('/portal/tenants/tenant_1/conversations/conv_2/messages', async ({ request }) => {
        bodies.push(await request.json());
        await delay(200);
        return HttpResponse.json({ message: { ...MESSAGE, id: 'm9', direction: 'OUTBOUND', sentBy: { name: 'Ana' } } });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    await app.user.type(await screen.findByRole('textbox', { name: 'Respuesta' }), 'Hola, soy Ana{Enter}');

    expect(await screen.findByText(/enviando/)).toBeInTheDocument();
    expect(bodies).toEqual([{ text: 'Hola, soy Ana' }]);
  });

  it('keeps the text when the channel rejects the message', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs(held({ id: OWNER.id, name: OWNER.name }));
    server.use(
      http.post('/portal/tenants/tenant_1/conversations/conv_2/messages', () =>
        HttpResponse.json({ code: 'CHANNEL_REJECTED', message: 'The channel rejected the message.' }, { status: 502 }),
      ),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');
    const box = await screen.findByRole('textbox', { name: 'Respuesta' });

    await app.user.type(box, 'Hola{Enter}');

    expect(
      await screen.findByText('El canal no aceptó el mensaje. Intenta de nuevo en unos minutos.'),
    ).toBeInTheDocument();
    expect(box).toHaveValue('Hola');
  });

  it('lets take a conversation nobody attends even when the 24 h window is closed', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs(held(null, new Date(Date.now() - HOUR).toISOString()));
    let taken = false;
    server.use(
      http.post('/portal/tenants/tenant_1/conversations/conv_2/take', () => {
        taken = true;
        return HttpResponse.json({ conversation: held({ id: OWNER.id, name: OWNER.name }), timeline: [MESSAGE] });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    await app.user.click(await screen.findByRole('button', { name: 'Tomar conversación' }));

    await waitFor(() => expect(taken).toBe(true));
  });

  it('keeps the draft when someone else takes the conversation', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs(held({ id: OWNER.id, name: OWNER.name }));
    const app = renderApp('/t/tenant_1/conversations/conv_2');
    const box = await screen.findByRole('textbox', { name: 'Respuesta' });
    await app.user.type(box, 'Hola, te escribo');

    detailIs(held({ id: 'u_juan', name: 'Juan' }));
    await app.user.click(screen.getByRole('button', { name: 'Actualizar' }));

    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Respuesta' })).toBeDisabled());
    expect(screen.getByRole('textbox', { name: 'Respuesta' })).toHaveValue('Hola, te escribo');
    expect(screen.getByText(/La atiende Juan/)).toBeInTheDocument();
  });

  it('explains that the customer has to write first when they never did', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs(held({ id: OWNER.id, name: OWNER.name }, null));
    renderApp('/t/tenant_1/conversations/conv_2');

    expect(await screen.findByRole('textbox', { name: 'Respuesta' })).toBeDisabled();
    expect(screen.getByText(/El cliente todavía no escribió/)).toBeInTheDocument();
  });

  it('does not let write once Meta closed the 24 h window', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs(held({ id: OWNER.id, name: OWNER.name }, new Date(Date.now() - HOUR).toISOString()));
    renderApp('/t/tenant_1/conversations/conv_2');

    expect(await screen.findByRole('textbox', { name: 'Respuesta' })).toBeDisabled();
    expect(screen.getByText(/Pasaron más de 24 h desde el último mensaje del cliente/)).toBeInTheDocument();
  });

  it('marks a conversation the automatic assignment gave to someone', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs(held({ id: OWNER.id, name: OWNER.name }), [
      MESSAGE,
      { kind: 'assignment', type: 'AUTO_ASSIGNED', actorName: 'Ana', fromName: null, at: '2026-11-14T15:21:00.000Z' },
    ]);
    renderApp('/t/tenant_1/conversations/conv_2');

    const timeline = within(await screen.findByRole('log', { name: 'Conversación con Pedro Díaz' }));
    expect(timeline.getByText('Asignada automáticamente a Ana')).toBeInTheDocument();
  });

  it('shows who wrote, the transfer, and gives the conversation back to the bot', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs(held({ id: OWNER.id, name: OWNER.name }), [
      MESSAGE,
      { kind: 'assignment', type: 'TRANSFERRED', actorName: 'Ana', fromName: 'Juan', at: '2026-11-14T15:21:00.000Z' },
      { ...MESSAGE, id: 'm2', direction: 'OUTBOUND', sentBy: { name: 'Ana' }, at: '2026-11-14T15:22:00.000Z' },
    ]);
    let released = false;
    server.use(
      http.post('/portal/tenants/tenant_1/conversations/conv_2/release', () => {
        released = true;
        return HttpResponse.json({ conversation: { ...held(null), status: 'OPEN' }, timeline: [MESSAGE] });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    const timeline = within(await screen.findByRole('log', { name: 'Conversación con Pedro Díaz' }));
    expect(timeline.getByText('Transferida de Juan a Ana')).toBeInTheDocument();
    expect(timeline.getByText(/^Ana ·/)).toBeInTheDocument();
    await app.user.click(screen.getByRole('button', { name: 'Devolver al bot' }));

    await waitFor(() => expect(released).toBe(true));
  });

  describe('WhatsApp templates', () => {
    const closed = () => new Date(Date.now() - HOUR).toISOString();
    const RETOMAR = {
      name: 'retomar',
      language: 'es_CO',
      category: 'UTILITY',
      header: null,
      body: 'Hola {{1}}, ¿seguimos con tu pedido?',
      footer: 'Tienda X',
      buttons: ['Sí'],
      variables: ['1'],
      supported: true,
    };
    const PROMO = {
      ...RETOMAR,
      name: 'promo_foto',
      category: 'MARKETING',
      body: 'Mira lo nuevo',
      variables: [],
      supported: false,
    };

    function templatesAre(templates: object[]) {
      server.use(http.get('/portal/tenants/tenant_1/whatsapp/templates', () => HttpResponse.json({ templates })));
    }

    it('retakes a conversation whose window closed with a template, its variables filled in', async () => {
      signedInAs(OWNER);
      conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
      detailIs(held({ id: OWNER.id, name: OWNER.name }, closed()));
      templatesAre([RETOMAR, PROMO]);
      let sent: unknown = null;
      server.use(
        http.post('/portal/tenants/tenant_1/conversations/conv_2/template', async ({ request }) => {
          sent = await request.json();
          return HttpResponse.json({
            message: {
              kind: 'message',
              id: 'm9',
              direction: 'OUTBOUND',
              content: { type: 'TEMPLATE', text: 'Hola Pedro, ¿seguimos con tu pedido?\n\nTienda X' },
              deliveryStatus: 'SENT',
              sentBy: { name: OWNER.name },
              at: new Date().toISOString(),
            },
          });
        }),
      );
      const app = renderApp('/t/tenant_1/conversations/conv_2');

      expect(await screen.findByText(/solo puedes escribirle con una plantilla aprobada/)).toBeInTheDocument();
      await app.user.click(await screen.findByRole('button', { name: 'Enviar plantilla' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Enviar plantilla' }));
      expect(await dialog.findByRole('button', { name: /promo_foto/ })).toBeDisabled();
      expect(dialog.getByText('Todavía no compatible')).toBeInTheDocument();
      await app.user.click(dialog.getByRole('button', { name: /retomar/ }));
      const send = dialog.getByRole('button', { name: 'Enviar' });
      expect(send).toBeDisabled();
      await app.user.type(dialog.getByLabelText('{{1}}'), 'Pedro');

      expect(dialog.getByText(/Hola Pedro, ¿seguimos con tu pedido\?/)).toBeInTheDocument();
      await app.user.click(send);

      await waitFor(() => expect(sent).toEqual({ name: 'retomar', language: 'es_CO', parameters: { 1: 'Pedro' } }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('finds a template by its name', async () => {
      signedInAs(OWNER);
      conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
      detailIs(held({ id: OWNER.id, name: OWNER.name }, closed()));
      templatesAre([RETOMAR, PROMO]);
      const app = renderApp('/t/tenant_1/conversations/conv_2');

      await app.user.click(await screen.findByRole('button', { name: 'Enviar plantilla' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Enviar plantilla' }));
      await dialog.findByRole('button', { name: /retomar/ });
      await app.user.type(dialog.getByRole('searchbox', { name: 'Buscar plantilla' }), 'promo');

      expect(dialog.queryByRole('button', { name: /retomar/ })).not.toBeInTheDocument();
      expect(dialog.getByRole('button', { name: /promo_foto/ })).toBeInTheDocument();
    });

    it('explains that the channel lacks the business account id, with a way to fix it', async () => {
      signedInAs(OWNER);
      conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
      detailIs(held({ id: OWNER.id, name: OWNER.name }, closed()));
      server.use(
        http.get('/portal/tenants/tenant_1/whatsapp/templates', () =>
          HttpResponse.json({ code: 'TEMPLATES_NOT_CONFIGURED', message: 'No WABA.' }, { status: 400 }),
        ),
      );
      const app = renderApp('/t/tenant_1/conversations/conv_2');

      await app.user.click(await screen.findByRole('button', { name: 'Enviar plantilla' }));
      const dialog = within(await screen.findByRole('dialog', { name: 'Enviar plantilla' }));

      expect(await dialog.findByText(/Falta el ID de la cuenta de WhatsApp Business/)).toBeInTheDocument();
      expect(dialog.getByRole('link', { name: 'Ir a Canales' })).toBeInTheDocument();
    });

    it('offers templates for a closed conversation too', async () => {
      signedInAs(OWNER);
      conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
      detailIs({ ...held(null, closed()), status: 'CLOSED' });
      renderApp('/t/tenant_1/conversations/conv_2');

      expect(await screen.findByRole('button', { name: 'Enviar plantilla' })).toBeInTheDocument();
    });

    it.each([
      ['while the window is open', () => held({ id: OWNER.id, name: OWNER.name })],
      ['on Instagram', () => ({ ...held({ id: OWNER.id, name: OWNER.name }, closed()), channel: 'INSTAGRAM' })],
    ])('offers no template %s', async (_label, detail) => {
      signedInAs(OWNER);
      conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
      detailIs(detail());
      renderApp('/t/tenant_1/conversations/conv_2');

      await screen.findByRole('textbox', { name: 'Respuesta' });
      expect(screen.queryByRole('button', { name: 'Enviar plantilla' })).not.toBeInTheDocument();
    });

    it('shows a sent template in the chat with its label', async () => {
      signedInAs(OWNER);
      conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
      detailIs(held({ id: OWNER.id, name: OWNER.name }, closed()), [
        {
          ...MESSAGE,
          id: 'm9',
          direction: 'OUTBOUND',
          content: { type: 'TEMPLATE', text: 'Hola Pedro' },
          sentBy: { name: 'Ana' },
        },
      ]);
      renderApp('/t/tenant_1/conversations/conv_2');

      const timeline = within(await screen.findByRole('log', { name: 'Conversación con Pedro Díaz' }));
      expect(timeline.getByText('Hola Pedro')).toBeInTheDocument();
      expect(timeline.getByText(/^Ana · Plantilla ·/)).toBeInTheDocument();
    });
  });

  describe('reply box tools', () => {
    const HORARIOS = {
      id: 'qr_1',
      title: 'Horarios',
      body: 'Abrimos de 9 a 18.',
      updatedAt: '2026-11-20T10:00:00.000Z',
    };
    const ENVIOS = {
      id: 'qr_2',
      title: 'Envíos',
      body: 'Enviamos a todo el país.',
      updatedAt: '2026-11-20T10:00:00.000Z',
    };

    function attendedByMe(quickReplies: object[] = [HORARIOS, ENVIOS]) {
      signedInAs(OWNER);
      conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
      detailIs(held({ id: OWNER.id, name: OWNER.name }));
      const sent: unknown[] = [];
      server.use(
        http.get('/portal/tenants/tenant_1/quick-replies', () => HttpResponse.json({ quickReplies })),
        http.post('/portal/tenants/tenant_1/conversations/conv_2/messages', async ({ request }) => {
          sent.push(await request.json());
          return HttpResponse.json({ message: { ...MESSAGE, id: 'm9', direction: 'OUTBOUND' } });
        }),
      );
      return { sent, app: renderApp('/t/tenant_1/conversations/conv_2') };
    }

    it('typing "/" lists the quick replies and Enter puts the chosen one in the box, without sending', async () => {
      const { app, sent } = attendedByMe();
      const box = await screen.findByRole('textbox', { name: 'Respuesta' });

      await app.user.type(box, '/envi');
      const list = within(await screen.findByRole('list', { name: 'Respuestas rápidas' }));
      expect(list.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        expect.stringContaining('Envíos'),
      ]);
      await app.user.keyboard('{Enter}');

      expect(box).toHaveValue('Enviamos a todo el país.');
      expect(screen.queryByRole('list', { name: 'Respuestas rápidas' })).not.toBeInTheDocument();
      expect(sent).toEqual([]);
    });

    it('creates a quick reply from the reply box and inserts it', async () => {
      const { app } = attendedByMe([]);
      const stored: object[] = [];
      server.use(
        http.get('/portal/tenants/tenant_1/quick-replies', () => HttpResponse.json({ quickReplies: stored })),
        http.post('/portal/tenants/tenant_1/quick-replies', async ({ request }) => {
          const input = (await request.json()) as { title: string; body: string };
          const quickReply = { ...HORARIOS, id: 'qr_9', ...input };
          stored.push(quickReply);
          return HttpResponse.json({ quickReply });
        }),
      );

      await app.user.click(await screen.findByRole('button', { name: 'Respuestas rápidas' }));
      await app.user.click(await screen.findByRole('button', { name: 'Nueva respuesta' }));
      await app.user.type(screen.getByLabelText('Título'), 'Saludo');
      await app.user.type(screen.getByLabelText('Texto'), '¡Hola! ¿En qué te ayudo?');
      await app.user.click(screen.getByRole('button', { name: 'Guardar respuesta' }));

      await app.user.click(await screen.findByRole('button', { name: 'Insertar Saludo' }));
      expect(screen.getByRole('textbox', { name: 'Respuesta' })).toHaveValue('¡Hola! ¿En qué te ayudo?');
    });

    it('drafts the reply with AI and leaves it to the agent to send', async () => {
      const { app, sent } = attendedByMe();
      server.use(
        http.post('/portal/tenants/tenant_1/conversations/conv_2/suggest-reply', async () => {
          await delay(100);
          return HttpResponse.json({ text: 'Claro, ya te paso con facturación.' });
        }),
      );

      await app.user.click(await screen.findByRole('button', { name: 'Sugerir con IA' }));
      expect(await screen.findByRole('button', { name: 'Sugiriendo…' })).toBeDisabled();

      await waitFor(() =>
        expect(screen.getByRole('textbox', { name: 'Respuesta' })).toHaveValue('Claro, ya te paso con facturación.'),
      );
      expect(sent).toEqual([]);
    });

    it('says why the AI could not suggest a reply', async () => {
      const { app } = attendedByMe();
      server.use(
        http.post('/portal/tenants/tenant_1/conversations/conv_2/suggest-reply', () =>
          HttpResponse.json({ code: 'AI_ENGINE_UNAVAILABLE', message: 'Could not suggest a reply.' }, { status: 502 }),
        ),
      );

      await app.user.click(await screen.findByRole('button', { name: 'Sugerir con IA' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('El motor de IA no está disponible');
    });
  });
});

describe('AI summary', () => {
  const MESSAGE = {
    kind: 'message',
    id: 'm1',
    direction: 'INBOUND',
    content: { type: 'TEXT', text: 'Quiero cambiar la talla' },
    deliveryStatus: 'SENT',
    sentBy: null,
    at: '2026-11-14T15:20:00.000Z',
  };
  const SUMMARY = {
    text: 'Quiere cambiar la talla de su pedido ORD-1234.',
    trigger: 'HANDOFF',
    requestedByName: null,
    at: '2026-11-14T15:21:00.000Z',
  };

  function detailWith(summary: object | null) {
    server.use(
      http.get('/portal/tenants/tenant_1/conversations/conv_2', () =>
        HttpResponse.json({
          conversation: { ...PEDRO, replyWindowEndsAt: null },
          timeline: [MESSAGE],
          summary,
        }),
      ),
    );
  }

  it('shows the summary made when the bot handed the conversation off', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailWith(SUMMARY);
    renderApp('/t/tenant_1/conversations/conv_2');

    const card = within(await screen.findByRole('region', { name: 'Resumen' }));
    expect(card.getByText(SUMMARY.text)).toBeInTheDocument();
    expect(card.getByText(/al derivar/)).toBeInTheDocument();
  });

  it('asks for a summary and shows it while saying it is working', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailWith(null);
    server.use(
      http.post('/portal/tenants/tenant_1/conversations/conv_2/summary', async () => {
        await delay(200);
        detailWith({ ...SUMMARY, trigger: 'MANUAL', requestedByName: OWNER.name });
        return HttpResponse.json({ summary: { ...SUMMARY, trigger: 'MANUAL', requestedByName: OWNER.name } });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    await app.user.click(await screen.findByRole('button', { name: 'Resumir con IA' }));

    expect(await screen.findByRole('button', { name: 'Resumiendo…' })).toBeDisabled();
    expect(await screen.findByText(SUMMARY.text)).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`pedido por ${OWNER.name}`))).toBeInTheDocument();
  });

  it('says why the summary failed and lets try again', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailWith(null);
    server.use(
      http.post('/portal/tenants/tenant_1/conversations/conv_2/summary', () =>
        HttpResponse.json({ code: 'AI_ENGINE_UNAVAILABLE', message: 'Could not summarize.' }, { status: 502 }),
      ),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    await app.user.click(await screen.findByRole('button', { name: 'Resumir con IA' }));

    expect(await screen.findByText('El motor de IA no está disponible. Intenta en unos minutos.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resumir con IA' })).toBeEnabled();
  });
});

describe('tags', () => {
  const VENTA = { id: 'tag_venta', name: 'Venta', color: 'green' };
  const VIP = { id: 'tag_vip', name: 'VIP', color: 'purple' };
  const RECLAMO = { id: 'tag_reclamo', name: 'Reclamo', color: 'red' };
  const TAGGED = { ...PEDRO, tags: [RECLAMO, VENTA, VIP] };

  function detailIs(conversation: object) {
    server.use(
      http.get('/portal/tenants/tenant_1/conversations/conv_2', () =>
        HttpResponse.json({ conversation: { replyWindowEndsAt: null, ...conversation }, timeline: [] }),
      ),
    );
  }

  it('shows two tags of each conversation in the list and how many more it has', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [TAGGED], nextCursor: null } });
    renderApp('/t/tenant_1/conversations');

    const row = within(await screen.findByRole('list', { name: 'Conversaciones' }));
    expect(await row.findByText('Reclamo')).toBeInTheDocument();
    expect(row.getByText('Venta')).toBeInTheDocument();
    expect(row.queryByText('VIP')).not.toBeInTheDocument();
    expect(row.getByText('+1')).toBeInTheDocument();
  });

  it('shows the tags in the details panel, and still counts them with the panel folded', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [TAGGED], nextCursor: null } });
    detailIs(TAGGED);
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    const panel = within(await screen.findByRole('complementary', { name: 'Detalles de la conversación' }));
    const tags = within(panel.getByRole('group', { name: 'Etiquetas' }));
    expect(await tags.findByText('VIP')).toBeInTheDocument();
    expect(tags.getByText('Reclamo')).toBeInTheDocument();

    await app.user.click(screen.getByRole('button', { name: 'Ocultar detalles' }));
    // Folded, the chat takes the room and its "Detalles" button says there is something to see.
    expect(screen.queryByRole('complementary', { name: 'Detalles de la conversación' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mostrar detalles' })).toHaveAttribute('title', '3 etiquetas');
  });

  it('filters the list by a tag of the company', async () => {
    signedInAs(OWNER);
    tagsAre([VENTA, VIP]);
    const queries = conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    const app = renderApp('/t/tenant_1/conversations');

    await chooseOption(app.user, await screen.findByRole('button', { name: 'Etiqueta' }), 'VIP');

    await waitFor(() => expect(queries.at(-1)).toMatchObject({ tagId: 'tag_vip' }));
  });

  it('lets an agent mark a tag on the conversation, without managing the tags', async () => {
    signedInAs(AGENT);
    tagsAre([VENTA, VIP]);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs({ ...PEDRO, tags: [VENTA] });
    let sent: unknown = null;
    server.use(
      http.put('/portal/tenants/tenant_1/conversations/conv_2/tags', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ tags: [VENTA, VIP] });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    await app.user.click(await screen.findByRole('button', { name: 'Cambiar etiquetas' }));
    expect(screen.getByRole('menuitemcheckbox', { name: 'Venta' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByRole('menuitem', { name: 'Administrar etiquetas' })).not.toBeInTheDocument();
    await app.user.click(screen.getByRole('menuitemcheckbox', { name: 'VIP' }));

    await waitFor(() => expect(sent).toEqual({ tagIds: ['tag_venta', 'tag_vip'] }));
  });

  it('lets the owner create a tag with its color', async () => {
    signedInAs(OWNER);
    tagsAre([VENTA]);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs({ ...PEDRO, tags: [] });
    let created: unknown = null;
    server.use(
      http.post('/portal/tenants/tenant_1/tags', async ({ request }) => {
        created = await request.json();
        return HttpResponse.json({ tag: { id: 'tag_new', ...(created as object) } });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    await app.user.click(await screen.findByRole('button', { name: 'Agregar etiqueta' }));
    await app.user.click(screen.getByRole('menuitem', { name: 'Administrar etiquetas' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Etiquetas de la empresa' }));
    await app.user.type(dialog.getByLabelText('Nueva etiqueta'), 'Cliente VIP');
    await app.user.click(dialog.getByRole('radio', { name: 'Morado' }));
    await app.user.click(dialog.getByRole('button', { name: 'Crear' }));

    await waitFor(() => expect(created).toEqual({ name: 'Cliente VIP', color: 'purple' }));
  });

  it('lets the owner delete a tag after confirming', async () => {
    signedInAs(OWNER);
    tagsAre([VENTA]);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs({ ...PEDRO, tags: [] });
    let deleted = false;
    server.use(
      http.delete('/portal/tenants/tenant_1/tags/tag_venta', () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    await app.user.click(await screen.findByRole('button', { name: 'Agregar etiqueta' }));
    await app.user.click(screen.getByRole('menuitem', { name: 'Administrar etiquetas' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Etiquetas de la empresa' }));
    await app.user.click(dialog.getByRole('button', { name: 'Eliminar Venta' }));
    expect(deleted).toBe(false);
    await app.user.click(dialog.getByRole('button', { name: 'Confirmar eliminar Venta' }));

    await waitFor(() => expect(deleted).toBe(true));
  });
});

describe('pipeline in the details panel', () => {
  function detailIs(conversation: object, timeline: object[] = []) {
    server.use(
      http.get('/portal/tenants/tenant_1/conversations/conv_2', () =>
        HttpResponse.json({ conversation: { replyWindowEndsAt: null, ...conversation }, timeline }),
      ),
    );
  }
  const panel = async () => within(await screen.findByRole('complementary', { name: 'Detalles de la conversación' }));

  it('puts the conversation in a stage of the pipeline', async () => {
    signedInAs(AGENT);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs({ ...PEDRO, pipeline: null });
    let sent: unknown = null;
    server.use(
      http.patch('/portal/tenants/tenant_1/conversations/conv_2/pipeline', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ pipeline: { stageId: 'st_proposal', dealValue: null, stageChangedAt: null } });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    const details = await panel();
    await app.user.click(await details.findByRole('button', { name: 'Agregar al embudo' }));
    await app.user.click(screen.getByRole('menuitem', { name: 'Cotización' }));

    await waitFor(() => expect(sent).toEqual({ stageId: 'st_proposal' }));
  });

  it('saves the deal value written the Colombian way', async () => {
    signedInAs(AGENT);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs({
      ...PEDRO,
      pipeline: { stageId: 'st_new', dealValue: null, stageChangedAt: '2026-11-26T14:00:00.000Z' },
    });
    let sent: unknown = null;
    server.use(
      http.patch('/portal/tenants/tenant_1/conversations/conv_2/pipeline', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({
          pipeline: { stageId: 'st_new', dealValue: '1500000.00', stageChangedAt: '2026-11-26T14:00:00.000Z' },
        });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    const details = await panel();
    // In the pipeline the stage is a pill; the value sits next to it.
    expect(await details.findByRole('button', { name: 'Etapa: Nuevo' })).toBeInTheDocument();
    await app.user.click(details.getByRole('button', { name: 'Agregar valor' }));
    await app.user.type(details.getByLabelText('Valor del negocio'), '1.500.000');
    await app.user.click(details.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(sent).toEqual({ dealValue: '1500000' }));
  });

  it('refuses a value that is not an amount', async () => {
    signedInAs(AGENT);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs({ ...PEDRO, pipeline: { stageId: 'st_new', dealValue: null, stageChangedAt: null } });
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    const details = await panel();
    await app.user.click(await details.findByRole('button', { name: 'Agregar valor' }));
    await app.user.type(details.getByLabelText('Valor del negocio'), '12,345');

    expect(details.getByText('Escribe un monto válido, con hasta 2 decimales.')).toBeInTheDocument();
    expect(details.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  });

  it('shows in the chat when it entered, moved and left the pipeline', async () => {
    signedInAs(OWNER);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs({ ...PEDRO, pipeline: null }, [
      {
        kind: 'stage',
        toStage: { name: null, preset: 'new', kind: 'OPEN' },
        actorName: null,
        at: '2026-11-26T10:00:00.000Z',
      },
      {
        kind: 'stage',
        toStage: { name: 'Cotización', preset: null, kind: 'OPEN' },
        actorName: 'Ana Torres',
        at: '2026-11-26T11:00:00.000Z',
      },
      { kind: 'stage', toStage: null, actorName: 'Ana Torres', at: '2026-11-26T12:00:00.000Z' },
      // A kind this build does not know yet never breaks the chat.
      { kind: 'future-thing', at: '2026-11-26T13:00:00.000Z' },
    ]);
    renderApp('/t/tenant_1/conversations/conv_2');

    expect(await screen.findByText('Entró al embudo en Nuevo con un lead')).toBeInTheDocument();
    expect(screen.getByText('Movida a Cotización por Ana Torres')).toBeInTheDocument();
    expect(screen.getByText('Sacada del embudo por Ana Torres')).toBeInTheDocument();
  });
});

describe('lost deals in the details panel', () => {
  function detailIs(conversation: object, timeline: object[] = []) {
    server.use(
      http.get('/portal/tenants/tenant_1/conversations/conv_2', () =>
        HttpResponse.json({ conversation: { replyWindowEndsAt: null, ...conversation }, timeline }),
      ),
    );
  }
  const IN_PROPOSAL = { stageId: 'st_proposal', dealValue: null, stageChangedAt: '2026-11-26T14:00:00.000Z' };

  it('asks why before moving the conversation to the lost stage', async () => {
    signedInAs(AGENT);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs({ ...PEDRO, pipeline: IN_PROPOSAL });
    let sent: unknown = null;
    server.use(
      http.patch('/portal/tenants/tenant_1/conversations/conv_2/pipeline', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({
          pipeline: { ...IN_PROPOSAL, stageId: 'st_lost', lossReason: 'NOT_NOW', lossNote: null },
        });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    await app.user.click(await screen.findByRole('button', { name: 'Etapa: Cotización' }));
    await app.user.click(screen.getByRole('menuitem', { name: 'Perdido' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Motivo de la pérdida' }));
    await app.user.click(dialog.getByRole('radio', { name: 'No era el momento' }));
    await app.user.click(dialog.getByRole('button', { name: 'Marcar como perdido' }));

    await waitFor(() => expect(sent).toEqual({ stageId: 'st_lost', lossReason: 'NOT_NOW', lossNote: null }));
  });

  it('shows the reason of a lost deal and lets correct it', async () => {
    signedInAs(AGENT);
    conversationsAre('tenant_1', { first: { conversations: [PEDRO], nextCursor: null } });
    detailIs(
      {
        ...PEDRO,
        pipeline: { ...IN_PROPOSAL, stageId: 'st_lost', lossReason: 'PRICE', lossNote: 'Muy caro' },
      },
      [
        {
          kind: 'stage',
          toStage: { name: null, preset: 'lost', kind: 'LOST' },
          lossReason: 'PRICE',
          actorName: 'Pedro Díaz',
          at: '2026-11-26T15:00:00.000Z',
        },
      ],
    );
    let sent: unknown = null;
    server.use(
      http.patch('/portal/tenants/tenant_1/conversations/conv_2/pipeline', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({
          pipeline: { ...IN_PROPOSAL, stageId: 'st_lost', lossReason: 'COMPETITOR', lossNote: 'Muy caro' },
        });
      }),
    );
    const app = renderApp('/t/tenant_1/conversations/conv_2');

    expect(await screen.findByText('Perdida por Pedro Díaz · Precio')).toBeInTheDocument();
    const details = within(await screen.findByRole('complementary', { name: 'Detalles de la conversación' }));
    expect(await details.findByText('Precio · Muy caro')).toBeInTheDocument();
    await app.user.click(details.getByRole('button', { name: 'Cambiar motivo' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Motivo de la pérdida' }));
    expect(dialog.getByRole('radio', { name: 'Precio' })).toHaveAttribute('aria-checked', 'true');
    await app.user.click(dialog.getByRole('radio', { name: 'Eligió a la competencia' }));
    await app.user.click(dialog.getByRole('button', { name: 'Guardar motivo' }));

    await waitFor(() => expect(sent).toEqual({ lossReason: 'COMPETITOR', lossNote: 'Muy caro' }));
  });
});
