import { z } from 'zod';
import { LOSS_REASONS, STAGE_PRESETS } from '@/domain/pipeline';
import { TAG_COLORS } from '@/domain/tag';
import { isoDate } from './common.schema';

export const stageSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  // A preset this build does not know: the stage shows its name (or nothing better).
  preset: z.enum(STAGE_PRESETS).nullable().catch(null),
  color: z.enum(TAG_COLORS).catch('gray'),
  kind: z.enum(['OPEN', 'WON', 'LOST']),
  position: z.number(),
});

/** A reason this build does not know reads as "Otro"; an older API sends none. */
export const lossReasonSchema = z.enum(LOSS_REASONS).catch('OTHER').nullable().default(null);

const pipelineStateSchema = z.object({
  stageId: z.string(),
  dealValue: z.string().nullable(),
  stageChangedAt: isoDate.nullable(),
  lossReason: lossReasonSchema,
  lossNote: z.string().nullable().default(null),
});

/** Where a conversation stands; null outside the pipeline (and on an older API without it). */
export const conversationPipelineSchema = pipelineStateSchema.nullable().default(null);

/** Answer of a change: `stageId` null means it left the pipeline. */
export const pipelineChangeResponseSchema = z
  .object({ pipeline: pipelineStateSchema.extend({ stageId: z.string().nullable() }) })
  .transform(({ pipeline }) => (pipeline.stageId === null ? null : { ...pipeline, stageId: pipeline.stageId }));
