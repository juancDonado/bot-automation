import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type BusinessHoursSettings,
  type BusinessHoursView,
  DEFAULT_WEEKLY,
  invalidDays,
  previewOutOfHours,
  TIME_ZONES,
  timeOptions,
  type Weekday,
  WEEKDAYS,
  type WeeklyHours,
} from '@/domain/business-hours';
import { ChatText } from '@/ui/components/chat-text';
import { Field } from '@/ui/components/field';
import { FormAlert } from '@/ui/components/form-alert';
import { PageHeader } from '@/ui/components/page-header';
import { ErrorState, LoadingState } from '@/ui/components/query-states';
import { Button } from '@/ui/components/ui/button';
import { Card } from '@/ui/components/ui/card';
import { SelectMenu } from '@/ui/components/ui/select-menu';
import { Switch } from '@/ui/components/ui/switch';
import { Textarea } from '@/ui/components/ui/textarea';
import { apiErrorMessage } from '@/ui/lib/form-errors';
import { useServices } from '@/ui/services-context';
import { useTenantId } from '@/ui/tenant';
import { AutoAssignmentCard } from './auto-assignment-card';

const hoursKey = (tenantId: string) => ['business-hours', tenantId] as const;

/** When the company's team attends, and what the bot tells customers it hands off out of hours. */
export function HoursPage() {
  const { t } = useTranslation();
  const tenantId = useTenantId();
  const { businessHours } = useServices();
  const query = useQuery({ queryKey: hoursKey(tenantId), queryFn: () => businessHours.get(tenantId) });

  return (
    <div className="flex flex-col xl:h-full">
      <PageHeader title={t('hours.title')} description={t('hours.description')} />
      {query.isPending ? (
        <LoadingState label={t('hours.loading')} />
      ) : query.isError ? (
        <ErrorState message={t('hours.failed')} onRetry={() => void query.refetch()} />
      ) : (
        // Keyed by company: a form never carries what was typed for another one.
        <div key={tenantId} className="grid min-h-0 flex-1 gap-4 lg:grid-cols-2">
          <ScheduleCard tenantId={tenantId} saved={query.data} />
          <div className="flex min-h-0 flex-col gap-4">
            <MessageCard tenantId={tenantId} saved={query.data} />
            <AutoAssignmentCard tenantId={tenantId} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Saves `patch` over what is saved: each card only changes its own part. */
function useSaveHours(tenantId: string, saved: BusinessHoursSettings) {
  const { businessHours } = useServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<BusinessHoursSettings>) =>
      businessHours.save(tenantId, {
        timeZone: saved.timeZone,
        weekly: saved.weekly,
        outOfHoursMessage: saved.outOfHoursMessage,
        ...patch,
      }),
    onSuccess: (view) => queryClient.setQueryData(hoursKey(tenantId), view),
  });
}

function ScheduleCard({ tenantId, saved }: { tenantId: string; saved: BusinessHoursView }) {
  const { t } = useTranslation();
  const [timeZone, setTimeZone] = useState(saved.timeZone);
  const [weekly, setWeekly] = useState<WeeklyHours | null>(saved.weekly);
  const [lastDay, setLastDay] = useState<Partial<Record<Weekday, { from: string; to: string }>>>({});
  const [invalid, setInvalid] = useState<Weekday[]>([]);
  const save = useSaveHours(tenantId, saved);

  const zones: readonly string[] = TIME_ZONES.includes(timeZone as (typeof TIME_ZONES)[number])
    ? TIME_ZONES
    : [timeZone, ...TIME_ZONES];

  const setDay = (day: Weekday, hours: { from: string; to: string } | null) =>
    setWeekly((current) => (current === null ? current : { ...current, [day]: hours }));

  const submit = () => {
    const wrong = weekly === null ? [] : invalidDays(weekly);
    setInvalid(wrong);
    if (wrong.length === 0) save.mutate({ timeZone, weekly });
  };

  return (
    <Card role="region" aria-label={t('hours.schedule.title')} className="flex min-h-0 flex-col gap-4 p-5">
      <div>
        <h2 className="text-base font-semibold">{t('hours.schedule.title')}</h2>
        <p className="text-xs text-muted-foreground">{t('hours.schedule.hint')}</p>
      </div>
      <Field label={t('hours.schedule.timeZone')}>
        <SelectMenu
          value={timeZone}
          options={zones.map((zone) => ({ value: zone, label: zone.replace(/_/g, ' ') }))}
          onChange={setTimeZone}
        />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">{t('hours.schedule.enable')}</span>
        <Switch
          checked={weekly !== null}
          label={t('hours.schedule.enable')}
          onCheckedChange={(checked) => setWeekly(checked ? (saved.weekly ?? DEFAULT_WEEKLY) : null)}
        />
      </div>
      {weekly === null ? (
        <p className="text-sm text-muted-foreground">{t('hours.schedule.none')}</p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {WEEKDAYS.map((day) => {
            const hours = weekly[day];
            const name = t(`hours.days.${day}`);
            return (
              <li key={day} className="flex flex-wrap items-center gap-3">
                <span className="w-24 text-sm font-medium">{name}</span>
                <Switch
                  checked={hours !== null}
                  label={t('hours.schedule.open', { day: name })}
                  onCheckedChange={(open) => {
                    if (!open && hours !== null) setLastDay((current) => ({ ...current, [day]: hours }));
                    setDay(day, open ? (lastDay[day] ?? DEFAULT_WEEKLY.mon) : null);
                  }}
                />
                {hours === null ? (
                  <span className="text-sm text-muted-foreground">{t('hours.schedule.closed')}</span>
                ) : (
                  <span className="flex items-center gap-2 text-sm">
                    <TimeSelect
                      label={t('hours.schedule.from', { day: name })}
                      invalid={invalid.includes(day)}
                      value={hours.from}
                      onChange={(from) => setDay(day, { ...hours, from })}
                    />
                    –
                    <TimeSelect
                      label={t('hours.schedule.to', { day: name })}
                      invalid={invalid.includes(day)}
                      value={hours.to}
                      onChange={(to) => setDay(day, { ...hours, to })}
                    />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {invalid.length > 0 ? (
        <FormAlert>
          {t('hours.schedule.invalid', { days: invalid.map((day) => t(`hours.days.${day}`)).join(', ') })}
        </FormAlert>
      ) : null}
      {save.isError ? <FormAlert>{apiErrorMessage(save.error, t('common.saveFailed'))}</FormAlert> : null}
      {save.isSuccess ? <FormAlert tone="info">{t('hours.saved')}</FormAlert> : null}
      <div className="flex justify-end">
        <Button disabled={save.isPending} onClick={submit}>
          {save.isPending ? t('common.saving') : t('hours.schedule.save')}
        </Button>
      </div>
    </Card>
  );
}

interface TimeSelectProps {
  label: string;
  value: string;
  invalid: boolean;
  onChange: (time: string) => void;
}

/** A time of the day in 24 h, picked from the portal's menu (typing "08" jumps to it). */
function TimeSelect({ label, value, invalid, onChange }: TimeSelectProps) {
  return (
    <SelectMenu
      aria-label={label}
      aria-invalid={invalid || undefined}
      className="w-28 tabular-nums"
      // Typing "08" with the menu open already jumps there: a search box would only take room.
      searchable={false}
      value={value}
      options={timeOptions(value).map((time) => ({ value: time, label: time }))}
      onChange={onChange}
    />
  );
}

function MessageCard({ tenantId, saved }: { tenantId: string; saved: BusinessHoursView }) {
  const { t } = useTranslation();
  const [message, setMessage] = useState(saved.outOfHoursMessage ?? '');
  const save = useSaveHours(tenantId, saved);

  return (
    <Card role="region" aria-label={t('hours.message.title')} className="flex min-h-0 flex-col gap-4 p-5">
      <div>
        <h2 className="text-base font-semibold">{t('hours.message.title')}</h2>
        <p className="text-xs text-muted-foreground">{t('hours.message.hint')}</p>
      </div>
      <Field label={t('hours.message.label')} hint={t('hours.message.placeholderHint')}>
        <Textarea
          rows={4}
          maxLength={1000}
          placeholder={saved.defaultOutOfHoursMessage}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
      </Field>
      <div>
        <p className="mb-1 text-xs font-medium text-muted-foreground">{t('hours.message.preview')}</p>
        <div className="rounded-xl rounded-tr-sm bg-bot px-3.5 py-2.5 text-sm">
          <ChatText
            text={previewOutOfHours(message, saved.defaultOutOfHoursMessage, t('hours.message.sampleOpening'))}
          />
        </div>
      </div>
      {save.isError ? <FormAlert>{apiErrorMessage(save.error, t('common.saveFailed'))}</FormAlert> : null}
      {save.isSuccess ? <FormAlert tone="info">{t('hours.saved')}</FormAlert> : null}
      <div className="mt-auto flex justify-end">
        <Button disabled={save.isPending} onClick={() => save.mutate({ outOfHoursMessage: message.trim() || null })}>
          {save.isPending ? t('common.saving') : t('hours.message.save')}
        </Button>
      </div>
    </Card>
  );
}
