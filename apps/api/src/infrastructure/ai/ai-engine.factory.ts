import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  providerFamily,
  providerNeedsBaseUrl,
  type AIEnginePort,
  type AiEngineConnection,
  type AiBaseUrlPolicyPort,
  type AiEngineFactoryPort,
} from '../../domain';
import { AnthropicEngine } from './anthropic/anthropic.engine';
import { assertPublicBaseUrl, baseUrlCheck, UnsafeBaseUrlError } from './network/public-base-url';
import { OpenAiCompatibleEngine } from './openai/openai-compatible.engine';

/** Opens a client against a tenant's own AI engine, and decides which base URLs a tenant may use. */
@Injectable()
export class AiEngineFactory implements AiEngineFactoryPort, AiBaseUrlPolicyPort {
  /** `AI_ALLOW_PRIVATE_BASE_URLS=true` (development only) lets a tenant point at a local server. */
  private readonly allowPrivate: boolean;

  constructor(config: ConfigService) {
    this.allowPrivate = config.get<string>('AI_ALLOW_PRIVATE_BASE_URLS') === 'true';
  }

  create(connection: AiEngineConnection): AIEnginePort {
    if (providerFamily(connection.provider) === 'anthropic') return new AnthropicEngine(connection);
    // Only a URL the tenant typed is guarded; the hosted providers' URLs are ours.
    const check =
      providerNeedsBaseUrl(connection.provider) && connection.baseUrl !== null
        ? baseUrlCheck(connection.baseUrl, { allowPrivate: this.allowPrivate })
        : undefined;
    return new OpenAiCompatibleEngine(connection, check);
  }

  async isAllowed(baseUrl: string): Promise<boolean> {
    try {
      await assertPublicBaseUrl(baseUrl, { allowPrivate: this.allowPrivate });
      return true;
    } catch (error) {
      if (error instanceof UnsafeBaseUrlError) return false;
      throw error;
    }
  }
}
