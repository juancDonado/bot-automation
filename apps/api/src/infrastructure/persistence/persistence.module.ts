import { Module } from '@nestjs/common';
import {
  AI_TOOL_EXECUTION_LOG_REPOSITORY_PORT,
  CHANNEL_CONFIG_REPOSITORY_PORT,
  TENANT_AI_CONFIG_REPOSITORY_PORT,
  CONVERSATION_ASSIGNMENT_EVENT_REPOSITORY_PORT,
  CONVERSATION_SUMMARY_REPOSITORY_PORT,
  BOT_TEST_EXCHANGE_REPOSITORY_PORT,
  CONVERSATION_HANDOFF_REPOSITORY_PORT,
  CONVERSATION_REPOSITORY_PORT,
  MESSAGE_REPOSITORY_PORT,
  ORDER_REPOSITORY_PORT,
  PLAN_REPOSITORY_PORT,
  PORTAL_CONVERSATION_QUERY_PORT,
  PORTAL_METRICS_QUERY_PORT,
  SUBSCRIPTION_REPOSITORY_PORT,
  TENANT_ADMIN_REPOSITORY_PORT,
  TENANT_REPOSITORY_PORT,
  USER_REPOSITORY_PORT,
  WORKFLOW_TOOL_ADMIN_REPOSITORY_PORT,
  CONVERSATION_TAG_REPOSITORY_PORT,
  PIPELINE_REPOSITORY_PORT,
  AUTO_ASSIGNMENT_QUERY_PORT,
  BUSINESS_HOURS_REPOSITORY_PORT,
  QUICK_REPLY_REPOSITORY_PORT,
  WORKFLOW_TOOL_CONFIG_REPOSITORY_PORT,
} from '../../application';
import { PrismaModule } from '../prisma/prisma.module';
import { SecretsModule } from '../shared/secrets.module';
import { PrismaChannelConfigRepository } from './prisma-channel-config.repository';
import { PrismaTenantAiConfigRepository } from './prisma-tenant-ai-config.repository';
import { PrismaAiToolExecutionLogRepository } from './prisma-ai-tool-execution-log.repository';
import { PrismaConversationAssignmentEventRepository } from './prisma-conversation-assignment-event.repository';
import { PrismaConversationHandoffRepository } from './prisma-conversation-handoff.repository';
import { PrismaConversationSummaryRepository } from './prisma-conversation-summary.repository';
import { PrismaBotTestExchangeRepository } from './prisma-bot-test-exchange.repository';
import { PrismaConversationRepository } from './prisma-conversation.repository';
import { PrismaMessageRepository } from './prisma-message.repository';
import { PrismaOrderRepository } from './prisma-order.repository';
import { PrismaPortalConversationQuery } from './prisma-portal-conversation.query';
import { PrismaPortalMetricsQuery } from './prisma-portal-metrics.query';
import { PrismaPlanRepository } from './prisma-plan.repository';
import { PrismaSubscriptionRepository } from './prisma-subscription.repository';
import { PrismaTenantAdminRepository } from './prisma-tenant-admin.repository';
import { PrismaTenantRepository } from './prisma-tenant.repository';
import { PrismaUserRepository } from './prisma-user.repository';
import { PrismaWorkflowToolAdminRepository } from './prisma-workflow-tool-admin.repository';
import { PrismaAutoAssignmentQuery } from './prisma-auto-assignment.query';
import { PrismaBusinessHoursRepository } from './prisma-business-hours.repository';
import { PrismaConversationTagRepository } from './prisma-conversation-tag.repository';
import { PrismaPipelineRepository } from './prisma-pipeline.repository';
import { PrismaQuickReplyRepository } from './prisma-quick-reply.repository';
import { PrismaWorkflowToolConfigRepository } from './prisma-workflow-tool-config.repository';

