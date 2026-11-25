/** Values the text of an API error needs (`{ email }`, `{ minimum }`). */
export type ErrorParams = Readonly<Record<string, string | number>>;

/** Why the API refused one field of a 400 (`TOO_SHORT` with `{ minimum: 12 }`). */
export interface FieldIssue {
  readonly code: string;
  readonly params: ErrorParams;
}

/**
 * Any failed call to the portal API.
 * - `status`: HTTP status, or 0 when there was no usable answer.
 * - `code`: the API's stable error code (`EMAIL_TAKEN`), or `NETWORK` / `BAD_RESPONSE`; the UI
 *   writes the text from it. `message` is the API's English text, for debugging only.
 * - `fieldErrors`: per-field issues of a 400, to show next to each input.
 * - `params`: the values the text of `code` needs.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string | null = null,
    readonly fieldErrors: Readonly<Record<string, FieldIssue>> = {},
    readonly params: ErrorParams = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
