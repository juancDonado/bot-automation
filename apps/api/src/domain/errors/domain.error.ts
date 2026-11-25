/** Values the portal needs to write an error's text in its language (`{ email }`, `{ minimum }`). */
export type ErrorParams = Readonly<Record<string, string | number>>;

/**
 * A business rule was broken. `code` is stable (the portal translates it); `message` is English,
 * for logs and debugging only.
 */
export class DomainError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly params: ErrorParams = {},
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
