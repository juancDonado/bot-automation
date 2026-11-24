import { matchQuickReplies, slashQuery, type QuickReply } from './quick-reply';

const reply = (title: string, body: string): QuickReply => ({ id: title, title, body, updatedAt: new Date() });

describe('quick replies', () => {
  const REPLIES = [
    reply('Horarios', 'Abrimos de 9 a 18.'),
    reply('Envíos', 'Enviamos a todo el país.'),
    reply('Pago', 'Aceptamos tarjeta.'),
  ];

  it('matches by title first, then by text, ignoring accents and case', () => {
    expect(matchQuickReplies(REPLIES, 'ENVIO').map((r) => r.title)).toEqual(['Envíos']);
    expect(matchQuickReplies(REPLIES, 'tarjeta').map((r) => r.title)).toEqual(['Pago']);
    expect(matchQuickReplies(REPLIES, 'a').map((r) => r.title)).toEqual(['Horarios', 'Pago', 'Envíos']);
    expect(matchQuickReplies(REPLIES, '  ')).toHaveLength(3);
  });

  it('reads the "/" shortcut only at the start of a one-line draft', () => {
    expect(slashQuery('/hor')).toBe('hor');
    expect(slashQuery('/')).toBe('');
    expect(slashQuery('hola /hor')).toBeNull();
    expect(slashQuery('/hor\nmás')).toBeNull();
  });
});
