import { Inject, Injectable } from '@nestjs/common';
import type { TenantAiConfigRepositoryPort, TenantRepositoryPort } from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import {
  PLATFORM_AI_MODEL,
  TENANT_AI_CONFIG_REPOSITORY_PORT,
  TENANT_REPOSITORY_PORT,
} from '../../ports/injection-tokens';
import { platformEngineView, toAiEngineView, type AiEngineView } from './ai-engine-view';

@Injectable()
export class GetAiEngineUseCase {
  constructor(
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
    @Inject(TENANT_AI_CONFIG_REPOSITORY_PORT) private readonly configs: TenantAiConfigRepositoryPort,
    @Inject(PLATFORM_AI_MODEL) private readonly platformModel: string,
  ) {}

  async execute(tenantId: string): Promise<AiEngineView> {
    if (!(await this.tenants.findById(tenantId))) throw new TenantNotFoundError(tenantId);
    const config = await this.configs.find(tenantId);
    return config ? toAiEngineView(config) : platformEngineView(this.platformModel);
  }
}
