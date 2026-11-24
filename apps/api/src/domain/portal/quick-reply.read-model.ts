/** A canned answer agents insert in the inbox reply box. */
export interface QuickReply {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly updatedAt: Date;
}

export interface QuickReplyInput {
  readonly title: string;
  readonly body: string;
}

export const QUICK_REPLY_TITLE_MAX = 60;
/** Same limit as a message the agent can send. */
export const QUICK_REPLY_BODY_MAX = 4096;
/** Enough for any team; keeps the list (loaded whole into the reply box) small. */
export const MAX_QUICK_REPLIES_PER_TENANT = 200;
