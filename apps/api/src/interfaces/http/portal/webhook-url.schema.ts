import { z } from 'zod';

/**
 * Webhook URLs the bot POSTs customer data to: HTTPS, or plain HTTP only to a
 * host that cannot be on the public internet (localhost, 127.0.0.1 or a
 * single-label name such as a Docker service `n8n`).
 */
export const webhookUrlSchema = z
  .string()
  .trim()
  .max(500)
  .url()
  .refine(
    (url) => {
      if (!URL.canParse(url)) return false; // z.url() already reported it
      const { protocol, hostname } = new URL(url);
      if (protocol === 'https:') return true;
      return protocol === 'http:' && (hostname === 'localhost' || hostname === '127.0.0.1' || !hostname.includes('.'));
    },
    { message: 'Must be an https:// URL (http:// only for localhost or an internal host name).' },
  );
