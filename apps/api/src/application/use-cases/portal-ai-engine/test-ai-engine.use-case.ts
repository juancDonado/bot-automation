import { Injectable } from '@nestjs/common';
import { ChannelType, MessageDirection, type AIDecisionInput } from '../../../domain';
import { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import { sanitizeEngineError } from '../../services/error-recording-engine';

export type AiEngineTestResult =
  | { readonly ok: true; readonly supportsTools: boolean; readonly latencyMs: number }
  | { readonly ok: false; readonly reason: string };

const PING_TOOL = 'ping';

/**
 * One tiny request against the tenant's engine (its own, or the platform one), asking the
 * model to call a `ping` tool: answering proves the connection, calling it proves the model
 * can use tools — without that it cannot register leads or hand off to a human.
 */
@Injectable()
export class TestAiEngineUseCase {
  constructor(private readonly resolver: AiEngineResolver) {}

  async execute(tenantId: string): Promise<AiEngineTestResult> {
    const startedAt = Date.now();
    try {
      const engine = await this.resolver.resolve(tenantId);
      const decision = await engine.decide(pingInput(tenantId));
      return {
        ok: true,
        supportsTools: decision.type === 'TOOL_CALL' && decision.toolCalls.some((call) => call.name === PING_TOOL),
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      return { ok: false, reason: sanitizeEngineError(error instanceof Error ? error.message : String(error)) };
    }
  }
}

function pingInput(tenantId: string): AIDecisionInput {
  const text = 'Llamá a la herramienta ping.';
  return {
    tenantId,
    conversationId: 'connection-test',
    systemPrompt: 'Sos una prueba de conexión. Usá la herramienta ping cuando te lo pidan.',
    history: [{ role: 'USER', content: text }],
    availableTools: [
      { name: PING_TOOL, description: 'Responde pong.', parametersSchema: { type: 'object', properties: {} } },
    ],
    incomingMessage: {
      id: 'connection-test',
      tenantId,
      // Engines only read the history; the channel is irrelevant for a connection test.
      channel: ChannelType.WHATSAPP,
      externalConversationId: 'connection-test',
      externalMessageId: 'connection-test',
      sender: { externalId: 'portal' },
      direction: MessageDirection.INBOUND,
      content: { type: 'TEXT', text },
      timestamp: new Date(),
    },
  };
}
