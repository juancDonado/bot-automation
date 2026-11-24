import type {
  ConversationCounts,
  ConversationContactProfile,
  ConversationDetail,
  ConversationListFilter,
  ConversationPage,
} from '../portal/conversation.read-model';

/**
 * Read side of the portal's conversation screens. Every query is scoped by
 * tenantId: an id of another tenant behaves exactly like an unknown id.
 */
export interface PortalConversationQueryPort {
  /** Most recently active first, or oldest first with sort: 'oldest'. */
  list(tenantId: string, filter: ConversationListFilter): Promise<ConversationPage>;
  detail(tenantId: string, conversationId: string): Promise<ConversationDetail | null>;
  /** Numbers of the inbox views for whoever looks. */
  counts(tenantId: string, viewerUserId: string): Promise<ConversationCounts>;
  contactProfile(tenantId: string, conversationId: string): Promise<ConversationContactProfile | null>;
}
