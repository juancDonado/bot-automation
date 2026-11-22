import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { ADMIN, aiEngineIs, OWNER, signedInAs, tenantsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';
import { ADMIN_VIEW } from '@/test/subscription-mocks';

const BASE = '/portal/tenants/tenant_1';
const LEAD_TOOL = {
  id: 'tool_1',
  name: 'registrar_lead',
  description: 'Registra un lead',
  parametersSchema: { type: 'object', properties: { nombre: { type: 'string' } }, required: ['nombre'] },
  webhookUrl: 'http://n8n:5678/webhook/registrar-lead',
  webhookSecretMasked: '••••cret',
  timeoutMs: 10000,
  isActive: true,
  countsAsLead: true,
};

function botIs(view: object = ADMIN_VIEW, tools: object[] = [LEAD_TOOL]) {
  aiEngineIs();
  server.use(
    http.get(BASE, () => HttpResponse.json(view)),
    http.get(`${BASE}/tools`, () => HttpResponse.json({ tools })),
  );
}

/** Answers PATCH of the company with `response` and records the bodies. */
function companyPatches(response: object) {
  const bodies: unknown[] = [];
  server.use(
    http.patch(BASE, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(response);
    }),
  );
  return bodies;
}

const region = async (name: string) => within(await screen.findByRole('region', { name }));

