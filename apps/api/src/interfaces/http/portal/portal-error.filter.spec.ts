import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AdminAlreadyExistsError,
  AiEngineConfigInvalidError,
  ConversationAssignedToOtherError,
  ConversationClosedError,
  ConversationNotWithHumanError,
  NothingToSummarizeError,
  ReplyWindowClosedError,
  SummaryFailedError,
  ConversationNotFoundError,
  EmailAlreadyInUseError,
  InvalidCredentialsError,
  SessionInvalidError,
  TenantNotFoundError,
  WeakPasswordError,
} from '../../../application';
import { ChannelDeliveryError, DomainError } from '../../../domain';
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
    [new ConversationAssignedToOtherError('Ana'), ConflictException],
    [new ReplyWindowClosedError(), ConflictException],
    [new ConversationClosedError(), ConflictException],
    [new NothingToSummarizeError(), ConflictException],
    [new SummaryFailedError('timeout', true), BadGatewayException],
    [new ConversationNotWithHumanError('c', 'OPEN'), ConflictException],
    [new ChannelDeliveryError('WhatsApp send failed: HTTP 401', false), BadGatewayException],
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

describe('toPortalHttpError — human inbox messages', () => {
  it('tells who holds the conversation, in Spanish', () => {
    const error = toPortalHttpError(new ConversationAssignedToOtherError('Ana')) as ConflictException;
    expect(error.message).toBe('La atiende Ana: tomala para responder.');
  });

  it('explains in Spanish that the bot has the conversation', () => {
    const error = toPortalHttpError(new ConversationNotWithHumanError('c', 'OPEN')) as ConflictException;
    expect(error.message).toBe('El bot está atendiendo esta conversación: tomala para responder.');
  });

  it('says the channel rejected the message', () => {
    const error = toPortalHttpError(new ChannelDeliveryError('HTTP 401', false)) as BadGatewayException;
    expect(error.message).toBe('El canal no aceptó el mensaje. Probá de nuevo en unos minutos.');
  });
});
