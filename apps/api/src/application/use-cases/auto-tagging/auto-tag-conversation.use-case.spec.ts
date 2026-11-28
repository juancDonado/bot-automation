import type {
  AIEnginePort,
  AppliedTag,
  ConversationDetail,
  ConversationTag,
  ConversationTagRepositoryPort,
  ConversationTimelineItem,
  PortalConversationQueryPort,
} from '../../../domain';
import {
  AIEngineError,
  ChannelType,
  ConversationStatus,
  MessageDeliveryStatus,
  MessageDirection,
} from '../../../domain';
import type { AiEngineResolver } from '../../services/ai-engine-resolver.service';
import {
  AUTO_TAG_PROMPT_FOOTER,
  AUTO_TAG_PROMPT_HEADER,
  AutoTagConversationUseCase,
} from './auto-tag-conversation.use-case';

const NOW = new Date('2026-11-28T12:00:00Z');
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

const CREDITO: ConversationTag = {
  id: 't_credito',
  name: 'Crédito',
  color: 'blue',
  aiDescription: 'Pregunta por cuotas',
};
const VIP: ConversationTag = { id: 't_vip', name: 'VIP', color: 'purple', aiDescription: 'Compra seguido' };
const RECLAMO: ConversationTag = { id: 't_reclamo', name: 'Reclamo', color: 'red', aiDescription: 'Se queja' };

function message(id: string, fromCustomer: boolean, at: Date): ConversationTimelineItem {
  return {
    kind: 'message',
    id,
    direction: fromCustomer ? MessageDirection.INBOUND : MessageDirection.OUTBOUND,
    content: { type: 'TEXT', text: `texto ${id}` },
    deliveryStatus: MessageDeliveryStatus.SENT,
    sentBy: null,
    at,
  };
}

function detail(timeline: ConversationTimelineItem[], tags: AppliedTag[] = []): ConversationDetail {
  return {
    summary: {
      id: 'conv_1',
      channel: ChannelType.WHATSAPP,
      contact: { externalId: '573001112233', displayName: 'Ana' },
      status: ConversationStatus.OPEN,
      lastMessageAt: NOW,
      lastMessagePreview: null,
      hasLead: false,
      hasHandoff: false,
      assignee: null,
      tags,
      pipeline: null,
    },
    timeline,
    replyWindowEndsAt: null,
    aiSummary: null,
  };
}

