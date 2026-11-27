/** The portal's palette for tags (mirror of the API's TAG_COLORS). */
export const TAG_COLORS = ['gray', 'blue', 'green', 'yellow', 'orange', 'red', 'purple', 'pink'] as const;
export type TagColor = (typeof TAG_COLORS)[number];

export const TAG_NAME_MAX = 30;

/** A label of the company's own ("Venta", "Reclamo"): the owner defines them, any member applies them. */
export interface ConversationTag {
  readonly id: string;
  readonly name: string;
  readonly color: TagColor;
}

export interface TagInput {
  readonly name: string;
  readonly color: TagColor;
}
