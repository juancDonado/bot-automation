import { z } from 'zod';
import { TAG_COLORS } from '@/domain/tag';

export const tagSchema = z.object({
  id: z.string(),
  name: z.string(),
  // A color this build does not know yet: shown gray.
  color: z.enum(TAG_COLORS).catch('gray'),
  aiDescription: z.string().nullable().default(null),
  conversationCount: z.number().int().nonnegative().optional(),
});

/** A tag on a conversation: older answers do not say who put it (= a person). */
export const appliedTagSchema = tagSchema.extend({ byBot: z.boolean().default(false) });
