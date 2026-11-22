import { BullMqSummaryQueue } from './bullmq-summary-queue.adapter';
import { SUMMARIZE_CONVERSATION_JOB } from './queue-names.constant';

describe('BullMqSummaryQueue', () => {
  it('queues the summary with two attempts and an id without ":"', async () => {
    const queue = { add: jest.fn().mockResolvedValue(undefined) };
    const adapter = new BullMqSummaryQueue(queue);

    await adapter.enqueue({ tenantId: 'tenant_1', conversationId: 'conv_1' });

    const [name, data, options] = queue.add.mock.calls[0] as [
      string,
      object,
      { attempts: number; jobId: string; delay: number },
    ];
    expect(name).toBe(SUMMARIZE_CONVERSATION_JOB);
    expect(data).toEqual({ tenantId: 'tenant_1', conversationId: 'conv_1' });
    expect(options.attempts).toBe(3);
    expect(options.delay).toBe(5_000);
    expect(options.jobId).toMatch(/^summary-conv_1-\d+$/);
  });
});
