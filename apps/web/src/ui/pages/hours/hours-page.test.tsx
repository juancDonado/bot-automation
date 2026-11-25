import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { AGENT, OWNER, signedInAs } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';
import { chooseOption } from '@/test/select-menu';

const BASE = '/portal/tenants/tenant_1/business-hours';
const DEFAULT_MESSAGE = 'Gracias. Te responderemos {{apertura}}.';
const OFFICE = { from: '08:00', to: '18:00' };
const WEEKLY = { mon: OFFICE, tue: OFFICE, wed: OFFICE, thu: OFFICE, fri: OFFICE, sat: null, sun: null };

function hoursAre(settings: object, autoAssignment: object = { enabled: false, availableNow: [] }) {
  server.use(
    http.get('/portal/tenants/tenant_1/auto-assignment', () => HttpResponse.json({ autoAssignment })),
    http.get(BASE, () =>
      HttpResponse.json({ businessHours: { defaultOutOfHoursMessage: DEFAULT_MESSAGE, ...settings } }),
    ),
  );
}

/** Answers every save with what it received and records the bodies. */
function savesAreRecorded() {
  const bodies: unknown[] = [];
  server.use(
    http.put(BASE, async ({ request }) => {
      const body = (await request.json()) as object;
      bodies.push(body);
      return HttpResponse.json({ businessHours: { defaultOutOfHoursMessage: DEFAULT_MESSAGE, ...body } });
    }),
  );
  return bodies;
}

const NO_SCHEDULE = { timeZone: 'America/Bogota', weekly: null, outOfHoursMessage: null };

describe('business hours', () => {
  it('turns the schedule on with office hours and saves the days as chosen', async () => {
    signedInAs(OWNER);
    hoursAre(NO_SCHEDULE);
    const bodies = savesAreRecorded();
    const app = renderApp('/t/tenant_1/hours');

    const schedule = within(await screen.findByRole('region', { name: 'Horario del equipo' }));
    expect(schedule.getByText(/Sin horario: el bot deriva a cualquier hora/)).toBeInTheDocument();
    await app.user.click(schedule.getByRole('switch', { name: 'Usar horario de atención' }));
    expect(schedule.getByRole('button', { name: 'Lunes desde' })).toHaveTextContent('08:00');
    await app.user.click(schedule.getByRole('switch', { name: 'Sábado abierto' }));
    await app.user.click(schedule.getByRole('button', { name: 'Guardar horario' }));

    await waitFor(() =>
      expect(bodies).toEqual([
        {
          timeZone: 'America/Bogota',
          weekly: { ...WEEKLY, sat: null },
          outOfHoursMessage: null,
        },
      ]),
    );
  });

  it('does not save a day that closes before it opens', async () => {
    signedInAs(OWNER);
    hoursAre({ ...NO_SCHEDULE, weekly: WEEKLY });
    const bodies = savesAreRecorded();
    const app = renderApp('/t/tenant_1/hours');

    const schedule = within(await screen.findByRole('region', { name: 'Horario del equipo' }));
    await chooseOption(app.user, schedule.getByRole('button', { name: 'Lunes desde' }), '19:00');
    await app.user.click(schedule.getByRole('button', { name: 'Guardar horario' }));

    expect(await schedule.findByRole('alert')).toHaveTextContent('Revisa: Lunes');
    expect(bodies).toEqual([]);
  });

  it('previews the out-of-hours message and saves it with the saved schedule', async () => {
    signedInAs(OWNER);
    hoursAre({ ...NO_SCHEDULE, weekly: WEEKLY });
    const bodies = savesAreRecorded();
    const app = renderApp('/t/tenant_1/hours');

    const message = within(await screen.findByRole('region', { name: 'Mensaje fuera de horario' }));
    expect(message.getByText('Gracias. Te responderemos mañana a las 08:00.')).toBeInTheDocument();
    await app.user.type(message.getByLabelText('Mensaje'), 'Volvemos {{{{apertura}}.');
    expect(message.getByText('Volvemos mañana a las 08:00.')).toBeInTheDocument();
    await app.user.click(message.getByRole('button', { name: 'Guardar mensaje' }));

    await waitFor(() =>
      expect(bodies).toEqual([
        { timeZone: 'America/Bogota', weekly: WEEKLY, outOfHoursMessage: 'Volvemos {{apertura}}.' },
      ]),
    );
  });

  it('is in the menu of the owner, not of an agent', async () => {
    signedInAs(OWNER);
    hoursAre(NO_SCHEDULE);
    renderApp('/t/tenant_1/hours');
    expect(await screen.findByRole('link', { name: 'Atención' })).toBeInTheDocument();
  });

  it('is not offered to an agent', async () => {
    signedInAs(AGENT);
    renderApp('/t/tenant_1/conversations');
    await screen.findByRole('link', { name: 'Conversaciones' });
    expect(screen.queryByRole('link', { name: 'Atención' })).not.toBeInTheDocument();
  });

  it('turns automatic assignment on and shows who is on shift', async () => {
    signedInAs(OWNER);
    hoursAre(NO_SCHEDULE, { enabled: false, availableNow: ['Ana Torres', 'Juan Pérez'] });
    let sent: unknown = null;
    server.use(
      http.put('/portal/tenants/tenant_1/auto-assignment', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ autoAssignment: { enabled: true, availableNow: ['Ana Torres', 'Juan Pérez'] } });
      }),
    );
    const app = renderApp('/t/tenant_1/hours');

    const card = within(await screen.findByRole('region', { name: 'Asignación automática' }));
    expect(await card.findByText('Disponibles ahora: Ana Torres, Juan Pérez')).toBeInTheDocument();
    await app.user.click(card.getByRole('switch', { name: 'Asignación automática' }));

    await waitFor(() => expect(sent).toEqual({ enabled: true }));
    await waitFor(() =>
      expect(card.getByRole('switch', { name: 'Asignación automática' })).toHaveAttribute('aria-checked', 'true'),
    );
  });

  it('warns when nobody is on shift', async () => {
    signedInAs(OWNER);
    hoursAre(NO_SCHEDULE, { enabled: true, availableNow: [] });
    renderApp('/t/tenant_1/hours');

    const card = within(await screen.findByRole('region', { name: 'Asignación automática' }));
    expect(await card.findByText(/Nadie está disponible ahora/)).toBeInTheDocument();
  });
});
