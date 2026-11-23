/**
 * The bot (an LLM) tends to answer in Markdown, but chat channels have their own formatting:
 * WhatsApp uses `*bold*`, `_italic_`, `~strike~`, and Instagram/Messenger show text as is.
 * These adapt the bot's text right before sending; what is stored stays as written.
 * URLs and code spans are never touched, and Markdown `*italic*` reads as WhatsApp bold.
 * Bold spanning lines is left as it is.
 */

/** Pieces that are copied as they are: code spans, Markdown links, bare URLs. */
const PROTECTED = /(`[^`\n]+`|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s)]+)/g;
const LINK = /^\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)$/;
const HEADING = /^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm;
const TRIPLE_STAR = /\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*/g;
const DOUBLE_STAR = /\*\*(?=\S)(.+?)(?<=\S)\*\*/g;
/** Underscores and single asterisks count only standing alone: `mi_tienda_2026` and `2*3*4` stay. */
const DOUBLE_UNDERSCORE = /(^|[^\p{L}\p{N}_])__(?=\S)(.+?)(?<=\S)__(?![\p{L}\p{N}_])/gmu;
const DOUBLE_TILDE = /~~(?=\S)(.+?)(?<=\S)~~/g;
const SINGLE_STAR = /(^|[^\p{L}\p{N}*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\p{L}\p{N}*])/gmu;
const SINGLE_UNDERSCORE = /(^|[^\p{L}\p{N}_])_(?=\S)([^_\n]+?)(?<=\S)_(?![\p{L}\p{N}_])/gmu;

const unbold = (text: string) => text.replace(/\*\*|__/g, '');

/** Formats the text between protected pieces; a Markdown link becomes `label (url)`. */
function formatOutside(text: string, format: (piece: string) => string): string {
  return text
    .split(PROTECTED)
    .map((piece, index) => {
      if (index % 2 === 0) return format(piece);
      const link = LINK.exec(piece);
      return link ? `${format(link[1] ?? '')} (${link[2] ?? ''})` : piece;
    })
    .join('');
}

/** Markdown to WhatsApp format. Text already in WhatsApp format is left as is. */
export function toWhatsAppText(text: string): string {
  return formatOutside(text, (piece) =>
    piece
      .replace(HEADING, (_match, title: string) => `*${unbold(title)}*`)
      .replace(TRIPLE_STAR, '*$1*')
      .replace(DOUBLE_STAR, '*$1*')
      .replace(DOUBLE_UNDERSCORE, '$1*$2*')
      .replace(DOUBLE_TILDE, '~$1~'),
  );
}

/** Markdown (or WhatsApp bold/italic) to plain text, for channels without formatting. */
export function toPlainChatText(text: string): string {
  return formatOutside(text, (piece) =>
    piece
      .replace(HEADING, (_match, title: string) => unbold(title))
      .replace(TRIPLE_STAR, '$1')
      .replace(DOUBLE_STAR, '$1')
      .replace(DOUBLE_UNDERSCORE, '$1$2')
      .replace(DOUBLE_TILDE, '$1')
      .replace(SINGLE_STAR, '$1$2')
      .replace(SINGLE_UNDERSCORE, '$1$2'),
  );
}
