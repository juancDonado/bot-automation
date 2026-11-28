import {
  ChannelType,
  Conversation,
  ConversationStatus,
  type ConversationRepositoryPort,
  type ConversationTag,
  type ConversationTagRepositoryPort,
  MAX_TAGS_PER_TENANT,
} from '../../../domain';
import { ConversationNotFoundError } from '../../errors/application.error';
import { TagNotFoundError } from '../../errors/portal.errors';
import { ManageConversationTagsUseCase, SetConversationTagsUseCase } from './conversation-tags.use-case';

const VENTA: ConversationTag = { id: 'tag_venta', name: 'Venta', color: 'green', aiDescription: null };
const VIP: ConversationTag = { id: 'tag_vip', name: 'VIP', color: 'purple', aiDescription: 'Compra seguido' };

function tagRepository(): jest.Mocked<ConversationTagRepositoryPort> {
  return {
    list: jest.fn().mockResolvedValue([VENTA, VIP]),
    count: jest.fn().mockResolvedValue(2),
    create: jest
      .fn()
      .mockImplementation((_tenantId: string, input: { name: string; color: string }) =>
        Promise.resolve({ id: 'tag_new', aiDescription: null, ...input }),
      ),
    update: jest
      .fn()
      .mockImplementation((_tenantId: string, id: string, input: { name: string; color: string }) =>
        Promise.resolve({ id, aiDescription: 'Compra seguido', ...input }),
      ),
    remove: jest.fn().mockResolvedValue(true),
    setForConversation: jest.fn().mockResolvedValue([]),
    listForAutoTagging: jest.fn().mockResolvedValue([VIP]),
    autoTagState: jest.fn().mockResolvedValue(null),
    addBotTags: jest.fn().mockResolvedValue(undefined),
    recentConversationIds: jest.fn().mockResolvedValue([]),
  };
}

describe('ManageConversationTagsUseCase', () => {
  let tags: jest.Mocked<ConversationTagRepositoryPort>;
  let useCase: ManageConversationTagsUseCase;

  beforeEach(() => {
    tags = tagRepository();
    useCase = new ManageConversationTagsUseCase(tags);
  });

  it('creates a tag with its name cleaned', async () => {
    await expect(useCase.create('tenant_1', { name: '  Cliente   VIP ', color: 'pink' })).resolves.toEqual({
      id: 'tag_new',
      name: 'Cliente VIP',
      color: 'pink',
      aiDescription: null,
    });
  });

  it('stops at the most tags a company can have', async () => {
    tags.count.mockResolvedValue(MAX_TAGS_PER_TENANT);

    await expect(useCase.create('tenant_1', { name: 'Otra', color: 'blue' })).rejects.toMatchObject({
      code: 'TAG_LIMIT',
      params: { max: MAX_TAGS_PER_TENANT },
    });
    expect(tags.create).not.toHaveBeenCalled();
  });

  it('renames and recolors a tag', async () => {
    await expect(useCase.update('tenant_1', 'tag_vip', { name: 'Premium', color: 'yellow' })).resolves.toEqual({
      id: 'tag_vip',
      name: 'Premium',
      color: 'yellow',
      aiDescription: 'Compra seguido',
    });
  });

  it.each([
    [
      'update',
      (useCase: ManageConversationTagsUseCase) => useCase.update('tenant_1', 'gone', { name: 'X', color: 'red' }),
    ],
    ['remove', (useCase: ManageConversationTagsUseCase) => useCase.remove('tenant_1', 'gone')],
  ])('fails to %s a tag the company does not have', async (_label, run) => {
    tags.update.mockResolvedValue(null);
    tags.remove.mockResolvedValue(false);

    await expect(run(useCase)).rejects.toThrow(TagNotFoundError);
  });
});

describe('SetConversationTagsUseCase', () => {
  let tags: jest.Mocked<ConversationTagRepositoryPort>;
  let conversations: jest.Mocked<Pick<ConversationRepositoryPort, 'findById'>>;
  let useCase: SetConversationTagsUseCase;

  beforeEach(() => {
    tags = tagRepository();
    conversations = {
      findById: jest.fn().mockResolvedValue(
        Conversation.create({
          id: 'conv_1',
          tenantId: 'tenant_1',
          channel: ChannelType.WHATSAPP,
          externalConversationId: '573000000000',
          contact: { externalId: '573000000000' },
          status: ConversationStatus.OPEN,
          lastMessageAt: new Date('2026-11-25T12:00:00Z'),
        }),
      ),
    };
    useCase = new SetConversationTagsUseCase(tags, conversations as unknown as ConversationRepositoryPort);
  });

  it('replaces the tags of the conversation and answers them by name, marking those of the bot', async () => {
    tags.setForConversation.mockResolvedValue(['tag_vip']);

    await expect(useCase.execute('tenant_1', 'conv_1', ['tag_vip', 'tag_venta', 'tag_vip'])).resolves.toEqual([
      { ...VENTA, byBot: false },
      { ...VIP, byBot: true },
    ]);
    expect(tags.setForConversation).toHaveBeenCalledWith('conv_1', ['tag_vip', 'tag_venta']);
  });

  it('refuses a tag of another company', async () => {
    await expect(useCase.execute('tenant_1', 'conv_1', ['tag_other'])).rejects.toThrow(TagNotFoundError);
    expect(tags.setForConversation).not.toHaveBeenCalled();
  });

  it('refuses a conversation of another company', async () => {
    await expect(useCase.execute('tenant_2', 'conv_1', [])).rejects.toThrow(ConversationNotFoundError);
  });
});