describe('bot settings', () => {
  beforeEach(() => {
    signedInAs(ADMIN);
    tenantsAre();
  });

  it('edits the prompt of the company', async () => {
    botIs();
    const bodies = companyPatches({ ...ADMIN_VIEW, aiSystemPrompt: 'Sos el asistente. Respondé corto.' });
    const app = renderApp('/t/tenant_1/bot');
    const prompt = await region('Prompt del negocio');

    expect(prompt.getByLabelText('Prompt')).toHaveValue('Sos el asistente de Casa Nébula.');
    await app.user.clear(prompt.getByLabelText('Prompt'));
    await app.user.type(prompt.getByLabelText('Prompt'), 'Sos el asistente. Respondé corto.');
    await app.user.click(prompt.getByRole('button', { name: 'Guardar prompt' }));

    expect(await prompt.findByText('Guardado')).toBeInTheDocument();
    expect(bodies).toEqual([{ aiSystemPrompt: 'Sos el asistente. Respondé corto.' }]);
  });

  it('does not let save a prompt over 20000 characters', async () => {
    botIs();
    renderApp('/t/tenant_1/bot');
    const prompt = await region('Prompt del negocio');

    fireEvent.change(prompt.getByLabelText('Prompt'), { target: { value: 'x'.repeat(20_001) } });

    expect(await prompt.findByText('20.001 / 20.000')).toBeInTheDocument();
    expect(prompt.getByRole('button', { name: 'Guardar prompt' })).toBeDisabled();
  });

  it('keeps the hand-off secret when it is left empty, and removes the webhook when the URL is cleared', async () => {
    botIs({
      ...ADMIN_VIEW,
      handoffWebhookUrl: 'http://n8n:5678/webhook/handoff',
      handoffWebhookSecretMasked: '••••cret',
    });
    const bodies = companyPatches({ ...ADMIN_VIEW, handoffWebhookUrl: 'https://n8n.example.com/hook' });
    const app = renderApp('/t/tenant_1/bot');
    const handoff = await region('Derivación a humano');

    expect(handoff.getByLabelText('Secreto del webhook')).toHaveAttribute('placeholder', '••••cret');
    await app.user.clear(handoff.getByLabelText('URL del webhook'));
    await app.user.type(handoff.getByLabelText('URL del webhook'), 'https://n8n.example.com/hook');
    await app.user.click(handoff.getByRole('button', { name: 'Guardar derivación' }));
    await waitFor(() => expect(bodies).toEqual([{ handoffWebhookUrl: 'https://n8n.example.com/hook' }]));

    await app.user.clear(handoff.getByLabelText('URL del webhook'));
    await app.user.click(handoff.getByRole('button', { name: 'Guardar derivación' }));
    await waitFor(() => expect(bodies[1]).toEqual({ handoffWebhookUrl: null }));
  });

  it('after rotating only the hand-off secret, shows the new mask and nothing typed', async () => {
    botIs({
      ...ADMIN_VIEW,
      handoffWebhookUrl: 'http://n8n:5678/webhook/handoff',
      handoffWebhookSecretMasked: '••••cret',
    });
    const bodies = companyPatches({
      ...ADMIN_VIEW,
      handoffWebhookUrl: 'http://n8n:5678/webhook/handoff',
      handoffWebhookSecretMasked: '••••9876',
    });
    const app = renderApp('/t/tenant_1/bot');
    const handoff = await region('Derivación a humano');

    await app.user.type(handoff.getByLabelText('Secreto del webhook'), 'new-secret-9876');
    await app.user.click(handoff.getByRole('button', { name: 'Guardar derivación' }));

    expect(await handoff.findByText('Guardado')).toBeInTheDocument();
    expect(handoff.getByLabelText('Secreto del webhook')).toHaveValue('');
    expect(handoff.getByLabelText('Secreto del webhook')).toHaveAttribute('placeholder', '••••9876');
    expect(bodies).toEqual([
      { handoffWebhookUrl: 'http://n8n:5678/webhook/handoff', handoffWebhookSecret: 'new-secret-9876' },
    ]);
  });

  it('rejects a plain-http hand-off webhook on a public host before calling the API', async () => {
    botIs();
    const bodies = companyPatches(ADMIN_VIEW);
    const app = renderApp('/t/tenant_1/bot');
    const handoff = await region('Derivación a humano');

    await app.user.type(handoff.getByLabelText('URL del webhook'), 'http://n8n.example.com/hook');
    await app.user.click(handoff.getByRole('button', { name: 'Guardar derivación' }));

    expect(
      await handoff.findByText('Usá https:// (http:// solo para localhost o un host interno)'),
    ).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('lists the tools of the company', async () => {
    botIs();
    renderApp('/t/tenant_1/bot');

    const tool = within((await screen.findByRole('cell', { name: 'registrar_lead' })).closest('tr') as HTMLElement);
    expect(tool.getByText('Registra un lead')).toBeInTheDocument();
    expect(tool.getByText('Lead')).toBeInTheDocument();
    expect(tool.getByText('Activa')).toBeInTheDocument();
  });

  it('checks the parameters are a JSON Schema object before creating a tool', async () => {
    botIs();
    const app = renderApp('/t/tenant_1/bot');

    await app.user.click(await screen.findByRole('button', { name: '+ Agregar tool' }));
    const form = within(screen.getByRole('dialog', { name: 'Nueva tool' }));
    await app.user.type(form.getByLabelText('Nombre'), 'consultar_stock');
    await app.user.type(form.getByLabelText('Descripción'), 'Consulta el stock');
    await app.user.type(form.getByLabelText('URL del webhook'), 'http://n8n:5678/webhook/stock');
    await app.user.type(form.getByLabelText('Secreto del webhook'), 'stock-secret');
    fireEvent.change(form.getByLabelText('Parámetros (JSON Schema)'), { target: { value: '{"type": "array"' } });
    await app.user.click(form.getByRole('button', { name: 'Crear tool' }));
    expect(await form.findByText('No es un JSON válido')).toBeInTheDocument();

    fireEvent.change(form.getByLabelText('Parámetros (JSON Schema)'), { target: { value: '{"type": "array"}' } });
    await app.user.click(form.getByRole('button', { name: 'Crear tool' }));
    expect(await form.findByText('Tiene que ser un objeto: {"type": "object", ...}')).toBeInTheDocument();
  });

  it('creates a tool', async () => {
    botIs();
    let body: unknown;
    server.use(
      http.post(`${BASE}/tools`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...LEAD_TOOL, id: 'tool_2', name: 'consultar_stock', countsAsLead: false });
      }),
    );
    const app = renderApp('/t/tenant_1/bot');

    await app.user.click(await screen.findByRole('button', { name: '+ Agregar tool' }));
    const form = within(screen.getByRole('dialog', { name: 'Nueva tool' }));
    await app.user.type(form.getByLabelText('Nombre'), 'consultar_stock');
    await app.user.type(form.getByLabelText('Descripción'), 'Consulta el stock');
    await app.user.type(form.getByLabelText('URL del webhook'), 'http://n8n:5678/webhook/stock');
    await app.user.type(form.getByLabelText('Secreto del webhook'), 'stock-secret');
    await app.user.click(form.getByRole('button', { name: 'Crear tool' }));

    expect(await screen.findByRole('cell', { name: 'consultar_stock' })).toBeInTheDocument();
    expect(body).toEqual({
      name: 'consultar_stock',
      description: 'Consulta el stock',
      parametersSchema: { type: 'object', properties: {} },
      webhookUrl: 'http://n8n:5678/webhook/stock',
      webhookSecret: 'stock-secret',
      timeoutMs: 10000,
      isActive: true,
      countsAsLead: false,
    });
  });

  it('edits a tool without sending the secret when it is left empty', async () => {
    botIs();
    let body: unknown;
    server.use(
      http.patch(`${BASE}/tools/tool_1`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ ...LEAD_TOOL, timeoutMs: 5000 });
      }),
    );
    const app = renderApp('/t/tenant_1/bot');

    const row = within((await screen.findByRole('cell', { name: 'registrar_lead' })).closest('tr') as HTMLElement);
    await app.user.click(row.getByRole('button', { name: 'Editar registrar_lead' }));
    const form = within(screen.getByRole('dialog', { name: 'Editar tool' }));
    expect(form.getByLabelText('Secreto del webhook')).toHaveAttribute('placeholder', '••••cret');
    await app.user.clear(form.getByLabelText('Tiempo máximo (ms)'));
    await app.user.type(form.getByLabelText('Tiempo máximo (ms)'), '5000');
    await app.user.click(form.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(body).toBeDefined());
    expect(body).not.toHaveProperty('webhookSecret');
    expect(body).toMatchObject({ timeoutMs: 5000, name: 'registrar_lead' });
  });

  it('deletes a tool after confirming', async () => {
    botIs();
    let deleted = false;
    server.use(
      http.delete(`${BASE}/tools/tool_1`, () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const app = renderApp('/t/tenant_1/bot');

    const row = within((await screen.findByRole('cell', { name: 'registrar_lead' })).closest('tr') as HTMLElement);
    await app.user.click(row.getByRole('button', { name: 'Eliminar registrar_lead' }));
    await app.user.click(
      within(screen.getByRole('dialog', { name: 'Eliminar registrar_lead' })).getByRole('button', { name: 'Eliminar' }),
    );

    await waitFor(() => expect(screen.queryByRole('cell', { name: 'registrar_lead' })).not.toBeInTheDocument());
    expect(deleted).toBe(true);
  });

  it('explains a repeated or reserved tool name', async () => {
    botIs();
    server.use(
      http.post(`${BASE}/tools`, () =>
        HttpResponse.json({ message: 'The company already has a tool named "registrar_lead".' }, { status: 409 }),
      ),
    );
    const app = renderApp('/t/tenant_1/bot');

    await app.user.click(await screen.findByRole('button', { name: '+ Agregar tool' }));
    const form = within(screen.getByRole('dialog', { name: 'Nueva tool' }));
    await app.user.type(form.getByLabelText('Nombre'), 'registrar_lead');
    await app.user.type(form.getByLabelText('Descripción'), 'x');
    await app.user.type(form.getByLabelText('URL del webhook'), 'https://n8n.example.com/x');
    await app.user.type(form.getByLabelText('Secreto del webhook'), 's');
    await app.user.click(form.getByRole('button', { name: 'Crear tool' }));

    expect(await form.findByRole('alert')).toHaveTextContent('Esta empresa ya tiene una tool con ese nombre');
  });
});

