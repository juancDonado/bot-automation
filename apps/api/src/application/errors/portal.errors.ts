import { ApplicationError } from './application.error';

/** Errors of the admin portal use cases. interfaces/http/portal maps them to HTTP statuses. */

export class AdminAlreadyExistsError extends ApplicationError {
  constructor() {
    super('A platform admin already exists; create more admins from the portal.');
  }
}

export class EmailAlreadyInUseError extends ApplicationError {
  constructor(email: string) {
    super(`The email "${email}" is already in use.`);
  }
}

/** Same error for every login failure, so callers cannot tell which check failed. */
export class InvalidCredentialsError extends ApplicationError {
  constructor() {
    super('Invalid email or password.');
  }
}

/** The session cookie no longer maps to an active user (or was issued before a session bump). */
export class SessionInvalidError extends ApplicationError {
  constructor() {
    super('The session is no longer valid. Sign in again.');
  }
}

export class WeakPasswordError extends ApplicationError {
  constructor(reason: string) {
    super(reason);
  }
}

export class ChannelNotConfiguredError extends ApplicationError {
  constructor(channel: string) {
    super(`The ${channel} channel is not configured yet.`);
  }
}

export class UserNotFoundError extends ApplicationError {
  constructor(userId: string) {
    super(`User "${userId}" was not found.`);
  }
}

export class ToolNotFoundError extends ApplicationError {
  constructor(toolId: string) {
    super(`Tool "${toolId}" was not found.`);
  }
}

export class ToolNameTakenError extends ApplicationError {
  constructor(name: string) {
    super(`The company already has a tool named "${name}".`);
  }
}

export class PlanNotFoundError extends ApplicationError {
  constructor(planId: string) {
    super(`Plan "${planId}" was not found.`);
  }
}

export class PlanNameTakenError extends ApplicationError {
  constructor(name: string) {
    super(`A plan named "${name}" already exists.`);
  }
}

export class SubscriptionNotFoundError extends ApplicationError {
  constructor(tenantId: string) {
    super(`Company "${tenantId}" has no subscription.`);
  }
}

export class UserChangedConcurrentlyError extends ApplicationError {
  constructor(userId: string) {
    super(`User "${userId}" was changed by someone else meanwhile; reload and try again.`);
  }
}

export class QuickReplyNotFoundError extends ApplicationError {
  constructor(id: string) {
    super(`La respuesta rápida "${id}" no existe.`);
  }
}

export class QuickReplyTitleTakenError extends ApplicationError {
  constructor(title: string) {
    super(`Ya hay una respuesta rápida llamada "${title}".`);
  }
}

/** "Sugerir con IA" got no draft from the engine (message safe to show). */
export class ReplySuggestionFailedError extends ApplicationError {
  constructor(reason: string) {
    super(`No pudimos sugerir una respuesta: ${reason}`);
  }
}
