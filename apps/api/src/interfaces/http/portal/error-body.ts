import type { ErrorParams } from '../../../domain';

/**
 * What the portal receives on a failed request. `code` is stable and the portal writes the text
 * from it (with `params`); `message` is English, for logs and debugging only.
 */
export interface PortalErrorBody {
  readonly code: string;
  readonly message: string;
  readonly params?: ErrorParams;
}

export function errorBody(code: string, message: string, params: ErrorParams = {}): PortalErrorBody {
  return Object.keys(params).length > 0 ? { code, message, params } : { code, message };
}
