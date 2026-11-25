import { UnrecoverableError, type Job } from 'bullmq';
import {
  ConversationNotFoundError,
  NothingToSummarizeError,
  type SummarizeConversationUseCase,
  SummaryFailedError,
} from '../../application';
import type { ConversationRepositoryPort, HandoffNotifierPort } from '../../domain';
import { ChannelType, Conversation, ConversationStatus } from '../../domain';
import { SummaryProcessor } from './summary.processor';

const JOB = { data: { tenantId: 'tenant_1', conversationId: 'conv_1' } } as Job<{
  tenantId: string;
  conversationId: string;
}>;
const CONTACT = { externalId: '52199', displayName: 'Laura' };

describe('SummaryProcessor', () => {
  let execute: jest.Mock;
  let notifier: jest.Mocked<HandoffNotifierPort>;
  let conversations: { findById: jest.Mock };
  let processor: SummaryProcessor;

  beforeEach(() => {
    execute = jest.fn().mockResolvedValue({ text: 'Quiere cambiar la talla.' });
    notifier = { notify: jest.fn().mockResolvedValue(undefined) };
    conversations = {
      findById: jest.fn().mockResolvedValue(
        Conversation.create({
          id: 'conv_1',
          tenantId: 'tenant_1',
          channel: ChannelType.WHATSAPP,
          externalConversationId: '52199',
          contact: CONTACT,
          status: ConversationStatus.WAITING_HUMAN,
          lastMessageAt: new Date('2026-11-22T10:00:00Z'),
        }),
      ),
    };
    processor = new SummaryProcessor(
      { execute } as unknown as SummarizeConversationUseCase,
      notifier,
      conversations as unknown as ConversationRepositoryPort,
    );
  });

  it('summarizes the handed-off conversation and tells the business', async () => {
    await processor.process(JOB);

    expect(execute).toHaveBeenCalledWith({ tenantId: 'tenant_1', conversationId: 'conv_1', trigger: 'HANDOFF' });
    expect(notifier.notify).toHaveBeenCalledWith({
      type: 'conversation.summarized',
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      channel: ChannelType.WHATSAPP,
      contact: CONTACT,
      summary: 'Quiere cambiar la talla.',
    });
  });

  it('does not retry an engine failure that cannot succeed', async () => {
    execute.mockRejectedValue(new SummaryFailedError('AI_ENGINE_MISCONFIGURED', false));

    await expect(processor.process(JOB)).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it('retries an engine failure that may pass', async () => {
    execute.mockRejectedValue(new SummaryFailedError('AI_ENGINE_UNAVAILABLE', true));

    await expect(processor.process(JOB)).rejects.toBeInstanceOf(SummaryFailedError);
  });

  it('ends quietly when there is nothing to summarize', async () => {
    execute.mockRejectedValue(new NothingToSummarizeError());

    await expect(processor.process(JOB)).resolves.toBeUndefined();
    expect(notifier.notify).not.toHaveBeenCalled();
  });

  it('ends quietly when the conversation no longer exists', async () => {
    execute.mockRejectedValue(new ConversationNotFoundError('tenant_1', 'conv_1'));

    await expect(processor.process(JOB)).resolves.toBeUndefined();
  });
});
