import type { AiEnginePort } from './ports/ai-engine.port';
import type { AuthPort } from './ports/auth.port';
import type { AutoAssignmentPort } from './ports/auto-assignment.port';
import type { BusinessHoursPort } from './ports/business-hours.port';
import type { BotPlaygroundPort } from './ports/bot-playground.port';
import type { ChannelsPort } from './ports/channels.port';
import type { ConversationsPort } from './ports/conversations.port';
import type { MetricsPort } from './ports/metrics.port';
import type { PipelinePort } from './ports/pipeline.port';
import type { PlansPort } from './ports/plans.port';
import type { QuickRepliesPort } from './ports/quick-replies.port';
import type { SubscriptionsPort } from './ports/subscriptions.port';
import type { TagsPort } from './ports/tags.port';
import type { TenantsPort } from './ports/tenants.port';
import type { ToolsPort } from './ports/tools.port';
import type { UsersPort } from './ports/users.port';
import type { WhatsAppTemplatesPort } from './ports/whatsapp-templates.port';

/** Everything the UI can ask the outside world for. Built once in `ui/main.tsx`. */
export interface Services {
  readonly auth: AuthPort;
  readonly tenants: TenantsPort;
  readonly metrics: MetricsPort;
  readonly conversations: ConversationsPort;
  readonly quickReplies: QuickRepliesPort;
  readonly whatsAppTemplates: WhatsAppTemplatesPort;
  readonly businessHours: BusinessHoursPort;
  readonly autoAssignment: AutoAssignmentPort;
  readonly tags: TagsPort;
  readonly pipeline: PipelinePort;
  readonly channels: ChannelsPort;
  readonly subscriptions: SubscriptionsPort;
  readonly plans: PlansPort;
  readonly users: UsersPort;
  readonly tools: ToolsPort;
  readonly aiEngine: AiEnginePort;
  readonly botPlayground: BotPlaygroundPort;
}
