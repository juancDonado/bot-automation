import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { OWNER, signedInAs } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';

const WHATSAPP = {
  channel: 'WHATSAPP',
  isConfigured: true,
  isActive: true,
  publicFields: { phoneNumberId: '123', businessAccountId: 'waba_1' },
  maskedSecrets: { accessToken: '••••oken', appSecret: '••••cret' },
  webhook: { callbackUrl: 'https://bot.example.com/webhooks/whatsapp/tenant_1', verifyToken: 'verify-abc' },
};
const INSTAGRAM = {
  channel: 'INSTAGRAM',
  isConfigured: false,
  isActive: false,
  publicFields: {},
  maskedSecrets: {},
  webhook: null,
};
const BASE = '/portal/tenants/tenant_1/channels';

function channelsAre(channels: object[] = [WHATSAPP, INSTAGRAM]) {
  server.use(http.get(BASE, () => HttpResponse.json({ channels })));
}

/** Answers a save with `response` and records the bodies it received. */
function savingAnswers(channel: string, response: object) {
  const bodies: unknown[] = [];
  server.use(
    http.put(`${BASE}/${channel}`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(response);
    }),
  );
  return bodies;
}

const card = async (name: string) => within(await screen.findByRole('region', { name }));

describe('channels', () => {
  beforeEach(() => signedInAs(OWNER));

  it('shows every channel with its state; secrets only masked', async () => {
    channelsAre();
    renderApp('/t/tenant_1/channels');

    const whatsapp = await card('WhatsApp');
    expect(whatsapp.getByText('Conectado')).toBeInTheDocument();
    expect(whatsapp.getByLabelText('ID del número de teléfono')).toHaveValue('123');
    expect(whatsapp.getByLabelText('Access token')).toHaveValue('');
    expect(whatsapp.getByLabelText('Access token')).toHaveAttribute('placeholder', '••••oken · vacío = conservar');
    expect(whatsapp.getAllByText(/se guardan cifrados/i)).toHaveLength(1);
    expect(whatsapp.getByLabelText('Access token')).toHaveAccessibleDescription(
      'Déjalo vacío para conservar el actual',
    );

    const instagram = await card('Instagram');
    expect(instagram.getByText('Sin configurar')).toBeInTheDocument();
    expect(instagram.queryByRole('button', { name: 'Probar conexión' })).not.toBeInTheDocument();

    expect((await card('Facebook Messenger')).getByText('Próximamente')).toBeInTheDocument();
  });

  it('shows what to paste in Meta to receive messages', async () => {
    channelsAre();
    const app = renderApp('/t/tenant_1/channels');

    const whatsapp = await card('WhatsApp');
    expect(whatsapp.queryByText('verify-abc')).not.toBeInTheDocument();
    await app.user.click(whatsapp.getByRole('tab', { name: 'Webhook Meta' }));
    expect(whatsapp.getByText('https://bot.example.com/webhooks/whatsapp/tenant_1')).toBeInTheDocument();
    expect(whatsapp.getByText('verify-abc')).toBeInTheDocument();
    await app.user.click(whatsapp.getByRole('button', { name: 'Copiar URL de callback' }));
    await expect(navigator.clipboard.readText()).resolves.toBe('https://bot.example.com/webhooks/whatsapp/tenant_1');
  });

  it('keeps what was typed while looking at the Meta webhook', async () => {
    channelsAre();
    const app = renderApp('/t/tenant_1/channels');
    const whatsapp = await card('WhatsApp');

    await app.user.clear(whatsapp.getByLabelText('ID del número de teléfono'));
    await app.user.type(whatsapp.getByLabelText('ID del número de teléfono'), '999');
    await app.user.click(whatsapp.getByRole('tab', { name: 'Webhook Meta' }));
    await app.user.click(whatsapp.getByRole('tab', { name: 'Credenciales' }));

    expect(whatsapp.getByLabelText('ID del número de teléfono')).toHaveValue('999');
  });

  it('keeps the stored secrets when they are left empty', async () => {
    channelsAre();
    const bodies = savingAnswers('WHATSAPP', {
      ...WHATSAPP,
      publicFields: { phoneNumberId: '456', businessAccountId: 'waba_1' },
    });
    const app = renderApp('/t/tenant_1/channels');
    const whatsapp = await card('WhatsApp');

    await app.user.clear(whatsapp.getByLabelText('ID del número de teléfono'));
    await app.user.type(whatsapp.getByLabelText('ID del número de teléfono'), '456');
    await app.user.click(whatsapp.getByRole('button', { name: 'Guardar' }));

    expect(await whatsapp.findByText('Guardado')).toBeInTheDocument();
    expect(bodies).toEqual([{ publicFields: { phoneNumberId: '456', businessAccountId: 'waba_1' }, secrets: {} }]);
    expect(whatsapp.getByLabelText('ID del número de teléfono')).toHaveValue('456');
  });

  it('never keeps a typed secret on screen after saving: only the new mask', async () => {
    channelsAre();
    const bodies = savingAnswers('WHATSAPP', {
      ...WHATSAPP,
      maskedSecrets: { accessToken: '••••9999', appSecret: '••••cret' },
    });
    const app = renderApp('/t/tenant_1/channels');
    const whatsapp = await card('WhatsApp');

    await app.user.type(whatsapp.getByLabelText('Access token'), 'EAAG-new-token-9999');
    await app.user.click(whatsapp.getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(whatsapp.getByLabelText('Access token')).toHaveAttribute('placeholder', '••••9999 · vacío = conservar'),
    );
    expect(whatsapp.getByLabelText('Access token')).toHaveValue('');
    expect(bodies).toEqual([
      {
        publicFields: { phoneNumberId: '123', businessAccountId: 'waba_1' },
        secrets: { accessToken: 'EAAG-new-token-9999' },
      },
    ]);
    expect(document.body).not.toHaveTextContent('EAAG-new-token-9999');
  });

  it('asks for every credential of a channel that is not configured yet, before calling the API', async () => {
    channelsAre();
    const bodies = savingAnswers('INSTAGRAM', INSTAGRAM);
    const app = renderApp('/t/tenant_1/channels');
    const instagram = await card('Instagram');

    await app.user.type(instagram.getByLabelText('Access token'), 'IGQ-token');
    await app.user.click(instagram.getByRole('button', { name: 'Conectar' }));

    expect(await instagram.findByText('Completa este campo')).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('shows why the API rejected the credentials', async () => {
    channelsAre();
    server.use(
      http.put(`${BASE}/WHATSAPP`, () =>
        HttpResponse.json(
          { code: 'CHANNEL_CREDENTIALS_MISSING', message: 'Missing.', params: { fields: 'phoneNumberId' } },
          { status: 400 },
        ),
      ),
    );
    const app = renderApp('/t/tenant_1/channels');
    const whatsapp = await card('WhatsApp');

    await app.user.type(whatsapp.getByLabelText('App secret'), 'x');
    await app.user.click(whatsapp.getByRole('button', { name: 'Guardar' }));

    expect(await whatsapp.findByRole('alert')).toHaveTextContent('Faltan credenciales: phoneNumberId');
  });

  it('tests the connection and says what Meta answered', async () => {
    channelsAre();
    server.use(
      http.post(`${BASE}/WHATSAPP/test`, () => HttpResponse.json({ ok: false, reason: 'Invalid OAuth access token' }), {
        once: true,
      }),
      http.post(`${BASE}/WHATSAPP/test`, () => HttpResponse.json({ ok: true })),
    );
    const app = renderApp('/t/tenant_1/channels');
    const whatsapp = await card('WhatsApp');

    await app.user.click(whatsapp.getByRole('button', { name: 'Probar conexión' }));
    expect(await whatsapp.findByText('Meta respondió: Invalid OAuth access token')).toBeInTheDocument();

    await app.user.click(whatsapp.getByRole('button', { name: 'Probar conexión' }));
    expect(await whatsapp.findByText('Conexión correcta')).toBeInTheDocument();
    // Next to the buttons, never hidden down in the scrolling form.
    expect(whatsapp.getByText('Conexión correcta').closest('[role=tabpanel]')).toBeNull();
  });

  it('shows what happened when acting from the Meta webhook tab', async () => {
    channelsAre();
    server.use(http.post(`${BASE}/WHATSAPP/test`, () => HttpResponse.json({ ok: true })));
    const app = renderApp('/t/tenant_1/channels');
    const whatsapp = await card('WhatsApp');

    await app.user.click(whatsapp.getByRole('tab', { name: 'Webhook Meta' }));
    await app.user.click(whatsapp.getByRole('button', { name: 'Probar conexión' }));

    // The test result shows in the footer, so the webhook tab can stay open.
    expect(await whatsapp.findByText('Conexión correcta')).toBeInTheDocument();
    expect(whatsapp.getByRole('tab', { name: 'Webhook Meta' })).toHaveAttribute('aria-selected', 'true');

    await app.user.clear(whatsapp.getByLabelText('ID del número de teléfono'));
    await app.user.click(whatsapp.getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(whatsapp.getByRole('tab', { name: 'Credenciales' })).toHaveAttribute('aria-selected', 'true'),
    );
    expect(whatsapp.getByText('Completa este campo')).toBeInTheDocument();
  });

  it('turns a channel off', async () => {
    channelsAre();
    let body: unknown;
    server.use(
      http.patch(`${BASE}/WHATSAPP`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...WHATSAPP, isActive: false });
      }),
    );
    const app = renderApp('/t/tenant_1/channels');
    const whatsapp = await card('WhatsApp');

    await app.user.click(whatsapp.getByRole('switch', { name: 'Canal activo' }));

    expect(await whatsapp.findByText('Desactivado')).toBeInTheDocument();
    expect(body).toEqual({ isActive: false });
  });
});
