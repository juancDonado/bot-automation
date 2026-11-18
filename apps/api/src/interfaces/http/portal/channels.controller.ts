import { Body, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import {
  ListChannelsUseCase,
  SaveChannelUseCase,
  SetChannelActiveUseCase,
  TestChannelConnectionUseCase,
} from '../../../application';
import type { ChannelConnectionResult, ChannelView } from '../../../domain';
import { ChannelType } from '../../../domain';
import { parseInput } from './parse-input.util';
import { PortalAccess, PortalController } from './portal-access.decorator';

/** `whatsapp` or `WHATSAPP`: the callback URL uses lowercase. */
const channelSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.toUpperCase() : value),
  z.nativeEnum(ChannelType),
);

const credentialMap = (maxLength: number) => z.record(z.string().max(maxLength)).default({});

const saveBodySchema = z.object({
  publicFields: credentialMap(200),
  secrets: credentialMap(1000),
});

const setActiveBodySchema = z.object({ isActive: z.boolean() });

/** A tenant's channels: owners and the platform admin connect them with their credentials. */
@PortalController('portal/tenants/:tenantId/channels')
export class ChannelsController {
  constructor(
    private readonly listChannels: ListChannelsUseCase,
    private readonly saveChannel: SaveChannelUseCase,
    private readonly setChannelActive: SetChannelActiveUseCase,
    private readonly testConnection: TestChannelConnectionUseCase,
  ) {}

  @Get()
  @PortalAccess('channels.manage')
  async list(@Param('tenantId') tenantId: string): Promise<{ channels: ChannelView[] }> {
    return { channels: await this.listChannels.execute(tenantId) };
  }

  @Put(':channel')
  @PortalAccess('channels.manage')
  async save(
    @Param('tenantId') tenantId: string,
    @Param('channel') channel: string,
    @Body() body: unknown,
  ): Promise<ChannelView> {
    return this.saveChannel.execute(tenantId, parseInput(channelSchema, channel), parseInput(saveBodySchema, body));
  }

  @Patch(':channel')
  @PortalAccess('channels.manage')
  async setActive(
    @Param('tenantId') tenantId: string,
    @Param('channel') channel: string,
    @Body() body: unknown,
  ): Promise<ChannelView> {
    const { isActive } = parseInput(setActiveBodySchema, body);
    return this.setChannelActive.execute(tenantId, parseInput(channelSchema, channel), isActive);
  }

  @Post(':channel/test')
  @HttpCode(200)
  @PortalAccess('channels.manage')
  async test(@Param('tenantId') tenantId: string, @Param('channel') channel: string): Promise<ChannelConnectionResult> {
    return this.testConnection.execute(tenantId, parseInput(channelSchema, channel));
  }
}
