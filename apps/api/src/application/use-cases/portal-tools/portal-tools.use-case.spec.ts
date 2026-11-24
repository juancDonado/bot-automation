import type { AIToolHandlerPort, ToolInput, ToolView, WorkflowToolAdminRepositoryPort } from '../../../domain';
import { DomainError } from '../../../domain';
import { mockTenantRepository } from '../../../testing/portal-fixtures';
import { ToolNotFoundError } from '../../errors/portal.errors';
import { AiToolHandlerRegistryService } from '../../services/ai-tool-handler-registry.service';
import { DeleteToolUseCase } from './delete-tool.use-case';
import { SaveToolUseCase } from './save-tool.use-case';

const INPUT: ToolInput = {
  name: 'registrar_lead',
  description: 'Registra un lead',
  parametersSchema: { type: 'object', properties: { nombre: { type: 'string' } } },
  webhookUrl: 'https://n8n.example.com/webhook/lead',
  webhookSecret: 'n8n-secret',
  timeoutMs: 10_000,
  isActive: true,
  countsAsLead: true,
  readOnly: false,
};

const VIEW: ToolView = { id: 'tool_1', ...INPUT, webhookSecret: undefined, webhookSecretMasked: '••••' } as ToolView;

function mockRepo(found: ToolView | null = VIEW): jest.Mocked<WorkflowToolAdminRepositoryPort> {
  return {
    list: jest.fn().mockResolvedValue([VIEW]),
    find: jest.fn().mockResolvedValue(found),
    create: jest.fn().mockResolvedValue(VIEW),
    update: jest.fn().mockResolvedValue(VIEW),
    delete: jest.fn().mockResolvedValue(undefined),
  };
}

function registry(): AiToolHandlerRegistryService {
  const builtIn: AIToolHandlerPort = {
    definition: { name: 'escalate_to_human', description: 'd', parametersSchema: { type: 'object' } },
    execute: jest.fn(),
  };
  return new AiToolHandlerRegistryService([builtIn], { toolsFor: jest.fn() });
}

describe('SaveToolUseCase', () => {
  let repo: jest.Mocked<WorkflowToolAdminRepositoryPort>;
  let useCase: SaveToolUseCase;

  beforeEach(() => {
    repo = mockRepo();
    useCase = new SaveToolUseCase(repo, registry(), mockTenantRepository());
  });

  it('creates a valid tool', async () => {
    await useCase.create('tenant_1', INPUT);

    expect(repo.create).toHaveBeenCalledWith('tenant_1', INPUT);
  });

  it.each([
    ['the name of a built-in tool', { name: 'escalate_to_human' }],
    ['a name with spaces', { name: 'mi tool' }],
    ['a schema that is not an object', { parametersSchema: { type: 'array' } }],
    ['a timeout under 1 s', { timeoutMs: 999 }],
    ['a timeout over 30 s', { timeoutMs: 30_001 }],
    ['an empty secret', { webhookSecret: ' ' }],
  ])('rejects %s', async (_case, override) => {
    await expect(useCase.create('tenant_1', { ...INPUT, ...override })).rejects.toThrow(DomainError);
  });

  it('keeps the stored secret when the update leaves it empty', async () => {
    await useCase.update('tenant_1', 'tool_1', { webhookSecret: '', timeoutMs: 5_000 });

    expect(repo.update).toHaveBeenCalledWith('tenant_1', 'tool_1', { timeoutMs: 5_000 });
  });

  it('validates the fields an update changes', async () => {
    await expect(useCase.update('tenant_1', 'tool_1', { name: 'escalate_to_human' })).rejects.toThrow(DomainError);
  });

  it('cannot update a tool of another company', async () => {
    repo.find.mockResolvedValue(null);

    await expect(useCase.update('tenant_2', 'tool_1', { isActive: false })).rejects.toThrow(ToolNotFoundError);
    expect(repo.find).toHaveBeenCalledWith('tenant_2', 'tool_1');
    expect(repo.update).not.toHaveBeenCalled();
  });
});

describe('DeleteToolUseCase', () => {
  it('cannot delete a tool of another company', async () => {
    const repo = mockRepo(null);

    await expect(new DeleteToolUseCase(repo).execute('tenant_2', 'tool_1')).rejects.toThrow(ToolNotFoundError);
    expect(repo.delete).not.toHaveBeenCalled();
  });
});
