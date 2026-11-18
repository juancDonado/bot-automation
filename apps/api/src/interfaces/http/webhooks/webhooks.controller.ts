import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import {
  ChannelAdapterRegistryService,
  EnqueueInboundMessagesUseCase,
  ResolveTenantContextUseCase,
} from '../../../application';
import { parseChannelParam } from './channel-param.util';

const META_SIGNATURE_HEADER = 'x-hub-signature-256';

@Controller('webhooks/:channel/:tenantId')
export class WebhooksController {
  constructor(
    private readonly resolveTenantContext: ResolveTenantContextUseCase,
    private readonly channelAdapterRegistry: ChannelAdapterRegistryService,
    private readonly enqueueInboundMessages: EnqueueInboundMessagesUseCase,
  ) {}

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
    const context = await this.resolveTenantContext.execute(tenantId, channel);

    if (mode !== 'subscribe' || verifyToken !== context.credentials.verifyToken) {
      throw new ForbiddenException('Webhook verification failed.');
    }

    return challenge;
  }

  /** Fast path: verify, normalize, enqueue — never blocks on tenant lookup, AI or channel I/O. */
  @Post()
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

    const context = await this.resolveTenantContext.execute(tenantId, channel);
    const adapter = this.channelAdapterRegistry.resolve(channel);

    if (!adapter.verifyWebhookSignature(request.rawBody.toString('utf8'), signature, context)) {
      throw new UnauthorizedException('Invalid webhook signature.');
    }

    const messages = await adapter.normalizeInbound(request.body, context);
    await this.enqueueInboundMessages.execute(messages);

    return { status: 'EVENT_RECEIVED' };
  }
}
