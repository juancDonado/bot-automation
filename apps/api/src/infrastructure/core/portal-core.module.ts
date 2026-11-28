import { Module } from '@nestjs/common';
import { TaggingQueueModule } from '../queue/tagging-queue.module';
import { ConfigService } from '@nestjs/config';
import {
  CHANNEL_CONNECTION_TESTER_PORT,
  WHATSAPP_TEMPLATE_PORT,
  ChangePasswordUseCase,
  SetUserLocaleUseCase,
  CreateTenantUseCase,
  CreateFirstAdminUseCase,
  CreateUserUseCase,
  DeactivateExpiredTenantsUseCase,
  DeleteToolUseCase,
  ManageQuickRepliesUseCase,
  SuggestReplyUseCase,
  GetPortalConversationUseCase,
  PortalInboxUseCase,
  CountPortalConversationsUseCase,
  RequestConversationSummaryUseCase,
  TestBotUseCase,
  GetBotTestChatUseCase,
  ClearBotTestChatUseCase,
  GetPortalMetricsUseCase,
  GetTenantUseCase,
  ListChannelsUseCase,
  ListWhatsAppTemplatesUseCase,
  ManageBusinessHoursUseCase,
  SetUserAvailabilityUseCase,
  ManageAutoAssignmentUseCase,
  ManageConversationTagsUseCase,
  RequestAutoTaggingUseCase,
  SetConversationTagsUseCase,
  ManagePipelineStagesUseCase,
  UpdateConversationPipelineUseCase,
  GetPipelineBoardUseCase,
  ListPortalConversationsUseCase,
  ListTenantsUseCase,
  ListToolsUseCase,
  ListUsersUseCase,
  LoginUseCase,
  ListPaymentsUseCase,
  ManagePlansUseCase,
  PUBLIC_API_BASE_URL,
  RecordPaymentUseCase,
  ResetPasswordUseCase,
  ResolveSessionUserUseCase,
  SaveChannelUseCase,
  SaveToolUseCase,
  SetChannelActiveUseCase,
  SetSubscriptionUseCase,
  SUBSCRIPTION_GRACE_DAYS,
  SubscriptionSummarizer,
  TestChannelConnectionUseCase,
  GetAiEngineUseCase,
  SaveAiEngineUseCase,
  TestAiEngineUseCase,
  UpdateTenantUseCase,
  UpdateUserUseCase,
} from '../../application';
import { DEFAULT_SUBSCRIPTION_GRACE_DAYS } from '../../domain';
import { AuthModule } from '../auth/auth.module';
import { AiModule } from '../ai/ai.module';
import { CoreModule } from './core.module';
import { GraphApiConnectionTester } from '../channels/shared/graph-api-connection-tester';
import { GraphApiTemplateGateway } from '../channels/whatsapp/graph-api-template-gateway';
import { PersistenceModule } from '../persistence/persistence.module';

const PORTAL_USE_CASES = [
  CreateFirstAdminUseCase,
  LoginUseCase,
  ResolveSessionUserUseCase,
  ChangePasswordUseCase,
  SetUserLocaleUseCase,
  ListPortalConversationsUseCase,
  GetPortalConversationUseCase,
  PortalInboxUseCase,
  CountPortalConversationsUseCase,
  RequestConversationSummaryUseCase,
  ManageQuickRepliesUseCase,
  SuggestReplyUseCase,
  TestBotUseCase,
  GetBotTestChatUseCase,
  ClearBotTestChatUseCase,
  GetPortalMetricsUseCase,
  ListChannelsUseCase,
  ListWhatsAppTemplatesUseCase,
  ManageBusinessHoursUseCase,
  SetUserAvailabilityUseCase,
  ManageAutoAssignmentUseCase,
  ManageConversationTagsUseCase,
  RequestAutoTaggingUseCase,
  SetConversationTagsUseCase,
  ManagePipelineStagesUseCase,
  UpdateConversationPipelineUseCase,
  GetPipelineBoardUseCase,
  SaveChannelUseCase,
  SetChannelActiveUseCase,
  TestChannelConnectionUseCase,
  GetAiEngineUseCase,
  SaveAiEngineUseCase,
  TestAiEngineUseCase,
  ListTenantsUseCase,
  CreateTenantUseCase,
  GetTenantUseCase,
  UpdateTenantUseCase,
  ListUsersUseCase,
  CreateUserUseCase,
  UpdateUserUseCase,
  ResetPasswordUseCase,
  ListToolsUseCase,
  SaveToolUseCase,
  DeleteToolUseCase,
  ManagePlansUseCase,
  SetSubscriptionUseCase,
  RecordPaymentUseCase,
  ListPaymentsUseCase,
  DeactivateExpiredTenantsUseCase,
];

/**
 * Composition root of the admin portal use cases: same role as CoreModule
 * (binds application classes to infrastructure adapters) but kept apart so
 * the bot's composition root does not grow with every portal screen.
 */
@Module({
  imports: [PersistenceModule, AuthModule, CoreModule, AiModule, TaggingQueueModule],
  providers: [
    ...PORTAL_USE_CASES,
    SubscriptionSummarizer,
    {
      // Days a company keeps working after its subscription expires (spec §4.7).
      provide: SUBSCRIPTION_GRACE_DAYS,
      inject: [ConfigService],
      useFactory: (config: ConfigService): number => {
        const raw = config.get<string>('SUBSCRIPTION_GRACE_DAYS');
        const days = raw === undefined || raw === '' ? DEFAULT_SUBSCRIPTION_GRACE_DAYS : Number(raw);
        if (!Number.isInteger(days) || days < 0)
          throw new Error('SUBSCRIPTION_GRACE_DAYS must be a whole number of days.');
        return days;
      },
    },
    { provide: CHANNEL_CONNECTION_TESTER_PORT, useClass: GraphApiConnectionTester },
    { provide: WHATSAPP_TEMPLATE_PORT, useClass: GraphApiTemplateGateway },
    {
      // Public base URL Meta reaches the webhooks at (shown in the portal as the callback URL).
      provide: PUBLIC_API_BASE_URL,
      inject: [ConfigService],
      useFactory: (config: ConfigService): string => config.getOrThrow<string>('PUBLIC_API_BASE_URL'),
    },
  ],
  exports: [...PORTAL_USE_CASES, SubscriptionSummarizer, SUBSCRIPTION_GRACE_DAYS],
})
export class PortalCoreModule {}
