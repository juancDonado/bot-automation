import { z } from 'zod';
import { Role } from '@/domain/user';

export const sessionUserSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.nativeEnum(Role),
  tenantId: z.string().nullable(),
  mustChangePassword: z.boolean(),
});

export const sessionEnvelopeSchema = z.object({ user: sessionUserSchema });
