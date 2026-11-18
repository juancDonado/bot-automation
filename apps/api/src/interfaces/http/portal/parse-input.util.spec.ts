import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { parseInput } from './parse-input.util';

describe('parseInput', () => {
  const schema = z.object({ email: z.string().email() });

  it('returns the parsed value when it matches the schema', () => {
    expect(parseInput(schema, { email: 'a@b.co', extra: 1 })).toEqual({ email: 'a@b.co' });
  });

  it('throws BadRequestException naming the invalid field', () => {
    expect(() => parseInput(schema, { email: 'nope' })).toThrow(BadRequestException);
    try {
      parseInput(schema, { email: 'nope' });
    } catch (error) {
      expect(JSON.stringify((error as BadRequestException).getResponse())).toContain('email');
    }
  });
});
