/** What Meta charges a template by: marketing and utility conversations cost differently. */
export type MessageTemplateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';

/**
 * A WhatsApp message template Meta approved for a company: the only way to write to a customer
 * once the 24 h window after their last message is over.
 */
export interface MessageTemplate {
  readonly name: string;
  /** Meta's language code (`es_CO`); a name may exist in several languages. */
  readonly language: string;
  readonly category: MessageTemplateCategory;
  /** Text header, only when it has no variables. */
  readonly header: string | null;
  /** With `{{1}}` or `{{name}}` variables. */
  readonly body: string;
  readonly footer: string | null;
  /** Button titles, shown only for the preview. */
  readonly buttons: readonly string[];
  /** Variables of the body in order of appearance, without repeats (`['1', '2']` or `['nombre']`). */
  readonly variables: readonly string[];
  /** False when it needs something the portal cannot send yet (media header, variable URL…). */
  readonly supported: boolean;
}

const VARIABLE = /\{\{\s*(\w+)\s*\}\}/g;

/** Variables of a template text in order of appearance, without repeats. */
export function templateVariables(text: string): string[] {
  return [...new Set([...text.matchAll(VARIABLE)].map((match) => match[1] ?? ''))];
}

/** The text the customer receives: header, body and footer with the values in place. */
export function renderTemplate(
  template: Pick<MessageTemplate, 'header' | 'body' | 'footer'>,
  values: Readonly<Record<string, string>>,
): string {
  const body = template.body.replace(VARIABLE, (written, name: string) => values[name] ?? written);
  return [template.header, body, template.footer].filter((part): part is string => part !== null).join('\n\n');
}
