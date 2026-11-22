export const INBOUND_MESSAGES_QUEUE = 'inbound-messages';
export const PROCESS_INBOUND_MESSAGE_JOB = 'process-inbound-message';

/** Housekeeping jobs (daily subscription expiry check). */
export const MAINTENANCE_QUEUE = 'maintenance';
export const DEACTIVATE_EXPIRED_JOB = 'deactivate-expired';
export const SUBSCRIPTION_EXPIRY_SCHEDULER = 'subscription-expiry';

/** AI summaries of handed-off conversations (kept apart so they never delay bot replies). */
export const SUMMARIES_QUEUE = 'summaries';
export const SUMMARIZE_CONVERSATION_JOB = 'summarize-conversation';
