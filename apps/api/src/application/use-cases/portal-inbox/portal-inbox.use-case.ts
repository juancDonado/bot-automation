import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  AssignmentEventType,
  ChannelType,
  type Clock,
  type Conversation,
  type ConversationAssignmentEventRepositoryPort,
  type ConversationDetail,
  type ConversationRepositoryPort,
  ConversationStatus,
  type NormalizedMessage,
  type PortalConversationQueryPort,
  renderTemplate,
  systemClock,
  type WhatsAppTemplatePort,
} from '../../../domain';
import {
  ConversationAssignedToOtherError,
  ConversationClosedError,
  ConversationNotFoundError,
  ConversationNotWithHumanError,
  ReplyWindowClosedError,
} from '../../errors/application.error';
import {
  ReplyWindowOpenError,
  TemplateNotAvailableError,
  TemplateParamsMissingError,
  TemplatesWhatsAppOnlyError,
} from '../../errors/portal.errors';
import {
  CLOCK,
  CONVERSATION_ASSIGNMENT_EVENT_REPOSITORY_PORT,
  CONVERSATION_REPOSITORY_PORT,
  PORTAL_CONVERSATION_QUERY_PORT,
  WHATSAPP_TEMPLATE_PORT,
} from '../../ports/injection-tokens';
import { ReplySenderService } from '../../services/reply-sender.service';
import { ResolveTenantContextUseCase } from '../resolve-tenant-context/resolve-tenant-context.use-case';
import { approvedTemplates } from '../whatsapp-templates/approved-templates';

/** Who acts from the portal (the session user). */
export interface InboxActor {
  readonly userId: string;
  readonly name: string;
}

const CLOSED_STATUSES: readonly ConversationStatus[] = [ConversationStatus.CLOSED, ConversationStatus.ARCHIVED];

/** The template a person chose, with the value of each variable (`{ '1': 'Ana' }`). */
export interface TemplateChoice {
  readonly name: string;
  readonly language: string;
  readonly parameters: Readonly<Record<string, string>>;
}

/**
 * The portal's human inbox: a person of the company takes a conversation
 * (the bot goes quiet), answers the customer through the same outbox as the
 * bot, and gives it back. Assignment writes are conditional on the assignee
 * the actor saw, so two people taking at once cannot both win.
 */
@Injectable()
export class PortalInboxUseCase {
  constructor(
    private readonly resolveTenantContext: ResolveTenantContextUseCase,
    private readonly replySender: ReplySenderService,
    @Inject(CONVERSATION_REPOSITORY_PORT) private readonly conversations: ConversationRepositoryPort,
    @Inject(CONVERSATION_ASSIGNMENT_EVENT_REPOSITORY_PORT)
    private readonly events: ConversationAssignmentEventRepositoryPort,
    @Inject(PORTAL_CONVERSATION_QUERY_PORT) private readonly query: PortalConversationQueryPort,
    @Inject(WHATSAPP_TEMPLATE_PORT) private readonly templates: WhatsAppTemplatePort,
    @Optional() @Inject(CLOCK) private readonly clock: Clock = systemClock,
  ) {}

  async take(tenantId: string, conversationId: string, actor: InboxActor): Promise<ConversationDetail> {
    const conversation = await this.findOwned(tenantId, conversationId);
    await this.assign(conversation, actor);
    return this.detail(tenantId, conversationId);
  }

  async reply(tenantId: string, conversationId: string, actor: InboxActor, text: string): Promise<NormalizedMessage> {
    let conversation = await this.findOwned(tenantId, conversationId);
    if (!conversation.isAwaitingHuman) {
      throw new ConversationNotWithHumanError(conversation.id, conversation.status);
    }
    const current = await this.detail(tenantId, conversationId);
    if (conversation.assignedUserId !== null && !conversation.isAssignedTo(actor.userId)) {
      throw new ConversationAssignedToOtherError(current.summary.assignee?.name ?? null);
    }
    if (current.replyWindowEndsAt === null || this.clock() >= current.replyWindowEndsAt) {
      throw new ReplyWindowClosedError();
    }
    if (conversation.assignedUserId === null) {
      conversation = await this.assign(conversation, actor);
    }
    const tenantContext = await this.resolveTenantContext.execute(tenantId, conversation.channel);
    return this.replySender.send(tenantContext, conversation, text.trim(), undefined, actor);
  }

