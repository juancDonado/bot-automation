import { DomainError } from '../errors/domain.error';

/** The portal's palette: the web paints each key with its own tokens. */
export const TAG_COLORS = ['gray', 'blue', 'green', 'yellow', 'orange', 'red', 'purple', 'pink'] as const;
export type TagColor = (typeof TAG_COLORS)[number];

export const TAG_NAME_MAX = 30;
export const MAX_TAGS_PER_TENANT = 30;
/** Longest "when the bot applies it" text of a tag. */
export const TAG_AI_DESCRIPTION_MAX = 200;

/** A label of a company's own ("Venta", "Reclamo"): its owner defines them, any member applies them. */
export interface ConversationTag {
  readonly id: string;
  readonly name: string;
  readonly color: TagColor;
  /** When the bot applies it (auto-tagging); null = the bot never uses it. */
  readonly aiDescription: string | null;
}

/** A tag as a conversation carries it: who put it there. */
export interface AppliedTag extends ConversationTag {
  readonly byBot: boolean;
}

export interface ConversationTagInput {
  readonly name: string;
  readonly color: string;
  /** Left out = unchanged (on update) or none (on create). */
  readonly aiDescription?: string | null;
}

export interface CleanTagInput {
  readonly name: string;
  readonly color: TagColor;
  readonly aiDescription?: string | null;
}

export function isTagColor(value: string): value is TagColor {
  return (TAG_COLORS as readonly string[]).includes(value);
}

/**
 * The name trimmed with single spaces, a palette color and the bot's description trimmed (blank = null,
 * left out = kept out); DomainError `INVALID_INPUT` otherwise.
 */
export function cleanTagInput(input: ConversationTagInput): CleanTagInput {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name || name.length > TAG_NAME_MAX) {
    throw new DomainError('INVALID_INPUT', `A tag name must have 1 to ${TAG_NAME_MAX} characters.`);
  }
  if (!isTagColor(input.color)) {
    throw new DomainError('INVALID_INPUT', `Unknown tag color "${input.color}".`);
  }
  if (input.aiDescription === undefined) return { name, color: input.color };
  const aiDescription = input.aiDescription?.trim() || null;
  if (aiDescription && aiDescription.length > TAG_AI_DESCRIPTION_MAX) {
    throw new DomainError('INVALID_INPUT', `A tag description must have at most ${TAG_AI_DESCRIPTION_MAX} characters.`);
  }
  return { name, color: input.color, aiDescription };
}
