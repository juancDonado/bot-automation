import { z } from 'zod';
import { LANGUAGES, Role } from '@/domain/user';

export const sessionUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.nativeEnum(Role),
  tenantId: z.string().nullable(),
  mustChangePassword: z.boolean(),
  // Older API or a language this build does not know: follow the browser.
  locale: z.enum(LANGUAGES).nullable().catch(null).default(null),
  // Older API: not on shift.
  isAvailable: z.boolean().catch(false).default(false),
});

export const sessionEnvelopeSchema = z.object({ user: sessionUserSchema });
