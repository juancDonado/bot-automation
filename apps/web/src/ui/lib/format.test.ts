import { initials } from './format';

describe('initials', () => {
  it('takes the first letter of the first two words, uppercased', () => {
    expect(initials('laura gómez')).toBe('LG');
    expect(initials('Admin local de prueba')).toBe('AL');
  });

  it('uses the first two letters of a single word', () => {
    expect(initials('Juan')).toBe('JU');
  });

  it('falls back for empty names and phone numbers', () => {
    expect(initials('   ')).toBe('?');
    expect(initials('+52 199 3333')).toBe('#');
  });
});
