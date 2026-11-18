import { parseTextToolCall } from './text-tool-call.util';

const TOOLS = new Set(['get_order_status', 'registrar_lead']);

describe('parseTextToolCall', () => {
  it.each([
    ['plain text', 'Tu pedido está en camino.'],
    ['text that mentions JSON', 'Te envío esto: {"a": 1} y listo'],
    ['a JSON object without a name', '{"orderId": "ORD-1"}'],
    ['malformed JSON', '{"name": "get_order_status", '],
    ['non-object parameters', '{"name": "get_order_status", "parameters": "ORD-1"}'],
  ])('treats %s as a normal message', (_case, content) => {
    expect(parseTextToolCall(content, TOOLS)).toBeNull();
  });

  it('detects a known tool written as text (Ollama "parameters" style)', () => {
    expect(parseTextToolCall('{"name": "get_order_status", "parameters": {"orderId": "ORD-1234"}}', TOOLS)).toEqual({
      kind: 'known',
      name: 'get_order_status',
      arguments: { orderId: 'ORD-1234' },
    });
  });

  it('accepts the "arguments" key, surrounding whitespace and a ```json fence', () => {
    const content = '\n```json\n{"name": "registrar_lead", "arguments": {"name": "Ana", "interest": "pro"}}\n```\n';

    expect(parseTextToolCall(content, TOOLS)).toEqual({
      kind: 'known',
      name: 'registrar_lead',
      arguments: { name: 'Ana', interest: 'pro' },
    });
  });

  it('flags a call to a tool the tenant does not have', () => {
    expect(parseTextToolCall('{"name": "get_information", "parameters": {"message": "¿horario?"}}', TOOLS)).toEqual({
      kind: 'unknown',
      name: 'get_information',
    });
  });

  it('detects a fake call followed by the model explaining itself (seen with qwen2.5-coder)', () => {
    const content =
      '{"name": "get_tool_not_used", "parameters": {}} \n\n(Note: There is no function in the given tools ' +
      'that directly answers the question. The answer would be "Sí, hay un 5% de descuento"...)';

    expect(parseTextToolCall(content, TOOLS)).toEqual({ kind: 'unknown', name: 'get_tool_not_used' });
  });

  it('handles braces and quotes inside string values', () => {
    const content = '{"name": "registrar_lead", "parameters": {"name": "Ana", "notes": "dijo \\"{hola}\\""}} gracias';

    expect(parseTextToolCall(content, TOOLS)).toEqual({
      kind: 'known',
      name: 'registrar_lead',
      arguments: { name: 'Ana', notes: 'dijo "{hola}"' },
    });
  });

  it('keeps a normal message that only starts with a brace', () => {
    expect(parseTextToolCall('{envío gratis} desde $150', TOOLS)).toBeNull();
  });

  it('defaults to empty arguments when none are given', () => {
    expect(parseTextToolCall('{"name": "get_order_status"}', TOOLS)).toEqual({
      kind: 'known',
      name: 'get_order_status',
      arguments: {},
    });
  });
});
