import { toPlainChatText, toWhatsAppText } from './chat-text-format.util';

describe('toWhatsAppText', () => {
  it.each([
    ['bold', 'Tu pedido **ORD-1001** está en camino', 'Tu pedido *ORD-1001* está en camino'],
    ['underscore bold', 'Es __importante__', 'Es *importante*'],
    ['strikethrough', 'Antes ~~$100~~ ahora $80', 'Antes ~$100~ ahora $80'],
    ['a heading', '# Envíos\nLlegan en 3 días', '*Envíos*\nLlegan en 3 días'],
    ['a deeper heading', '### Horarios', '*Horarios*'],
    ['a link', 'Mirá [el catálogo](https://acme.co/cat)', 'Mirá el catálogo (https://acme.co/cat)'],
  ])('turns Markdown %s into WhatsApp format', (_case, markdown, whatsapp) => {
    expect(toWhatsAppText(markdown)).toBe(whatsapp);
  });

  it('leaves text already in WhatsApp format as is', () => {
    expect(toWhatsAppText('Hola *Ana*, _gracias_ por escribir. - punto 1\n- punto 2')).toBe(
      'Hola *Ana*, _gracias_ por escribir. - punto 1\n- punto 2',
    );
  });

  it.each([
    [
      'a URL with underscores',
      'Seguilo en https://acme.co/a__b__c y https://x.co/_promo_',
      'Seguilo en https://acme.co/a__b__c y https://x.co/_promo_',
    ],
    ['a link whose URL has asterisks', '[Pagá](https://pay.co/?x=**1**)', 'Pagá (https://pay.co/?x=**1**)'],
    ['a code span', 'Usá `__init__` y **listo**', 'Usá `__init__` y *listo*'],
    ['a heading in bold', '## **Envíos**', '*Envíos*'],
    ['bold italics', '***muy importante***', '*muy importante*'],
  ])('keeps %s right', (_case, markdown, whatsapp) => {
    expect(toWhatsAppText(markdown)).toBe(whatsapp);
  });

  it('leaves bold across lines as it is', () => {
    expect(toWhatsAppText('**Horario:\nLun-Vie**')).toBe('**Horario:\nLun-Vie**');
  });

  it('does not touch asterisks that are not paired', () => {
    expect(toWhatsAppText('2 ** 3 = 8')).toBe('2 ** 3 = 8');
  });
});

describe('toPlainChatText', () => {
  it('drops every formatting mark for channels without formatting', () => {
    expect(
      toPlainChatText('# Envíos\nTu pedido **ORD-1001** llega ~~mañana~~ hoy, *Ana*. [Seguilo](https://x.co)'),
    ).toBe('Envíos\nTu pedido ORD-1001 llega mañana hoy, Ana. Seguilo (https://x.co)');
  });

  it('keeps multiplications and URLs intact', () => {
    expect(toPlainChatText('Calculá 2*3*4 = 24, mirá https://x.co/_promo_ y a__b__c')).toBe(
      'Calculá 2*3*4 = 24, mirá https://x.co/_promo_ y a__b__c',
    );
  });

  it('keeps underscores inside words', () => {
    expect(toPlainChatText('Usá el código mi_tienda_2026')).toBe('Usá el código mi_tienda_2026');
  });
});
