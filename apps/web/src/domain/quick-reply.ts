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

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Replies whose title (first) or text contain `search`, ignoring case and accents. */
export function matchQuickReplies(replies: readonly QuickReply[], search: string): QuickReply[] {
  const query = normalize(search.trim());
  if (!query) return [...replies];
  const inTitle = replies.filter((reply) => normalize(reply.title).includes(query));
  const inBody = replies.filter((reply) => !inTitle.includes(reply) && normalize(reply.body).includes(query));
  return [...inTitle, ...inBody];
}

/** Text typed after a leading "/" (the quick reply shortcut); null when the draft is not one. */
export function slashQuery(draft: string): string | null {
  return /^\/[^\n]*$/.test(draft) ? draft.slice(1) : null;
}
