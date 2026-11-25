import { describeMessage, replyWindow } from './conversation';

const NOW = new Date('2026-11-21T12:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

describe('replyWindow', () => {
  it('counts the hours left while there is plenty of time', () => {
    expect(replyWindow(later(21 * 60 + 20), NOW)).toEqual({ open: true, unit: 'hours', left: 21, urgent: false });
  });

  it('counts minutes and flags it when less than an hour is left', () => {
    expect(replyWindow(later(40), NOW)).toEqual({ open: true, unit: 'minutes', left: 40, urgent: true });
  });

  it('is closed right at the end of the window', () => {
    expect(replyWindow(NOW, NOW).open).toBe(false);
  });

  it('is closed when the customer never wrote', () => {
    expect(replyWindow(null, NOW)).toEqual({ open: false });
  });
});

describe('describeMessage', () => {
  it('keeps the text, or says what a message carries with its caption, file name or title', () => {
    expect(describeMessage({ type: 'TEXT', text: 'Hola' })).toEqual({ text: 'Hola', media: null });
    expect(describeMessage({ type: 'IMAGE', caption: 'Mi pedido' })).toEqual({ text: 'Mi pedido', media: 'IMAGE' });
    expect(describeMessage({ type: 'DOCUMENT', label: 'factura.pdf' })).toEqual({
      text: 'factura.pdf',
      media: 'DOCUMENT',
    });
    expect(describeMessage({ type: 'INTERACTIVE', title: 'Sí' })).toEqual({ text: 'Sí', media: 'OPTION' });
    expect(describeMessage({ type: 'STICKER' })).toEqual({ text: '', media: 'UNSUPPORTED' });
    expect(describeMessage({ type: 'TEMPLATE', text: 'Hola Ana' })).toEqual({ text: 'Hola Ana', media: 'TEMPLATE' });
  });
});
