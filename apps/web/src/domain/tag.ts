/** The portal's palette for tags (mirror of the API's TAG_COLORS). */
export const TAG_COLORS = ['gray', 'blue', 'green', 'yellow', 'orange', 'red', 'purple', 'pink'] as const;
export type TagColor = (typeof TAG_COLORS)[number];

export const TAG_NAME_MAX = 30;
/** Longest "when the bot uses it" text of a tag (mirror of the API). */
export const TAG_AI_DESCRIPTION_MAX = 200;

/** A label of the company's own ("Venta", "Reclamo"): the owner defines them, any member applies them. */
export interface ConversationTag {
  readonly id: string;
  readonly name: string;
  readonly color: TagColor;
  /** When the bot puts it on a conversation (auto-tagging); null = the bot never uses it. */
  readonly aiDescription: string | null;
  /** How many conversations carry it (only in the company's list of tags). */
  readonly conversationCount?: number;
}

/** A tag as a conversation carries it: whether the bot put it there. */
export interface AppliedTag extends ConversationTag {
  readonly byBot: boolean;
}

export interface TagInput {
  readonly name: string;
  readonly color: TagColor;
  /** null = the bot does not use the tag. */
  readonly aiDescription: string | null;
}
