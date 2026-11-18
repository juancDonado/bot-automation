import { useParams } from '@tanstack/react-router';

/** The company of the current screen (routes under `/t/$tenantId` and `/companies/$tenantId`). */
export function useTenantId(): string {
  const { tenantId } = useParams({ strict: false });
  if (tenantId === undefined) throw new Error('useTenantId must be used in a route with a tenantId.');
  return tenantId;
}
