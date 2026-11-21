import type { AiEngineConnection } from '../ai/ai-engine-connection';
import type { AIEnginePort } from '../ai/ai-engine.port';

/** Opens a client against a tenant's own AI engine (implemented in infrastructure/ai). */
export interface AiEngineFactoryPort {
  create(connection: AiEngineConnection): AIEnginePort;
}
