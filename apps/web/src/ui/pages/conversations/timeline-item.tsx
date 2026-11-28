import type { TFunction } from 'i18next';
import {
  ArrowRightLeft,
  Bot,
  CircleX,
  Hand,
  KanbanSquare,
  type LucideIcon,
  LogOut,
  Trophy,
  UserCheck,
  UserRound,
  Wrench,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TimelineItem } from '@/domain/conversation';
import { ChatText } from '@/ui/components/chat-text';
import { cn } from '@/ui/lib/cn';
import { formatDateTime } from '@/ui/lib/format';
import { stageName } from '@/ui/lib/stage-name';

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

function assignmentMark(item: AssignmentItem, t: TFunction): { icon: LucideIcon; text: string } {
  switch (item.type) {
    case 'TAKEN':
      return { icon: Hand, text: t('conversations.timeline.taken', { name: item.actorName }) };
    case 'TRANSFERRED':
      return {
        icon: ArrowRightLeft,
        text: t('conversations.timeline.transferred', {
          from: item.fromName ?? t('conversations.detail.someoneElse'),
          to: item.actorName,
        }),
      };
    case 'RELEASED':
      return { icon: Bot, text: t('conversations.timeline.released', { name: item.actorName }) };
    case 'AUTO_ASSIGNED':
      return { icon: UserCheck, text: t('conversations.timeline.autoAssigned', { name: item.actorName }) };
  }
}

type ToolItem = Extract<TimelineItem, { kind: 'tool' }>;

function toolMark(item: ToolItem, t: TFunction): string {
  if (item.countedAsLead) return t('conversations.timeline.leadSaved');
  return t(item.succeeded ? 'conversations.timeline.tool' : 'conversations.timeline.toolFailed', {
    name: item.toolName,
  });
}

type MessageItem = Extract<TimelineItem, { kind: 'message' }>;

/** The text, or what the message carries ("Imagen: mi pedido"). */
function messageText(item: MessageItem, t: TFunction): string {
  if (item.media === null || item.media === 'TEMPLATE') return item.text;
  const label = t(`conversations.timeline.media.${item.media}`);
  if (item.media === 'OPTION') return item.text || label;
  return item.text ? `${label}: ${item.text}` : label;
}

type StageItem = Extract<TimelineItem, { kind: 'stage' }>;

const STAGE_ICON = { OPEN: KanbanSquare, WON: Trophy, LOST: CircleX } as const;

function stageMark(item: StageItem, t: TFunction): { icon: LucideIcon; text: string } {
  const name = item.actorName ?? '';
  if (item.toStage === null) return { icon: LogOut, text: t('conversations.timeline.stageRemoved', { name }) };
  const stage = stageName(item.toStage, t);
  if (item.toStage.kind === 'LOST' && item.lossReason && item.actorName !== null) {
    return {
      icon: STAGE_ICON.LOST,
      text: t('conversations.timeline.stageLost', { name, reason: t(`pipeline.loss.reasons.${item.lossReason}`) }),
    };
  }
  return {
    icon: STAGE_ICON[item.toStage.kind],
    text:
      item.actorName === null
        ? t('conversations.timeline.stageEntered', { stage })
        : t('conversations.timeline.stageMoved', { stage, name }),
  };
}

export function TimelineEntry({ item }: { item: TimelineItem }) {
  const { t } = useTranslation();
  if (item.kind === 'tool') return <EventMark icon={Wrench} text={toolMark(item, t)} at={item.at} />;
  if (item.kind === 'handoff') {
    const text = item.reason
      ? t('conversations.timeline.handoffReason', { reason: item.reason })
      : t('conversations.timeline.handedOff');
    return <EventMark icon={UserRound} text={text} at={item.at} />;
  }
  if (item.kind === 'assignment') return <EventMark {...assignmentMark(item, t)} at={item.at} />;
  if (item.kind === 'stage') return <EventMark {...stageMark(item, t)} at={item.at} />;

  const fromPerson = !item.fromCustomer && item.author !== null;
  const who = item.fromCustomer
    ? t('conversations.timeline.customer')
    : (item.author ?? t('conversations.timeline.bot'));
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
        <ChatText text={messageText(item, t)} />
        <p className={cn('mt-1 text-[11px]', fromPerson ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
          {who} · {item.media === 'TEMPLATE' ? `${t('conversations.timeline.media.TEMPLATE')} · ` : ''}
          {formatDateTime(item.at)}
          {item.pending ? ` · ${t('conversations.timeline.sending')}` : ''}
        </p>
      </div>
    </li>
  );
}
