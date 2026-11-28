import type {
  AIToolCall,
  AIToolExecutionContext,
  AIToolExecutionLogRepositoryPort,
  AIToolExecutionResult,
  AIToolHandlerPort,
  TenantToolSourcePort,
} from '../../../domain';
import { ChannelType } from '../../../domain';
import { AiToolHandlerRegistryService } from '../../services/ai-tool-handler-registry.service';
import { EnterPipelineOnLeadUseCase } from '../pipeline/pipeline.use-case';
import { pipelineRepositoryMock } from '../../../testing/pipeline-fixtures';
import { ExecuteAIToolCallUseCase } from './execute-ai-tool-call.use-case';

const CONTEXT: AIToolExecutionContext = {
  tenantId: 'tenant_1',
  conversationId: 'conv_1',
  channel: ChannelType.WHATSAPP,
  contact: { externalId: '5215500000000', displayName: 'Jane Doe' },
  inboundExternalMessageId: 'wamid.in1',
};
const NO_TENANT_TOOLS: TenantToolSourcePort = { toolsFor: () => Promise.resolve([]) };
const CALL: AIToolCall = { id: 'call_1', name: 'get_order_status', arguments: { orderId: 'ORD-1234' } };

function handler(execute: AIToolHandlerPort['execute']): AIToolHandlerPort {
  return {
    definition: { name: 'get_order_status', description: 'Looks up an order.', parametersSchema: {} },
    execute: jest.fn(execute),
  };
}

describe('ExecuteAIToolCallUseCase', () => {
  let executionLog: jest.Mocked<AIToolExecutionLogRepositoryPort>;
  let pipeline: ReturnType<typeof pipelineRepositoryMock>;

  beforeEach(() => {
    executionLog = { record: jest.fn().mockResolvedValue(undefined) };
    pipeline = pipelineRepositoryMock();
  });

  function useCaseWith(handlers: AIToolHandlerPort[]): ExecuteAIToolCallUseCase {
    return new ExecuteAIToolCallUseCase(
      new AiToolHandlerRegistryService(handlers, NO_TENANT_TOOLS),
      executionLog,
      new EnterPipelineOnLeadUseCase(pipeline),
    );
  }

  it('puts the conversation in the first open stage when a lead tool succeeds', async () => {
    await useCaseWith([leadTool(true, true)]).execute(CALL, CONTEXT);

    expect(pipeline.enterIfOutside).toHaveBeenCalledWith(
      'tenant_1',
      'conv_1',
      expect.objectContaining({ id: 'st_new' }),
    );
  });

  it('leaves the pipeline alone when the lead tool fails or the tool is not a lead', async () => {
    await useCaseWith([leadTool(false, true)]).execute(CALL, CONTEXT);
    await useCaseWith([leadTool(true)]).execute(CALL, CONTEXT);

    expect(pipeline.enterIfOutside).not.toHaveBeenCalled();
  });

  it('still answers the tool result when the pipeline cannot be written', async () => {
    pipeline.enterIfOutside.mockRejectedValue(new Error('db down'));

    const result = await useCaseWith([leadTool(true, true)]).execute(CALL, CONTEXT);

    expect(result.succeeded).toBe(true);
  });

  it('runs the registered handler and returns its result', async () => {
    const expected: AIToolExecutionResult = {
      toolCallId: 'call_1',
      toolName: 'get_order_status',
      succeeded: true,
      output: { found: true, status: 'SHIPPED' },
    };
    const getOrderStatus = handler(() => Promise.resolve(expected));

    const result = await useCaseWith([getOrderStatus]).execute(CALL, CONTEXT);

    expect(result).toBe(expected);
    expect(getOrderStatus.execute).toHaveBeenCalledWith(CALL, CONTEXT);
  });

  it('audits every call with tenant, conversation, arguments and result', async () => {
    const result = await useCaseWith([
      handler(() =>
        Promise.resolve({ toolCallId: 'call_1', toolName: 'get_order_status', succeeded: true, output: {} }),
      ),
    ]).execute(CALL, CONTEXT);

    expect(executionLog.record).toHaveBeenCalledWith({
      tenantId: 'tenant_1',
      conversationId: 'conv_1',
      toolCall: { name: 'get_order_status', arguments: { orderId: 'ORD-1234' } },
      result,
      countedAsLead: false,
    });
  });

  function leadTool(succeeded: boolean, countsAsLead?: boolean): AIToolHandlerPort {
    const tool = handler(() =>
      Promise.resolve({ toolCallId: 'call_1', toolName: 'get_order_status', succeeded, output: {} }),
    );
    return countsAsLead === undefined ? tool : { ...tool, countsAsLead };
  }

  it('marks the log as a lead when a lead tool succeeds', async () => {
    await useCaseWith([leadTool(true, true)]).execute(CALL, CONTEXT);

    expect(executionLog.record).toHaveBeenCalledWith(expect.objectContaining({ countedAsLead: true }));
  });

  it('does not count a failed run of a lead tool', async () => {
    await useCaseWith([leadTool(false, true)]).execute(CALL, CONTEXT);

    expect(executionLog.record).toHaveBeenCalledWith(expect.objectContaining({ countedAsLead: false }));
  });

  it('does not count a tool that does not declare countsAsLead', async () => {
    await useCaseWith([leadTool(true)]).execute(CALL, CONTEXT);

    expect(executionLog.record).toHaveBeenCalledWith(expect.objectContaining({ countedAsLead: false }));
  });

  it('does not count an unknown tool', async () => {
    await useCaseWith([]).execute(CALL, CONTEXT);

    expect(executionLog.record).toHaveBeenCalledWith(expect.objectContaining({ countedAsLead: false }));
  });

  it('returns a failed result (and still audits it) when no handler is registered for the tool', async () => {
    const result = await useCaseWith([]).execute(CALL, CONTEXT);

    expect(result).toEqual({
      toolCallId: 'call_1',
      toolName: 'get_order_status',
      succeeded: false,
      output: {},
      errorMessage: 'No handler registered for tool "get_order_status".',
    });
    expect(executionLog.record).toHaveBeenCalledWith(expect.objectContaining({ result }));
  });

  it('turns a handler exception into a failed result instead of breaking the AI loop', async () => {
    const result = await useCaseWith([handler(() => Promise.reject(new Error('DB timeout')))]).execute(CALL, CONTEXT);

    expect(result).toMatchObject({ toolCallId: 'call_1', succeeded: false, errorMessage: 'DB timeout' });
    expect(executionLog.record).toHaveBeenCalledWith(expect.objectContaining({ result }));
  });

  it('uses a generic message when the handler throws a non-Error value', async () => {
    const throwsString = handler(jest.fn().mockRejectedValue('boom'));

    const result = await useCaseWith([throwsString]).execute(CALL, CONTEXT);

    expect(result.errorMessage).toBe('Unknown tool execution error.');
  });
});
