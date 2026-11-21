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
