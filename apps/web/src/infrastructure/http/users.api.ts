import { z } from 'zod';
import type { UsersPort } from '@/application/ports/users.port';
import { Role } from '@/domain/user';
import type { ApiClient } from './api-client';
import { isoDate } from './dto/common.schema';

const userSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  role: z.nativeEnum(Role),
  tenantId: z.string().nullable(),
  tenantName: z.string().nullable(),
  isActive: z.boolean(),
  mustChangePassword: z.boolean(),
  lastLoginAt: isoDate.nullable(),
});

export function createUsersApi(client: ApiClient): UsersPort {
  const one = (userId: string) => `/portal/users/${encodeURIComponent(userId)}`;
  return {
    async list(filter) {
      return (await client.get('/portal/users', z.object({ users: z.array(userSchema) }), filter)).users;
    },
    create: (input) =>
      client.post('/portal/users', z.object({ user: userSchema, temporaryPassword: z.string() }), input),
    async update(userId, patch) {
      return (await client.patch(one(userId), z.object({ user: userSchema }), patch)).user;
    },
    async resetPassword(userId) {
      return (await client.post(`${one(userId)}/reset-password`, z.object({ temporaryPassword: z.string() })))
        .temporaryPassword;
    },
  };
}
