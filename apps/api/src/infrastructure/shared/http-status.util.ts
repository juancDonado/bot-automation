/**
 * HTTP statuses worth retrying against an external provider: provider-side
 * failures (5xx), request timeout and rate limiting. Every other 4xx (invalid
 * credentials, unknown resource, bad parameters...) fails the same way on
 * every attempt.
 */
export function isRetryableHttpStatus(status: number): boolean {
  return status >= 500 || status === 408 || status === 429;
}
