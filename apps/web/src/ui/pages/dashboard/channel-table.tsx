import { CHANNEL_LABEL } from '@/domain/channel';
import type { ChannelMetrics } from '@/domain/metrics';
import { formatNumber, formatSeconds } from '@/ui/lib/format';

export function ChannelTable({ channels }: { channels: readonly ChannelMetrics[] }) {
  return (
    <table aria-label="Por canal" className="w-full text-sm">
      <thead>
        <tr className="border-b text-left text-xs text-muted">
          <th className="py-2 font-medium">Canal</th>
          <th className="py-2 text-right font-medium">Conversaciones</th>
          <th className="py-2 text-right font-medium">Leads</th>
          <th className="py-2 text-right font-medium">Respuesta del bot (mediana)</th>
        </tr>
      </thead>
      <tbody>
        {channels.map((row) => (
          <tr key={row.channel} className="border-b last:border-0">
            <td className="py-2.5">{CHANNEL_LABEL[row.channel]}</td>
            <td className="py-2.5 text-right tabular-nums">{formatNumber(row.conversations)}</td>
            <td className="py-2.5 text-right tabular-nums">{formatNumber(row.leads)}</td>
            <td className="py-2.5 text-right tabular-nums">
              {row.medianResponseSeconds === null ? '—' : formatSeconds(row.medianResponseSeconds)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
