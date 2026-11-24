import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  AIEngineError,
  MessageDirection,
  type PortalConversationQueryPort,
  type TenantAdminRepositoryPort,
} from '../../../domain';
import { ConversationNotFoundError, NothingToSummarizeError } from '../../errors/application.error';
import { ENGINE_MISCONFIGURED, ENGINE_UNAVAILABLE } from '../../errors/engine-messages';
import { ReplySuggestionFailedError } from '../../errors/portal.errors';
import { PORTAL_CONVERSATION_QUERY_PORT, TENANT_ADMIN_REPOSITORY_PORT } from '../../ports/injection-tokens';
import { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import { standInIncoming, transcriptTurns, type MessageItem } from '../conversation-summary/conversation-transcript';

export const SUGGESTION_INSTRUCTIONS =
  'Ahora no le respondés al cliente: un agente humano del equipo está atendiendo esta conversación y te pide un borrador de su próxima respuesta. Escribí solo el texto del mensaje, en el idioma y el tono de la conversación, breve y listo para enviar. No inventes datos que no estén en la conversación ni en las instrucciones del negocio. Sin comillas, sin explicaciones y sin firma.';
export const SUGGESTION_CONTEXT_MESSAGES = 30;
/** Same limit as a message the agent can send. */
export const SUGGESTION_MAX_CHARS = 4096;

const CLOSING = 'Escribí la próxima respuesta del agente al cliente.';
const NO_TEXT = 'el motor de IA no devolvió una sugerencia, probá de nuevo.';

/**
 * Drafts the agent's next reply with the company's own engine and business prompt. Never runs
 * tools (a draft must not hand off or register a lead), never sends anything, and its failures
 * are not recorded as bot errors: the agent sees them in the reply box.
 */
@Injectable()
export class SuggestReplyUseCase {
  constructor(
    private readonly engines: AiEngineResolver,
    @Inject(PORTAL_CONVERSATION_QUERY_PORT) private readonly query: PortalConversationQueryPort,
    @Inject(TENANT_ADMIN_REPOSITORY_PORT) private readonly tenants: TenantAdminRepositoryPort,
  ) {}

  private readonly logger = new Logger(SuggestReplyUseCase.name);

  async execute(tenantId: string, conversationId: string): Promise<string> {
    const detail = await this.query.detail(tenantId, conversationId);
    if (!detail) throw new ConversationNotFoundError(tenantId, conversationId);
    const messages = detail.timeline.filter((item): item is MessageItem => item.kind === 'message');
    const lastCustomer = [...messages].reverse().find((item) => item.direction === MessageDirection.INBOUND);
    if (!lastCustomer) throw new NothingToSummarizeError();

    const businessPrompt = (await this.tenants.findDetails(tenantId))?.aiSystemPrompt.trim() ?? '';
    const engine = await this.engines.resolve(tenantId, { recordErrors: false });
    try {
      const decision = await engine.decide({
        tenantId,
        conversationId,
        systemPrompt: businessPrompt ? `${businessPrompt}\n\n${SUGGESTION_INSTRUCTIONS}` : SUGGESTION_INSTRUCTIONS,
        history: transcriptTurns(detail.timeline, messages, SUGGESTION_CONTEXT_MESSAGES, CLOSING),
        availableTools: [],
        incomingMessage: standInIncoming(tenantId, detail, lastCustomer, 'suggestion'),
      });
      const text = decision.type === 'MESSAGE' ? decision.content.trim().slice(0, SUGGESTION_MAX_CHARS).trim() : '';
      if (!text) throw new ReplySuggestionFailedError(NO_TEXT);
      return text;
    } catch (error) {
      if (error instanceof AIEngineError) {
        // The raw provider error stays in the log: agents only see what to do about it.
        this.logger.warn(`Reply suggestion for conversation ${conversationId} failed: ${error.message}`);
        throw new ReplySuggestionFailedError(error.retryable ? ENGINE_UNAVAILABLE : ENGINE_MISCONFIGURED);
      }
      throw error;
    }
  }
}
