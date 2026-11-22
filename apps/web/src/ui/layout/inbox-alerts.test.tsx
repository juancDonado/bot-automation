import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { ADMIN, OWNER, conversationCountsAre, signedInAs, tenantsAre } from '@/test/api-mocks';
import { server } from '@/test/msw-server';
import { renderApp } from '@/test/render';

const counts = (unassigned: number) => ({ all: 10, unassigned, mine: 0, leads: 0 });

class FakeNotification {
  static permission: NotificationPermission = 'granted';
  static shown: string[] = [];
  static requestPermission = vi.fn(() => Promise.resolve('granted' as NotificationPermission));
  onclick: (() => void) | null = null;
  constructor(title: string) {
    FakeNotification.shown.push(title);
  }
}

function emptyLists() {
  server.use(
    http.get('/portal/tenants/tenant_1/conversations', () =>
      HttpResponse.json({ conversations: [], nextCursor: null }),
    ),
  );
}

describe('hand-off alert', () => {
  beforeEach(() => {
    FakeNotification.shown = [];
    vi.stubGlobal('Notification', FakeNotification);
    localStorage.setItem('inbox-alerts', 'on');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    localStorage.clear();
    document.title = 'Bot Portal';
  });

  it('shows how many wait in the tab title and the menu, without alerting on the first load', async () => {
    signedInAs(OWNER);
    conversationCountsAre(counts(3));
    emptyLists();
    renderApp('/t/tenant_1/conversations');

    await waitFor(() => expect(document.title).toBe('(3) Bot Portal'));
    const menu = await screen.findByRole('navigation', { name: 'Menú principal' });
    expect(within(menu).getByRole('link', { name: /Conversaciones/ })).toHaveTextContent('3');
    expect(FakeNotification.shown).toEqual([]);
  });

  it('alerts when a new conversation is handed off', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    signedInAs(OWNER);
    conversationCountsAre(counts(1));
    emptyLists();
    renderApp('/t/tenant_1/conversations');
    await waitFor(() => expect(document.title).toBe('(1) Bot Portal'));

    conversationCountsAre(counts(2));
    await act(() => vi.advanceTimersByTimeAsync(15_000));

    await waitFor(() => expect(FakeNotification.shown).toEqual(['Nueva conversación derivada']));
    expect(document.title).toBe('(2) Bot Portal');
  });

  it('closes the audio it opened for the chime', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const close = vi.fn(() => Promise.resolve());
    class FakeAudioContext {
      currentTime = 0;
      destination = {};
      close = close;
      createOscillator() {
        return { frequency: { value: 0 }, connect: (node: object) => node, start: vi.fn(), stop: vi.fn() };
      }
      createGain() {
        return { gain: { value: 0 }, connect: (node: object) => node };
      }
    }
    vi.stubGlobal('AudioContext', FakeAudioContext);
    signedInAs(OWNER);
    conversationCountsAre(counts(1));
    emptyLists();
    renderApp('/t/tenant_1/conversations');
    await waitFor(() => expect(document.title).toBe('(1) Bot Portal'));

    conversationCountsAre(counts(2));
    await act(() => vi.advanceTimersByTimeAsync(15_000));
    await act(() => vi.advanceTimersByTimeAsync(1_000));

    expect(close).toHaveBeenCalledTimes(1);
  });

  it('stays quiet when alerts are muted', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    localStorage.setItem('inbox-alerts', 'off');
    signedInAs(OWNER);
    conversationCountsAre(counts(1));
    emptyLists();
    renderApp('/t/tenant_1/conversations');
    await waitFor(() => expect(document.title).toBe('(1) Bot Portal'));

    conversationCountsAre(counts(2));
    await act(() => vi.advanceTimersByTimeAsync(15_000));

    await waitFor(() => expect(document.title).toBe('(2) Bot Portal'));
    expect(FakeNotification.shown).toEqual([]);
  });

  it('keeps the portal working when the browser refuses to build the notification', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    class ThrowingNotification extends FakeNotification {
      constructor(title: string) {
        super(title);
        throw new TypeError('Illegal constructor');
      }
    }
    vi.stubGlobal('Notification', ThrowingNotification);
    signedInAs(OWNER);
    conversationCountsAre(counts(1));
    emptyLists();
    renderApp('/t/tenant_1/conversations');
    await waitFor(() => expect(document.title).toBe('(1) Bot Portal'));

    conversationCountsAre(counts(2));
    await act(() => vi.advanceTimersByTimeAsync(15_000));

    await waitFor(() => expect(document.title).toBe('(2) Bot Portal'));
    expect(screen.queryByText('Algo salió mal')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Conversaciones' })).toBeInTheDocument();
  });

  it('still counts in the title when the browser has no notifications', async () => {
    vi.stubGlobal('Notification', undefined);
    signedInAs(OWNER);
    conversationCountsAre(counts(2));
    emptyLists();
    renderApp('/t/tenant_1/conversations');

    await waitFor(() => expect(document.title).toBe('(2) Bot Portal'));
  });

  it('turns alerts on from the menu, asking the browser for permission', async () => {
    localStorage.removeItem('inbox-alerts');
    FakeNotification.permission = 'default';
    signedInAs(OWNER);
    emptyLists();
    const app = renderApp('/t/tenant_1/conversations');

    await app.user.click(await screen.findByRole('button', { name: 'Activar avisos' }));

    expect(FakeNotification.requestPermission).toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Silenciar avisos' })).toBeInTheDocument();
    FakeNotification.permission = 'granted';
  });

  it('does not ask for counts while the admin has no company on screen', async () => {
    signedInAs(ADMIN);
    tenantsAre();
    let asked = false;
    server.use(
      http.get('/portal/tenants/:tenantId/conversations/counts', () => {
        asked = true;
        return HttpResponse.json(counts(0));
      }),
    );
    renderApp('/companies');

    await screen.findByRole('navigation', { name: 'Menú principal' });
    expect(asked).toBe(false);
    expect(document.title).toBe('Bot Portal');
  });
});
