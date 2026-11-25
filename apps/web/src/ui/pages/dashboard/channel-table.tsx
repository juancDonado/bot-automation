import { useTranslation } from 'react-i18next';
import { CHANNEL_LABEL } from '@/domain/channel';
import type { ChannelMetrics } from '@/domain/metrics';
import { Table, Td, Th, Tr } from '@/ui/components/ui/table';
import { formatNumber, formatSeconds } from '@/ui/lib/format';

export function ChannelTable({ channels }: { channels: readonly ChannelMetrics[] }) {
  const { t } = useTranslation();
  return (
    <Table aria-label={t('dashboard.byChannel')}>
      <thead>
        <Tr>
          <Th>{t('dashboard.channel')}</Th>
          <Th>{t('dashboard.conversations')}</Th>
          <Th>{t('dashboard.leadsShort')}</Th>
          <Th>{t('dashboard.botResponse')}</Th>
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
