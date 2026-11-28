import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { AGENT, OWNER, signedInAs, tagsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';

const CREDITO = {
  id: 'tag_credito',
  name: 'Crédito',
  color: 'blue',
  aiDescription: 'Pregunta por cuotas o financiación',
  conversationCount: 12,
};
const VENTA = { id: 'tag_venta', name: 'Venta', color: 'green', aiDescription: null, conversationCount: 1 };

const row = (name: string) => within(screen.getByRole('listitem', { name }));

describe('tags page', () => {
  it('lists the tags with their description for the bot and how many conversations carry them', async () => {
    signedInAs(AGENT);
    tagsAre([CREDITO, VENTA], 'tenant_1');
    renderApp('/t/tenant_1/tags');

    await screen.findByRole('listitem', { name: 'Crédito' });
    expect(row('Crédito').getByText('Pregunta por cuotas o financiación')).toBeInTheDocument();
    expect(row('Crédito').getByText('12 conversaciones')).toBeInTheDocument();
    expect(row('Venta').getByText('El bot no la usa')).toBeInTheDocument();
    expect(row('Venta').getByText('1 conversación')).toBeInTheDocument();
  });

  it('shows an agent the tags without letting them change anything', async () => {
    signedInAs(AGENT);
    tagsAre([CREDITO], 'tenant_1');
    renderApp('/t/tenant_1/tags');

    await screen.findByRole('listitem', { name: 'Crédito' });
    expect(screen.queryByLabelText('Nueva etiqueta')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar Crédito' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Etiquetar conversaciones existentes' })).not.toBeInTheDocument();
  });

  it('lets the owner create a tag with its color and when the bot uses it', async () => {
    signedInAs(OWNER);
    tagsAre([], 'tenant_1');
    let created: unknown = null;
    server.use(
      http.post('/portal/tenants/tenant_1/tags', async ({ request }) => {
        created = await request.json();
        return HttpResponse.json({ tag: { id: 'tag_new', ...(created as object) } });
      }),
    );
    const app = renderApp('/t/tenant_1/tags');

    await app.user.type(await screen.findByLabelText('Nueva etiqueta'), 'Cliente VIP');
    await app.user.click(screen.getByRole('radio', { name: 'Morado' }));
    await app.user.type(screen.getByLabelText('Cuándo la usa el bot'), 'Compra seguido');
    await app.user.click(screen.getByRole('button', { name: 'Crear' }));

    await waitFor(() =>
      expect(created).toEqual({ name: 'Cliente VIP', color: 'purple', aiDescription: 'Compra seguido' }),
    );
  });

  it('a blank description is sent as none: the bot does not use the tag', async () => {
    signedInAs(OWNER);
    tagsAre([], 'tenant_1');
    let created: unknown = null;
    server.use(
      http.post('/portal/tenants/tenant_1/tags', async ({ request }) => {
        created = await request.json();
        return HttpResponse.json({ tag: { id: 'tag_new', ...(created as object) } });
      }),
    );
    const app = renderApp('/t/tenant_1/tags');

    await app.user.type(await screen.findByLabelText('Nueva etiqueta'), 'Reclamo');
    await app.user.click(screen.getByRole('button', { name: 'Crear' }));

    await waitFor(() => expect(created).toEqual({ name: 'Reclamo', color: 'blue', aiDescription: null }));
  });

  it('lets the owner change the description of a tag', async () => {
    signedInAs(OWNER);
    tagsAre([VENTA], 'tenant_1');
    let updated: unknown = null;
    server.use(
      http.patch('/portal/tenants/tenant_1/tags/tag_venta', async ({ request }) => {
        updated = await request.json();
        return HttpResponse.json({ tag: { ...VENTA, ...(updated as object) } });
      }),
    );
    const app = renderApp('/t/tenant_1/tags');

    await app.user.click(await screen.findByRole('button', { name: 'Editar Venta' }));
    await app.user.type(screen.getByLabelText('Cuándo la usa el bot de Venta'), 'Confirma una compra');
    await app.user.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() =>
      expect(updated).toEqual({ name: 'Venta', color: 'green', aiDescription: 'Confirma una compra' }),
    );
  });

  it('lets the owner delete a tag after confirming', async () => {
    signedInAs(OWNER);
    tagsAre([VENTA], 'tenant_1');
    let deleted = false;
    server.use(
      http.delete('/portal/tenants/tenant_1/tags/tag_venta', () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const app = renderApp('/t/tenant_1/tags');

    await app.user.click(await screen.findByRole('button', { name: 'Eliminar Venta' }));
    expect(deleted).toBe(false);
    await app.user.click(screen.getByRole('button', { name: 'Confirmar eliminar Venta' }));

    await waitFor(() => expect(deleted).toBe(true));
  });

  it('queues the existing conversations for the bot to tag', async () => {
    signedInAs(OWNER);
    tagsAre([CREDITO], 'tenant_1');
    server.use(http.post('/portal/tenants/tenant_1/tags/auto-tag', () => HttpResponse.json({ queued: 12 })));
    const app = renderApp('/t/tenant_1/tags');

    await app.user.click(await screen.findByRole('button', { name: 'Etiquetar conversaciones existentes' }));

    expect(await screen.findByText('Se pusieron en cola 12 conversaciones para etiquetar.')).toBeInTheDocument();
  });

  it('explains why the bot cannot tag yet when no tag has a description', async () => {
    signedInAs(OWNER);
    tagsAre([VENTA], 'tenant_1');
    server.use(
      http.post('/portal/tenants/tenant_1/tags/auto-tag', () =>
        HttpResponse.json({ code: 'AUTO_TAG_NOT_READY', message: 'No tag has a description.' }, { status: 400 }),
      ),
    );
    const app = renderApp('/t/tenant_1/tags');

    await app.user.click(await screen.findByRole('button', { name: 'Etiquetar conversaciones existentes' }));

    expect(
      await screen.findByText('Agrega una descripción a al menos una etiqueta para que el bot pueda usarla.'),
    ).toBeInTheDocument();
  });
});
