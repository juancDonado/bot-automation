/**
 * Any failed call to the portal API.
 * - `status`: HTTP status, or 0 when there was no usable answer.
 * - `code`: the API's error code (`PASSWORD_CHANGE_REQUIRED`), or `NETWORK` / `BAD_RESPONSE`.
 * - `fieldErrors`: per-field messages of a 400, to show next to each input.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string | null = null,
    readonly fieldErrors: Readonly<Record<string, string>> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
