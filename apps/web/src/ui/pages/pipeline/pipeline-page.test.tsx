import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { AGENT, OWNER, signedInAs, STAGES } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';
import { chooseOption } from '@/test/select-menu';

const card = (id: string, name: string, stageId: string, dealValue: string | null) => ({
  id,
  channel: 'WHATSAPP',
  contact: { externalId: '5219933333333', displayName: name },
  status: 'OPEN',
  lastMessageAt: '2026-11-26T15:00:00.000Z',
  lastMessagePreview: 'hola',
  hasLead: true,
  hasHandoff: false,
  assignee: { id: 'user_agent', name: 'Pedro Díaz' },
  tags: [],
  pipeline: { stageId, dealValue, stageChangedAt: '2026-11-26T14:00:00.000Z' },
});

const LAURA = card('conv_1', 'Laura Gómez', 'st_new', '1200000.00');
const MATEO = card('conv_2', 'Mateo Ríos', 'st_new', null);

/** Answers the board and records each query it received. */
function boardIs(conversationsByStage: Record<string, object[]> = { st_new: [LAURA, MATEO] }) {
  const queries: Record<string, string>[] = [];
  server.use(
    http.get('/portal/tenants/tenant_1/pipeline/board', ({ request }) => {
      queries.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({
        closedSince: '2026-10-27T12:00:00.000Z',
        columns: STAGES.map((stage) => {
          const conversations = conversationsByStage[stage.id] ?? [];
          return {
            stage,
            count: conversations.length,
            totalValue: stage.id === 'st_new' ? '1200000.00' : '0.00',
            conversations,
          };
        }),
      });
    }),
  );
  return queries;
}

const column = (name: string) => within(screen.getByRole('region', { name }));

