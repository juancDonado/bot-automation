import { UserRound, Wrench, type LucideIcon } from 'lucide-react';
import { toolMark, type TimelineItem } from '@/domain/conversation';
import { cn } from '@/ui/lib/cn';
import { formatDateTime } from '@/ui/lib/format';

/** A mark between messages for something the bot did (a tool run, a lead, a hand-off). */
function EventMark({ icon: Icon, text, at }: { icon: LucideIcon; text: string; at: Date }) {
  return (
    <li className="flex items-center justify-center gap-2 py-1 text-xs text-muted">
      <Icon className="h-3.5 w-3.5" aria-hidden />
      <span className="font-medium text-text">{text}</span>
      <span>· {formatDateTime(at)}</span>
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
          'max-w-[80%] rounded-2xl px-3.5 py-2 text-sm',
          item.fromCustomer ? 'rounded-bl-sm bg-line/60' : 'rounded-br-sm bg-pri/25',
        )}
      >
        <p className="whitespace-pre-wrap break-words">{item.text}</p>
        <p className="mt-1 text-right text-[11px] text-muted">
          {item.fromCustomer ? 'Cliente' : 'Bot'} · {formatDateTime(item.at)}
          {item.pending ? ' · enviando' : ''}
        </p>
      </div>
    </li>
  );
}
