import { BadRequestException } from '@nestjs/common';
import type { ZodIssue, ZodType, ZodTypeDef } from 'zod';
import type { ErrorParams } from '../../../domain';

/** One invalid field of a 400, coded so the portal can explain it in its language. */
export interface FieldIssue {
  readonly field: string;
  readonly code: string;
  readonly params?: ErrorParams;
  readonly message: string;
}

/** Validates `value` against `schema`; 400 `INVALID_INPUT` with one coded issue per invalid field. */
export function parseInput<T>(schema: ZodType<T, ZodTypeDef, unknown>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw invalidInput(result.error.issues.map(toFieldIssue));
  }
  return result.data;
}

/** The 400 every invalid input answers with, whether Zod or a use case found the problem. */
export function invalidInput(errors: readonly FieldIssue[]): BadRequestException {
  return new BadRequestException({ code: 'INVALID_INPUT', message: 'Invalid input.', errors });
}

function toFieldIssue(issue: ZodIssue): FieldIssue {
  const { code, params } = fieldCode(issue);
  const base = { field: issue.path.join('.'), code, message: issue.message };
  return params ? { ...base, params } : base;
}

function fieldCode(issue: ZodIssue): { code: string; params?: ErrorParams } {
  switch (issue.code) {
    case 'invalid_type':
      return { code: issue.received === 'undefined' || issue.received === 'null' ? 'REQUIRED' : 'INVALID' };
    case 'too_small':
      if (issue.type === 'string') {
        return Number(issue.minimum) <= 1
          ? { code: 'REQUIRED' }
          : { code: 'TOO_SHORT', params: { minimum: Number(issue.minimum) } };
      }
      return { code: 'TOO_SMALL', params: { minimum: Number(issue.minimum) } };
    case 'too_big':
      return issue.type === 'string'
        ? { code: 'TOO_LONG', params: { maximum: Number(issue.maximum) } }
        : { code: 'TOO_BIG', params: { maximum: Number(issue.maximum) } };
    case 'invalid_string':
      if (issue.validation === 'email') return { code: 'INVALID_EMAIL' };
      if (issue.validation === 'url') return { code: 'INVALID_URL' };
      return { code: 'INVALID' };
    default:
      return { code: 'INVALID' };
  }
}
