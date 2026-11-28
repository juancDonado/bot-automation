import { z } from 'zod';
import type { PipelinePort } from '@/application/ports/pipeline.port';
import type { ApiClient } from './api-client';
import { isoDate } from './dto/common.schema';
import { conversationSummarySchema } from './dto/conversations.schema';
import { pipelineChangeResponseSchema, stageSchema } from './dto/pipeline.schema';

const oneSchema = z.object({ stage: stageSchema }).transform(({ stage }) => stage);
const manySchema = z.object({ stages: z.array(stageSchema) }).transform(({ stages }) => stages);
const boardSchema = z.object({
  closedSince: isoDate,
  columns: z.array(
    z.object({
      stage: stageSchema,
      count: z.number(),
      totalValue: z.string(),
      conversations: z.array(conversationSummarySchema),
    }),
  ),
});

export function createPipelineApi(client: ApiClient): PipelinePort {
  const tenant = (tenantId: string) => `/portal/tenants/${encodeURIComponent(tenantId)}`;
  const stages = (tenantId: string) => `${tenant(tenantId)}/pipeline/stages`;
  const stage = (tenantId: string, stageId: string) => `${stages(tenantId)}/${encodeURIComponent(stageId)}`;
  return {
    stages: (tenantId) => client.get(stages(tenantId), manySchema),
    createStage: (tenantId, input) => client.post(stages(tenantId), oneSchema, input),
    updateStage: (tenantId, stageId, input) => client.patch(stage(tenantId, stageId), oneSchema, input),
    reorderStages: (tenantId, stageIds) => client.put(`${stages(tenantId)}/order`, manySchema, { stageIds }),
    removeStage: (tenantId, stageId, moveTo) =>
      client.send(
        'DELETE',
        moveTo === null
          ? stage(tenantId, stageId)
          : `${stage(tenantId, stageId)}?${new URLSearchParams({ moveTo }).toString()}`,
      ),
    board: (tenantId, filter) =>
      client.get(`${tenant(tenantId)}/pipeline/board`, boardSchema, {
        assigneeId: filter.assigneeId,
        tagId: filter.tagId,
      }),
    update: (tenantId, conversationId, change) =>
      client.patch(
        `${tenant(tenantId)}/conversations/${encodeURIComponent(conversationId)}/pipeline`,
        pipelineChangeResponseSchema,
        change,
      ),
  };
}
