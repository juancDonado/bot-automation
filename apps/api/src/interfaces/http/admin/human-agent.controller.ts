import {
  BadGatewayException,
  BadRequestException,
  Body,
  Catch,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import {
  ConversationNotFoundError,
  ConversationNotWithHumanError,
  HumanAgentUseCase,
  TenantChannelInactiveError,
  TenantChannelNotConfiguredError,
  TenantInactiveError,
  TenantNotFoundError,
} from '../../../application';
import type { Conversation, NormalizedMessage } from '../../../domain';
import { ChannelDeliveryError } from '../../../domain';
import { AdminApiKeyGuard } from './admin-api-key.guard';

const MAX_REPLY_LENGTH = 4096;

/** Maps application/domain failures of the admin API to HTTP statuses. */
@Catch()
class HumanAgentErrorFilter extends BaseExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    super.catch(toHttpError(error), host);
  }
}

export function toHttpError(error: unknown): unknown {
  if (error instanceof TenantNotFoundError || error instanceof ConversationNotFoundError) {
    return new NotFoundException(error.message);
  }
  if (
    error instanceof ConversationNotWithHumanError ||
    error instanceof TenantInactiveError ||
    error instanceof TenantChannelInactiveError ||
    error instanceof TenantChannelNotConfiguredError
  ) {
    return new ConflictException(error.message);
  }
  if (error instanceof ChannelDeliveryError) {
    return new BadGatewayException(`The channel rejected the message: ${error.message}`);
  }
  return error;
}

function toConversationView(conversation: Conversation): Record<string, unknown> {
  return {
    id: conversation.id,
    channel: conversation.channel,
    contact: conversation.contact,
    status: conversation.status,
    lastMessageAt: conversation.lastMessageAt.toISOString(),
  };
}

function toMessageView(message: NormalizedMessage): Record<string, unknown> {
  return {
    id: message.id,
    direction: message.direction,
    sender: message.sender,
    content: message.content,
    timestamp: message.timestamp.toISOString(),
    deliveryStatus: message.deliveryStatus ?? 'SENT',
  };
}

/**
 * Admin API for the human agent of a handed-off conversation (WAITING_HUMAN):
 * list, read, answer the customer and give the conversation back to the bot.
 */
@Controller('admin/tenants/:tenantId/conversations')
@UseGuards(AdminApiKeyGuard)
@UseFilters(HumanAgentErrorFilter)
export class HumanAgentController {
  constructor(private readonly humanAgent: HumanAgentUseCase) {}

  @Get('waiting-human')
  async listWaiting(@Param('tenantId') tenantId: string): Promise<{ conversations: Record<string, unknown>[] }> {
    const conversations = await this.humanAgent.listWaiting(tenantId);
    return { conversations: conversations.map(toConversationView) };
  }

  @Get(':conversationId/messages')
  async history(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
  ): Promise<{ messages: Record<string, unknown>[] }> {
    const messages = await this.humanAgent.history(tenantId, conversationId);
    return { messages: messages.map(toMessageView) };
  }

  @Post(':conversationId/messages')
  async reply(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
    @Body() body: unknown,
  ): Promise<{ message: Record<string, unknown> }> {
    const text = parseReplyText(body);
    const message = await this.humanAgent.reply(tenantId, conversationId, text);
    return { message: toMessageView(message) };
  }

  @Post(':conversationId/release')
  @HttpCode(200)
  async release(
    @Param('tenantId') tenantId: string,
    @Param('conversationId') conversationId: string,
  ): Promise<{ conversation: Record<string, unknown> }> {
    const conversation = await this.humanAgent.release(tenantId, conversationId);
    return { conversation: toConversationView(conversation) };
  }
}

export function parseReplyText(body: unknown): string {
  const text = (body as { text?: unknown } | null)?.text;
  if (typeof text !== 'string' || !text.trim()) {
    throw new BadRequestException('Body must be JSON with a non-empty "text" string.');
  }
  if (text.length > MAX_REPLY_LENGTH) {
    throw new BadRequestException(`"text" must be at most ${MAX_REPLY_LENGTH} characters.`);
  }
  return text.trim();
}
