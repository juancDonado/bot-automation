import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PipelineChange } from '@/domain/pipeline';
import { conversationCountsKey } from '@/ui/query-keys';
import { useServices } from '@/ui/services-context';

export const pipelineStagesKey = (tenantId: string) => ['pipeline-stages', tenantId] as const;
export const pipelineBoardKey = (tenantId: string) => ['pipeline-board', tenantId] as const;

/** The company's stages in board order (they change only when the owner edits them). */
export function usePipelineStages(tenantId: string) {
  const { pipeline } = useServices();
  return useQuery({
    queryKey: pipelineStagesKey(tenantId),
    queryFn: () => pipeline.stages(tenantId),
    staleTime: 60_000,
  });
}

/** After stages change: the stage list, the board and the chats that name them read again. */
export function useRefreshPipeline(tenantId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: pipelineStagesKey(tenantId) }),
      queryClient.invalidateQueries({ queryKey: pipelineBoardKey(tenantId) }),
      queryClient.invalidateQueries({ queryKey: ['conversation', tenantId] }),
    ]);
}

/** Moves a conversation through the pipeline or sets its value; the board, chat and list refresh. */
export function useUpdateConversationPipeline(tenantId: string) {
  const { pipeline } = useServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId, change }: { conversationId: string; change: PipelineChange }) =>
      pipeline.update(tenantId, conversationId, change),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: pipelineBoardKey(tenantId) }),
        queryClient.invalidateQueries({ queryKey: ['conversation', tenantId] }),
        queryClient.invalidateQueries({ queryKey: ['conversations', tenantId] }),
        queryClient.invalidateQueries({ queryKey: conversationCountsKey(tenantId) }),
      ]),
  });
}
