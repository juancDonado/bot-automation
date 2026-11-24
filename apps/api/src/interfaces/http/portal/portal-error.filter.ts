import {
  BadGatewayException,
  BadRequestException,
  Catch,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import {
  AdminAlreadyExistsError,
  AiEngineConfigInvalidError,
  BotTestFailedError,
  ChannelNotConfiguredError,
  ConversationAssignedToOtherError,
  ConversationClosedError,
  ConversationNotWithHumanError,
  NothingToSummarizeError,
  ConversationNotFoundError,
  EmailAlreadyInUseError,
  InvalidCredentialsError,
  PlanNameTakenError,
  PlanNotFoundError,
  QuickReplyNotFoundError,
  QuickReplyTitleTakenError,
  ReplySuggestionFailedError,
  ReplyWindowClosedError,
  SessionInvalidError,
  SummaryFailedError,
  SubscriptionNotFoundError,
  TenantNotFoundError,
  ToolNameTakenError,
  ToolNotFoundError,
  UserChangedConcurrentlyError,
  UserNotFoundError,
  WeakPasswordError,
} from '../../../application';
import { ChannelDeliveryError, DomainError } from '../../../domain';

const NOT_FOUND = [
  TenantNotFoundError,
  ConversationNotFoundError,
  ChannelNotConfiguredError,
  UserNotFoundError,
  ToolNotFoundError,
  PlanNotFoundError,
  SubscriptionNotFoundError,
  QuickReplyNotFoundError,
];
const CONFLICT = [
  EmailAlreadyInUseError,
  AdminAlreadyExistsError,
  ToolNameTakenError,
  PlanNameTakenError,
  QuickReplyTitleTakenError,
  UserChangedConcurrentlyError,
  ConversationAssignedToOtherError,
  ReplyWindowClosedError,
  ConversationClosedError,
  NothingToSummarizeError,
];
const UNAUTHORIZED = [InvalidCredentialsError, SessionInvalidError];
const BAD_REQUEST = [WeakPasswordError, DomainError];

function isOneOf(error: unknown, types: readonly (abstract new (...args: never[]) => Error)[]): error is Error {
  return types.some((type) => error instanceof type);
}

/** Maps portal application/domain errors to HTTP statuses; anything else passes through. */
export function toPortalHttpError(error: unknown): unknown {
  if (error instanceof AiEngineConfigInvalidError) {
    // Same body as parseInput's 400, so the portal paints it on the field.
    return new BadRequestException({
      message: 'Invalid input.',
      errors: [{ field: error.field, message: error.reason }],
    });
  }
  if (error instanceof ConversationNotWithHumanError) {
    return new ConflictException('El bot está atendiendo esta conversación: tomala para responder.');
  }
  if (error instanceof ChannelDeliveryError) {
    return new BadGatewayException('El canal no aceptó el mensaje. Probá de nuevo en unos minutos.');
  }
  if (
    error instanceof SummaryFailedError ||
    error instanceof BotTestFailedError ||
    error instanceof ReplySuggestionFailedError
  ) {
    return new BadGatewayException(error.message);
  }
  if (isOneOf(error, NOT_FOUND)) return new NotFoundException(error.message);
  if (isOneOf(error, CONFLICT)) return new ConflictException(error.message);
  if (isOneOf(error, UNAUTHORIZED)) return new UnauthorizedException(error.message);
  if (isOneOf(error, BAD_REQUEST)) return new BadRequestException(error.message);
  return error;
}

@Catch()
export class PortalErrorFilter extends BaseExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    super.catch(toPortalHttpError(error), host);
  }
}
