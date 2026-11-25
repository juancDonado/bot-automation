import { Get, Param } from '@nestjs/common';
import { ListWhatsAppTemplatesUseCase } from '../../../application';
import type { MessageTemplate } from '../../../domain';
import { PortalAccess, PortalController } from './portal-access.decorator';

/** A company's approved WhatsApp templates, read from Meta when someone is about to send one. */
@PortalController('portal/tenants/:tenantId/whatsapp/templates')
export class WhatsAppTemplatesController {
  constructor(private readonly listTemplates: ListWhatsAppTemplatesUseCase) {}

  @Get()
  @PortalAccess('conversations.reply')
  async list(@Param('tenantId') tenantId: string): Promise<{ templates: MessageTemplate[] }> {
    return { templates: await this.listTemplates.execute(tenantId) };
  }
}
