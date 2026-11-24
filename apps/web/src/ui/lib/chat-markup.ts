/**
 * The light formatting chat messages carry, read the way the customer sees it on WhatsApp: the
 * bot writes Markdown (`**bold**`, lists, headings, links) and people write WhatsApp style
 * (`*bold*`, `_italic_`, `~strike~`). Parsed into a tree the UI renders as React nodes, never as
 * HTML, so a message can't inject markup. Anything unrecognized stays as plain text.
 */

export type ChatInline =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'code'; readonly text: string }
  | { readonly type: 'link'; readonly href: string; readonly children: readonly ChatInline[] }
  | { readonly type: 'strong' | 'em' | 'del'; readonly children: readonly ChatInline[] };

export type ChatBlock =
  | { readonly type: 'paragraph'; readonly lines: readonly (readonly ChatInline[])[] }
  | { readonly type: 'heading'; readonly children: readonly ChatInline[] }
  | {
      readonly type: 'list';
      readonly ordered: boolean;
      readonly start: number;
      readonly items: readonly (readonly ChatInline[])[];
    };

type Wrapper = 'strong' | 'em' | 'del';

/** Each rule: a sticky pattern tried at a position; group 1 is the content (and group 2 the URL of a link). */
const EMPHASIS: readonly { readonly pattern: RegExp; readonly wrap: Wrapper }[] = [
  { pattern: /\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*/y, wrap: 'strong' },
  { pattern: /\*\*(?=\S)(.+?)(?<=\S)\*\*/y, wrap: 'strong' },
  { pattern: /__(?=\S)(.+?)(?<=\S)__(?![\p{L}\p{N}_])/uy, wrap: 'strong' },
  { pattern: /~~(?=\S)(.+?)(?<=\S)~~/y, wrap: 'del' },
  // Single markers count only standing alone: `2*3*4` and `mi_tienda_2026` stay as they are.
  { pattern: /\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\p{L}\p{N}*])/uy, wrap: 'strong' },
  { pattern: /_(?=\S)([^_\n]+?)(?<=\S)_(?![\p{L}\p{N}_])/uy, wrap: 'em' },
  { pattern: /~(?=\S)([^~\n]+?)(?<=\S)~(?![\p{L}\p{N}~])/uy, wrap: 'del' },
];
const CODE = /`([^`\n]+)`/y;
const LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/y;
const URL = /https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]/y;
const MARKERS = new Set(['*', '_', '~', '`', '[', 'h']);
/** A marker opens emphasis only after a non-word character (or at the start). */
const WORD = /[\p{L}\p{N}]/u;

function matchAt(pattern: RegExp, text: string, index: number): RegExpExecArray | null {
  pattern.lastIndex = index;
  return pattern.exec(text);
}

export function parseInline(text: string): ChatInline[] {
  const nodes: ChatInline[] = [];
  let plain = '';
  const flush = () => {
    if (plain) nodes.push({ type: 'text', text: plain });
    plain = '';
  };
  let index = 0;
  while (index < text.length) {
    const char = text[index] ?? '';
    const node = MARKERS.has(char) ? nodeAt(text, index) : null;
    if (node) {
      flush();
      nodes.push(node.node);
      index += node.length;
    } else {
      plain += char;
      index += 1;
    }
  }
  flush();
  return nodes;
}

function nodeAt(text: string, index: number): { node: ChatInline; length: number } | null {
  const code = matchAt(CODE, text, index);
  if (code) return { node: { type: 'code', text: code[1] ?? '' }, length: code[0].length };
  const link = matchAt(LINK, text, index);
  if (link) {
    return {
      node: { type: 'link', href: link[2] ?? '', children: parseInline(link[1] ?? '') },
      length: link[0].length,
    };
  }
  const afterWord = index > 0 && WORD.test(text[index - 1] ?? '');
  const url = afterWord ? null : matchAt(URL, text, index);
  if (url)
    return { node: { type: 'link', href: url[0], children: [{ type: 'text', text: url[0] }] }, length: url[0].length };
  if (afterWord) return null;
  for (const { pattern, wrap } of EMPHASIS) {
    const match = matchAt(pattern, text, index);
    if (match) return { node: { type: wrap, children: parseInline(match[1] ?? '') }, length: match[0].length };
  }
  return null;
}

const HEADING = /^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/;
const BULLET = /^[ \t]*[-*•][ \t]+(.*)$/;
const NUMBERED = /^[ \t]*(\d{1,3})[.)][ \t]+(.*)$/;

/** Splits a message into paragraphs (keeping its line breaks), headings and lists. */
export function parseChatMarkup(text: string): ChatBlock[] {
  const blocks: ChatBlock[] = [];
  let lines: ChatInline[][] = [];
  let list: { ordered: boolean; start: number; items: ChatInline[][] } | null = null;
  const closeParagraph = () => {
    if (lines.length) blocks.push({ type: 'paragraph', lines });
    lines = [];
  };
  const closeList = () => {
    if (list) blocks.push({ type: 'list', ...list });
    list = null;
  };

  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const heading = HEADING.exec(line);
    const bullet = BULLET.exec(line);
    const numbered = NUMBERED.exec(line);
    if (!line.trim()) {
      closeParagraph();
      closeList();
    } else if (heading) {
      closeParagraph();
      closeList();
      blocks.push({ type: 'heading', children: parseInline(heading[1] ?? '') });
    } else if (bullet || numbered) {
      closeParagraph();
      const ordered = numbered !== null;
      if (list && list.ordered !== ordered) closeList();
      list ??= { ordered, start: numbered ? Number(numbered[1]) : 1, items: [] };
      list.items.push(parseInline((numbered ? numbered[2] : bullet?.[1]) ?? ''));
    } else {
      closeList();
      lines.push(parseInline(line));
    }
  }
  closeParagraph();
  closeList();
  return blocks;
}
