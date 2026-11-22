import type { ChannelType } from '../../domain';

export abstract class ApplicationError extends Error {
  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class TenantNotFoundError extends ApplicationError {
  constructor(tenantId: string) {
    super(`Tenant "${tenantId}" was not found.`);
  }
}

export class TenantInactiveError extends ApplicationError {
  constructor(tenantId: string) {
    super(`Tenant "${tenantId}" is not active.`);
  }
}

export class TenantChannelNotConfiguredError extends ApplicationError {
  constructor(tenantId: string, channel: ChannelType) {
    super(`Tenant "${tenantId}" has no configuration for channel "${channel}".`);
  }
}

export class TenantChannelInactiveError extends ApplicationError {
  constructor(tenantId: string, channel: ChannelType) {
    super(`Channel "${channel}" is inactive for tenant "${tenantId}".`);
  }
}

export class ChannelAdapterNotRegisteredError extends ApplicationError {
  constructor(channel: ChannelType) {
    super(`No channel adapter registered for channel "${channel}".`);
  }
}

export class ConversationNotFoundError extends ApplicationError {
  constructor(tenantId: string, conversationId: string) {
    super(`Conversation "${conversationId}" was not found for tenant "${tenantId}".`);
  }
}

export class ConversationNotWithHumanError extends ApplicationError {
  constructor(conversationId: string, status: string) {
    super(`Conversation "${conversationId}" is ${status}, not WAITING_HUMAN: a human agent does not own it.`);
  }
}

/** A tenant's AI engine configuration breaks a rule; reported on one form field. */
export class AiEngineConfigInvalidError extends ApplicationError {
  constructor(
    readonly field: 'model' | 'baseUrl' | 'apiKey',
    readonly reason: string,
  ) {
    super(`Invalid AI engine configuration (${field}): ${reason}`);
  }
}

/** Human inbox: someone else attends the conversation (the portal shows this message). */
export class ConversationAssignedToOtherError extends ApplicationError {
  constructor(readonly assigneeName: string) {
    super(`La atiende ${assigneeName}: tomala para responder.`);
  }
}

/** Meta's 24 h window after the customer's last message is over (or never opened). */
export class ReplyWindowClosedError extends ApplicationError {
  constructor() {
    super(
      'Pasaron más de 24 h desde el último mensaje del cliente: no se le puede escribir hasta que vuelva a escribir.',
    );
  }
}

export class ConversationClosedError extends ApplicationError {
  constructor() {
    super('La conversación está cerrada.');
  }
}

/** The conversation has no customer message yet: there is nothing to summarize. */
export class NothingToSummarizeError extends ApplicationError {
  constructor() {
    super('Esta conversación todavía no tiene mensajes del cliente.');
  }
}

/** The AI engine could not produce a summary; `retryable` follows the engine error. */
export class SummaryFailedError extends ApplicationError {
  constructor(
    reason: string,
    readonly retryable: boolean,
  ) {
    super(`No pudimos resumir la conversación: ${reason}`);
  }
}

/** "Probá tu bot" could not get an answer from the AI engine (message safe to show). */
export class BotTestFailedError extends ApplicationError {
  constructor(reason: string) {
    super(`No pudimos probar el bot: ${reason}`);
  }
}
