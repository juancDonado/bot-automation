import { Channel } from '@/domain/channel';
import { cn } from '@/ui/lib/cn';

export type ChannelMark = Channel | 'MESSENGER';

const MARK: Readonly<Record<ChannelMark, { letter: string; className: string }>> = {
  [Channel.WHATSAPP]: { letter: 'W', className: 'bg-whatsapp' },
  [Channel.INSTAGRAM]: { letter: 'I', className: 'bg-instagram' },
  MESSENGER: { letter: 'f', className: 'bg-messenger' },
};

/** Square brand tile next to a channel name (decorative: the name is always beside it). */
export function ChannelIcon({ channel, size = 'md' }: { channel: ChannelMark; size?: 'md' | 'xs' }) {
  const mark = MARK[channel];
  return (
    <span
      aria-hidden
      className={cn(
        'grid flex-none place-items-center font-bold text-white',
        size === 'md' ? 'h-[30px] w-[30px] rounded-md' : 'h-4 w-4 rounded-sm text-[10px]',
        mark.className,
      )}
    >
      {mark.letter}
    </span>
  );
}
