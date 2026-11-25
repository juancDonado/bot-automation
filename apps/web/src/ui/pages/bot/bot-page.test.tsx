import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { ADMIN, aiEngineIs, OWNER, signedInAs, tenantsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';
import { chooseOption } from '@/test/select-menu';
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
  readOnly: false,
};

function botIs(view: object = ADMIN_VIEW, tools: object[] = [LEAD_TOOL]) {
  aiEngineIs();
  server.use(
    http.get(BASE, () => HttpResponse.json(view)),
    http.get(`${BASE}/tools`, () => HttpResponse.json({ tools })),
    http.get(`${BASE}/bot/test`, () => HttpResponse.json({ exchanges: [] })),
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
    const bodies = companyPatches({ ...ADMIN_VIEW, aiSystemPrompt: 'Eres el asistente. Responde corto.' });
    const app = renderApp('/t/tenant_1/bot');
    const prompt = await region('Prompt del negocio');

    expect(prompt.getByLabelText('Prompt')).toHaveValue('Eres el asistente de Casa Nébula.');
    await app.user.clear(prompt.getByLabelText('Prompt'));
    await app.user.type(prompt.getByLabelText('Prompt'), 'Eres el asistente. Responde corto.');
    await app.user.click(prompt.getByRole('button', { name: 'Guardar prompt' }));

    expect(await prompt.findByText('Guardado')).toBeInTheDocument();
    expect(bodies).toEqual([{ aiSystemPrompt: 'Eres el asistente. Responde corto.' }]);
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
    const app = renderApp('/t/tenant_1/bot?tab=handoff');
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
    const app = renderApp('/t/tenant_1/bot?tab=handoff');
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
    const app = renderApp('/t/tenant_1/bot?tab=handoff');
    const handoff = await region('Derivación a humano');

    await app.user.type(handoff.getByLabelText('URL del webhook'), 'http://n8n.example.com/hook');
    await app.user.click(handoff.getByRole('button', { name: 'Guardar derivación' }));

    expect(
      await handoff.findByText('Usa https:// (http:// solo para localhost o un host interno)'),
    ).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('lists the tools of the company', async () => {
    botIs();
    renderApp('/t/tenant_1/bot?tab=tools');

    const tool = within(await screen.findByRole('listitem', { name: 'registrar_lead' }));
    expect(tool.getByText('Registra un lead')).toBeInTheDocument();
    expect(tool.getByText('Lead')).toBeInTheDocument();
    expect(tool.getByText('Activa')).toBeInTheDocument();
  });

  it('checks the parameters are a JSON Schema object before creating a tool', async () => {
    botIs();
    const app = renderApp('/t/tenant_1/bot?tab=tools');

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
    const app = renderApp('/t/tenant_1/bot?tab=tools');

    await app.user.click(await screen.findByRole('button', { name: '+ Agregar tool' }));
    const form = within(screen.getByRole('dialog', { name: 'Nueva tool' }));
    await app.user.type(form.getByLabelText('Nombre'), 'consultar_stock');
    await app.user.type(form.getByLabelText('Descripción'), 'Consulta el stock');
    await app.user.type(form.getByLabelText('URL del webhook'), 'http://n8n:5678/webhook/stock');
    await app.user.type(form.getByLabelText('Secreto del webhook'), 'stock-secret');
    await app.user.click(form.getByLabelText('Solo consulta'));
    await app.user.click(form.getByRole('button', { name: 'Crear tool' }));

    expect(await screen.findByRole('listitem', { name: 'consultar_stock' })).toBeInTheDocument();
    expect(body).toEqual({
      name: 'consultar_stock',
      description: 'Consulta el stock',
      parametersSchema: { type: 'object', properties: {} },
      webhookUrl: 'http://n8n:5678/webhook/stock',
      webhookSecret: 'stock-secret',
      timeoutMs: 10000,
      isActive: true,
      countsAsLead: false,
      readOnly: true,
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
    const app = renderApp('/t/tenant_1/bot?tab=tools');

    const row = within(await screen.findByRole('listitem', { name: 'registrar_lead' }));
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
    const app = renderApp('/t/tenant_1/bot?tab=tools');

    const row = within(await screen.findByRole('listitem', { name: 'registrar_lead' }));
    await app.user.click(row.getByRole('button', { name: 'Eliminar registrar_lead' }));
    await app.user.click(
      within(screen.getByRole('dialog', { name: 'Eliminar registrar_lead' })).getByRole('button', { name: 'Eliminar' }),
    );

    await waitFor(() => expect(screen.queryByRole('listitem', { name: 'registrar_lead' })).not.toBeInTheDocument());
    expect(deleted).toBe(true);
  });

  it('shows each section in its own tab, with how many tools there are', async () => {
    botIs();
    const app = renderApp('/t/tenant_1/bot');

    const tabs = await screen.findByRole('tablist', { name: 'Secciones del bot' });
    expect(within(tabs).getByRole('tab', { name: 'Prompt y prueba' })).toHaveAttribute('aria-selected', 'true');
    expect(await within(tabs).findByRole('tab', { name: 'Tools (1)' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Prompt del negocio' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Prueba tu bot' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Motor de IA' })).not.toBeInTheDocument();

    await app.user.click(within(tabs).getByRole('tab', { name: 'Motor de IA' }));

    expect(await screen.findByRole('region', { name: 'Motor de IA' })).toBeInTheDocument();
    await waitFor(() => expect(app.href()).toBe('/t/tenant_1/bot?tab=engine'));
  });

  it('opens the tab named in the address', async () => {
    botIs();
    renderApp('/t/tenant_1/bot?tab=handoff');

    expect(await screen.findByRole('tab', { name: 'Derivación' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('region', { name: 'Derivación a humano' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Prompt del negocio' })).not.toBeInTheDocument();
  });

  it('keeps the draft prompt while visiting another tab', async () => {
    botIs();
    const app = renderApp('/t/tenant_1/bot');
    const prompt = await region('Prompt del negocio');
    await app.user.clear(prompt.getByLabelText('Prompt'));
    await app.user.type(prompt.getByLabelText('Prompt'), 'Borrador');

    await app.user.click(screen.getByRole('tab', { name: 'Derivación' }));
    await app.user.click(screen.getByRole('tab', { name: 'Prompt y prueba' }));

    expect((await region('Prompt del negocio')).getByLabelText('Prompt')).toHaveValue('Borrador');
  });

  it('explains a repeated or reserved tool name', async () => {
    botIs();
    server.use(
      http.post(`${BASE}/tools`, () =>
        HttpResponse.json({ message: 'The company already has a tool named "registrar_lead".' }, { status: 409 }),
      ),
    );
    const app = renderApp('/t/tenant_1/bot?tab=tools');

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
    const app = renderApp('/t/tenant_1/bot?tab=engine');
    const engine = await region('Motor de IA');

    expect(await engine.findByLabelText('Proveedor')).toHaveTextContent('Plataforma');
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
    const app = renderApp('/t/tenant_1/bot?tab=engine');
    const engine = await region('Motor de IA');

    await chooseOption(app.user, await engine.findByLabelText('Proveedor'), 'Claude (Anthropic)');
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
    const app = renderApp('/t/tenant_1/bot?tab=engine');
    const engine = await region('Motor de IA');

    await chooseOption(app.user, await engine.findByLabelText('Proveedor'), 'Ollama');
    await app.user.type(engine.getByLabelText('Modelo'), 'llama3.1');
    await app.user.click(engine.getByRole('button', { name: 'Guardar motor' }));

    expect(await engine.findByText('Completa este campo')).toBeInTheDocument();
    expect(engine.getByLabelText('URL base')).toBeInTheDocument();
    expect(bodies).toEqual([]);
  });

  it('warns when the model answers but cannot use tools', async () => {
    server.use(
      http.post(`${BASE}/ai-engine/test`, () => HttpResponse.json({ ok: true, supportsTools: false, latencyMs: 420 })),
    );
    const app = renderApp('/t/tenant_1/bot?tab=engine');
    const engine = await region('Motor de IA');

    await app.user.click(await engine.findByRole('button', { name: 'Probar conexión' }));

    expect(
      await engine.findByText(
        'Conectado, pero este modelo no usa herramientas: no podrá registrar leads ni derivar a humano',
      ),
    ).toBeInTheDocument();
  });

  const OPENAI = { provider: 'OPENAI', model: 'gpt-4o-mini', baseUrl: null, apiKeyMasked: '••••1234', lastError: null };

  it('says "Guardado" after changing only the model', async () => {
    aiEngineIs(OPENAI);
    enginePuts({ ...OPENAI, model: 'gpt-4.1-mini' });
    const app = renderApp('/t/tenant_1/bot?tab=engine');
    const engine = await region('Motor de IA');

    await app.user.clear(await engine.findByLabelText('Modelo'));
    await app.user.type(engine.getByLabelText('Modelo'), 'gpt-4.1-mini');
    await app.user.click(engine.getByRole('button', { name: 'Guardar motor' }));

    expect(await engine.findByText('Guardado')).toBeInTheDocument();
  });

  it('asks to save before testing changes, since the test uses what is saved', async () => {
    aiEngineIs(OPENAI);
    const app = renderApp('/t/tenant_1/bot?tab=engine');
    const engine = await region('Motor de IA');

    await app.user.clear(await engine.findByLabelText('Modelo'));
    await app.user.type(engine.getByLabelText('Modelo'), 'gpt-4.1-mini');

    expect(engine.getByRole('button', { name: 'Probar conexión' })).toBeDisabled();
    expect(engine.getByText('Guarda los cambios para probarlos.')).toBeInTheDocument();
  });

  it('shows the error a failed test left on the engine', async () => {
    let view: object = OPENAI;
    server.use(
      http.get(`${BASE}/ai-engine`, () => HttpResponse.json(view)),
      http.post(`${BASE}/ai-engine/test`, () => {
        view = { ...OPENAI, lastError: { at: '2026-11-23T10:00:00.000Z', message: 'HTTP 401 — invalid api key' } };
        return HttpResponse.json({ ok: false, reason: 'HTTP 401 — invalid api key' });
      }),
    );
    const app = renderApp('/t/tenant_1/bot?tab=engine');
    const engine = await region('Motor de IA');

    await app.user.click(await engine.findByRole('button', { name: 'Probar conexión' }));

    expect(await engine.findByText(/Último error/)).toBeInTheDocument();
  });

  it('shows the last error of the engine', async () => {
    aiEngineIs({
      provider: 'OPENAI',
      model: 'gpt-4o-mini',
      baseUrl: null,
      apiKeyMasked: '••••1234',
      lastError: { at: '2026-11-18T10:00:00.000Z', message: 'HTTP 401 — invalid api key' },
    });
    renderApp('/t/tenant_1/bot?tab=engine');
    const engine = await region('Motor de IA');

    expect(await engine.findByText(/Último error/)).toBeInTheDocument();
    expect(engine.getByText(/HTTP 401 — invalid api key/)).toBeInTheDocument();
  });

  it('is not offered to a company owner', async () => {
    signedInAs(OWNER);
    renderApp('/t/tenant_1/bot');

    expect(await screen.findByText('No tienes acceso a esta sección')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Motor de IA' })).not.toBeInTheDocument();
  });
});

describe('Prueba tu bot', () => {
  beforeEach(() => {
    signedInAs(ADMIN);
    tenantsAre();
  });

  type Exchange = {
    id: string;
    systemPrompt: string;
    message: string;
    reply: string | null;
    outcome: string;
    actions: object[];
    at: string;
  };
  type Answer = Pick<Exchange, 'reply' | 'outcome' | 'actions'>;

  const exchange = (message: string, answer: Answer, systemPrompt = 'Eres el asistente de Casa Nébula.'): Exchange => ({
    id: `x_${message}`,
    systemPrompt,
    message,
    at: '2026-11-23T10:00:00.000Z',
    ...answer,
  });

  /**
   * A saved test chat on the server: GET lists it, POST answers with the next of `answers` (the last one
   * repeats) and saves it, DELETE forgets it. Records every POST body and how many DELETEs arrived.
   */
  function playground(saved: Exchange[] = [], ...answers: Answer[]) {
    const state = { saved: [...saved], bodies: [] as { systemPrompt: string; message: string }[], deletes: 0 };
    server.use(
      http.get('/portal/tenants/:tenantId/bot/test', () => HttpResponse.json({ exchanges: state.saved })),
      http.post('/portal/tenants/:tenantId/bot/test', async ({ request }) => {
        const body = (await request.json()) as { systemPrompt: string; message: string };
        state.bodies.push(body);
        const answer = answers[Math.min(state.bodies.length - 1, answers.length - 1)] ?? {
          reply: 'Hola',
          outcome: 'REPLIED',
          actions: [],
        };
        const added = exchange(body.message, answer, body.systemPrompt);
        state.saved.push(added);
        return HttpResponse.json(added);
      }),
      http.delete('/portal/tenants/:tenantId/bot/test', () => {
        state.deletes += 1;
        state.saved = [];
        return new HttpResponse(null, { status: 204 });
      }),
    );
    return state;
  }

  it('tries the prompt being edited, without saving it, and shows what the bot would do', async () => {
    botIs();
    const chat = playground([], {
      reply: 'Sí, te tomo el pedido.',
      outcome: 'REPLIED',
      actions: [{ tool: 'crear_pedido', arguments: { producto: 'remera' }, simulated: true, succeeded: true }],
    });
    const app = renderApp('/t/tenant_1/bot');
    const prompt = await region('Prompt del negocio');
    await app.user.clear(prompt.getByLabelText('Prompt'));
    await app.user.type(prompt.getByLabelText('Prompt'), 'Borrador sin guardar');

    const box = await region('Prueba tu bot');
    await app.user.type(box.getByLabelText('Mensaje de prueba'), 'Quiero una remera{Enter}');

    expect(await box.findByText('Sí, te tomo el pedido.')).toBeInTheDocument();
    expect(box.getByText('Llamaría a crear_pedido (simulado)')).toBeInTheDocument();
    expect(chat.bodies).toEqual([{ systemPrompt: 'Borrador sin guardar', message: 'Quiero una remera' }]);
  });

  it('sends only the prompt and the message', async () => {
    botIs();
    const chat = playground([exchange('Antes', { reply: 'Respuesta', outcome: 'REPLIED', actions: [] })]);
    const app = renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');
    await box.findByText('Respuesta');

    await app.user.type(box.getByLabelText('Mensaje de prueba'), 'Hola{Enter}');

    await waitFor(() => expect(chat.bodies).toHaveLength(1));
    expect(chat.bodies[0]).toEqual({ systemPrompt: 'Eres el asistente de Casa Nébula.', message: 'Hola' });
  });

  it('shows the saved chat when the page opens', async () => {
    botIs();
    playground([
      exchange('Quiero una remera', {
        reply: 'Te la anoto.',
        outcome: 'REPLIED',
        actions: [{ tool: 'crear_pedido', arguments: {}, simulated: true, succeeded: true }],
      }),
    ]);
    renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');

    expect(await box.findByText('Quiero una remera')).toBeInTheDocument();
    expect(box.getByText('Te la anoto.')).toBeInTheDocument();
    expect(box.getByText('Llamaría a crear_pedido (simulado)')).toBeInTheDocument();
  });

  it('warns when the saved chat started with another prompt', async () => {
    botIs();
    playground([exchange('Hola', { reply: 'Hola', outcome: 'REPLIED', actions: [] }, 'Prompt viejo')]);
    renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');

    expect(await box.findByText('El prompt cambió: reinicia para probar desde cero.')).toBeInTheDocument();
  });

  it('Reiniciar deletes the saved chat', async () => {
    botIs();
    const chat = playground([exchange('Hola', { reply: 'Hola, ¿en qué te ayudo?', outcome: 'REPLIED', actions: [] })]);
    const app = renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');
    await box.findByText('Hola, ¿en qué te ayudo?');

    await app.user.click(box.getByRole('button', { name: 'Reiniciar' }));

    await waitFor(() => expect(box.queryByText('Hola, ¿en qué te ayudo?')).not.toBeInTheDocument());
    expect(chat.deletes).toBe(1);
  });

  it('keeps the chat when starting over fails', async () => {
    botIs();
    playground([exchange('Hola', { reply: 'Hola, ¿en qué te ayudo?', outcome: 'REPLIED', actions: [] })]);
    server.use(http.delete(`${BASE}/bot/test`, () => HttpResponse.json({}, { status: 500 })));
    const app = renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');
    await box.findByText('Hola, ¿en qué te ayudo?');

    await app.user.click(box.getByRole('button', { name: 'Reiniciar' }));

    expect(await box.findByText('No pudimos reiniciar la charla.')).toBeInTheDocument();
    expect(box.getByText('Hola, ¿en qué te ayudo?')).toBeInTheDocument();
  });

  it('says why the bot could not answer and gives the text back', async () => {
    botIs();
    playground();
    server.use(
      http.post(`${BASE}/bot/test`, () =>
        HttpResponse.json(
          { message: 'No pudimos probar el bot: revisá la configuración del motor de IA de la empresa.' },
          { status: 502 },
        ),
      ),
    );
    const app = renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');

    await app.user.type(box.getByLabelText('Mensaje de prueba'), 'Hola{Enter}');

    expect(
      await box.findByText('No pudimos probar el bot: revisá la configuración del motor de IA de la empresa.'),
    ).toBeInTheDocument();
    expect(box.getByLabelText('Mensaje de prueba')).toHaveValue('Hola');
  });

  it('cannot start over while the bot is answering', async () => {
    botIs();
    playground();
    server.use(
      http.post(`${BASE}/bot/test`, async () => {
        await delay(300);
        return HttpResponse.json(exchange('Hola', { reply: 'Hola', outcome: 'REPLIED', actions: [] }));
      }),
    );
    const app = renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');

    await app.user.type(box.getByLabelText('Mensaje de prueba'), 'Hola{Enter}');

    expect(await box.findByText('escribiendo…')).toBeInTheDocument();
    expect(box.getByRole('button', { name: 'Reiniciar' })).toBeDisabled();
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
    const chat = playground();
    const app = renderApp('/t/tenant_1/bot');
    const prompt = await region('Prompt del negocio');
    await app.user.clear(prompt.getByLabelText('Prompt'));
    await app.user.type(prompt.getByLabelText('Prompt'), 'Borrador de A');
    await chooseOption(app.user, screen.getByLabelText('Empresa'), 'Dental Sonrisa');
    await waitFor(() => expect(app.href()).toBe('/t/tenant_2/bot'));
    await chooseOption(app.user, screen.getByLabelText('Empresa'), 'Casa Nébula');
    await waitFor(() => expect(app.href()).toBe('/t/tenant_1/bot'));

    const box = await region('Prueba tu bot');
    await app.user.type(box.getByLabelText('Mensaje de prueba'), 'Hola{Enter}');

    await waitFor(() => expect(chat.bodies).toHaveLength(1));
    expect(chat.bodies[0]?.systemPrompt).toBe('Eres el asistente de Casa Nébula.');
  });

  it('keeps an answer that arrives before the saved chat finished loading', async () => {
    botIs();
    playground([], { reply: 'Respuesta rápida', outcome: 'REPLIED', actions: [] });
    server.use(
      http.get(`${BASE}/bot/test`, async () => {
        await delay(300);
        return HttpResponse.json({ exchanges: [] });
      }),
    );
    const app = renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');

    await app.user.type(box.getByLabelText('Mensaje de prueba'), 'Hola{Enter}');
    expect(await box.findByText('Respuesta rápida')).toBeInTheDocument();

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(box.getByText('Respuesta rápida')).toBeInTheDocument();
  });

  it('does not bring back a chat deleted while it was loading', async () => {
    botIs();
    playground();
    server.use(
      http.get(`${BASE}/bot/test`, async () => {
        await delay(300);
        return HttpResponse.json({
          exchanges: [exchange('Vieja', { reply: 'Charla vieja', outcome: 'REPLIED', actions: [] })],
        });
      }),
    );
    const app = renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');

    await app.user.click(box.getByRole('button', { name: 'Reiniciar' }));

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(box.queryByText('Charla vieja')).not.toBeInTheDocument();
  });

  it('shows what the bot sent to each tool', async () => {
    botIs();
    playground([
      exchange('Quiero una remera', {
        reply: 'Te la anoto.',
        outcome: 'REPLIED',
        actions: [
          { tool: 'crear_pedido', arguments: { producto: 'remera', talle: 'M' }, simulated: true, succeeded: true },
        ],
      }),
    ]);
    renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');

    expect(await box.findByText('Llamaría a crear_pedido (simulado)')).toBeInTheDocument();
    expect(box.getByText('producto: remera · talle: M')).toBeInTheDocument();
  });

  it('keeps what was typed meanwhile when a message fails', async () => {
    botIs();
    playground();
    server.use(
      http.post(`${BASE}/bot/test`, async () => {
        await delay(300);
        return HttpResponse.json({ message: 'No pudimos probar el bot.' }, { status: 502 });
      }),
    );
    const app = renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');

    await app.user.type(box.getByLabelText('Mensaje de prueba'), 'Hola{Enter}');
    await app.user.type(box.getByLabelText('Mensaje de prueba'), 'Otra pregunta');

    expect(await box.findByText('No pudimos probar el bot.')).toBeInTheDocument();
    expect(box.getByLabelText('Mensaje de prueba')).toHaveValue('Otra pregunta');
  });

  it('forgets a failed start over once a message goes through', async () => {
    botIs();
    playground([exchange('Hola', { reply: 'Hola, ¿en qué te ayudo?', outcome: 'REPLIED', actions: [] })]);
    server.use(http.delete(`${BASE}/bot/test`, () => HttpResponse.json({}, { status: 500 })));
    const app = renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');
    await box.findByText('Hola, ¿en qué te ayudo?');

    await app.user.click(box.getByRole('button', { name: 'Reiniciar' }));
    await box.findByText('No pudimos reiniciar la charla.');
    await app.user.type(box.getByLabelText('Mensaje de prueba'), 'Sigo{Enter}');

    await waitFor(() => expect(box.queryByText('No pudimos reiniciar la charla.')).not.toBeInTheDocument());
  });

  it('says the saved chat is loading', async () => {
    botIs();
    playground();
    server.use(
      http.get(`${BASE}/bot/test`, async () => {
        await delay(300);
        return HttpResponse.json({ exchanges: [] });
      }),
    );
    renderApp('/t/tenant_1/bot');
    const box = await region('Prueba tu bot');

    expect(await box.findByText('Cargando charla…')).toBeInTheDocument();
  });
});
