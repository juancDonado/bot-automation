/** What Meta charges a template by: marketing and utility conversations cost differently. */
export type TemplateCategory = 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';

/**
 * A WhatsApp template Meta approved for the company: the only way to write to a customer once
 * the 24 h window after their last message is over. Mirror of the API's `MessageTemplate`.
 */
export interface MessageTemplate {
  readonly name: string;
  /** Meta's language code (`es_CO`). */
  readonly language: string;
  readonly category: TemplateCategory;
  readonly header: string | null;
  /** With `{{1}}` or `{{name}}` variables. */
  readonly body: string;
  readonly footer: string | null;
  readonly buttons: readonly string[];
  /** Variables of the body in order of appearance (`['1', '2']` or `['nombre']`). */
  readonly variables: readonly string[];
  /** False when it needs something the portal cannot send yet (image header, variable URL…). */
  readonly supported: boolean;
}

/** The template a person chose, with the value of each variable. */
export interface TemplateChoice {
  readonly name: string;
  readonly language: string;
  readonly parameters: Readonly<Record<string, string>>;
}

const VARIABLE = /\{\{\s*(\w+)\s*\}\}/g;

/**
 * What the customer will read: header, body and footer with the values in place. A variable
 * still empty stays as written, so the preview shows what is missing.
 */
export function renderTemplate(
  template: Pick<MessageTemplate, 'header' | 'body' | 'footer'>,
  values: Readonly<Record<string, string>>,
): string {
  const body = template.body.replace(VARIABLE, (written, name: string) => values[name]?.trim() || written);
  return [template.header, body, template.footer].filter((part): part is string => part !== null).join('\n\n');
}

/** Variables without a value yet (blank counts as empty). */
export function missingVariables(template: MessageTemplate, values: Readonly<Record<string, string>>): string[] {
  return template.variables.filter((variable) => !values[variable]?.trim());
}
