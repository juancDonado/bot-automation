import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { AIDecisionInput, AIDecisionResult, AIEnginePort, AIToolExecutionResult } from '../../../domain';

const ORDER_CODE_PATTERN = /\bORD-\d+\b/i;
const ESCALATION_PATTERN = /\b(humano|agente|representante|persona real)\b/i;

/**
 * Stand-in for the OpenAI-compatible platform engine while OPENAI_API_KEY isn't configured
 * yet. Also simulates the tool-calling loop (without an LLM) so business
 * tools can be exercised end-to-end: if the incoming text contains an order
 * code and a "get_order_status" tool is available, it requests that tool
 * call; if it mentions wanting a human and "escalate_to_human" is available,
 * it requests that instead. On the follow-up decide() call (after
 * ProcessInboundMessageUseCase fed the tool result back into history) it
 * renders that result as the final reply. Swap back via
 * AI_ENGINE_PROVIDER=openai once a real key is set.
 */
@Injectable()
export class MockAiEngineAdapter implements AIEnginePort {
  private readonly logger = new Logger(MockAiEngineAdapter.name);

  async decide(input: AIDecisionInput): Promise<AIDecisionResult> {
    const lastTurn = input.history[input.history.length - 1];

    if (lastTurn?.role === 'TOOL') {
      const toolResult = JSON.parse(lastTurn.content) as Pick<
        AIToolExecutionResult,
        'toolName' | 'succeeded' | 'output' | 'errorMessage'
      >;
      this.logger.log(`[MOCK AI] rendering tool result: ${lastTurn.content}`);
      return { type: 'MESSAGE', content: this.renderToolResult(toolResult) };
    }

    const incomingText =
      input.incomingMessage.content.type === 'TEXT' ? input.incomingMessage.content.text : '[non-text message]';
    this.logger.log(
      `[MOCK AI] tenant=${input.tenantId} conversation=${input.conversationId} incoming="${incomingText}"`,
    );

    const availableToolNames = new Set(input.availableTools.map((tool) => tool.name));

    const orderCodeMatch = incomingText.match(ORDER_CODE_PATTERN);
    if (orderCodeMatch && availableToolNames.has('get_order_status')) {
      const orderId = orderCodeMatch[0].toUpperCase();
      this.logger.log(`[MOCK AI] simulating TOOL_CALL get_order_status(orderId=${orderId})`);
      return {
        type: 'TOOL_CALL',
        toolCalls: [{ id: randomUUID(), name: 'get_order_status', arguments: { orderId } }],
      };
    }

    if (ESCALATION_PATTERN.test(incomingText) && availableToolNames.has('escalate_to_human')) {
      this.logger.log('[MOCK AI] simulating TOOL_CALL escalate_to_human');
      return {
        type: 'TOOL_CALL',
        toolCalls: [{ id: randomUUID(), name: 'escalate_to_human', arguments: { reason: incomingText } }],
      };
    }

    return {
      type: 'MESSAGE',
      content: `(mock) Recibí tu mensaje: "${incomingText}". Un agente te contactará pronto.`,
    };
  }

  private renderToolResult(
    result: Pick<AIToolExecutionResult, 'toolName' | 'succeeded' | 'output' | 'errorMessage'>,
  ): string {
    if (result.toolName === 'escalate_to_human') {
      return result.succeeded
        ? '(mock) Te estoy transfiriendo con un agente humano, en breve te contactará.'
        : `(mock) No pude transferirte con un agente: ${result.errorMessage ?? 'error desconocido'}.`;
    }

    if (!result.succeeded) {
      return `(mock) No pude consultar esa información: ${result.errorMessage ?? 'error desconocido'}.`;
    }
    const orderId = String(result.output.orderId);
    if (result.output.found === false) {
      return `(mock) No encontré ningún pedido con el código "${orderId}".`;
    }
    return `(mock) Tu pedido ${orderId} está en estado: ${String(result.output.status)}.`;
  }
}
