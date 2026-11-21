import { z } from 'zod';
import { AI_PROVIDERS, type AiProviderChoice } from '@/domain/ai-engine';
import { isoDate } from './common.schema';

const providerSchema = z.enum(AI_PROVIDERS as [AiProviderChoice, ...AiProviderChoice[]]);

export const aiEngineViewSchema = z.object({
  provider: providerSchema,
  model: z.string(),
  baseUrl: z.string().nullable(),
  apiKeyMasked: z.string().nullable(),
  lastError: z.object({ at: isoDate, message: z.string() }).nullable(),
});

export const aiEngineTestResultSchema = z.union([
  z.object({ ok: z.literal(true), supportsTools: z.boolean(), latencyMs: z.number() }),
  z.object({ ok: z.literal(false), reason: z.string() }),
]);