@Module({
  imports: [PrismaModule, SecretsModule],
  providers: [
    { provide: TENANT_REPOSITORY_PORT, useClass: PrismaTenantRepository },
    { provide: CONVERSATION_REPOSITORY_PORT, useClass: PrismaConversationRepository },
    { provide: MESSAGE_REPOSITORY_PORT, useClass: PrismaMessageRepository },
    { provide: AI_TOOL_EXECUTION_LOG_REPOSITORY_PORT, useClass: PrismaAiToolExecutionLogRepository },
    { provide: ORDER_REPOSITORY_PORT, useClass: PrismaOrderRepository },
    { provide: WORKFLOW_TOOL_CONFIG_REPOSITORY_PORT, useClass: PrismaWorkflowToolConfigRepository },
    { provide: USER_REPOSITORY_PORT, useClass: PrismaUserRepository },
    { provide: CONVERSATION_HANDOFF_REPOSITORY_PORT, useClass: PrismaConversationHandoffRepository },
    { provide: CONVERSATION_ASSIGNMENT_EVENT_REPOSITORY_PORT, useClass: PrismaConversationAssignmentEventRepository },
    { provide: CONVERSATION_SUMMARY_REPOSITORY_PORT, useClass: PrismaConversationSummaryRepository },
    { provide: BOT_TEST_EXCHANGE_REPOSITORY_PORT, useClass: PrismaBotTestExchangeRepository },
    { provide: PORTAL_CONVERSATION_QUERY_PORT, useClass: PrismaPortalConversationQuery },
    { provide: PORTAL_METRICS_QUERY_PORT, useClass: PrismaPortalMetricsQuery },
    { provide: CHANNEL_CONFIG_REPOSITORY_PORT, useClass: PrismaChannelConfigRepository },
    { provide: TENANT_AI_CONFIG_REPOSITORY_PORT, useClass: PrismaTenantAiConfigRepository },
    { provide: TENANT_ADMIN_REPOSITORY_PORT, useClass: PrismaTenantAdminRepository },
    { provide: WORKFLOW_TOOL_ADMIN_REPOSITORY_PORT, useClass: PrismaWorkflowToolAdminRepository },
    { provide: QUICK_REPLY_REPOSITORY_PORT, useClass: PrismaQuickReplyRepository },
    { provide: BUSINESS_HOURS_REPOSITORY_PORT, useClass: PrismaBusinessHoursRepository },
    { provide: AUTO_ASSIGNMENT_QUERY_PORT, useClass: PrismaAutoAssignmentQuery },
    { provide: CONVERSATION_TAG_REPOSITORY_PORT, useClass: PrismaConversationTagRepository },
    { provide: PIPELINE_REPOSITORY_PORT, useClass: PrismaPipelineRepository },
    { provide: PLAN_REPOSITORY_PORT, useClass: PrismaPlanRepository },
    { provide: SUBSCRIPTION_REPOSITORY_PORT, useClass: PrismaSubscriptionRepository },
  ],
  exports: [
    TENANT_REPOSITORY_PORT,
    CONVERSATION_REPOSITORY_PORT,
    MESSAGE_REPOSITORY_PORT,
    AI_TOOL_EXECUTION_LOG_REPOSITORY_PORT,
    ORDER_REPOSITORY_PORT,
    WORKFLOW_TOOL_CONFIG_REPOSITORY_PORT,
    USER_REPOSITORY_PORT,
    CONVERSATION_HANDOFF_REPOSITORY_PORT,
    CONVERSATION_ASSIGNMENT_EVENT_REPOSITORY_PORT,
    CONVERSATION_SUMMARY_REPOSITORY_PORT,
    BOT_TEST_EXCHANGE_REPOSITORY_PORT,
    PORTAL_CONVERSATION_QUERY_PORT,
    PORTAL_METRICS_QUERY_PORT,
    CHANNEL_CONFIG_REPOSITORY_PORT,
    TENANT_AI_CONFIG_REPOSITORY_PORT,
    TENANT_ADMIN_REPOSITORY_PORT,
    WORKFLOW_TOOL_ADMIN_REPOSITORY_PORT,
    QUICK_REPLY_REPOSITORY_PORT,
    PLAN_REPOSITORY_PORT,
    SUBSCRIPTION_REPOSITORY_PORT,
    BUSINESS_HOURS_REPOSITORY_PORT,
    AUTO_ASSIGNMENT_QUERY_PORT,
    CONVERSATION_TAG_REPOSITORY_PORT,
    PIPELINE_REPOSITORY_PORT,
  ],
})
export class PersistenceModule {}
