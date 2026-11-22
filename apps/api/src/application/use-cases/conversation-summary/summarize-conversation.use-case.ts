import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import {
  AIEngineError,
  type Clock,
  type ConversationDetail,
  type ConversationSummaryRecord,
  type ConversationSummaryRepositoryPort,
  type ConversationTimelineItem,
  type ConversationTurn,
  MessageDirection,
  messagePreview,
  type NormalizedMessage,
  type PortalConversationQueryPort,
  type SummaryTrigger,
  systemClock,
} from '../../../domain';
import { ConversationNotFoundError, NothingToSummarizeError, SummaryFailedError } from '../../errors/application.error';
import {
  CLOCK,
  CONVERSATION_SUMMARY_REPOSITORY_PORT,
  PORTAL_CONVERSATION_QUERY_PORT,
} from '../../ports/injection-tokens';
import { AiEngineResolver } from '../../services/ai-engine-resolver.service';

export const SUMMARY_PROMPT =
  'Resumí en español, en máximo 3 líneas y sin inventar: 1) qué quiere el cliente, 2) qué hizo el bot (incluidas acciones como registrar un lead o consultar un pedido), 3) datos que el cliente ya dio. Sin saludos ni formato extra.';
export const SUMMARY_MAX_CHARS = 600;
export const SUMMARY_CONTEXT_MESSAGES = 40;

const ENGINE_UNAVAILABLE = 'el motor de IA no está disponible, probá en unos minutos.';
const ENGINE_MISCONFIGURED = 'revisá la configuración del motor de IA de la empresa.';
const NO_TEXT = 'el motor de IA no devolvió un resumen, probá de nuevo.';

type MessageItem = Extract<ConversationTimelineItem, { kind: 'message' }>;

export interface SummarizeConversationInput {
  readonly tenantId: string;
  readonly conversationId: string;
  readonly trigger: SummaryTrigger;
  readonly actor?: { readonly userId: string; readonly name: string };
}

/**
 * Asks the company's own AI engine for a short summary of a conversation (what the customer
 * wants, what the bot did, what data was given) and stores it. Never uses the business prompt
 * or tools: this call only reads the conversation.
 */
@Injectable()
export class SummarizeConversationUseCase {
  constructor(
    private readonly engines: AiEngineResolver,
    @Inject(PORTAL_CONVERSATION_QUERY_PORT) private readonly query: PortalConversationQueryPort,
    @Inject(CONVERSATION_SUMMARY_REPOSITORY_PORT) private readonly summaries: ConversationSummaryRepositoryPort,
    @Optional() @Inject(CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  private readonly logger = new Logger(SummarizeConversationUseCase.name);

  async execute(input: SummarizeConversationInput): Promise<ConversationSummaryRecord> {
    const detail = await this.query.detail(input.tenantId, input.conversationId);
    if (!detail) throw new ConversationNotFoundError(input.tenantId, input.conversationId);

    const messages = detail.timeline.filter((item): item is MessageItem => item.kind === 'message');
    const lastCustomer = [...messages].reverse().find((item) => item.direction === MessageDirection.INBOUND);
    if (!lastCustomer) throw new NothingToSummarizeError();

    const text = await this.ask(input.tenantId, detail, messages, lastCustomer);
    const record: ConversationSummaryRecord = {
      tenantId: input.tenantId,
      conversationId: input.conversationId,
      text,
      trigger: input.trigger,
      requestedByUserId: input.actor?.userId ?? null,
      requestedByName: input.actor?.name ?? null,
      at: this.clock(),
    };
    await this.summaries.save(record);
    return record;
  }

  private async ask(
    tenantId: string,
    detail: ConversationDetail,
    messages: readonly MessageItem[],
    lastCustomer: MessageItem,
  ): Promise<string> {
    const engine = await this.engines.resolve(tenantId);
    try {
      const decision = await engine.decide({
        tenantId,
        conversationId: detail.summary.id,
        systemPrompt: SUMMARY_PROMPT,
        history: turnsOf(detail.timeline, messages),
        availableTools: [],
        incomingMessage: incomingOf(tenantId, detail, lastCustomer),
      });
      const text = decision.type === 'MESSAGE' ? decision.content.trim().slice(0, SUMMARY_MAX_CHARS).trim() : '';
      if (!text) throw new SummaryFailedError(NO_TEXT, true);
      return text;
    } catch (error) {
      if (error instanceof SummaryFailedError) throw error;
      if (error instanceof AIEngineError) {
        // The raw provider error stays in the log: agents only see what to do about it.
        this.logger.warn(`Summary of conversation ${detail.summary.id} failed: ${error.message}`);
        throw new SummaryFailedError(error.retryable ? ENGINE_UNAVAILABLE : ENGINE_MISCONFIGURED, error.retryable);
      }
      throw error;
    }
  }
}

/**
 * The last messages (and what the bot did since the first of them) as ONE user turn holding a
 * labelled transcript: sent as real chat turns, models tend to answer the customer instead of
 * summarizing, some servers reject mid-history system turns, and Anthropic drops trailing
 * assistant turns.
 */
function turnsOf(timeline: readonly ConversationTimelineItem[], messages: readonly MessageItem[]): ConversationTurn[] {
  const shown = messages.slice(-SUMMARY_CONTEXT_MESSAGES);
  const from = shown[0]?.at ?? new Date(0);
  const lines = timeline
    .filter((item) => item.at >= from && (item.kind === 'tool' || shown.includes(item as MessageItem)))
    .map((item) => {
      if (item.kind === 'tool') return `Acción del bot: ${item.toolName} (${item.succeeded ? 'ok' : 'falló'})`;
      const message = item as MessageItem;
      const text = messagePreview(message.content);
      if (message.direction === MessageDirection.INBOUND) return `Cliente: ${text}`;
      return message.sentBy ? `${message.sentBy.name} (equipo): ${text}` : `Bot: ${text}`;
    });
  return [{ role: 'USER', content: lines.join('\n') }];
}

/** `decide` needs the message being answered: the customer's last one stands in for it. */
function incomingOf(tenantId: string, detail: ConversationDetail, last: MessageItem): NormalizedMessage {
  return {
    id: randomUUID(),
    tenantId,
    channel: detail.summary.channel,
    externalConversationId: detail.summary.contact.externalId,
    externalMessageId: `summary:${last.id}`,
    sender: { externalId: detail.summary.contact.externalId },
    direction: MessageDirection.INBOUND,
    content: last.content,
    timestamp: last.at,
  };
}
