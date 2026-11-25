import { useTranslation } from 'react-i18next';
import { formatUtcDay } from '@/domain/dates';
import { formatMoney } from '@/domain/money';
import type { Payment } from '@/domain/subscription';
import { EmptyState } from '@/ui/components/query-states';
import { Card } from '@/ui/components/ui/card';
import { Table, Td, Th, Tr } from '@/ui/components/ui/table';

export function PaymentsTable({ payments }: { payments: readonly Payment[] }) {
  const { t } = useTranslation();
  return (
    <Card className="p-6">
      <h2 className="mb-4 text-base font-semibold">{t('companies.payments.title')}</h2>
      {payments.length === 0 ? (
        <EmptyState message={t('companies.payments.empty')} />
      ) : (
        <Table aria-label={t('companies.payments.history')}>
          <thead>
            <Tr>
              <Th>{t('companies.payments.paidAt')}</Th>
              <Th>{t('companies.payments.period')}</Th>
              <Th className="text-right">{t('companies.payments.amount')}</Th>
              <Th>{t('companies.payments.note')}</Th>
            </Tr>
          </thead>
          <tbody>
            {payments.map((payment) => (
              <Tr key={payment.id}>
                <Td className="tabular-nums">{formatUtcDay(payment.paidAt)}</Td>
                <Td className="tabular-nums text-muted-foreground">
                  {formatUtcDay(payment.periodFrom)} → {formatUtcDay(payment.periodTo)}
                </Td>
                <Td className="text-right tabular-nums">{formatMoney(payment.amount, payment.currency)}</Td>
                <Td className="text-muted-foreground">{payment.note || '—'}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
