import { maskSecret } from './channel.read-model';

describe('maskSecret', () => {
  it('shows only the last 4 characters', () => {
    expect(maskSecret('abcd1234efgh')).toBe('••••efgh');
  });

  it('shows nothing of a secret shorter than 8 characters', () => {
    expect(maskSecret('short')).toBe('••••');
  });
});
