import { Inject, Injectable } from '@nestjs/common';
import type {
  AIToolCall,
  AIToolDefinition,
  AIToolExecutionContext,
  AIToolExecutionResult,
  AIToolHandlerPort,
  OrderRepositoryPort,
} from '../../../domain';
import { ORDER_REPOSITORY_PORT } from '../../../application';

/**
 * A code the customer could have typed: one token (no spaces), 3–40 chars of
 * letters/digits/dashes, with at least one digit. Rejects the placeholders and
 * sentences models send when they have no code ("None", "unknown", "No se
 * proporcionó el código").
 */
export function isPlausibleOrderCode(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9-]{3,40}$/.test(value.trim()) && /\d/.test(value);
}

/**
 * First business tool: looks up an order's status by the code the customer
 * quotes to the bot. Tenant isolation comes for free from
 * AIToolExecutionContext.tenantId, set upstream by ProcessInboundMessageUseCase
 * — this handler never has to know or trust anything the LLM says about which
 * tenant it's answering for.
 */
@Injectable()
export class GetOrderStatusTool implements AIToolHandlerPort {
  /** Only reads orders: "Probá tu bot" runs it for real. */
  readonly sideEffects = false;

  readonly definition: AIToolDefinition = {
    name: 'get_order_status',
    description:
      "Looks up the current status of a customer's order using their order code. Use it ONLY when the " +
      'customer asks about a specific order AND has written its code in the conversation. If they have ' +
      'not given the code, ask for it instead of calling this tool. Never guess or reuse an example code.',
    parametersSchema: {
      type: 'object',
      properties: {
        orderId: {
          type: 'string',
          description: 'The exact order code the customer wrote in the conversation.',
        },
      },
      required: ['orderId'],
      additionalProperties: false,
    },
  };

  constructor(@Inject(ORDER_REPOSITORY_PORT) private readonly orderRepository: OrderRepositoryPort) {}

  async execute(call: AIToolCall, context: AIToolExecutionContext): Promise<AIToolExecutionResult> {
    const orderId = call.arguments.orderId;
    if (!isPlausibleOrderCode(orderId)) {
      // Small models call this tool on every message with "None", "unknown" or a
      // sentence; don't look anything up, steer the AI back to asking instead.
      return {
        toolCallId: call.id,
        toolName: this.definition.name,
        succeeded: false,
        output: {},
        errorMessage: 'No valid order code was given. Ask the customer for their order code; never guess one.',
      };
    }

    const order = await this.orderRepository.findByCode(context.tenantId, orderId.trim());

    if (!order) {
      return {
        toolCallId: call.id,
        toolName: this.definition.name,
        succeeded: true,
        output: { found: false, orderId },
      };
    }

    return {
      toolCallId: call.id,
      toolName: this.definition.name,
      succeeded: true,
      output: {
        found: true,
        orderId: order.orderCode,
        status: order.status,
        customerName: order.customerName ?? null,
        total: order.total ?? null,
        updatedAt: order.updatedAt.toISOString(),
      },
    };
  }
}
