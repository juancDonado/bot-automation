import { z } from 'zod';
import { TAG_COLORS } from '@/domain/tag';

export const tagSchema = z.object({
  id: z.string(),
  name: z.string(),
  // A color this build does not know yet: shown gray.
  color: z.enum(TAG_COLORS).catch('gray'),
});
