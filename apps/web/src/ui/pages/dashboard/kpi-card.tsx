import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { useId } from 'react';
import { percentChange } from '@/domain/metrics';
import { Card } from '@/ui/components/ui/card';
import { formatNumber } from '@/ui/lib/format';

interface KpiCardProps {
  label: string;
  value: number;
  /** Same number in the period right before. */
  previous: number;
}

/** One headline number with its variation. The trend is an icon + text, never color alone. */
export function KpiCard({ label, value, previous }: KpiCardProps) {
  const labelId = useId();
  const change = percentChange(value, previous);
  const Icon = change === null || change === 0 ? Minus : change > 0 ? TrendingUp : TrendingDown;
  const text =
    change === null ? 'Sin datos previos' : change > 0 ? `+${change}%` : change < 0 ? `−${Math.abs(change)}%` : '0%';

  return (
    <Card role="group" aria-labelledby={labelId} className="p-5">
      <p id={labelId} className="text-sm text-muted">
        {label}
      </p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{formatNumber(value)}</p>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        <span className="font-medium text-text">{text}</span>
        {change !== null ? <span>vs. período anterior</span> : null}
      </p>
    </Card>
  );
}
