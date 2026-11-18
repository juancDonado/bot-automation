import type { HandOffToHumanUseCase } from '../../../application';
import type { AIToolCall, AIToolExecutionContext } from '../../../domain';
import { ChannelType, ConversationStatus } from '../../../domain';
import { EscalateToHumanTool } from './escalate-to-human.tool';

const CONTEXT: AIToolExecutionContext = {
  tenantId: 'tenant_1',
  conversationId: 'conv_1',
  channel: ChannelType.WHATSAPP,
  contact: { externalId: '5215500000000', displayName: 'Jane Doe' },
  inboundExternalMessageId: 'wamid.in1',
};

function call(args: Record<string, unknown>): AIToolCall {
  return { id: 'call_1', name: 'escalate_to_human', arguments: args };
}

describe('EscalateToHumanTool', () => {
  let handOff: { execute: jest.Mock };
  let tool: EscalateToHumanTool;

  beforeEach(() => {
    handOff = { execute: jest.fn() };
    tool = new EscalateToHumanTool(handOff as unknown as HandOffToHumanUseCase);
  });

  it('hands the conversation off with the trimmed reason and reports success', async () => {
    handOff.execute.mockResolvedValue({ outcome: 'HANDED_OFF' });

    const result = await tool.execute(call({ reason: '  wants a person  ' }), CONTEXT);

    expect(handOff.execute).toHaveBeenCalledWith('conv_1', 'wants a person');
    expect(result).toEqual({
      toolCallId: 'call_1',
      toolName: 'escalate_to_human',
      succeeded: true,
      output: { escalated: true, reason: 'wants a person' },
    });
  });

  it('reports success when a human already owns the conversation', async () => {
    handOff.execute.mockResolvedValue({ outcome: 'ALREADY_WITH_HUMAN' });

    const result = await tool.execute(call({ reason: 'x' }), CONTEXT);

    expect(result.succeeded).toBe(true);
  });

  it.each([[{}], [{ reason: '' }], [{ reason: '   ' }], [{ reason: 42 }]])(
    'fails without handing off when the reason is invalid (%j)',
    async (args) => {
      const result = await tool.execute(call(args), CONTEXT);

      expect(result.succeeded).toBe(false);
      expect(handOff.execute).not.toHaveBeenCalled();
    },
  );

  it('fails when the conversation does not exist', async () => {
    handOff.execute.mockResolvedValue({ outcome: 'NOT_FOUND' });

    const result = await tool.execute(call({ reason: 'x' }), CONTEXT);

    expect(result.succeeded).toBe(false);
    expect(result.errorMessage).toContain('conv_1');
  });

  it('returns (does not throw) a failed result when the status forbids the hand-off', async () => {
    handOff.execute.mockResolvedValue({ outcome: 'NOT_ALLOWED', status: ConversationStatus.ARCHIVED });

    const result = await tool.execute(call({ reason: 'x' }), CONTEXT);

    expect(result.succeeded).toBe(false);
    expect(result.errorMessage).toMatch(/ARCHIVED/);
  });
});
