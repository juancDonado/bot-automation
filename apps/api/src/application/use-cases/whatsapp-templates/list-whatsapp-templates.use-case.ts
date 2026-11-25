import { Inject, Injectable } from '@nestjs/common';
import {
  type ChannelConfigRepositoryPort,
  ChannelType,
  type MessageTemplate,
  type WhatsAppTemplatePort,
} from '../../../domain';
import { ChannelNotConfiguredError } from '../../errors/portal.errors';
import { CHANNEL_CONFIG_REPOSITORY_PORT, WHATSAPP_TEMPLATE_PORT } from '../../ports/injection-tokens';
import { approvedTemplates } from './approved-templates';

/** The approved WhatsApp templates of a company, read from Meta at the moment. */
@Injectable()
export class ListWhatsAppTemplatesUseCase {
  constructor(
    @Inject(CHANNEL_CONFIG_REPOSITORY_PORT) private readonly configs: ChannelConfigRepositoryPort,
    @Inject(WHATSAPP_TEMPLATE_PORT) private readonly templates: WhatsAppTemplatePort,
  ) {}

  async execute(tenantId: string): Promise<MessageTemplate[]> {
    const config = await this.configs.find(tenantId, ChannelType.WHATSAPP);
    if (!config) throw new ChannelNotConfiguredError(ChannelType.WHATSAPP);
    return approvedTemplates(this.templates, config.credentials);
  }
}
