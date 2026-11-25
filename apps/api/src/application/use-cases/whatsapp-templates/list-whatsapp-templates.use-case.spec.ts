import { ChannelDeliveryError, ChannelType, type MessageTemplate, type WhatsAppTemplatePort } from '../../../domain';
import {
  ChannelNotConfiguredError,
  TemplatesNotConfiguredError,
  TemplatesUnavailableError,
} from '../../errors/portal.errors';
import { ListWhatsAppTemplatesUseCase } from './list-whatsapp-templates.use-case';

const TEMPLATE = { name: 'retomar', language: 'es_CO' } as MessageTemplate;

describe('ListWhatsAppTemplatesUseCase', () => {
  const find = jest.fn();
  const templates: jest.Mocked<WhatsAppTemplatePort> = { listApproved: jest.fn() };
  const useCase = new ListWhatsAppTemplatesUseCase({ find } as never, templates);

  beforeEach(() => {
    find.mockReset();
    templates.listApproved.mockReset();
  });

  it('reads the approved templates with the credentials of the company', async () => {
    const credentials = { phoneNumberId: 'p1', businessAccountId: 'waba_1', accessToken: 't' };
    find.mockResolvedValue({ channel: ChannelType.WHATSAPP, credentials, isActive: true });
    templates.listApproved.mockResolvedValue([TEMPLATE]);

    await expect(useCase.execute('tenant_1')).resolves.toEqual([TEMPLATE]);
    expect(find).toHaveBeenCalledWith('tenant_1', ChannelType.WHATSAPP);
    expect(templates.listApproved).toHaveBeenCalledWith(credentials);
  });

  it('needs the WhatsApp channel', async () => {
    find.mockResolvedValue(null);

    await expect(useCase.execute('tenant_1')).rejects.toThrow(ChannelNotConfiguredError);
  });

  it('needs the business account id', async () => {
    find.mockResolvedValue({ channel: ChannelType.WHATSAPP, credentials: { phoneNumberId: 'p1' }, isActive: true });

    await expect(useCase.execute('tenant_1')).rejects.toThrow(TemplatesNotConfiguredError);
    expect(templates.listApproved).not.toHaveBeenCalled();
  });

  it('says Meta could not give the templates', async () => {
    find.mockResolvedValue({ channel: ChannelType.WHATSAPP, credentials: { businessAccountId: 'w' }, isActive: true });
    templates.listApproved.mockRejectedValue(new ChannelDeliveryError('HTTP 503', true));

    await expect(useCase.execute('tenant_1')).rejects.toThrow(TemplatesUnavailableError);
  });
});
