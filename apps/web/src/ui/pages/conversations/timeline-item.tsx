import { ArrowRightLeft, Bot, Hand, UserRound, Wrench, type LucideIcon } from 'lucide-react';
import { toolMark, type TimelineItem } from '@/domain/conversation';
import { ChatText } from '@/ui/components/chat-text';
import { cn } from '@/ui/lib/cn';
import { formatDateTime } from '@/ui/lib/format';

/** A centered pill between messages for something that happened (a tool run, a hand-off, an assignment). */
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

type AssignmentItem = Extract<TimelineItem, { kind: 'assignment' }>;

function assignmentMark(item: AssignmentItem): { icon: LucideIcon; text: string } {
  switch (item.type) {
    case 'TAKEN':
      return { icon: Hand, text: `Tomada por ${item.actorName}` };
    case 'TRANSFERRED':
      return { icon: ArrowRightLeft, text: `Transferida de ${item.fromName ?? 'otra persona'} a ${item.actorName}` };
    case 'RELEASED':
      return { icon: Bot, text: `Devuelta al bot por ${item.actorName}` };
  }
}

export function TimelineEntry({ item }: { item: TimelineItem }) {
  if (item.kind === 'tool') return <EventMark icon={Wrench} text={toolMark(item)} at={item.at} />;
  if (item.kind === 'handoff') {
    const text = item.reason ? `El bot derivó: ${item.reason}` : 'Derivada a humano';
    return <EventMark icon={UserRound} text={text} at={item.at} />;
  }
  if (item.kind === 'assignment') return <EventMark {...assignmentMark(item)} at={item.at} />;

  const fromPerson = !item.fromCustomer && item.author !== null;
  const who = item.fromCustomer ? 'Cliente' : (item.author ?? 'Bot');
  return (
    <li className={cn('flex', item.fromCustomer ? 'justify-start' : 'justify-end')}>
      <div
        className={cn(
          'max-w-[80%] rounded-xl px-3.5 py-2.5 text-sm md:max-w-[62%]',
          item.fromCustomer && 'rounded-tl-sm border bg-card shadow-card',
          !item.fromCustomer &&
            (fromPerson ? 'rounded-tr-sm bg-primary text-primary-foreground' : 'rounded-tr-sm bg-bot'),
          item.pending && 'opacity-70',
        )}
      >
        <ChatText text={item.text} />
        <p className={cn('mt-1 text-[11px]', fromPerson ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
          {who} · {formatDateTime(item.at)}
          {item.pending ? ' · enviando' : ''}
        </p>
      </div>
    </li>
  );
}
