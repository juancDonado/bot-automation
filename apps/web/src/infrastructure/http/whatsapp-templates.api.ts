import { z } from 'zod';
import type { WhatsAppTemplatesPort } from '@/application/ports/whatsapp-templates.port';
import type { ApiClient } from './api-client';

const templateSchema = z.object({
  name: z.string(),
  language: z.string(),
  category: z.enum(['MARKETING', 'UTILITY', 'AUTHENTICATION']),
  header: z.string().nullable(),
  body: z.string(),
  footer: z.string().nullable(),
  buttons: z.array(z.string()),
  variables: z.array(z.string()),
  supported: z.boolean(),
});

export function createWhatsAppTemplatesApi(client: ApiClient): WhatsAppTemplatesPort {
  return {
    async list(tenantId) {
      const path = `/portal/tenants/${encodeURIComponent(tenantId)}/whatsapp/templates`;
      return (await client.get(path, z.object({ templates: z.array(templateSchema) }))).templates;
    },
  };
}
