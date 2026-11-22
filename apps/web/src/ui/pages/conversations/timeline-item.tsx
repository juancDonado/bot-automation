import { UserRound, Wrench, type LucideIcon } from 'lucide-react';
import { toolMark, type TimelineItem } from '@/domain/conversation';
import { cn } from '@/ui/lib/cn';
import { formatDateTime } from '@/ui/lib/format';

/** A centered pill between messages for something the bot did (a tool run, a lead, a hand-off). */
function EventMark({ icon: Icon, text, at }: { icon: LucideIcon; text: string; at: Date }) {
  return (
    <li className="flex justify-center">
      <span className="flex items-center gap-1.5 rounded-full bg-warning/10 px-3 py-1 text-xs font-medium text-warning">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        <span>{text}</span>
        <span className="opacity-70">· {formatDateTime(at)}</span>
      </span>
    </li>
  );
}

export function TimelineEntry({ item }: { item: TimelineItem }) {
  if (item.kind === 'tool') return <EventMark icon={Wrench} text={toolMark(item)} at={item.at} />;
  if (item.kind === 'handoff') return <EventMark icon={UserRound} text="Derivada a humano" at={item.at} />;

  return (
    <li className={cn('flex', item.fromCustomer ? 'justify-start' : 'justify-end')}>
      <div
        className={cn(
          'max-w-[80%] rounded-xl px-3.5 py-2.5 text-sm md:max-w-[62%]',
          item.fromCustomer ? 'rounded-tl-sm border bg-card shadow-card' : 'rounded-tr-sm bg-bot text-foreground',
        )}
      >
        <p className="whitespace-pre-wrap break-words">{item.text}</p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {item.fromCustomer ? 'Cliente' : 'Bot'} · {formatDateTime(item.at)}
          {item.pending ? ' · enviando' : ''}
        </p>
      </div>
    </li>
  );
}
