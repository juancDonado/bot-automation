import { describe, expect, it } from 'vitest';
import { parseChatMarkup, parseInline } from './chat-markup';

const text = (value: string) => ({ type: 'text', text: value });

describe('parseInline', () => {
  it('reads Markdown and WhatsApp emphasis', () => {
    expect(parseInline('**Casa Nébula** abre _hoy_ ~~no~~')).toEqual([
      { type: 'strong', children: [text('Casa Nébula')] },
      text(' abre '),
      { type: 'em', children: [text('hoy')] },
      text(' '),
      { type: 'del', children: [text('no')] },
    ]);
    expect(parseInline('Envío *gratis* desde ~$50~')).toEqual([
      text('Envío '),
      { type: 'strong', children: [text('gratis')] },
      text(' desde '),
      { type: 'del', children: [text('$50')] },
    ]);
  });

  it('nests emphasis and keeps code as it is', () => {
    expect(parseInline('**Talla _M_** y `**no**`')).toEqual([
      { type: 'strong', children: [text('Talla '), { type: 'em', children: [text('M')] }] },
      text(' y '),
      { type: 'code', text: '**no**' },
    ]);
  });

  it('leaves markers inside words and loose ones alone', () => {
    expect(parseInline('mi_tienda_2026 cuesta 2*3*4 * algo')).toEqual([text('mi_tienda_2026 cuesta 2*3*4 * algo')]);
    expect(parseInline('**sin cerrar')).toEqual([text('**sin cerrar')]);
  });

  it('turns Markdown links and bare URLs into links, without trailing punctuation', () => {
    expect(parseInline('Mirá [el catálogo](https://tienda.co/cat) o https://tienda.co/envios.')).toEqual([
      text('Mirá '),
      { type: 'link', href: 'https://tienda.co/cat', children: [text('el catálogo')] },
      text(' o '),
      { type: 'link', href: 'https://tienda.co/envios', children: [text('https://tienda.co/envios')] },
      text('.'),
    ]);
  });

  it('never links anything but http(s)', () => {
    expect(parseInline('[clic](javascript:alert(1))')).toEqual([text('[clic](javascript:alert(1))')]);
  });
});

describe('parseChatMarkup', () => {
  it('splits paragraphs, keeping line breaks inside them', () => {
    expect(parseChatMarkup('Hola\nTe cuento\n\nGracias')).toEqual([
      { type: 'paragraph', lines: [[text('Hola')], [text('Te cuento')]] },
      { type: 'paragraph', lines: [[text('Gracias')]] },
    ]);
  });

  it('reads headings and bulleted and numbered lists', () => {
    expect(parseChatMarkup('## Envíos\n- Bogotá: 1 día\n* Resto: 3 días\n\n3. Pagás\n4) Enviamos')).toEqual([
      { type: 'heading', children: [text('Envíos')] },
      { type: 'list', ordered: false, start: 1, items: [[text('Bogotá: 1 día')], [text('Resto: 3 días')]] },
      { type: 'list', ordered: true, start: 3, items: [[text('Pagás')], [text('Enviamos')]] },
    ]);
  });

  it('does not take a bold line for a list item', () => {
    expect(parseChatMarkup('*Promo* de hoy')).toEqual([
      { type: 'paragraph', lines: [[{ type: 'strong', children: [text('Promo')] }, text(' de hoy')]] },
    ]);
  });
});
