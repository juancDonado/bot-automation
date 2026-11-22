import { replyWindowLabel } from './conversation';

const NOW = new Date('2026-11-21T12:00:00Z');
const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

describe('replyWindowLabel', () => {
  it('counts the hours left while there is plenty of time', () => {
    expect(replyWindowLabel(later(21 * 60 + 20), NOW)).toEqual({ open: true, text: 'quedan 21 h', urgent: false });
  });

  it('counts minutes and flags it when less than an hour is left', () => {
    expect(replyWindowLabel(later(40), NOW)).toEqual({ open: true, text: 'quedan 40 min', urgent: true });
  });

  it('is closed right at the end of the window', () => {
    expect(replyWindowLabel(NOW, NOW).open).toBe(false);
  });

  it('is closed when the customer never wrote', () => {
    expect(replyWindowLabel(null, NOW)).toEqual({ open: false, text: 'Ventana cerrada', urgent: false });
  });
});
