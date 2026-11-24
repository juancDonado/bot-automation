import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Logger,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
  HttpCode,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import {
  ChannelAdapterRegistryService,
  EnqueueInboundMessagesUseCase,
  ResolveTenantContextUseCase,
  TenantChannelInactiveError,
  TenantChannelNotConfiguredError,
  TenantInactiveError,
  TenantNotFoundError,
} from '../../../application';
import type { ChannelType, TenantChannelContext } from '../../../domain';
import { parseChannelParam } from './channel-param.util';

const META_SIGNATURE_HEADER = 'x-hub-signature-256';

@Controller('webhooks/:channel/:tenantId')
export class WebhooksController {
  constructor(
    private readonly resolveTenantContext: ResolveTenantContextUseCase,
    private readonly channelAdapterRegistry: ChannelAdapterRegistryService,
    private readonly enqueueInboundMessages: EnqueueInboundMessagesUseCase,
  ) {}

  private readonly logger = new Logger(WebhooksController.name);

  /** Meta's one-time subscription handshake: echo back hub.challenge once hub.verify_token matches. */
  @Get()
  async verify(
    @Param('channel') channelParam: string,
    @Param('tenantId') tenantId: string,
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') verifyToken: string,
    @Query('hub.challenge') challenge: string,
  ): Promise<string> {
    const channel = parseChannelParam(channelParam);
    const context = await this.resolveContext(tenantId, channel).catch((error: unknown) => {
      // An inactive company or channel must not be (re)subscribed.
      throw isInactive(error) ? new ForbiddenException(error.message) : error;
    });

    if (mode !== 'subscribe' || verifyToken !== context.credentials.verifyToken) {
      throw new ForbiddenException('Webhook verification failed.');
    }

    return challenge;
  }

  /** Fast path: verify, normalize, enqueue — never blocks on tenant lookup, AI or channel I/O. */
  @Post()
  @HttpCode(200)
  async receive(
    @Param('channel') channelParam: string,
    @Param('tenantId') tenantId: string,
    @Req() request: RawBodyRequest<Request>,
  ): Promise<{ status: 'EVENT_RECEIVED' }> {
    const channel = parseChannelParam(channelParam);
    const signature = request.headers[META_SIGNATURE_HEADER];
    if (typeof signature !== 'string') {
      throw new UnauthorizedException('Missing webhook signature.');
    }
    if (!request.rawBody) {
      throw new BadRequestException('Missing raw request body.');
    }

    let context: TenantChannelContext;
    try {
      context = await this.resolveContext(tenantId, channel);
    } catch (error) {
      if (!isInactive(error)) throw error;
      // Normal after an automatic shutdown: acknowledge so Meta stops retrying for days, and drop it.
      this.logger.warn(`Dropped a ${channel} webhook event: ${error.message}`);
      return { status: 'EVENT_RECEIVED' };
    }
    const adapter = this.channelAdapterRegistry.resolve(channel);

    if (!adapter.verifyWebhookSignature(request.rawBody.toString('utf8'), signature, context)) {
      throw new UnauthorizedException('Invalid webhook signature.');
    }

    const messages = await adapter.normalizeInbound(request.body, context);
    await this.enqueueInboundMessages.execute(messages);

    return { status: 'EVENT_RECEIVED' };
  }

  /** The channel context, with "it does not exist" turned into a 404 (inactive errors pass through). */
  private async resolveContext(tenantId: string, channel: ChannelType): Promise<TenantChannelContext> {
    try {
      return await this.resolveTenantContext.execute(tenantId, channel);
    } catch (error) {
      if (error instanceof TenantNotFoundError || error instanceof TenantChannelNotConfiguredError) {
        throw new NotFoundException(error.message);
      }
      throw error;
    }
  }
}

function isInactive(error: unknown): error is TenantInactiveError | TenantChannelInactiveError {
  return error instanceof TenantInactiveError || error instanceof TenantChannelInactiveError;
}
