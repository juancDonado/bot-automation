import type { Queue } from 'bullmq';
import type { NormalizedMessage } from '../../domain';
import { ChannelType, MessageDirection } from '../../domain';
import { BullMqInboundMessageQueue, inboundMessageJobId } from './bullmq-inbound-message-queue.adapter';
import { PROCESS_INBOUND_MESSAGE_JOB } from './queue-names.constant';

function message(overrides: Partial<NormalizedMessage> = {}): NormalizedMessage {
  return {
    id: 'uuid-delivery-1',
    tenantId: 'tenant_1',
    channel: ChannelType.WHATSAPP,
    externalConversationId: '5215500000000',
    externalMessageId: 'wamid.ABC:123',
    sender: { externalId: '5215500000000' },
    direction: MessageDirection.INBOUND,
    content: { type: 'TEXT', text: 'Hola' },
    timestamp: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

describe('inboundMessageJobId', () => {
  it('is the same for every delivery of the same channel message, whatever its NormalizedMessage.id', () => {
    expect(inboundMessageJobId(message({ id: 'uuid-delivery-1' }))).toBe(
      inboundMessageJobId(message({ id: 'uuid-delivery-2' })),
    );
  });

  it.each<[string, Partial<NormalizedMessage>]>([
    ['tenant', { tenantId: 'tenant_2' }],
    ['channel', { channel: ChannelType.INSTAGRAM }],
    ['external message id', { externalMessageId: 'wamid.OTHER' }],
  ])('changes when the %s changes', (_field, overrides) => {
    expect(inboundMessageJobId(message(overrides))).not.toBe(inboundMessageJobId(message()));
  });

  it('never contains ":" (BullMQ rejects it in custom ids)', () => {
    expect(inboundMessageJobId(message())).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('BullMqInboundMessageQueue', () => {
  let queue: jest.Mocked<Pick<Queue<NormalizedMessage>, 'add'>>;

  beforeEach(() => {
    queue = { add: jest.fn().mockResolvedValue(undefined) };
  });

  it('adds the job under the deterministic id and keeps finished jobs long enough to deduplicate', async () => {
    const inbound = message();

    await new BullMqInboundMessageQueue(queue).enqueue(inbound);

    expect(queue.add).toHaveBeenCalledWith(
      PROCESS_INBOUND_MESSAGE_JOB,
      inbound,
      expect.objectContaining({
        jobId: inboundMessageJobId(inbound),
        removeOnComplete: { age: 86_400 },
        attempts: 5,
        backoff: { type: 'exponential', delay: 10_000 },
      }),
    );
  });
});
