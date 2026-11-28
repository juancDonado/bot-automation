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
  ApplicationError,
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
  ReplyWindowOpenError,
  SessionInvalidError,
  SummaryFailedError,
  TagNameTakenError,
  TagNotFoundError,
  PipelineStageLockedError,
  PipelineStageNameTakenError,
  PipelineStageNotEmptyError,
  PipelineStageNotFoundError,
  TemplateNotAvailableError,
  TemplateParamsMissingError,
  TemplatesNotConfiguredError,
  TemplatesUnavailableError,
  TemplatesWhatsAppOnlyError,
  SubscriptionNotFoundError,
  TenantNotFoundError,
  ToolNameTakenError,
  ToolNotFoundError,
  UserChangedConcurrentlyError,
  UserNotFoundError,
  WeakPasswordError,
} from '../../../application';
import { ChannelDeliveryError, DomainError } from '../../../domain';
import { errorBody } from './error-body';
import { invalidInput } from './parse-input.util';

const NOT_FOUND = [
  TenantNotFoundError,
  ConversationNotFoundError,
  ChannelNotConfiguredError,
  UserNotFoundError,
  ToolNotFoundError,
  PlanNotFoundError,
  SubscriptionNotFoundError,
  QuickReplyNotFoundError,
  TagNotFoundError,
  PipelineStageNotFoundError,
];
const CONFLICT = [
  EmailAlreadyInUseError,
  AdminAlreadyExistsError,
  ToolNameTakenError,
  PlanNameTakenError,
  QuickReplyTitleTakenError,
  TagNameTakenError,
  PipelineStageNameTakenError,
  PipelineStageLockedError,
  PipelineStageNotEmptyError,
  UserChangedConcurrentlyError,
  ConversationAssignedToOtherError,
  ReplyWindowClosedError,
  ConversationClosedError,
  NothingToSummarizeError,
  ConversationNotWithHumanError,
  TemplateNotAvailableError,
  ReplyWindowOpenError,
];
const UNAUTHORIZED = [InvalidCredentialsError, SessionInvalidError];
const BAD_REQUEST = [
  WeakPasswordError,
  DomainError,
  TemplatesNotConfiguredError,
  TemplateParamsMissingError,
  TemplatesWhatsAppOnlyError,
];

function isOneOf(error: unknown, types: readonly (abstract new (...args: never[]) => Error)[]): error is Error {
  return types.some((type) => error instanceof type);
}

const AI_ENGINE_CONFIG_MESSAGES: Record<AiEngineConfigInvalidError['reason'], string> = {
  REQUIRED: 'Required.',
  BASE_URL_NOT_USED: 'This provider takes no base URL.',
  BASE_URL_NOT_PUBLIC_HTTPS: 'The URL must be public and use https://.',
};

/**
 * Maps portal application/domain errors to HTTP statuses, each with its stable `code` and `params`
 * (see `errorBody`); anything else passes through.
 */
export function toPortalHttpError(error: unknown): unknown {
  if (error instanceof AiEngineConfigInvalidError) {
    // Same body as parseInput's 400, so the portal paints it on the field.
    return invalidInput([{ field: error.field, code: error.reason, message: AI_ENGINE_CONFIG_MESSAGES[error.reason] }]);
  }
  if (error instanceof ChannelDeliveryError) {
    return new BadGatewayException(errorBody('CHANNEL_REJECTED', `The channel rejected the message: ${error.message}`));
  }
  if (!(error instanceof ApplicationError || error instanceof DomainError)) return error;

  const body = errorBody(error.code, error.message, error.params);
  if (
    error instanceof SummaryFailedError ||
    error instanceof BotTestFailedError ||
    error instanceof ReplySuggestionFailedError ||
    error instanceof TemplatesUnavailableError
  ) {
    return new BadGatewayException(body);
  }
  if (isOneOf(error, NOT_FOUND)) return new NotFoundException(body);
  if (isOneOf(error, CONFLICT)) return new ConflictException(body);
  if (isOneOf(error, UNAUTHORIZED)) return new UnauthorizedException(body);
  if (isOneOf(error, BAD_REQUEST)) return new BadRequestException(body);
  return error;
}

@Catch()
export class PortalErrorFilter extends BaseExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost): void {
    super.catch(toPortalHttpError(error), host);
  }
}
