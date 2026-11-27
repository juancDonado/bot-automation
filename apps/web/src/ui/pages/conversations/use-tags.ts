import { useQuery } from '@tanstack/react-query';
import { useServices } from '@/ui/services-context';

export const tagsKey = (tenantId: string) => ['tags', tenantId] as const;

/** The company's tags, by name (shared by the list filter, the tag menu and its management). */
export function useTags(tenantId: string) {
  const { tags } = useServices();
  return useQuery({ queryKey: tagsKey(tenantId), queryFn: () => tags.list(tenantId), staleTime: 60_000 });
}
