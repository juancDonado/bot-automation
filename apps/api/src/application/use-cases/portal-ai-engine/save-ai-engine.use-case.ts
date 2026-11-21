import { Inject, Injectable } from '@nestjs/common';
import {
  providerNeedsApiKey,
  providerNeedsBaseUrl,
  type AiBaseUrlPolicyPort,
  type AiProvider,
  type TenantAiConfigRepositoryPort,
  type TenantRepositoryPort,
} from '../../../domain';
import { AiEngineConfigInvalidError, TenantNotFoundError } from '../../errors/application.error';
import {
  AI_BASE_URL_POLICY_PORT,
  PLATFORM_AI_MODEL,
  TENANT_AI_CONFIG_REPOSITORY_PORT,
  TENANT_REPOSITORY_PORT,
} from '../../ports/injection-tokens';
import { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import { platformEngineView, toAiEngineView, type AiEngineChoice, type AiEngineView } from './ai-engine-view';

export interface SaveAiEngineInput {
  readonly provider: AiEngineChoice;
  readonly model?: string;
  readonly baseUrl?: string | null;
  /** Empty or absent keeps the stored key (same provider only). */
  readonly apiKey?: string;
}

const REQUIRED = 'Completá este campo';

/**
 * Sets a tenant's own AI engine, or goes back to the platform one (`PLATFORM`). The key is
 * write-only: left empty it keeps the stored one, but never across providers — a key for
 * one provider is never sent to another.
 */
@Injectable()
export class SaveAiEngineUseCase {
  constructor(
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
    @Inject(TENANT_AI_CONFIG_REPOSITORY_PORT) private readonly configs: TenantAiConfigRepositoryPort,
    @Inject(AI_BASE_URL_POLICY_PORT) private readonly baseUrlPolicy: AiBaseUrlPolicyPort,
    private readonly resolver: AiEngineResolver,
    @Inject(PLATFORM_AI_MODEL) private readonly platformModel: string,
  ) {}

  async execute(tenantId: string, input: SaveAiEngineInput): Promise<AiEngineView> {
    if (!(await this.tenants.findById(tenantId))) throw new TenantNotFoundError(tenantId);

    if (input.provider === 'PLATFORM') {
      await this.configs.remove(tenantId);
      this.resolver.invalidate(tenantId);
      return platformEngineView(this.platformModel);
    }

    const provider = input.provider;
    const model = input.model?.trim() ?? '';
    if (!model) throw new AiEngineConfigInvalidError('model', REQUIRED);

    const baseUrl = await this.checkBaseUrl(provider, input.baseUrl?.trim() || null);
    const apiKey = await this.keyToStore(tenantId, provider, baseUrl, input.apiKey?.trim() || undefined);

    const saved = await this.configs.upsert(tenantId, { provider, model, baseUrl, apiKey });
    this.resolver.invalidate(tenantId);
    return toAiEngineView(saved);
  }

  private async checkBaseUrl(provider: AiProvider, baseUrl: string | null): Promise<string | null> {
    if (!providerNeedsBaseUrl(provider)) {
      if (baseUrl !== null) throw new AiEngineConfigInvalidError('baseUrl', 'Este proveedor no usa URL base');
      return null;
    }
    if (baseUrl === null) throw new AiEngineConfigInvalidError('baseUrl', REQUIRED);
    if (!(await this.baseUrlPolicy.isAllowed(baseUrl))) {
      throw new AiEngineConfigInvalidError('baseUrl', 'La URL tiene que ser https:// y pública');
    }
    return baseUrl;
  }

  /**
   * A new key, the stored one (undefined), or none (null). The stored key is kept only for the
   * same server: same provider and, for a self-hosted one, the same URL.
   */
  private async keyToStore(
    tenantId: string,
    provider: AiProvider,
    baseUrl: string | null,
    typed: string | undefined,
  ): Promise<string | null | undefined> {
    if (typed !== undefined) return typed;
    const stored = await this.configs.find(tenantId);
    const sameServer = stored !== null && stored.provider === provider && stored.baseUrl === baseUrl;
    const keepsStored = sameServer && stored.apiKey !== null;
    if (keepsStored) return undefined;
    if (providerNeedsApiKey(provider)) throw new AiEngineConfigInvalidError('apiKey', REQUIRED);
    return null;
  }
}
