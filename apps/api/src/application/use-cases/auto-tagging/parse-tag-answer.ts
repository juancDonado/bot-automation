import type { ConversationTag } from '../../../domain';

const normalize = (name: string): string => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');

/** The `{...}` in the answer, even inside a code fence or with words around it; null when there is none. */
function jsonObjectIn(answer: string): unknown {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(answer.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * Reads the engine's `{"tags": ["Nombre"]}` answer and maps each name to one of the company's tags
 * (ignoring case and spacing). Unknown names are dropped; an answer it cannot read means no tags.
 */
export function parseTagAnswer(answer: string, tags: readonly ConversationTag[]): string[] {
  const parsed = jsonObjectIn(answer);
  if (typeof parsed !== 'object' || parsed === null) return [];
  const names = (parsed as { tags?: unknown }).tags;
  if (!Array.isArray(names)) return [];

  const ids = new Set<string>();
  for (const name of names) {
    if (typeof name !== 'string') continue;
    const tag = tags.find((candidate) => normalize(candidate.name) === normalize(name));
    if (tag) ids.add(tag.id);
  }
  return [...ids];
}
