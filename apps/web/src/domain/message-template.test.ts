import { missingVariables, renderTemplate, type MessageTemplate } from './message-template';

const template = (overrides: Partial<MessageTemplate> = {}): MessageTemplate => ({
  name: 'retomar',
  language: 'es_CO',
  category: 'UTILITY',
  header: null,
  body: 'Hola {{1}}, tu pedido {{2}}',
  footer: null,
  buttons: [],
  variables: ['1', '2'],
  supported: true,
  ...overrides,
});

describe('renderTemplate', () => {
  it('joins header, body and footer with the values in place', () => {
    expect(renderTemplate(template({ header: 'Aviso', footer: 'Tienda X' }), { 1: 'Ana', 2: 'A-12' })).toBe(
      'Aviso\n\nHola Ana, tu pedido A-12\n\nTienda X',
    );
  });

  it('fills named variables, tolerating spaces inside the braces', () => {
    expect(renderTemplate(template({ body: 'Hola {{ nombre }}' }), { nombre: 'Ana' })).toBe('Hola Ana');
  });

  it('keeps a variable without value as written, so the preview shows what is missing', () => {
    expect(renderTemplate(template(), { 1: 'Ana', 2: '  ' })).toBe('Hola Ana, tu pedido {{2}}');
  });
});

describe('missingVariables', () => {
  it('lists the variables still empty, a blank one included', () => {
    expect(missingVariables(template(), { 1: 'Ana', 2: ' ' })).toEqual(['2']);
    expect(missingVariables(template(), { 1: 'Ana', 2: 'A-12' })).toEqual([]);
  });
});
