import { DomainError } from '../errors/domain.error';

/** The portal's palette: the web paints each key with its own tokens. */
export const TAG_COLORS = ['gray', 'blue', 'green', 'yellow', 'orange', 'red', 'purple', 'pink'] as const;
export type TagColor = (typeof TAG_COLORS)[number];

export const TAG_NAME_MAX = 30;
export const MAX_TAGS_PER_TENANT = 30;

/** A label of a company's own ("Venta", "Reclamo"): its owner defines them, any member applies them. */
export interface ConversationTag {
  readonly id: string;
  readonly name: string;
  readonly color: TagColor;
}

export interface ConversationTagInput {
  readonly name: string;
  readonly color: string;
}

export function isTagColor(value: string): value is TagColor {
  return (TAG_COLORS as readonly string[]).includes(value);
}

/** The name trimmed with single spaces, and a palette color; DomainError `INVALID_INPUT` otherwise. */
export function cleanTagInput(input: ConversationTagInput): { readonly name: string; readonly color: TagColor } {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name || name.length > TAG_NAME_MAX) {
    throw new DomainError('INVALID_INPUT', `A tag name must have 1 to ${TAG_NAME_MAX} characters.`);
  }
  if (!isTagColor(input.color)) {
    throw new DomainError('INVALID_INPUT', `Unknown tag color "${input.color}".`);
  }
  return { name, color: input.color };
}
