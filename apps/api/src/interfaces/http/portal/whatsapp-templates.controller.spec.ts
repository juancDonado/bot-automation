import type { ListWhatsAppTemplatesUseCase } from '../../../application';
import { WhatsAppTemplatesController } from './whatsapp-templates.controller';

describe('WhatsAppTemplatesController', () => {
  it('lists the approved templates of the company', async () => {
    const template = { name: 'retomar', language: 'es_CO' };
    const list = { execute: jest.fn().mockResolvedValue([template]) };
    const controller = new WhatsAppTemplatesController(list as unknown as ListWhatsAppTemplatesUseCase);

    await expect(controller.list('tenant_1')).resolves.toEqual({ templates: [template] });
    expect(list.execute).toHaveBeenCalledWith('tenant_1');
  });
});
