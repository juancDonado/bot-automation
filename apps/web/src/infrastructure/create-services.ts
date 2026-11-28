import type { Services } from '@/application/services';
import { createApiClient } from './http/api-client';
import { createAuthApi } from './http/auth.api';
import { createAiEngineApi } from './http/ai-engine.api';
import { createBotPlaygroundApi } from './http/bot-playground.api';
import { createChannelsApi } from './http/channels.api';
import { createConversationsApi } from './http/conversations.api';
import { createMetricsApi } from './http/metrics.api';
import { createQuickRepliesApi } from './http/quick-replies.api';
import { createPlansApi, createSubscriptionsApi } from './http/subscriptions.api';
import { createTenantsApi } from './http/tenants.api';
import { createToolsApi } from './http/tools.api';
import { createUsersApi } from './http/users.api';
import { createWhatsAppTemplatesApi } from './http/whatsapp-templates.api';
import { createBusinessHoursApi } from './http/business-hours.api';
import { createAutoAssignmentApi } from './http/auto-assignment.api';
import { createTagsApi } from './http/tags.api';
import { createPipelineApi } from './http/pipeline.api';

/** Composition root: binds every application port to its HTTP implementation. */
export function createServices(onUnauthorized: () => void): Services {
  const client = createApiClient(onUnauthorized);
  return {
    auth: createAuthApi(client),
    tenants: createTenantsApi(client),
    metrics: createMetricsApi(client),
    conversations: createConversationsApi(client),
    quickReplies: createQuickRepliesApi(client),
    whatsAppTemplates: createWhatsAppTemplatesApi(client),
    businessHours: createBusinessHoursApi(client),
    autoAssignment: createAutoAssignmentApi(client),
    tags: createTagsApi(client),
    pipeline: createPipelineApi(client),
    channels: createChannelsApi(client),
    aiEngine: createAiEngineApi(client),
    botPlayground: createBotPlaygroundApi(client),
    subscriptions: createSubscriptionsApi(client),
    plans: createPlansApi(client),
    users: createUsersApi(client),
    tools: createToolsApi(client),
  };
}
