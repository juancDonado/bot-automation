import { Channel } from '@/domain/channel';
import { cn } from '@/ui/lib/cn';

export type ChannelMark = Channel | 'MESSENGER';

const MARK: Readonly<Record<ChannelMark, { letter: string; className: string }>> = {
  [Channel.WHATSAPP]: { letter: 'W', className: 'bg-whatsapp' },
  [Channel.INSTAGRAM]: { letter: 'I', className: 'bg-instagram' },
  MESSENGER: { letter: 'f', className: 'bg-messenger' },
};

/** Square brand tile next to a channel name (decorative: the name is always beside it). */
export function ChannelIcon({ channel }: { channel: ChannelMark }) {
  const mark = MARK[channel];
  return (
    <span
      aria-hidden
      className={cn(
        'grid h-[30px] w-[30px] flex-none place-items-center rounded-lg font-extrabold text-white',
        mark.className,
      )}
    >
      {mark.letter}
    </span>
  );
}
