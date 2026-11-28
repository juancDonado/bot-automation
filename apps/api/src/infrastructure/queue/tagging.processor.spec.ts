import { UnrecoverableError, type Job } from 'bullmq';
import type { AutoTagConversationUseCase } from '../../application';
import { AIEngineError, type TaggingJob } from '../../domain';
import { TaggingProcessor } from './tagging.processor';

const JOB = { data: { tenantId: 'tenant_1', conversationId: 'conv_1' } } as Job<TaggingJob>;

describe('TaggingProcessor', () => {
  let execute: jest.Mock;
  let processor: TaggingProcessor;

  beforeEach(() => {
    execute = jest.fn().mockResolvedValue('TAGGED');
    processor = new TaggingProcessor({ execute } as unknown as AutoTagConversationUseCase);
  });

  it('classifies the conversation of the job', async () => {
    await processor.process(JOB);

    expect(execute).toHaveBeenCalledWith({ tenantId: 'tenant_1', conversationId: 'conv_1', force: false });
  });

  it('classifies again a conversation queued on demand', async () => {
    await processor.process({
      data: { tenantId: 'tenant_1', conversationId: 'conv_1', force: true },
    } as Job<TaggingJob>);

    expect(execute).toHaveBeenCalledWith({ tenantId: 'tenant_1', conversationId: 'conv_1', force: true });
  });

  it.each(['NO_TAGS', 'NOTHING_NEW', 'NOT_FOUND'])('finishes quietly when the outcome is %s', async (outcome) => {
    execute.mockResolvedValue(outcome);

    await expect(processor.process(JOB)).resolves.toBeUndefined();
  });

  it('lets a passing engine failure through so the job is retried', async () => {
    execute.mockRejectedValue(new AIEngineError('rate limited', true));

    await expect(processor.process(JOB)).rejects.toBeInstanceOf(AIEngineError);
  });

  it('does not retry an engine failure that will not pass', async () => {
    execute.mockRejectedValue(new AIEngineError('bad api key', false));

    await expect(processor.process(JOB)).rejects.toBeInstanceOf(UnrecoverableError);
  });
});
