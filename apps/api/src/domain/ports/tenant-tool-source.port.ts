import type { AIToolHandlerPort } from '../ai/ai-tool-handler.port';

/**
 * Source of AI tools that exist only for some tenants (e.g. their own n8n
 * workflows), as opposed to the built-in handlers every tenant gets.
 */
export interface TenantToolSourcePort {
  toolsFor(tenantId: string): Promise<readonly AIToolHandlerPort[]>;
}
