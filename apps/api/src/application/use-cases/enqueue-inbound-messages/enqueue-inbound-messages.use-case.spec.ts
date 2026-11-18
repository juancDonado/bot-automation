import type { InboundMessageQueuePort, NormalizedMessage } from '../../../domain';
import { ChannelType, MessageDirection } from '../../../domain';
import { EnqueueInboundMessagesUseCase } from './enqueue-inbound-messages.use-case';

function message(id: string): NormalizedMessage {
  return {
    id,
    tenantId: 'tenant_1',
    channel: ChannelType.WHATSAPP,
    externalConversationId: '5215500000000',
    externalMessageId: `wamid.${id}`,
    sender: { externalId: '5215500000000' },
    direction: MessageDirection.INBOUND,
    content: { type: 'TEXT', text: 'Hola' },
    timestamp: new Date('2026-01-01T00:00:00Z'),
  };
}

describe('EnqueueInboundMessagesUseCase', () => {
  let queue: jest.Mocked<InboundMessageQueuePort>;
  let useCase: EnqueueInboundMessagesUseCase;

  beforeEach(() => {
    queue = { enqueue: jest.fn().mockResolvedValue(undefined) };
    useCase = new EnqueueInboundMessagesUseCase(queue);
  });

  it('enqueues every normalized message', async () => {
    const messages = [message('m1'), message('m2')];

    await useCase.execute(messages);

    expect(queue.enqueue).toHaveBeenCalledTimes(2);
    expect(queue.enqueue).toHaveBeenNthCalledWith(1, messages[0]);
    expect(queue.enqueue).toHaveBeenNthCalledWith(2, messages[1]);
  });

  it('does nothing for a webhook without messages (e.g. status updates)', async () => {
    await useCase.execute([]);

    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it('propagates a queue failure so the webhook does not acknowledge lost messages', async () => {
    queue.enqueue.mockRejectedValueOnce(new Error('Redis down'));

    await expect(useCase.execute([message('m1')])).rejects.toThrow('Redis down');
  });
});
