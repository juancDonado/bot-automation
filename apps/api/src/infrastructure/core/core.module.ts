import { Module } from '@nestjs/common';
import { TaggingQueueModule } from '../queue/tagging-queue.module';
import {
  AiToolHandlerRegistryService,
  ChannelAdapterRegistryService,
  ExecuteAIToolCallUseCase,
  EnterPipelineOnLeadUseCase,
  HumanAgentUseCase,
  AiEngineResolver,
  BotTurnService,
  SummarizeConversationUseCase,
  AutoTagConversationUseCase,
  ProcessInboundMessageUseCase,
  ReplySenderService,
  ResolveTenantContextUseCase,
} from '../../application';
import { AiModule } from '../ai/ai.module';
import { ToolsModule } from '../ai/tools/tools.module';
import { ChannelsModule } from '../channels/channels.module';
import { HandoffModule } from '../handoff/handoff.module';
import { PersistenceModule } from '../persistence/persistence.module';

/**
 * Composition root for the framework-agnostic application layer. Binds its
 * use cases and registries into Nest DI without the application layer itself
 * ever importing an infrastructure module (dependency direction stays
 * inward). AI_TOOL_HANDLERS is provided by ToolsModule — add new
 * AIToolHandlerPort implementations there, not here.
 *
 * Does NOT provide EnqueueInboundMessagesUseCase: that use case depends on
 * InboundMessageQueuePort, which QueueModule owns, so QueueModule wires it
 * alongside its own provider to avoid a module import cycle.
 */
@Module({
  imports: [PersistenceModule, AiModule, ChannelsModule, ToolsModule, HandoffModule, TaggingQueueModule],
  providers: [
    AiEngineResolver,
    BotTurnService,
    SummarizeConversationUseCase,
    AutoTagConversationUseCase,
    AiToolHandlerRegistryService,
    ChannelAdapterRegistryService,
    ResolveTenantContextUseCase,
    ExecuteAIToolCallUseCase,
    EnterPipelineOnLeadUseCase,
    ReplySenderService,
    ProcessInboundMessageUseCase,
    HumanAgentUseCase,
  ],
  exports: [
    AiEngineResolver,
    BotTurnService,
    SummarizeConversationUseCase,
    AutoTagConversationUseCase,
    AiToolHandlerRegistryService,
    ChannelAdapterRegistryService,
    ResolveTenantContextUseCase,
    ExecuteAIToolCallUseCase,
    EnterPipelineOnLeadUseCase,
    ReplySenderService,
    ProcessInboundMessageUseCase,
    HumanAgentUseCase,
  ],
})
export class CoreModule {}