describe('pipeline', () => {
  it('shows one column per stage, with its count and total, named by the company or by default', async () => {
    signedInAs(OWNER);
    boardIs();
    renderApp('/t/tenant_1/pipeline');

    const nuevo = within(await screen.findByRole('region', { name: 'Nuevo' }));
    expect(nuevo.getByText('2 conversaciones')).toBeInTheDocument();
    // The column total and Laura's card: the only valued deal of the stage.
    expect(nuevo.getAllByText(/1\.200\.000/)).toHaveLength(2);
    expect(nuevo.getByRole('link', { name: /Laura Gómez/ })).toHaveAttribute(
      'href',
      '/t/tenant_1/conversations/conv_1',
    );
    expect(nuevo.getByText('Sin valor')).toBeInTheDocument();
    expect(column('Cotización').getByText('Sin conversaciones')).toBeInTheDocument();
    expect(column('Ganado').getByText('Últimos 30 días')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Perdido' })).toBeInTheDocument();
  });

  it('moves a conversation to another stage from its menu', async () => {
    signedInAs(AGENT);
    boardIs();
    let sent: unknown = null;
    server.use(
      http.patch('/portal/tenants/tenant_1/conversations/conv_1/pipeline', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ pipeline: { stageId: 'st_won', dealValue: '1200000.00', stageChangedAt: null } });
      }),
    );
    const app = renderApp('/t/tenant_1/pipeline');

    await app.user.click(await screen.findByRole('button', { name: 'Mover a Laura Gómez a otra etapa' }));
    await app.user.click(screen.getByRole('menuitem', { name: 'Ganado' }));

    await waitFor(() => expect(sent).toEqual({ stageId: 'st_won' }));
    // The agent moves cards but does not shape the stages.
    expect(screen.queryByRole('button', { name: 'Configurar etapas' })).not.toBeInTheDocument();
  });

  it('filters the board to the conversations assigned to whoever looks', async () => {
    signedInAs(AGENT);
    const queries = boardIs();
    const app = renderApp('/t/tenant_1/pipeline');

    await chooseOption(app.user, await screen.findByRole('button', { name: 'Responsable' }), 'Asignadas a mí');

    await waitFor(() => expect(queries.at(-1)).toEqual({ assigneeId: 'user_agent' }));
  });

  it('lets the owner add a stage with its color', async () => {
    signedInAs(OWNER);
    boardIs();
    let created: unknown = null;
    server.use(
      http.post('/portal/tenants/tenant_1/pipeline/stages', async ({ request }) => {
        created = await request.json();
        return HttpResponse.json({
          stage: { id: 'st_x', name: 'Demo', preset: null, color: 'orange', kind: 'OPEN', position: 3 },
        });
      }),
    );
    const app = renderApp('/t/tenant_1/pipeline');

    await app.user.click(await screen.findByRole('button', { name: 'Configurar etapas' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Etapas del embudo' }));
    await app.user.type(dialog.getByLabelText('Nueva etapa'), 'Demo');
    await app.user.click(dialog.getByRole('radio', { name: 'Naranja' }));
    await app.user.click(dialog.getByRole('button', { name: 'Crear' }));

    await waitFor(() => expect(created).toEqual({ name: 'Demo', color: 'orange' }));
  });

  it('reorders the open stages and never offers to delete won or lost', async () => {
    signedInAs(OWNER);
    boardIs();
    let order: unknown = null;
    server.use(
      http.put('/portal/tenants/tenant_1/pipeline/stages/order', async ({ request }) => {
        order = await request.json();
        return HttpResponse.json({ stages: STAGES });
      }),
    );
    const app = renderApp('/t/tenant_1/pipeline');

    await app.user.click(await screen.findByRole('button', { name: 'Configurar etapas' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Etapas del embudo' }));
    expect(dialog.getByRole('button', { name: 'Subir Nuevo' })).toBeDisabled();
    await app.user.click(dialog.getByRole('button', { name: 'Bajar Nuevo' }));

    await waitFor(() => expect(order).toEqual({ stageIds: ['st_contacted', 'st_new', 'st_proposal'] }));
    expect(dialog.queryByRole('button', { name: 'Eliminar Ganado' })).not.toBeInTheDocument();
    expect(dialog.queryByRole('button', { name: 'Eliminar Perdido' })).not.toBeInTheDocument();
  });

  it('asks where the conversations go when the stage to delete holds some', async () => {
    signedInAs(OWNER);
    boardIs();
    const deletes: string[] = [];
    server.use(
      http.delete('/portal/tenants/tenant_1/pipeline/stages/st_contacted', ({ request }) => {
        const moveTo = new URL(request.url).searchParams.get('moveTo');
        deletes.push(moveTo ?? '');
        return moveTo
          ? new HttpResponse(null, { status: 204 })
          : HttpResponse.json(
              { code: 'PIPELINE_STAGE_NOT_EMPTY', params: { count: 3 }, message: 'Not empty.' },
              { status: 409 },
            );
      }),
    );
    const app = renderApp('/t/tenant_1/pipeline');

    await app.user.click(await screen.findByRole('button', { name: 'Configurar etapas' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Etapas del embudo' }));
    await app.user.click(dialog.getByRole('button', { name: 'Eliminar Contactado' }));
    await app.user.click(dialog.getByRole('button', { name: 'Confirmar eliminar Contactado' }));

    expect(await dialog.findByText('La etapa tiene 3 conversaciones: elige a qué etapa pasan.')).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: 'Confirmar eliminar Contactado' })).toBeDisabled();
    await chooseOption(
      app.user,
      dialog.getByRole('button', { name: 'Etapa a la que pasan las conversaciones de Contactado' }),
      'Cotización',
    );
    await app.user.click(dialog.getByRole('button', { name: 'Confirmar eliminar Contactado' }));

    await waitFor(() => expect(deletes).toEqual(['', 'st_proposal']));
  });
});

describe('pipeline — lost deals', () => {
  it('asks why before moving a card to the lost stage', async () => {
    signedInAs(AGENT);
    boardIs();
    const sent: unknown[] = [];
    server.use(
      http.patch('/portal/tenants/tenant_1/conversations/conv_1/pipeline', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({
          pipeline: {
            stageId: 'st_lost',
            dealValue: null,
            stageChangedAt: null,
            lossReason: 'PRICE',
            lossNote: 'Muy caro',
          },
        });
      }),
    );
    const app = renderApp('/t/tenant_1/pipeline');

    await app.user.click(await screen.findByRole('button', { name: 'Mover a Laura Gómez a otra etapa' }));
    await app.user.click(screen.getByRole('menuitem', { name: 'Perdido' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Motivo de la pérdida' }));
    // Nothing moves until there is a reason.
    expect(dialog.getByRole('button', { name: 'Marcar como perdido' })).toBeDisabled();
    expect(sent).toEqual([]);
    await app.user.click(dialog.getByRole('radio', { name: 'Precio' }));
    await app.user.type(dialog.getByLabelText('Nota (opcional)'), 'Muy caro');
    await app.user.click(dialog.getByRole('button', { name: 'Marcar como perdido' }));

    await waitFor(() => expect(sent).toEqual([{ stageId: 'st_lost', lossReason: 'PRICE', lossNote: 'Muy caro' }]));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('leaves the card where it was when the reason is cancelled', async () => {
    signedInAs(AGENT);
    boardIs();
    let patched = false;
    server.use(
      http.patch('/portal/tenants/tenant_1/conversations/conv_1/pipeline', () => {
        patched = true;
        return HttpResponse.json({});
      }),
    );
    const app = renderApp('/t/tenant_1/pipeline');

    await app.user.click(await screen.findByRole('button', { name: 'Mover a Laura Gómez a otra etapa' }));
    await app.user.click(screen.getByRole('menuitem', { name: 'Perdido' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Motivo de la pérdida' }));
    await app.user.click(dialog.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(patched).toBe(false);
  });

  it('shows why each lost deal was lost', async () => {
    signedInAs(OWNER);
    boardIs({
      st_lost: [
        {
          ...LAURA,
          pipeline: { ...LAURA.pipeline, stageId: 'st_lost', lossReason: 'COMPETITOR', lossNote: null },
        },
      ],
    });
    renderApp('/t/tenant_1/pipeline');

    const perdido = within(await screen.findByRole('region', { name: 'Perdido' }));
    expect(await perdido.findByText('Eligió a la competencia')).toBeInTheDocument();
  });
});
