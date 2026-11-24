import { useQuery } from '@tanstack/react-query';
import { useServices } from '@/ui/services-context';

export const quickRepliesKey = (tenantId: string) => ['quick-replies', tenantId] as const;

/** The company's quick replies, loaded only once the reply box needs them. */
export function useQuickReplies(tenantId: string, enabled: boolean) {
  const { quickReplies } = useServices();
  return useQuery({
    queryKey: quickRepliesKey(tenantId),
    queryFn: () => quickReplies.list(tenantId),
    enabled,
    staleTime: 60_000,
  });
}