describe('AI engine', () => {
  beforeEach(() => {
    signedInAs(ADMIN);
    tenantsAre();
    botIs();
  });

  /** Answers PUT of the engine with `response` and records the bodies. */
  function enginePuts(response: object) {
    const bodies: unknown[] = [];
    server.use(
      http.put(`${BASE}/ai-engine`, async ({ request }) => {
        bodies.push(await request.json());
        return HttpResponse.json(response);
      }),
    );
    return bodies;
  }

  it('shows the platform engine without asking for a key', async () => {
    const app = renderApp('/t/tenant_1/bot');
    const engine = await region('Motor de IA');

    expect(await engine.findByLabelText('Proveedor')).toHaveValue('PLATFORM');
    expect(engine.queryByLabelText('API key')).not.toBeInTheDocument();
    void app;
  });

  it('switches the company to Claude with its key, which then shows only masked', async () => {
    const bodies = enginePuts({
      provider: 'ANTHROPIC',
      model: 'claude-haiku-5-5',
      baseUrl: null,
      apiKeyMasked: '••••4321',
      lastError: null,
    });
    const app = renderApp('/t/tenant_1/bot');
    const engine = await region('Motor de IA');

    await app.user.selectOptions(await engine.findByLabelText('Proveedor'), 'Claude (Anthropic)');
    await app.user.clear(engine.getByLabelText('Modelo'));
    await app.user.type(engine.getByLabelText('Modelo'), 'claude-haiku-5-5');
    await app.user.type(engine.getByLabelText('API key'), 'sk-ant-api03-4321');
    await app.user.click(engine.getByRole('button', { name: 'Guardar motor' }));

    await waitFor(() =>
      expect(bodies).toEqual([{ provider: 'ANTHROPIC', model: 'claude-haiku-5-5', apiKey: 'sk-ant-api03-4321' }]),
    );
    await waitFor(() => expect(engine.getByLabelText('API key')).toHaveValue(''));
    expect(engine.getByLabelText('API key')).toHaveAttribute('placeholder', '••••4321');
  });

  it('asks for the URL of an Ollama server', async () => {
    const bodies = enginePuts({});
    const app = renderApp('/t/tenant_1/bot');
    const engine = await region('Motor de IA');

    await app.user.selectOptions(await engine.findByLabelText('Proveedor'), 'Ollama');
    await app.user.type(engine.getByLabelText('Modelo'), 'llama3.1');
    await app.user.click(engine.getByRole('button', { name: 'Guardar motor' }));

    expect(await engine.findByText('Completá este campo')).toBeInTheDocument();
    expect(engine.getByLabelText('URL base')).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('warns when the model answers but cannot use tools', async () => {
    server.use(
      http.post(`${BASE}/ai-engine/test`, () => HttpResponse.json({ ok: true, supportsTools: false, latencyMs: 420 })),
    );
    const app = renderApp('/t/tenant_1/bot');
    const engine = await region('Motor de IA');

    await app.user.click(await engine.findByRole('button', { name: 'Probar conexión' }));

    expect(
      await engine.findByText(
        'Conectado, pero este modelo no usa herramientas: no va a poder registrar leads ni derivar a humano',
      ),
    ).toBeInTheDocument();
  });

  it('shows the last error of the engine', async () => {
    aiEngineIs({
      provider: 'OPENAI',
      model: 'gpt-4o-mini',
      baseUrl: null,
      apiKeyMasked: '••••1234',
      lastError: { at: '2026-11-18T10:00:00.000Z', message: 'HTTP 401 — invalid api key' },
    });
    renderApp('/t/tenant_1/bot');
    const engine = await region('Motor de IA');

    expect(await engine.findByText(/Último error/)).toBeInTheDocument();
    expect(engine.getByText(/HTTP 401 — invalid api key/)).toBeInTheDocument();
  });

  it('is not offered to a company owner', async () => {
    signedInAs(OWNER);
    renderApp('/t/tenant_1/bot');

    expect(await screen.findByText('No tenés acceso a esta sección')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Motor de IA' })).not.toBeInTheDocument();
  });
});

describe('Probá tu bot', () => {
  beforeEach(() => {
    signedInAs(ADMIN);
    tenantsAre();
  });

  /** Answers the playground and records every request body. */
  function playgroundAnswers(...replies: object[]) {
    const bodies: { systemPrompt: string; history: unknown[]; message: string }[] = [];
    server.use(
      http.post(`${BASE}/bot/test`, async ({ request }) => {
        bodies.push((await request.json()) as (typeof bodies)[number]);
        return HttpResponse.json(replies[Math.min(bodies.length - 1, replies.length - 1)]);
      }),
    );
    return bodies;
  }

  it('tries the prompt being edited, without saving it, and shows what the bot would do', async () => {
    botIs();
    const bodies = playgroundAnswers({
      reply: 'Sí, te tomo el pedido.',
      outcome: 'REPLIED',
      actions: [{ tool: 'crear_pedido', arguments: { producto: 'remera' }, simulated: true, succeeded: true }],
    });
    const app = renderApp('/t/tenant_1/bot');
    const prompt = await region('Prompt del negocio');
    await app.user.clear(prompt.getByLabelText('Prompt'));
    await app.user.type(prompt.getByLabelText('Prompt'), 'Borrador sin guardar');

    const playground = await region('Probá tu bot');
    await app.user.type(playground.getByLabelText('Mensaje de prueba'), 'Quiero una remera{Enter}');

    expect(await playground.findByText('Sí, te tomo el pedido.')).toBeInTheDocument();
    expect(playground.getByText('Llamaría a crear_pedido (simulado)')).toBeInTheDocument();
    expect(bodies).toEqual([{ systemPrompt: 'Borrador sin guardar', history: [], message: 'Quiero una remera' }]);
  });

  it('sends the previous turns and starts over with "Reiniciar"', async () => {
    botIs();
    const bodies = playgroundAnswers(
      { reply: 'Hola, ¿en qué te ayudo?', outcome: 'REPLIED', actions: [] },
      {
        reply: 'Te paso con alguien.',
        outcome: 'WOULD_HAND_OFF',
        actions: [{ tool: 'escalate_to_human', arguments: {}, simulated: true, succeeded: true }],
      },
    );
    const app = renderApp('/t/tenant_1/bot');
    const playground = await region('Probá tu bot');
    const box = playground.getByLabelText('Mensaje de prueba');

    await app.user.type(box, 'Hola{Enter}');
    await playground.findByText('Hola, ¿en qué te ayudo?');
    await app.user.type(box, 'Quiero hablar con alguien{Enter}');

    expect(await playground.findByText('Derivaría a un humano (simulado)')).toBeInTheDocument();
    expect(bodies[1]?.history).toEqual([
      { from: 'customer', text: 'Hola' },
      { from: 'bot', text: 'Hola, ¿en qué te ayudo?' },
    ]);
    await app.user.click(playground.getByRole('button', { name: 'Reiniciar' }));
    expect(playground.queryByText('Hola, ¿en qué te ayudo?')).not.toBeInTheDocument();
  });

  it('says why the bot could not answer and gives the text back', async () => {
    botIs();
    server.use(
      http.post(`${BASE}/bot/test`, () =>
        HttpResponse.json(
          { message: 'No pudimos probar el bot: revisá la configuración del motor de IA de la empresa.' },
          { status: 502 },
        ),
      ),
    );
    const app = renderApp('/t/tenant_1/bot');
    const playground = await region('Probá tu bot');

    await app.user.type(playground.getByLabelText('Mensaje de prueba'), 'Hola{Enter}');

    expect(
      await playground.findByText('No pudimos probar el bot: revisá la configuración del motor de IA de la empresa.'),
    ).toBeInTheDocument();
    expect(playground.getByLabelText('Mensaje de prueba')).toHaveValue('Hola');
  });

  it('never sends more than the last 19 turns', async () => {
    botIs();
    let calls = 0;
    const bodies: { history: unknown[] }[] = [];
    server.use(
      http.post(`${BASE}/bot/test`, async ({ request }) => {
        bodies.push((await request.json()) as { history: unknown[] });
        calls += 1;
        return HttpResponse.json({ reply: `Respuesta ${calls}`, outcome: 'REPLIED', actions: [] });
      }),
    );
    const app = renderApp('/t/tenant_1/bot');
    const playground = await region('Probá tu bot');
    const box = playground.getByLabelText('Mensaje de prueba');

    for (let index = 1; index <= 11; index += 1) {
      await app.user.type(box, `Pregunta ${index}{Enter}`);
      await playground.findByText(`Respuesta ${index}`);
    }

    expect(bodies.at(-1)?.history).toHaveLength(19);
  });

  it('cannot start over while the bot is answering', async () => {
    botIs();
    server.use(
      http.post(`${BASE}/bot/test`, async () => {
        await delay(300);
        return HttpResponse.json({ reply: 'Hola', outcome: 'REPLIED', actions: [] });
      }),
    );
    const app = renderApp('/t/tenant_1/bot');
    const playground = await region('Probá tu bot');

    await app.user.type(playground.getByLabelText('Mensaje de prueba'), 'Hola{Enter}');

    expect(await playground.findByText('escribiendo…')).toBeInTheDocument();
    expect(playground.getByRole('button', { name: 'Reiniciar' })).toBeDisabled();
  });

  it('forgets the draft of a company after visiting another one', async () => {
    botIs();
    aiEngineIs(undefined, 'tenant_2');
    server.use(
      http.get('/portal/tenants/tenant_2', () =>
        HttpResponse.json({ ...ADMIN_VIEW, id: 'tenant_2', name: 'Dental Sonrisa' }),
      ),
      http.get('/portal/tenants/tenant_2/tools', () => HttpResponse.json({ tools: [] })),
    );
    const bodies: { systemPrompt: string }[] = [];
    server.use(
      http.post(`${BASE}/bot/test`, async ({ request }) => {
        bodies.push((await request.json()) as { systemPrompt: string });
        return HttpResponse.json({ reply: 'Hola', outcome: 'REPLIED', actions: [] });
      }),
    );
    const app = renderApp('/t/tenant_1/bot');
    const prompt = await region('Prompt del negocio');
    await app.user.clear(prompt.getByLabelText('Prompt'));
    await app.user.type(prompt.getByLabelText('Prompt'), 'Borrador de A');

    await screen.findByRole('option', { name: 'Dental Sonrisa' });
    await app.user.selectOptions(screen.getByLabelText('Empresa'), 'Dental Sonrisa');
    await waitFor(() => expect(app.href()).toBe('/t/tenant_2/bot'));
    await screen.findByRole('option', { name: 'Casa Nébula' });
    await app.user.selectOptions(screen.getByLabelText('Empresa'), 'Casa Nébula');
    await waitFor(() => expect(app.href()).toBe('/t/tenant_1/bot'));

    const playground = await region('Probá tu bot');
    await app.user.type(playground.getByLabelText('Mensaje de prueba'), 'Hola{Enter}');

    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]?.systemPrompt).toBe('Sos el asistente de Casa Nébula.');
  });
});
