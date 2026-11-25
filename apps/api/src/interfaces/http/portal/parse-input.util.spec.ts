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

  describe('field error codes', () => {
    const form = z.object({
      email: z.string().email().optional(),
      name: z.string().min(1).optional(),
      password: z.string().min(8).max(20).optional(),
      age: z.number().int().min(18).optional(),
      site: z.string().url().optional(),
      kind: z.enum(['A', 'B']).optional(),
      title: z.string(),
    });
    const issueOf = (value: Record<string, unknown>) => {
      try {
        parseInput(form, { title: 'x', ...value });
      } catch (error) {
        return ((error as BadRequestException).getResponse() as { errors: unknown[] }).errors[0];
      }
      throw new Error('expected parseInput to fail');
    };

    it('answers INVALID_INPUT with one coded issue per field', () => {
      expect.assertions(1);
      try {
        parseInput(form, {});
      } catch (error) {
        expect((error as BadRequestException).getResponse()).toEqual({
          code: 'INVALID_INPUT',
          message: 'Invalid input.',
          errors: [{ field: 'title', code: 'REQUIRED', message: expect.any(String) }],
        });
      }
    });

    it.each([
      [{ email: 'nope' }, { field: 'email', code: 'INVALID_EMAIL' }],
      [{ name: '' }, { field: 'name', code: 'REQUIRED' }],
      [{ password: 'ab' }, { field: 'password', code: 'TOO_SHORT', params: { minimum: 8 } }],
      [{ password: 'a'.repeat(21) }, { field: 'password', code: 'TOO_LONG', params: { maximum: 20 } }],
      [{ age: 3 }, { field: 'age', code: 'TOO_SMALL', params: { minimum: 18 } }],
      [{ site: 'x' }, { field: 'site', code: 'INVALID_URL' }],
      [{ kind: 'C' }, { field: 'kind', code: 'INVALID' }],
    ])('codes %p', (value, expected) => {
      expect(issueOf(value)).toMatchObject(expected);
    });
  });
});
