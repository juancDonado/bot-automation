import type { ErrorParams } from '../../domain';
import { ApplicationError, type AiFailureCause } from './application.error';

/** Errors of the admin portal use cases. interfaces/http/portal maps them to HTTP statuses. */

export class AdminAlreadyExistsError extends ApplicationError {
  constructor() {
    super('ADMIN_ALREADY_EXISTS', 'A platform admin already exists; create more admins from the portal.');
  }
}

export class EmailAlreadyInUseError extends ApplicationError {
  constructor(email: string) {
    super('EMAIL_TAKEN', `The email "${email}" is already in use.`, { email });
  }
}

/** Same error for every login failure, so callers cannot tell which check failed. */
export class InvalidCredentialsError extends ApplicationError {
  constructor() {
    super('INVALID_CREDENTIALS', 'Invalid email or password.');
  }
}

/** The session cookie no longer maps to an active user (or was issued before a session bump). */
export class SessionInvalidError extends ApplicationError {
  constructor() {
    super('SESSION_INVALID', 'The session is no longer valid. Sign in again.');
  }
}

export class WeakPasswordError extends ApplicationError {
  constructor(code: 'PASSWORD_TOO_SHORT' | 'PASSWORD_UNCHANGED', params: ErrorParams = {}) {
    super(code, `The new password was refused (${code}).`, params);
  }
}

export class ChannelNotConfiguredError extends ApplicationError {
  constructor(channel: string) {
    super('CHANNEL_NOT_CONFIGURED', `The ${channel} channel is not configured yet.`, { channel });
  }
}

export class UserNotFoundError extends ApplicationError {
  constructor(userId: string) {
    super('USER_NOT_FOUND', `User "${userId}" was not found.`);
  }
}

export class ToolNotFoundError extends ApplicationError {
  constructor(toolId: string) {
    super('TOOL_NOT_FOUND', `Tool "${toolId}" was not found.`);
  }
}

export class ToolNameTakenError extends ApplicationError {
  constructor(name: string) {
    super('TOOL_NAME_TAKEN', `The company already has a tool named "${name}".`, { name });
  }
}

export class PlanNotFoundError extends ApplicationError {
  constructor(planId: string) {
    super('PLAN_NOT_FOUND', `Plan "${planId}" was not found.`);
  }
}

export class PlanNameTakenError extends ApplicationError {
  constructor(name: string) {
    super('PLAN_NAME_TAKEN', `A plan named "${name}" already exists.`, { name });
  }
}

export class SubscriptionNotFoundError extends ApplicationError {
  constructor(tenantId: string) {
    super('SUBSCRIPTION_NOT_FOUND', `Company "${tenantId}" has no subscription.`);
  }
}

export class UserChangedConcurrentlyError extends ApplicationError {
  constructor(userId: string) {
    super('USER_CHANGED_CONCURRENTLY', `User "${userId}" was changed by someone else meanwhile; reload and try again.`);
  }
}

export class QuickReplyNotFoundError extends ApplicationError {
  constructor(id: string) {
    super('QUICK_REPLY_NOT_FOUND', `Quick reply "${id}" was not found.`);
  }
}

export class QuickReplyTitleTakenError extends ApplicationError {
  constructor(title: string) {
    super('QUICK_REPLY_TITLE_TAKEN', `A quick reply titled "${title}" already exists.`, { title });
  }
}

/** "Sugerir con IA" got no draft from the engine. */
export class ReplySuggestionFailedError extends ApplicationError {
  constructor(cause: AiFailureCause) {
    super(cause, `Could not suggest a reply (${cause}).`);
  }
}

/** WhatsApp templates need the business account id (WABA) of the channel, saved before they existed. */
export class TemplatesNotConfiguredError extends ApplicationError {
  constructor() {
    super('TEMPLATES_NOT_CONFIGURED', 'The WhatsApp channel has no business account id: templates cannot be read.');
  }
}

/** Meta could not give the templates (outage, revoked token…). */
export class TemplatesUnavailableError extends ApplicationError {
  constructor() {
    super('TEMPLATES_UNAVAILABLE', 'Meta did not return the WhatsApp templates.');
  }
}

/** The template is no longer approved in that language, or the portal cannot send it yet. */
export class TemplateNotAvailableError extends ApplicationError {
  constructor(name: string) {
    super('TEMPLATE_NOT_AVAILABLE', `Template "${name}" cannot be sent.`, { name });
  }
}

export class TemplateParamsMissingError extends ApplicationError {
  constructor(variables: readonly string[]) {
    super('TEMPLATE_PARAMS_MISSING', `Missing template values: ${variables.join(', ')}.`, {
      variables: variables.join(', '),
    });
  }
}

/** Inside the 24 h window a person just writes: a template would cost for nothing. */
export class ReplyWindowOpenError extends ApplicationError {
  constructor() {
    super('REPLY_WINDOW_OPEN', 'The 24 h window is open: write a normal message.');
  }
}

/** Message templates exist only on WhatsApp. */
export class TemplatesWhatsAppOnlyError extends ApplicationError {
  constructor() {
    super('TEMPLATES_WHATSAPP_ONLY', 'Message templates exist only on WhatsApp.');
  }
}

export class TagNotFoundError extends ApplicationError {
  constructor(tagId: string) {
    super('TAG_NOT_FOUND', `Tag "${tagId}" was not found.`);
  }
}

export class TagNameTakenError extends ApplicationError {
  constructor(name: string) {
    super('TAG_NAME_TAKEN', `The company already has a tag named "${name}".`, { name });
  }
}

export class PipelineStageNotFoundError extends ApplicationError {
  constructor(stageId: string) {
    super('PIPELINE_STAGE_NOT_FOUND', `Pipeline stage "${stageId}" was not found.`);
  }
}

export class PipelineStageNameTakenError extends ApplicationError {
  constructor(name: string) {
    super('PIPELINE_STAGE_NAME_TAKEN', `The company already has a stage named "${name}".`, { name });
  }
}

/** The won and lost stages, and the last open one, cannot be deleted. */
export class PipelineStageLockedError extends ApplicationError {
  constructor(stageId: string) {
    super('PIPELINE_STAGE_LOCKED', `Pipeline stage "${stageId}" cannot be deleted.`);
  }
}

/** Deleting a stage that holds conversations needs a stage to move them to. */
export class PipelineStageNotEmptyError extends ApplicationError {
  constructor(stageId: string, count: number) {
    super('PIPELINE_STAGE_NOT_EMPTY', `Pipeline stage "${stageId}" has ${count} conversations.`, { count });
  }
}
