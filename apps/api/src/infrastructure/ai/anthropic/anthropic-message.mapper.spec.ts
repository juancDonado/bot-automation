import type { ContentBlock } from '@anthropic-ai/sdk/resources/messages/messages';
import { fromAnthropicMessage, toAnthropicMessages, toAnthropicTools } from './anthropic-message.mapper';

const text = (value: string): ContentBlock => ({ type: 'text', text: value, citations: null });

describe('toAnthropicMessages', () => {
  it('sends tool results as text, never as a tool_result without its tool_use', () => {
    const messages = toAnthropicMessages([
      { role: 'USER', content: 'hola' },
      { role: 'ASSISTANT', content: 'consulto el stock' },
      { role: 'TOOL', content: '{"stock":3}', toolCallId: 'c1' },
      { role: 'USER', content: '¿y?' },
    ]);

    expect(messages.map((message) => message.role)).toEqual(['user', 'assistant', 'user', 'user']);
    expect(JSON.stringify(messages)).not.toContain('tool_result');
    expect(messages[2]).toEqual({ role: 'user', content: 'Resultado de la herramienta: {"stock":3}' });
  });

  it('starts with the customer: leading bot turns are dropped', () => {
    const messages = toAnthropicMessages([
      { role: 'ASSISTANT', content: '¡Hola! ¿En qué te ayudo?' },
      { role: 'USER', content: 'precio del plan pro' },
    ]);

    expect(messages).toEqual([{ role: 'user', content: 'precio del plan pro' }]);
  });

  it('turns a system note into user text', () => {
    expect(toAnthropicMessages([{ role: 'SYSTEM', content: 'Derivada a humano' }])).toEqual([
      { role: 'user', content: 'Nota del sistema: Derivada a humano' },
    ]);
  });
});

describe('toAnthropicTools', () => {
  it('maps the parameters schema to input_schema', () => {
    const schema = { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] };

    expect(
      toAnthropicTools([{ name: 'registrar_lead', description: 'Registra un lead', parametersSchema: schema }]),
    ).toEqual([{ name: 'registrar_lead', description: 'Registra un lead', input_schema: schema }]);
  });

  it('sends no tools when there are none', () => {
    expect(toAnthropicTools([])).toBeUndefined();
  });
});

describe('fromAnthropicMessage', () => {
  it('turns tool_use blocks into a tool call decision', () => {
    const decision = fromAnthropicMessage({
      stop_reason: 'tool_use',
      content: [
        text('Lo registro.'),
        { type: 'tool_use', id: 'tu_1', name: 'registrar_lead', input: { name: 'Ana' }, caller: { type: 'direct' } },
      ],
    });

    expect(decision).toEqual({
      type: 'TOOL_CALL',
      toolCalls: [{ id: 'tu_1', name: 'registrar_lead', arguments: { name: 'Ana' } }],
    });
  });

  it('joins the text blocks into the reply', () => {
    expect(fromAnthropicMessage({ stop_reason: 'end_turn', content: [text('Hola, '), text('Ana.')] })).toEqual({
      type: 'MESSAGE',
      content: 'Hola, Ana.',
    });
  });

  it('does not answer when the model refuses', () => {
    expect(fromAnthropicMessage({ stop_reason: 'refusal', content: [text('No puedo con eso.')] })).toMatchObject({
      type: 'NO_ACTION',
    });
  });

  it('does not answer an empty reply', () => {
    expect(fromAnthropicMessage({ stop_reason: 'end_turn', content: [] })).toMatchObject({ type: 'NO_ACTION' });
  });
});

describe('history shapes the Messages API rejects', () => {
  it('ends with the customer: trailing bot turns are dropped (a retried message older than the last reply)', () => {
    const messages = toAnthropicMessages([
      { role: 'USER', content: 'B' },
      { role: 'USER', content: 'C' },
      { role: 'ASSISTANT', content: 'respuesta a C' },
    ]);

    expect(messages.at(-1)).toEqual({ role: 'user', content: 'C' });
  });

  it('never sends an empty turn', () => {
    expect(toAnthropicMessages([{ role: 'USER', content: '  ' }])).toEqual([
      { role: 'user', content: '(mensaje sin texto)' },
    ]);
  });
});

describe('a reply cut off by max_tokens', () => {
  it('runs no tool and sends nothing', () => {
    const decision = fromAnthropicMessage({
      stop_reason: 'max_tokens',
      content: [
        text('Registro tu'),
        { type: 'tool_use', id: 'tu_1', name: 'registrar_lead', input: {}, caller: { type: 'direct' } },
      ],
    });

    expect(decision).toMatchObject({ type: 'NO_ACTION' });
  });
});
