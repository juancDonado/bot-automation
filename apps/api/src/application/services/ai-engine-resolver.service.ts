import { Inject, Injectable } from '@nestjs/common';
import type { AIEnginePort, AiEngineFactoryPort, TenantAiConfigRepositoryPort } from '../../domain';
import { ErrorRecordingEngine } from './error-recording-engine';
import {
  AI_ENGINE_FACTORY_PORT,
  PLATFORM_AI_ENGINE,
  TENANT_AI_CONFIG_REPOSITORY_PORT,
} from '../ports/injection-tokens';

interface CachedEngine {
  readonly updatedAt: number;
  readonly engine: AIEnginePort;
}

/**
 * The AI engine that answers a tenant's customers: its own provider when it configured
 * one, otherwise the platform engine from the environment. The configuration is read
 * on every message (in the worker, so the key never travels in a queued job); the
 * client is reused until the configuration changes.
 */
@Injectable()
export class AiEngineResolver {
  private readonly cache = new Map<string, CachedEngine>();

  constructor(
    @Inject(TENANT_AI_CONFIG_REPOSITORY_PORT) private readonly configs: TenantAiConfigRepositoryPort,
    @Inject(AI_ENGINE_FACTORY_PORT) private readonly factory: AiEngineFactoryPort,
    @Inject(PLATFORM_AI_ENGINE) private readonly platformEngine: AIEnginePort,
  ) {}

  async resolve(tenantId: string): Promise<AIEnginePort> {
    const config = await this.configs.find(tenantId);
    if (!config) {
      this.cache.delete(tenantId);
      return this.platformEngine;
    }

    const updatedAt = config.updatedAt.getTime();
    const cached = this.cache.get(tenantId);
    if (cached?.updatedAt === updatedAt) return cached.engine;

    const engine = new ErrorRecordingEngine(
      this.factory.create({
        provider: config.provider,
        model: config.model,
        baseUrl: config.baseUrl,
        apiKey: config.apiKey,
      }),
      tenantId,
      this.configs,
    );
    this.cache.set(tenantId, { updatedAt, engine });
    return engine;
  }

  /** Drops the cached client: the next message opens a fresh one. */
  invalidate(tenantId: string): void {
    this.cache.delete(tenantId);
  }
}
