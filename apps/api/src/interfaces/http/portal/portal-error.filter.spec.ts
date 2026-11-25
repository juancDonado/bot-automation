import type { HttpException } from '@nestjs/common';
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
import {
  ReplyWindowOpenError,
  TemplateNotAvailableError,
  TemplatesNotConfiguredError,
  TemplatesUnavailableError,
} from '../../../application/errors/portal.errors';
import { toPortalHttpError } from './portal-error.filter';

describe('toPortalHttpError', () => {
  it.each([
    [new TenantNotFoundError('t'), NotFoundException],
    [new ConversationNotFoundError('t', 'c'), NotFoundException],
    [new EmailAlreadyInUseError('a@b.c'), ConflictException],
    [new AdminAlreadyExistsError(), ConflictException],
    [new InvalidCredentialsError(), UnauthorizedException],
    [new SessionInvalidError(), UnauthorizedException],
    [new WeakPasswordError('PASSWORD_UNCHANGED'), BadRequestException],
    [new DomainError('INVALID_INPUT', 'bad'), BadRequestException],
    [new ConversationAssignedToOtherError('Ana'), ConflictException],
    [new ReplyWindowClosedError(), ConflictException],
    [new ConversationClosedError(), ConflictException],
    [new NothingToSummarizeError(), ConflictException],
    [new SummaryFailedError('AI_ENGINE_UNAVAILABLE', true), BadGatewayException],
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
    const error = toPortalHttpError(new AiEngineConfigInvalidError('apiKey', 'REQUIRED'));

    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toEqual({
      code: 'INVALID_INPUT',
      message: 'Invalid input.',
      errors: [{ field: 'apiKey', code: 'REQUIRED', message: expect.any(String) }],
    });
  });
});

describe('toPortalHttpError — error codes the portal translates', () => {
  const body = (error: unknown) => (toPortalHttpError(error) as HttpException).getResponse();

  it('sends the code and the values the text needs', () => {
    expect(body(new EmailAlreadyInUseError('a@b.c'))).toEqual({
      code: 'EMAIL_TAKEN',
      message: expect.any(String),
      params: { email: 'a@b.c' },
    });
  });

  it('sends no params when the text needs none', () => {
    expect(body(new ReplyWindowClosedError())).toEqual({ code: 'REPLY_WINDOW_CLOSED', message: expect.any(String) });
  });

  it('says who holds the conversation, or nobody in particular', () => {
    expect(body(new ConversationAssignedToOtherError('Ana'))).toMatchObject({
      code: 'CONVERSATION_ASSIGNED_TO_OTHER',
      params: { assignee: 'Ana' },
    });
    expect(body(new ConversationAssignedToOtherError(null))).not.toHaveProperty('params');
  });

  it('sends the minimum length of a password that is too short', () => {
    expect(body(new WeakPasswordError('PASSWORD_TOO_SHORT', { minimum: 12 }))).toMatchObject({
      code: 'PASSWORD_TOO_SHORT',
      params: { minimum: 12 },
    });
  });

  it.each([
    [new ConversationNotWithHumanError('c', 'OPEN'), 'CONVERSATION_NOT_WITH_HUMAN'],
    [new ChannelDeliveryError('HTTP 401', false), 'CHANNEL_REJECTED'],
    [new SummaryFailedError('AI_ENGINE_MISCONFIGURED', false), 'AI_ENGINE_MISCONFIGURED'],
    [new TemplatesNotConfiguredError(), 'TEMPLATES_NOT_CONFIGURED'],
    [new TemplateNotAvailableError('retomar'), 'TEMPLATE_NOT_AVAILABLE'],
    [new ReplyWindowOpenError(), 'REPLY_WINDOW_OPEN'],
    [new TemplatesUnavailableError(), 'TEMPLATES_UNAVAILABLE'],
    [new TenantNotFoundError('t'), 'COMPANY_NOT_FOUND'],
    [new DomainError('QUICK_REPLY_LIMIT', 'too many', { max: 50 }), 'QUICK_REPLY_LIMIT'],
  ])('codes %p', (error, code) => {
    expect(body(error)).toMatchObject({ code });
  });

  it('never sends Spanish text: the portal writes it', () => {
    const error = new ConversationAssignedToOtherError('Ana');
    expect(JSON.stringify(body(error))).not.toMatch(/tomala|atiende/);
  });
});