  /**
   * Retakes a WhatsApp conversation whose 24 h window is over with a template Meta approved: the
   * actor takes it (a closed one is reopened) and the template goes in their name, values in place.
   */
  async sendTemplate(
    tenantId: string,
    conversationId: string,
    actor: InboxActor,
    choice: TemplateChoice,
  ): Promise<NormalizedMessage> {
    let conversation = await this.findOwned(tenantId, conversationId);
    if (conversation.channel !== ChannelType.WHATSAPP) throw new TemplatesWhatsAppOnlyError();
    if (conversation.status === ConversationStatus.ARCHIVED) throw new ConversationClosedError();
    const current = await this.detail(tenantId, conversationId);
    if (current.replyWindowEndsAt !== null && this.clock() < current.replyWindowEndsAt) {
      throw new ReplyWindowOpenError();
    }
    if (
      conversation.isAwaitingHuman &&
      conversation.assignedUserId !== null &&
      !conversation.isAssignedTo(actor.userId)
    ) {
      throw new ConversationAssignedToOtherError(current.summary.assignee?.name ?? null);
    }

    const tenantContext = await this.resolveTenantContext.execute(tenantId, conversation.channel);
    const template = (await approvedTemplates(this.templates, tenantContext.credentials)).find(
      (candidate) => candidate.name === choice.name && candidate.language === choice.language,
    );
    if (!template?.supported) throw new TemplateNotAvailableError(choice.name);
    const parameters = Object.fromEntries(
      template.variables.map((variable) => [variable, choice.parameters[variable]?.trim() ?? '']),
    );
    const missing = template.variables.filter((variable) => parameters[variable] === '');
    if (missing.length > 0) throw new TemplateParamsMissingError(missing);

    if (conversation.status === ConversationStatus.CLOSED) {
      conversation = conversation.transitionTo(ConversationStatus.OPEN);
    }
    conversation = await this.assign(conversation, actor);
    const content = {
      type: 'TEMPLATE' as const,
      name: template.name,
      language: template.language,
      parameters,
      text: renderTemplate(template, parameters),
    };
    return this.replySender.send(tenantContext, conversation, content, undefined, actor);
  }

  async release(tenantId: string, conversationId: string, actor: InboxActor): Promise<ConversationDetail> {
    const conversation = await this.findOwned(tenantId, conversationId);
    if (!conversation.isAwaitingHuman) {
      throw new ConversationNotWithHumanError(conversation.id, conversation.status);
    }
    const released = conversation.unassign().transitionTo(ConversationStatus.OPEN);
    if (!(await this.conversations.assignIfUnchanged(released, conversation.assignedUserId))) {
      // Someone took or released it meanwhile: report the conversation as it is now.
      return this.detail(tenantId, conversationId);
    }
    await this.recordEvent(released, AssignmentEventType.RELEASED, actor, null);
    return this.detail(tenantId, conversationId);
  }

  /** Assigns to the actor (no-op when already theirs); a transfer when someone else held it. */
  private async assign(conversation: Conversation, actor: InboxActor): Promise<Conversation> {
    if (CLOSED_STATUSES.includes(conversation.status)) {
      throw new ConversationClosedError();
    }
    if (conversation.isAssignedTo(actor.userId) && conversation.isAwaitingHuman) {
      return conversation;
    }
    const previousAssignee = conversation.assignedUserId;
    const fromName =
      previousAssignee === null
        ? null
        : ((await this.detail(conversation.tenantId, conversation.id)).summary.assignee?.name ?? null);
    const taken = conversation.assignTo(actor.userId, this.clock());
    if (!(await this.conversations.assignIfUnchanged(taken, previousAssignee))) {
      const now = await this.detail(conversation.tenantId, conversation.id);
      throw new ConversationAssignedToOtherError(now.summary.assignee?.name ?? null);
    }
    const type = previousAssignee === null ? AssignmentEventType.TAKEN : AssignmentEventType.TRANSFERRED;
    await this.recordEvent(taken, type, actor, fromName);
    return taken;
  }

  private recordEvent(
    conversation: Conversation,
    type: AssignmentEventType,
    actor: InboxActor,
    fromName: string | null,
  ): Promise<void> {
    return this.events.save({
      tenantId: conversation.tenantId,
      conversationId: conversation.id,
      type,
      actorUserId: actor.userId,
      actorName: actor.name,
      fromName,
      at: this.clock(),
    });
  }

  private async findOwned(tenantId: string, conversationId: string): Promise<Conversation> {
    const conversation = await this.conversations.findById(conversationId);
    if (!conversation || conversation.tenantId !== tenantId) {
      throw new ConversationNotFoundError(tenantId, conversationId);
    }
    return conversation;
  }

  private async detail(tenantId: string, conversationId: string): Promise<ConversationDetail> {
    const detail = await this.query.detail(tenantId, conversationId);
    if (!detail) {
      throw new ConversationNotFoundError(tenantId, conversationId);
    }
    return detail;
  }
}
