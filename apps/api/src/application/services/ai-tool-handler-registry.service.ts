import { Inject, Injectable, Logger } from '@nestjs/common';
import type { AIToolDefinition, AIToolHandlerPort, TenantToolSourcePort } from '../../domain';
import { AI_TOOL_HANDLERS, TENANT_TOOL_SOURCE_PORT } from '../ports/injection-tokens';

/** The tools one tenant can use: built-in handlers plus its own (e.g. n8n workflows). */
export class TenantToolset {
  private readonly handlersByName: ReadonlyMap<string, AIToolHandlerPort>;

  constructor(handlers: readonly AIToolHandlerPort[]) {
    this.handlersByName = new Map(handlers.map((handler) => [handler.definition.name, handler]));
  }

  resolve(toolName: string): AIToolHandlerPort | undefined {
    return this.handlersByName.get(toolName);
  }

  definitions(): readonly AIToolDefinition[] {
    return Array.from(this.handlersByName.values()).map((handler) => handler.definition);
  }
}

@Injectable()
export class AiToolHandlerRegistryService {
  private readonly logger = new Logger(AiToolHandlerRegistryService.name);

  constructor(
    @Inject(AI_TOOL_HANDLERS) private readonly builtInHandlers: readonly AIToolHandlerPort[],
    @Inject(TENANT_TOOL_SOURCE_PORT) private readonly tenantToolSource: TenantToolSourcePort,
  ) {}

  /** Names every tenant already has; a tenant tool cannot take one of them. */
  builtInToolNames(): readonly string[] {
    return this.builtInHandlers.map((handler) => handler.definition.name);
  }

  /**
   * Built-in handlers always win a name clash: a tenant workflow can't
   * shadow e.g. escalate_to_human. The clash is logged so it gets fixed.
   */
  async toolsFor(tenantId: string): Promise<TenantToolset> {
    const builtInNames = new Set(this.builtInHandlers.map((handler) => handler.definition.name));
    const tenantHandlers = (await this.tenantToolSource.toolsFor(tenantId)).filter((handler) => {
      if (!builtInNames.has(handler.definition.name)) {
        return true;
      }
      this.logger.warn(
        `Tenant "${tenantId}" tool "${handler.definition.name}" clashes with a built-in tool and is ignored.`,
      );
      return false;
    });
    return new TenantToolset([...this.builtInHandlers, ...tenantHandlers]);
  }
}
