import { PageHeader } from '@/ui/components/page-header';

/** Stand-in for a screen that is not built yet. */
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <p className="text-sm text-muted-foreground">Esta sección está en construcción.</p>
    </>
  );
}
