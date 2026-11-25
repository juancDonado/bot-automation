import { Inject, Injectable } from '@nestjs/common';
import type { TenantRepositoryPort, ToolInput, ToolView, WorkflowToolAdminRepositoryPort } from '../../../domain';
import { DomainError, MAX_TOOL_TIMEOUT_MS, MIN_TOOL_TIMEOUT_MS, TOOL_NAME_PATTERN } from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import { ToolNotFoundError } from '../../errors/portal.errors';
import { TENANT_REPOSITORY_PORT, WORKFLOW_TOOL_ADMIN_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { AiToolHandlerRegistryService } from '../../services/ai-tool-handler-registry.service';

/** Creates and edits a company's workflow tools (what the bot can do through n8n & co.). */
@Injectable()
export class SaveToolUseCase {
  constructor(
    @Inject(WORKFLOW_TOOL_ADMIN_REPOSITORY_PORT) private readonly tools: WorkflowToolAdminRepositoryPort,
    private readonly registry: AiToolHandlerRegistryService,
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
  ) {}

  async create(tenantId: string, input: ToolInput): Promise<ToolView> {
    this.validate(input);
    if (!input.webhookSecret.trim()) throw new DomainError('INVALID_INPUT', 'webhookSecret cannot be empty.');
    if (!(await this.tenants.findById(tenantId))) throw new TenantNotFoundError(tenantId);
    return this.tools.create(tenantId, { ...input, webhookSecret: input.webhookSecret.trim() });
  }

  /** An empty or absent secret keeps the stored one. */
  async update(tenantId: string, toolId: string, patch: Partial<ToolInput>): Promise<ToolView> {
    const { webhookSecret, ...rest } = patch;
    const changes: Partial<ToolInput> = {
      ...rest,
      ...(webhookSecret?.trim() && { webhookSecret: webhookSecret.trim() }),
    };
    this.validate(changes);
    if (!(await this.tools.find(tenantId, toolId))) throw new ToolNotFoundError(toolId);
    return this.tools.update(tenantId, toolId, changes);
  }

  private validate(input: Partial<ToolInput>): void {
    if (input.name !== undefined) {
      if (!TOOL_NAME_PATTERN.test(input.name)) {
        throw new DomainError(
          'INVALID_INPUT',
          'The tool name may only use letters, digits, _ and - (1 to 64 characters).',
        );
      }
      if (this.registry.builtInToolNames().includes(input.name)) {
        throw new DomainError('TOOL_NAME_RESERVED', `"${input.name}" is a built-in tool name.`, { name: input.name });
      }
    }
    if (input.description !== undefined && !input.description.trim()) {
      throw new DomainError('INVALID_INPUT', 'The tool description cannot be empty.');
    }
    if (input.parametersSchema !== undefined && input.parametersSchema.type !== 'object') {
      throw new DomainError('INVALID_INPUT', 'parametersSchema must be a JSON Schema with type "object".');
    }
    if (
      input.timeoutMs !== undefined &&
      (input.timeoutMs < MIN_TOOL_TIMEOUT_MS || input.timeoutMs > MAX_TOOL_TIMEOUT_MS)
    ) {
      throw new DomainError(
        'INVALID_INPUT',
        `timeoutMs must be between ${MIN_TOOL_TIMEOUT_MS} and ${MAX_TOOL_TIMEOUT_MS}.`,
      );
    }
  }
}
