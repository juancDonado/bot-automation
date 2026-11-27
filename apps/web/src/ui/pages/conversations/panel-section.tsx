import { useId, type ReactNode } from 'react';

interface PanelSectionProps {
  title: string;
  /** Next to the title, e.g. the button that changes the section. */
  action?: ReactNode;
  children: ReactNode;
}

/** One block of the details panel: its title, an optional action and its content. */
export function PanelSection({ title, action, children }: PanelSectionProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId}>
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h3 id={titleId} className="text-sm font-semibold text-foreground">
          {title}
        </h3>
        {action}
      </div>
      <div className="mt-1">{children}</div>
    </section>
  );
}
