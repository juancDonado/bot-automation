import { CHANNEL_LABEL } from '@/domain/channel';
import type { ChannelMetrics } from '@/domain/metrics';
import { Table, Td, Th, Tr } from '@/ui/components/ui/table';
import { formatNumber, formatSeconds } from '@/ui/lib/format';

export function ChannelTable({ channels }: { channels: readonly ChannelMetrics[] }) {
  return (
    <Table aria-label="Por canal">
      <thead>
        <Tr>
          <Th>Canal</Th>
          <Th>Conversaciones</Th>
          <Th>Leads</Th>
          <Th>Respuesta del bot (mediana)</Th>
        </Tr>
      </thead>
      <tbody>
        {channels.map((row) => (
          <Tr key={row.channel}>
            <Td>{CHANNEL_LABEL[row.channel]}</Td>
            <Td className="tabular-nums">{formatNumber(row.conversations)}</Td>
            <Td className="tabular-nums">{formatNumber(row.leads)}</Td>
            <Td className="tabular-nums">
              {row.medianResponseSeconds === null ? '—' : formatSeconds(row.medianResponseSeconds)}
            </Td>
          </Tr>
        ))}
      </tbody>
    </Table>
  );
}
