import { renderTemplate, templateVariables } from './message-template';

describe('templateVariables', () => {
  it('lists numbered variables in order of appearance, once each', () => {
    expect(templateVariables('Hola {{1}}, tu pedido {{2}} sigue en camino, {{1}}')).toEqual(['1', '2']);
  });

  it('lists named variables', () => {
    expect(templateVariables('Hola {{nombre}}, tu cita es el {{ fecha }}')).toEqual(['nombre', 'fecha']);
  });

  it('finds none in a fixed text', () => {
    expect(templateVariables('Gracias por escribirnos')).toEqual([]);
  });
});

describe('renderTemplate', () => {
  it('joins header, body and footer with the values in place', () => {
    expect(
      renderTemplate(
        { header: 'Aviso', body: 'Hola {{1}}, tu pedido {{2}}', footer: 'Tienda X' },
        { 1: 'Ana', 2: 'A-12' },
      ),
    ).toBe('Aviso\n\nHola Ana, tu pedido A-12\n\nTienda X');
  });

  it('skips the parts the template does not have', () => {
    expect(renderTemplate({ header: 'Aviso', body: 'Hola {{1}}', footer: null }, { 1: 'Ana' })).toBe(
      'Aviso\n\nHola Ana',
    );
  });

  it('fills named variables, tolerating spaces inside the braces', () => {
    expect(renderTemplate({ header: null, body: 'Hola {{ nombre }}', footer: null }, { nombre: 'Ana' })).toBe(
      'Hola Ana',
    );
  });

  it('leaves a variable without value as written', () => {
    expect(renderTemplate({ header: null, body: 'Hola {{1}}', footer: null }, {})).toBe('Hola {{1}}');
  });
});
