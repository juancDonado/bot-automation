import { Inject, Injectable } from '@nestjs/common';
import {
  type ConversationDetail,
  type ConversationTag,
  type ConversationTagRepositoryPort,
  MessageDirection,
  type PortalConversationQueryPort,
} from '../../../domain';
import { CONVERSATION_TAG_REPOSITORY_PORT, PORTAL_CONVERSATION_QUERY_PORT } from '../../ports/injection-tokens';
import { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import { standInIncoming, transcriptTurns, type MessageItem } from '../conversation-summary/conversation-transcript';
import { SUMMARY_CONTEXT_MESSAGES } from '../conversation-summary/summarize-conversation.use-case';
import { parseTagAnswer } from './parse-tag-answer';

export const AUTO_TAG_PROMPT_HEADER =
  'Clasifica esta conversación con las etiquetas de la empresa. Usa solo nombres de la lista y solo cuando la descripción se cumpla claramente:';
export const AUTO_TAG_PROMPT_FOOTER =
  'Responde únicamente con JSON: {"tags": ["Nombre"]}. Si ninguna aplica: {"tags": []}.';

export interface AutoTagConversationInput {
  readonly tenantId: string;
  readonly conversationId: string;
  /** Classify even if the customer wrote nothing since the last time (new or edited tag descriptions). */
  readonly force?: boolean;
}

/** TAGGED = classified (maybe with nothing to add); the rest = nothing was asked of the engine. */
export type AutoTagOutcome = 'TAGGED' | 'NOTHING_NEW' | 'NO_TAGS' | 'NOT_FOUND';

/**
 * Asks the company's own AI engine which of its tags (those with a description) fit a conversation
 * and adds them as the bot's. Only ever adds: never takes a tag off, never repeats one it carries,
 * never puts back one a person took off. Never uses the business prompt or tools. Engine failures
 * (AIEngineError) go through for the queue to retry.
 */
@Injectable()
export class AutoTagConversationUseCase {
  constructor(
    private readonly engines: AiEngineResolver,
    @Inject(PORTAL_CONVERSATION_QUERY_PORT) private readonly query: PortalConversationQueryPort,
    @Inject(CONVERSATION_TAG_REPOSITORY_PORT) private readonly tags: ConversationTagRepositoryPort,
  ) {}

  async execute(input: AutoTagConversationInput): Promise<AutoTagOutcome> {
    const candidates = await this.tags.listForAutoTagging(input.tenantId);
    if (candidates.length === 0) return 'NO_TAGS';

    const detail = await this.query.detail(input.tenantId, input.conversationId);
    if (!detail) return 'NOT_FOUND';
    const state = await this.tags.autoTagState(input.conversationId);
    if (!state) return 'NOT_FOUND';

    const messages = detail.timeline.filter((item): item is MessageItem => item.kind === 'message');
    const lastCustomer = [...messages].reverse().find((item) => item.direction === MessageDirection.INBOUND);
    if (!lastCustomer) return 'NOTHING_NEW';
    if (!input.force && state.autoTaggedAt && lastCustomer.at <= state.autoTaggedAt) return 'NOTHING_NEW';

    const chosen = parseTagAnswer(
      await this.ask(input.tenantId, detail, messages, lastCustomer, candidates),
      candidates,
    );
    const carried = detail.summary.tags.map((tag) => tag.id);
    const toAdd = chosen.filter((id) => !carried.includes(id) && !state.dismissedTagIds.includes(id));
    // Stamped with the last customer message it read, not with now: one that arrives during the AI call
    // is still newer and gets classified on the next run.
    await this.tags.addBotTags(input.conversationId, toAdd, lastCustomer.at);
    return 'TAGGED';
  }

  private async ask(
    tenantId: string,
    detail: ConversationDetail,
    messages: readonly MessageItem[],
    lastCustomer: MessageItem,
    candidates: readonly ConversationTag[],
  ): Promise<string> {
    const engine = await this.engines.resolve(tenantId);
    const list = candidates.map((tag) => `- ${tag.name}: ${tag.aiDescription ?? ''}`).join('\n');
    const decision = await engine.decide({
      tenantId,
      conversationId: detail.summary.id,
      systemPrompt: `${AUTO_TAG_PROMPT_HEADER}\n${list}\n\n${AUTO_TAG_PROMPT_FOOTER}`,
      history: transcriptTurns(detail.timeline, messages, SUMMARY_CONTEXT_MESSAGES),
      availableTools: [],
      incomingMessage: standInIncoming(tenantId, detail, lastCustomer, 'autotag'),
    });
    return decision.type === 'MESSAGE' ? decision.content : '';
  }
}
