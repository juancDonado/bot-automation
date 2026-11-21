import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  AI_BASE_URL_POLICY_PORT,
  AI_ENGINE_FACTORY_PORT,
  PLATFORM_AI_ENGINE,
  PLATFORM_AI_MODEL,
} from '../../application';
import { AiProvider, type AIEnginePort } from '../../domain';
import { AiEngineFactory } from './ai-engine.factory';
import { MockAiEngineAdapter } from './mock/mock-ai-engine.adapter';
import { OpenAiCompatibleEngine } from './openai/openai-compatible.engine';

/**
 * The platform engine comes from the environment (`AI_ENGINE_PROVIDER` = `mock` or
 * `openai` + `OPENAI_*`) and answers every tenant without its own configuration. Tenants'
 * own engines are opened through the factory (see `AiEngineResolver`).
 */
@Module({
  imports: [ConfigModule],
  providers: [
    MockAiEngineAdapter,
    {
      provide: PLATFORM_AI_ENGINE,
      useFactory: (config: ConfigService, mock: MockAiEngineAdapter): AIEnginePort =>
        config.get<string>('AI_ENGINE_PROVIDER', 'openai') === 'mock'
          ? mock
          : new OpenAiCompatibleEngine({
              provider: AiProvider.OPENAI,
              model: config.get<string>('OPENAI_MODEL', 'gpt-4o-mini'),
              // OPENAI_BASE_URL lets the platform engine target any OpenAI-compatible server.
              baseUrl: config.get<string>('OPENAI_BASE_URL') || null,
              apiKey: config.get<string>('OPENAI_API_KEY') || null,
            }),
      inject: [ConfigService, MockAiEngineAdapter],
    },
    AiEngineFactory,
    { provide: AI_ENGINE_FACTORY_PORT, useExisting: AiEngineFactory },
    { provide: AI_BASE_URL_POLICY_PORT, useExisting: AiEngineFactory },
    {
      provide: PLATFORM_AI_MODEL,
      useFactory: (config: ConfigService): string =>
        config.get<string>('AI_ENGINE_PROVIDER', 'openai') === 'mock'
          ? 'mock'
          : config.get<string>('OPENAI_MODEL', 'gpt-4o-mini'),
      inject: [ConfigService],
    },
  ],
  exports: [PLATFORM_AI_ENGINE, AI_ENGINE_FACTORY_PORT, AI_BASE_URL_POLICY_PORT, PLATFORM_AI_MODEL],
})
export class AiModule {}
