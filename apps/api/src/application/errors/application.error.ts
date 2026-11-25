import type { ChannelType, ErrorParams } from '../../domain';

/**
 * A use case could not do what was asked. `code` is stable and the portal translates it (with
 * `params`); `message` is English, for logs and debugging only.
 */
export abstract class ApplicationError extends Error {
  protected constructor(
    readonly code: string,
    message: string,
    readonly params: ErrorParams = {},
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** Why an AI engine call could not give the person an answer (the raw provider error only goes to the log). */
export type AiFailureCause = 'AI_ENGINE_UNAVAILABLE' | 'AI_ENGINE_MISCONFIGURED' | 'AI_EMPTY_ANSWER';

/** A failed engine call that may pass later is an outage; one that cannot is the company's configuration. */
export function engineFailureCause(retryable: boolean): AiFailureCause {
  return retryable ? 'AI_ENGINE_UNAVAILABLE' : 'AI_ENGINE_MISCONFIGURED';
}

/** Why a field of the AI engine configuration was refused. */
export type AiEngineConfigReason = 'REQUIRED' | 'BASE_URL_NOT_USED' | 'BASE_URL_NOT_PUBLIC_HTTPS';

export class TenantNotFoundError extends ApplicationError {
  constructor(tenantId: string) {
    super('COMPANY_NOT_FOUND', `Tenant "${tenantId}" was not found.`);
  }
}

export class TenantInactiveError extends ApplicationError {
  constructor(tenantId: string) {
    super('COMPANY_INACTIVE', `Tenant "${tenantId}" is not active.`);
  }
}

export class TenantChannelNotConfiguredError extends ApplicationError {
  constructor(tenantId: string, channel: ChannelType) {
    super('CHANNEL_NOT_CONFIGURED', `Tenant "${tenantId}" has no configuration for channel "${channel}".`);
  }
}

export class TenantChannelInactiveError extends ApplicationError {
  constructor(tenantId: string, channel: ChannelType) {
    super('CHANNEL_INACTIVE', `Channel "${channel}" is inactive for tenant "${tenantId}".`);
  }
}

export class ChannelAdapterNotRegisteredError extends ApplicationError {
  constructor(channel: ChannelType) {
    super('CHANNEL_NOT_SUPPORTED', `No channel adapter registered for channel "${channel}".`);
  }
}

export class ConversationNotFoundError extends ApplicationError {
  constructor(tenantId: string, conversationId: string) {
    super('CONVERSATION_NOT_FOUND', `Conversation "${conversationId}" was not found for tenant "${tenantId}".`);
  }
}

export class ConversationNotWithHumanError extends ApplicationError {
  constructor(conversationId: string, status: string) {
    super(
      'CONVERSATION_NOT_WITH_HUMAN',
      `Conversation "${conversationId}" is ${status}, not WAITING_HUMAN: a human agent does not own it.`,
    );
  }
}

/** A tenant's AI engine configuration breaks a rule; reported on one form field. */
export class AiEngineConfigInvalidError extends ApplicationError {
  constructor(
    readonly field: 'model' | 'baseUrl' | 'apiKey',
    readonly reason: AiEngineConfigReason,
  ) {
    super('INVALID_INPUT', `Invalid AI engine configuration (${field}): ${reason}`);
  }
}

/** Human inbox: someone else attends the conversation (`assignee` is null when their name is unknown). */
export class ConversationAssignedToOtherError extends ApplicationError {
  constructor(assignee: string | null) {
    super(
      'CONVERSATION_ASSIGNED_TO_OTHER',
      `Another agent (${assignee ?? 'unknown'}) attends the conversation.`,
      assignee === null ? {} : { assignee },
    );
  }
}

/** Meta's 24 h window after the customer's last message is over (or never opened). */
export class ReplyWindowClosedError extends ApplicationError {
  constructor() {
    super('REPLY_WINDOW_CLOSED', "The customer's last message is over 24 h old: wait until they write again.");
  }
}

export class ConversationClosedError extends ApplicationError {
  constructor() {
    super('CONVERSATION_CLOSED', 'The conversation is closed.');
  }
}

/** The conversation has no customer message yet: there is nothing to summarize. */
export class NothingToSummarizeError extends ApplicationError {
  constructor() {
    super('NOTHING_TO_SUMMARIZE', 'The conversation has no customer message yet.');
  }
}

/** The AI engine could not produce a summary; `retryable` follows the engine error. */
export class SummaryFailedError extends ApplicationError {
  constructor(
    cause: AiFailureCause,
    readonly retryable: boolean,
  ) {
    super(cause, `Could not summarize the conversation (${cause}).`);
  }
}

/** "Prueba tu bot" could not get an answer from the AI engine. */
export class BotTestFailedError extends ApplicationError {
  constructor(cause: AiFailureCause) {
    super(cause, `Could not test the bot (${cause}).`);
  }
}
