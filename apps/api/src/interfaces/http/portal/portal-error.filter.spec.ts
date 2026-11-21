import { BadRequestException, ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import {
  AdminAlreadyExistsError,
  AiEngineConfigInvalidError,
  ConversationNotFoundError,
  EmailAlreadyInUseError,
  InvalidCredentialsError,
  SessionInvalidError,
  TenantNotFoundError,
  WeakPasswordError,
} from '../../../application';
import { DomainError } from '../../../domain';
import { toPortalHttpError } from './portal-error.filter';

describe('toPortalHttpError', () => {
  it.each([
    [new TenantNotFoundError('t'), NotFoundException],
    [new ConversationNotFoundError('t', 'c'), NotFoundException],
    [new EmailAlreadyInUseError('a@b.c'), ConflictException],
    [new AdminAlreadyExistsError(), ConflictException],
    [new InvalidCredentialsError(), UnauthorizedException],
    [new SessionInvalidError(), UnauthorizedException],
    [new WeakPasswordError('short'), BadRequestException],
    [new DomainError('bad'), BadRequestException],
  ])('maps %p', (error, expected) => {
    expect(toPortalHttpError(error)).toBeInstanceOf(expected);
  });

  it('leaves unknown errors untouched', () => {
    const error = new Error('boom');
    expect(toPortalHttpError(error)).toBe(error);
  });

  it('reports an invalid AI engine configuration on its field, like any other invalid input', () => {
    const error = toPortalHttpError(new AiEngineConfigInvalidError('apiKey', 'Completá este campo'));

    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toEqual({
      message: 'Invalid input.',
      errors: [{ field: 'apiKey', message: 'Completá este campo' }],
    });
  });
});
