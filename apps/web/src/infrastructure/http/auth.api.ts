import { ApiError } from '@/application/errors';
import type { AuthPort } from '@/application/ports/auth.port';
import type { ApiClient } from './api-client';
import { sessionEnvelopeSchema } from './dto/session.schema';

export function createAuthApi(client: ApiClient): AuthPort {
  return {
    async me() {
      try {
        return (await client.get('/portal/auth/me', sessionEnvelopeSchema)).user;
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
    async login(email, password) {
      return (await client.post('/portal/auth/login', sessionEnvelopeSchema, { email, password })).user;
    },
    logout: () => client.send('POST', '/portal/auth/logout'),
    async changePassword(currentPassword, newPassword) {
      const body = { currentPassword, newPassword };
      return (await client.post('/portal/auth/change-password', sessionEnvelopeSchema, body)).user;
    },
    async setLanguage(locale) {
      return (await client.patch('/portal/auth/me', sessionEnvelopeSchema, { locale })).user;
    },
    async setAvailability(isAvailable) {
      return (await client.patch('/portal/auth/me', sessionEnvelopeSchema, { isAvailable })).user;
    },
  };
}