describe('AutoTagConversationUseCase', () => {
  let engine: jest.Mocked<AIEnginePort>;
  let resolver: { resolve: jest.Mock };
  let query: { detail: jest.Mock };
  let tags: { listForAutoTagging: jest.Mock; autoTagState: jest.Mock; addBotTags: jest.Mock };
  let useCase: AutoTagConversationUseCase;

  beforeEach(() => {
    engine = { decide: jest.fn().mockResolvedValue({ type: 'MESSAGE', content: '{"tags":["Crédito"]}' }) };
    resolver = { resolve: jest.fn().mockResolvedValue(engine) };
    query = {
      detail: jest
        .fn()
        .mockResolvedValue(detail([message('m1', true, minutesAgo(15)), message('m2', false, minutesAgo(14))])),
    };
    tags = {
      listForAutoTagging: jest.fn().mockResolvedValue([CREDITO, VIP, RECLAMO]),
      autoTagState: jest.fn().mockResolvedValue({ autoTaggedAt: null, dismissedTagIds: [] }),
      addBotTags: jest.fn().mockResolvedValue(undefined),
    };
    useCase = new AutoTagConversationUseCase(
      resolver as unknown as AiEngineResolver,
      query as unknown as PortalConversationQueryPort,
      tags as unknown as ConversationTagRepositoryPort,
    );
  });

  const run = () => useCase.execute({ tenantId: 'tenant_1', conversationId: 'conv_1' });

  it('adds the tags the engine chose, as the bot, up to the last customer message it read', async () => {
    await expect(run()).resolves.toBe('TAGGED');

    // Not the end of the AI call: a message that arrives meanwhile must still be classified later.
    expect(tags.addBotTags).toHaveBeenCalledWith('conv_1', ['t_credito'], minutesAgo(15));
  });

  it('classifies again on demand (existing conversations) even with nothing new from the customer', async () => {
    tags.autoTagState.mockResolvedValue({ autoTaggedAt: minutesAgo(5), dismissedTagIds: [] });

    await expect(useCase.execute({ tenantId: 'tenant_1', conversationId: 'conv_1', force: true })).resolves.toBe(
      'TAGGED',
    );
    expect(engine.decide).toHaveBeenCalled();
  });

  it('asks the company engine with every tag and its description, and no tools', async () => {
    await run();

    expect(resolver.resolve).toHaveBeenCalledWith('tenant_1');
    const request = engine.decide.mock.calls[0]?.[0];
    expect(request?.availableTools).toEqual([]);
    expect(request?.systemPrompt).toContain(AUTO_TAG_PROMPT_HEADER);
    expect(request?.systemPrompt).toContain('- Crédito: Pregunta por cuotas');
    expect(request?.systemPrompt).toContain('- VIP: Compra seguido');
    expect(request?.systemPrompt).toContain(AUTO_TAG_PROMPT_FOOTER);
  });

  it('does nothing when no tag has a description', async () => {
    tags.listForAutoTagging.mockResolvedValue([]);

    await expect(run()).resolves.toBe('NO_TAGS');
    expect(resolver.resolve).not.toHaveBeenCalled();
    expect(tags.addBotTags).not.toHaveBeenCalled();
  });

  it('does nothing for a conversation of another company or one that is gone', async () => {
    query.detail.mockResolvedValue(null);

    await expect(run()).resolves.toBe('NOT_FOUND');
    expect(engine.decide).not.toHaveBeenCalled();
  });

  it('does not classify again when the customer wrote nothing since the last time', async () => {
    tags.autoTagState.mockResolvedValue({ autoTaggedAt: minutesAgo(5), dismissedTagIds: [] });

    await expect(run()).resolves.toBe('NOTHING_NEW');
    expect(engine.decide).not.toHaveBeenCalled();
  });

  it('does not classify a conversation where the customer never wrote', async () => {
    query.detail.mockResolvedValue(detail([message('m1', false, minutesAgo(15))]));

    await expect(run()).resolves.toBe('NOTHING_NEW');
    expect(engine.decide).not.toHaveBeenCalled();
  });

  it('classifies again when the customer wrote after the last time', async () => {
    tags.autoTagState.mockResolvedValue({ autoTaggedAt: minutesAgo(20), dismissedTagIds: [] });

    await expect(run()).resolves.toBe('TAGGED');
    expect(engine.decide).toHaveBeenCalled();
  });

  it('never puts back a tag a person took off, nor repeats one it already carries', async () => {
    engine.decide.mockResolvedValue({ type: 'MESSAGE', content: '{"tags":["Crédito","VIP","Reclamo"]}' });
    query.detail.mockResolvedValue(detail([message('m1', true, minutesAgo(15))], [{ ...VIP, byBot: false }]));
    tags.autoTagState.mockResolvedValue({ autoTaggedAt: null, dismissedTagIds: ['t_reclamo'] });

    await expect(run()).resolves.toBe('TAGGED');
    expect(tags.addBotTags).toHaveBeenCalledWith('conv_1', ['t_credito'], minutesAgo(15));
  });

  it('still records the classification when nothing applies', async () => {
    engine.decide.mockResolvedValue({ type: 'MESSAGE', content: '{"tags":[]}' });

    await expect(run()).resolves.toBe('TAGGED');
    expect(tags.addBotTags).toHaveBeenCalledWith('conv_1', [], minutesAgo(15));
  });

  it('lets an engine failure through for the queue to retry', async () => {
    engine.decide.mockRejectedValue(new AIEngineError('rate limited', true));

    await expect(run()).rejects.toBeInstanceOf(AIEngineError);
    expect(tags.addBotTags).not.toHaveBeenCalled();
  });
});
