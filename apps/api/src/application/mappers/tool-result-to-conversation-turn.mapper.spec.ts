import { toolResultsToTurns } from './tool-result-to-conversation-turn.mapper';

describe('toolResultsToTurns', () => {
  it('gives the AI one TOOL turn per result, tied to its call, with the output or the error', () => {
    const turns = toolResultsToTurns([
      {
        toolCallId: 'call_1',
        toolName: 'get_order_status',
        succeeded: true,
        output: { found: true, status: 'SHIPPED' },
      },
      {
        toolCallId: 'call_2',
        toolName: 'buscar_productos',
        succeeded: false,
        output: {},
        errorMessage: 'Timeout',
      },
    ]);

    expect(turns).toHaveLength(2);
    expect(turns[0]).toMatchObject({ role: 'TOOL', toolCallId: 'call_1' });
    expect(JSON.parse(turns[0]?.content ?? '')).toEqual({
      toolName: 'get_order_status',
      succeeded: true,
      output: { found: true, status: 'SHIPPED' },
    });
    expect(JSON.parse(turns[1]?.content ?? '')).toMatchObject({ succeeded: false, errorMessage: 'Timeout' });
  });
});
