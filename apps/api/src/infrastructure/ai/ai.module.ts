import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AI_ENGINE_PORT } from '../../application';
import type { AIEnginePort } from '../../domain';
import { MockAiEngineAdapter } from './mock/mock-ai-engine.adapter';
import { OpenAiAiEngineAdapter } from './openai/openai-ai-engine.adapter';

@Module({
  imports: [ConfigModule],
  providers: [
    OpenAiAiEngineAdapter,
    MockAiEngineAdapter,
    {
      provide: AI_ENGINE_PORT,
      useFactory: (config: ConfigService, openai: OpenAiAiEngineAdapter, mock: MockAiEngineAdapter): AIEnginePort =>
        config.get<string>('AI_ENGINE_PROVIDER', 'openai') === 'mock' ? mock : openai,
      inject: [ConfigService, OpenAiAiEngineAdapter, MockAiEngineAdapter],
    },
  ],
  exports: [AI_ENGINE_PORT],
})
export class AiModule {}
