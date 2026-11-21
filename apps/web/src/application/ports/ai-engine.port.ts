import type { AiEngineSaveInput, AiEngineTestResult, AiEngineView } from '@/domain/ai-engine';

/** A company's own AI engine (platform admin only). */
export interface AiEnginePort {
  get(tenantId: string): Promise<AiEngineView>;
  save(tenantId: string, input: AiEngineSaveInput): Promise<AiEngineView>;
  /** Tries the saved engine: answers, and whether the model can use tools. */
  test(tenantId: string): Promise<AiEngineTestResult>;
}
