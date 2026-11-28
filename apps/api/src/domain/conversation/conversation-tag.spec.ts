import { cleanTagInput, MAX_TAGS_PER_TENANT, TAG_AI_DESCRIPTION_MAX, TAG_NAME_MAX } from './conversation-tag';

describe('cleanTagInput', () => {
  it('trims the name and collapses its spaces', () => {
    expect(cleanTagInput({ name: '  Cliente   VIP ', color: 'purple' })).toEqual({
      name: 'Cliente VIP',
      color: 'purple',
    });
  });

  function codeOf(run: () => unknown): unknown {
    try {
      run();
    } catch (error) {
      return (error as { code?: unknown }).code;
    }
    return null;
  }

  it.each([
    ['a blank name', { name: '   ', color: 'blue' }],
    ['a name too long', { name: 'x'.repeat(TAG_NAME_MAX + 1), color: 'blue' }],
    ['a color outside the palette', { name: 'Venta', color: '#ff0000' }],
  ])('refuses %s', (_label, input) => {
    expect(codeOf(() => cleanTagInput(input))).toBe('INVALID_INPUT');
  });

  it('trims the description for the bot', () => {
    expect(
      cleanTagInput({ name: 'Crédito', color: 'blue', aiDescription: '  Pregunta por cuotas  ' }).aiDescription,
    ).toBe('Pregunta por cuotas');
  });

  it('a blank description means the bot does not use the tag', () => {
    expect(cleanTagInput({ name: 'Crédito', color: 'blue', aiDescription: '   ' }).aiDescription).toBeNull();
  });

  it('leaves the description out when it was not sent (no change)', () => {
    expect(cleanTagInput({ name: 'Crédito', color: 'blue' })).not.toHaveProperty('aiDescription');
  });

  it('refuses a description too long', () => {
    expect(
      codeOf(() =>
        cleanTagInput({ name: 'Crédito', color: 'blue', aiDescription: 'x'.repeat(TAG_AI_DESCRIPTION_MAX + 1) }),
      ),
    ).toBe('INVALID_INPUT');
    expect(TAG_AI_DESCRIPTION_MAX).toBe(200);
  });

  it('allows a sensible number of tags per company', () => {
    expect(MAX_TAGS_PER_TENANT).toBe(30);
  });
});
