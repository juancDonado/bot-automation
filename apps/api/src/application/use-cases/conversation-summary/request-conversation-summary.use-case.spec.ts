import type { ConversationSummaryRecord, ConversationSummaryRepositoryPort } from '../../../domain';
import { RequestConversationSummaryUseCase } from './request-conversation-summary.use-case';
import type { SummarizeConversationUseCase } from './summarize-conversation.use-case';

const NOW = new Date('2026-11-22T12:00:00Z');
const ANA = { userId: 'u_ana', name: 'Ana' };

function summaryAgo(seconds: number): ConversationSummaryRecord {
  return {
    tenantId: 'tenant_1',
    conversationId: 'conv_1',
    text: 'Quiere cambiar la talla.',
    trigger: 'HANDOFF',
    requestedByUserId: null,
    requestedByName: null,
    at: new Date(NOW.getTime() - seconds * 1000),
  };
}

describe('RequestConversationSummaryUseCase', () => {
  let execute: jest.Mock;
  let summaries: jest.Mocked<ConversationSummaryRepositoryPort>;
  let useCase: RequestConversationSummaryUseCase;

  beforeEach(() => {
    execute = jest.fn().mockResolvedValue(summaryAgo(0));
    summaries = { save: jest.fn(), latest: jest.fn().mockResolvedValue(null) };
    useCase = new RequestConversationSummaryUseCase(
      { execute } as unknown as SummarizeConversationUseCase,
      summaries,
      () => NOW,
    );
  });

  it('returns the summary made less than a minute ago without asking the engine again', async () => {
    const recent = summaryAgo(30);
    summaries.latest.mockResolvedValue(recent);

    await expect(useCase.execute('tenant_1', 'conv_1', ANA)).resolves.toBe(recent);
    expect(execute).not.toHaveBeenCalled();
  });

  it('asks for a new summary in the name of whoever pressed the button', async () => {
    summaries.latest.mockResolvedValue(summaryAgo(90));

    await useCase.execute('tenant_1', 'conv_1', ANA);

    expect(execute).toHaveBeenCalledWith({
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      trigger: 'MANUAL',
      actor: ANA,
    });
  });
});
