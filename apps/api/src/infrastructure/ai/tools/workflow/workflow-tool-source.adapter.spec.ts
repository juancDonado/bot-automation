import { Logger } from '@nestjs/common';
import type { WorkflowToolConfig, WorkflowToolConfigRepositoryPort } from '../../../../domain';
import { HttpWorkflowTool } from './http-workflow.tool';
import { WorkflowToolSource, invalidWorkflowToolReason } from './workflow-tool-source.adapter';

function config(overrides: Partial<WorkflowToolConfig> = {}): WorkflowToolConfig {
  return {
    tenantId: 'tenant_1',
    name: 'registrar_lead',
    description: 'Registers a sales lead.',
    parametersSchema: { type: 'object', properties: {} },
    webhookUrl: 'https://n8n.example.com/webhook/registrar-lead',
    webhookSecret: 'secret',
    timeoutMs: 10_000,
    countsAsLead: false,
    readOnly: false,
    ...overrides,
  };
}

describe('invalidWorkflowToolReason', () => {
  it('accepts a well-formed config', () => {
    expect(invalidWorkflowToolReason(config())).toBeNull();
  });

  it.each<[string, Partial<WorkflowToolConfig>, RegExp]>([
    ['a name with spaces', { name: 'registrar lead' }, /name must match/],
    ['a name longer than 64 chars', { name: 'x'.repeat(65) }, /name must match/],
    ['a non-object schema', { parametersSchema: { type: 'string' } }, /type "object"/],
    ['an invalid URL', { webhookUrl: 'not a url' }, /not a valid URL/],
    ['a non-http URL', { webhookUrl: 'file:///etc/passwd' }, /must be http\(s\)/],
    ['a zero timeout', { timeoutMs: 0 }, /timeoutMs must be positive/],
  ])('rejects %s', (_case, overrides, reason) => {
    expect(invalidWorkflowToolReason(config(overrides))).toMatch(reason);
  });
});

describe('WorkflowToolSource', () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });
  afterAll(() => {
    Logger.overrideLogger(['log', 'error', 'warn', 'debug', 'verbose', 'fatal']);
  });

  it('builds one HttpWorkflowTool per valid config of the tenant and skips broken ones', async () => {
    const repository: jest.Mocked<WorkflowToolConfigRepositoryPort> = {
      listActive: jest.fn().mockResolvedValue([config(), config({ name: 'bad name' })]),
    };

    const tools = await new WorkflowToolSource(repository).toolsFor('tenant_1');

    expect(repository.listActive).toHaveBeenCalledWith('tenant_1');
    expect(tools).toHaveLength(1);
    expect(tools[0]).toBeInstanceOf(HttpWorkflowTool);
    expect(tools[0].definition.name).toBe('registrar_lead');
  });
});
