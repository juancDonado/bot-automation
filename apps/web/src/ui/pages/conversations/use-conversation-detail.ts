import { useQuery, useQueryClient } from '@tanstack/react-query';
import { conversationCountsKey } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';
import { LIVE_DETAIL } from './live';

export const conversationDetailKey = (tenantId: string, conversationId: string) =>
  ['conversation', tenantId, conversationId] as const;

/** The open chat; the chat and the details panel share it (one request, one cache entry). */
export function useConversationDetail(tenantId: string, conversationId: string) {
  const { conversations } = useServices();
  return useQuery({
    queryKey: conversationDetailKey(tenantId, conversationId),
    queryFn: () => conversations.detail(tenantId, conversationId),
    ...LIVE_DETAIL,
  });
}

/** After a change to the conversation: the chat, the list and the inbox counts read it again. */
export function useRefreshConversation(tenantId: string, conversationId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: conversationDetailKey(tenantId, conversationId) }),
      queryClient.invalidateQueries({ queryKey: ['conversations', tenantId] }),
      queryClient.invalidateQueries({ queryKey: conversationCountsKey(tenantId) }),
    ]);
}
