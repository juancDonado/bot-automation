import type { AIToolCall, AIToolExecutionContext, WorkflowToolConfig } from '../../../../domain';
import { ChannelType } from '../../../../domain';
import { HttpWorkflowTool, missingRequiredArguments, workflowIdempotencyKey } from './http-workflow.tool';

const CONFIG: WorkflowToolConfig = {
  tenantId: 'tenant_1',
  name: 'registrar_lead',
  description: 'Registers a sales lead.',
  parametersSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  webhookUrl: 'http://localhost:5678/webhook/registrar-lead',
  webhookSecret: 'test_secret',
  timeoutMs: 5000,
  countsAsLead: true,
  readOnly: false,
};

const CONTEXT: AIToolExecutionContext = {
  tenantId: 'tenant_1',
  conversationId: 'conv_1',
  channel: ChannelType.WHATSAPP,
  contact: { externalId: '5215500000000', displayName: 'Jane Doe' },
  inboundExternalMessageId: 'wamid.in1',
};

function call(args: Record<string, unknown> = { name: 'Jane', interest: 'plan pro' }, id = 'call_1'): AIToolCall {
  return { id, name: 'registrar_lead', arguments: args };
}

describe('HttpWorkflowTool', () => {
  let fetchMock: jest.SpiedFunction<typeof fetch>;
  const tool = new HttpWorkflowTool(CONFIG);

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchMock.mockRestore();
  });

  it('reports whether its runs count as a lead, from the stored config', () => {
    expect(tool.countsAsLead).toBe(true);
    expect(new HttpWorkflowTool({ ...CONFIG, countsAsLead: false }).countsAsLead).toBe(false);
  });

  it('is simulated in the bot playground unless the company marked it read-only', () => {
    expect(tool.sideEffects).toBe(true);
    expect(new HttpWorkflowTool({ ...CONFIG, readOnly: true }).sideEffects).toBe(false);
  });

  it('exposes the stored name, description and schema to the LLM', () => {
    expect(tool.definition).toEqual({
      name: 'registrar_lead',
      description: 'Registers a sales lead.',
      parametersSchema: CONFIG.parametersSchema,
    });
  });

  it('POSTs the call with secret, idempotency key and conversation context, and returns the JSON response', async () => {
    fetchMock.mockResolvedValue(new Response('{"saved":true,"leadId":"L-1"}', { status: 200 }));

    const result = await tool.execute(call(), CONTEXT);

    expect(result).toEqual({
      toolCallId: 'call_1',
      toolName: 'registrar_lead',
      succeeded: true,
      output: { saved: true, leadId: 'L-1' },
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(CONFIG.webhookUrl);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      'X-Webhook-Secret': 'test_secret',
      'Idempotency-Key': workflowIdempotencyKey(call(), CONTEXT),
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      tool: 'registrar_lead',
      input: { name: 'Jane', interest: 'plan pro' },
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      channel: 'WHATSAPP',
      contact: { externalId: '5215500000000', displayName: 'Jane Doe' },
      inboundMessageId: 'wamid.in1',
      idempotencyKey: workflowIdempotencyKey(call(), CONTEXT),
    });
  });

  it.each<[string, string, Record<string, unknown>]>([
    ['empty body', '', {}],
    ['JSON array', '[1,2]', { result: [1, 2] }],
    ['JSON string', '"ok"', { result: 'ok' }],
  ])('accepts a %s response', async (_case, body, output) => {
    fetchMock.mockResolvedValue(new Response(body, { status: 200 }));

    await expect(tool.execute(call(), CONTEXT)).resolves.toMatchObject({ succeeded: true, output });
  });

  it.each<[string, () => Promise<Response>, RegExp]>([
    [
      'HTTP error',
      () => Promise.resolve(new Response('Unauthorized', { status: 403 })),
      /^Workflow returned HTTP 403: Unauthorized/,
    ],
    ['non-JSON body', () => Promise.resolve(new Response('<html>', { status: 200 })), /not JSON/],
    [
      'oversized body',
      () => Promise.resolve(new Response(JSON.stringify({ blob: 'x'.repeat(20_000) }), { status: 200 })),
      /exceeds 16384 bytes/,
    ],
    [
      'timeout',
      () => Promise.reject(Object.assign(new Error('aborted'), { name: 'TimeoutError' })),
      /did not respond within 5000 ms/,
    ],
    ['network error', () => Promise.reject(new TypeError('fetch failed')), /could not be reached: fetch failed/],
  ])('returns a failed result (never throws) on %s', async (_case, respond, message) => {
    fetchMock.mockImplementation(respond);

    const result = await tool.execute(call(), CONTEXT);

    expect(result).toMatchObject({ toolCallId: 'call_1', succeeded: false, output: {} });
    expect(result.errorMessage).toMatch(message);
  });
});

describe('HttpWorkflowTool required-argument check', () => {
  let fetchMock: jest.SpiedFunction<typeof fetch>;
  const tool = new HttpWorkflowTool(CONFIG); // schema requires "name"

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchMock.mockRestore();
  });

  it.each<[string, Record<string, unknown>]>([
    ['missing', { interest: 'plan pro' }],
    ['empty', { name: '', interest: 'plan pro' }],
    ['blank', { name: '   ', interest: 'plan pro' }],
    ['null', { name: null, interest: 'plan pro' }],
  ])('does not call the workflow when a required argument is %s', async (_case, args) => {
    const result = await tool.execute(call(args), CONTEXT);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result).toMatchObject({ succeeded: false, output: {} });
    expect(result.errorMessage).toBe(
      'Missing required argument(s): name. Ask the customer for them, then call registrar_lead again.',
    );
  });
});

describe('missingRequiredArguments', () => {
  it('lists every required argument that is absent or blank, ignoring optional ones', () => {
    const schema = { type: 'object', required: ['name', 'interest', 42] };

    expect(missingRequiredArguments(schema, { name: 'Ana', interest: ' ', email: '' })).toEqual(['interest']);
    expect(missingRequiredArguments(schema, {})).toEqual(['name', 'interest']);
  });

  it('accepts falsy but present values that are not blank strings', () => {
    expect(missingRequiredArguments({ required: ['count', 'flag'] }, { count: 0, flag: false })).toEqual([]);
  });

  it('treats a schema without "required" as having no required arguments', () => {
    expect(missingRequiredArguments({ type: 'object' }, {})).toEqual([]);
  });
});

describe('workflowIdempotencyKey', () => {
  it('is stable across retries: ignores the call id and the order of argument keys', () => {
    expect(workflowIdempotencyKey(call({ a: 1, b: { c: 2, d: 3 } }, 'call_1'), CONTEXT)).toBe(
      workflowIdempotencyKey(call({ b: { d: 3, c: 2 }, a: 1 }, 'call_9'), CONTEXT),
    );
  });

  it('changes with the arguments or the inbound message', () => {
    const base = workflowIdempotencyKey(call({ name: 'Jane' }), CONTEXT);

    expect(workflowIdempotencyKey(call({ name: 'John' }), CONTEXT)).not.toBe(base);
    expect(
      workflowIdempotencyKey(call({ name: 'Jane' }), { ...CONTEXT, inboundExternalMessageId: 'wamid.in2' }),
    ).not.toBe(base);
  });
});
