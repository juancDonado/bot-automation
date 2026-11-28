import type { ConversationContactProfile, ConversationDetail, PortalConversationQueryPort } from '../../../domain';
import { ChannelType, ConversationStatus, DomainError } from '../../../domain';
import { ConversationNotFoundError } from '../../errors/application.error';
import { GetPortalConversationUseCase } from './get-portal-conversation.use-case';
import { ListPortalConversationsUseCase } from './list-portal-conversations.use-case';

function mockQuery(): jest.Mocked<PortalConversationQueryPort> {
  return {
    list: jest.fn().mockResolvedValue({ items: [], nextCursor: null }),
    detail: jest.fn().mockResolvedValue(null),
    counts: jest.fn(),
    contactProfile: jest.fn().mockResolvedValue(null),
    pipelineBoard: jest.fn(),
  };
}

describe('ListPortalConversationsUseCase', () => {
  it('defaults the page size to 20', async () => {
    const query = mockQuery();

    await new ListPortalConversationsUseCase(query).execute('tenant_1', { search: 'Laura' });

    expect(query.list).toHaveBeenCalledWith('tenant_1', { search: 'Laura', limit: 20 });
  });

  it.each([0, 51])('rejects a page size of %i', async (limit) => {
    await expect(new ListPortalConversationsUseCase(mockQuery()).execute('tenant_1', { limit })).rejects.toThrow(
      DomainError,
    );
  });
});

describe('GetPortalConversationUseCase', () => {
  it('returns the detail of the tenant conversation', async () => {
    const query = mockQuery();
    const detail: ConversationDetail = {
      summary: {
        id: 'conv_1',
        channel: ChannelType.WHATSAPP,
        contact: { externalId: '52199', displayName: 'Laura' },
        status: ConversationStatus.OPEN,
        lastMessageAt: new Date(),
        lastMessagePreview: 'hola',
        hasLead: true,
        hasHandoff: false,
        assignee: null,
        tags: [],
        pipeline: null,
      },
      timeline: [],
      replyWindowEndsAt: null,
      aiSummary: null,
    };
    query.detail.mockResolvedValue(detail);

    await expect(new GetPortalConversationUseCase(query).execute('tenant_1', 'conv_1')).resolves.toBe(detail);
    expect(query.detail).toHaveBeenCalledWith('tenant_1', 'conv_1');
  });

  it('throws ConversationNotFoundError when the tenant has no such conversation', async () => {
    await expect(new GetPortalConversationUseCase(mockQuery()).execute('tenant_1', 'conv_x')).rejects.toThrow(
      ConversationNotFoundError,
    );
  });

  it('returns the contact profile of the tenant conversation, or ConversationNotFoundError', async () => {
    const query = mockQuery();
    const profile: ConversationContactProfile = {
      contact: { externalId: '52199', displayName: 'Laura' },
      channel: ChannelType.WHATSAPP,
      firstContactAt: new Date(),
      inboundMessages: 3,
      leads: 0,
      latestLead: null,
    };
    query.contactProfile.mockResolvedValueOnce(profile);
    const useCase = new GetPortalConversationUseCase(query);

    await expect(useCase.contactProfile('tenant_1', 'conv_1')).resolves.toBe(profile);
    expect(query.contactProfile).toHaveBeenCalledWith('tenant_1', 'conv_1');
    await expect(useCase.contactProfile('tenant_1', 'conv_x')).rejects.toThrow(ConversationNotFoundError);
  });
});
